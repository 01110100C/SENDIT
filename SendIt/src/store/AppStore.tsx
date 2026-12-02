// App data, backed by Supabase (tables in supabase/schema.sql).
//
// On sign-in the store loads the logged-in climber's profile, the latest posts for the
// feed, all of their own posts (profile grid and coach), and every post from this month
// (leaderboard). Screens read plain User and Post objects; the mapping from database
// rows (snake_case) to app types (camelCase) happens only in this file.
import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { Alert } from 'react-native';
import { friendlyError, useAuth } from '@/store/Auth';
import { supabase, uploadPhoto } from '@/services/supabase';

export type User = {
  id: string;
  username: string;
  bio: string;
  climbingSince: number;
  avatarUri: string | null;
};

export type Comment = {
  id: string;
  userId: string;
  text: string;
  createdAt: number;
};

export type Post = {
  id: string;
  userId: string;
  imageUri: string | null;
  title: string;
  grade: string;
  location: string;
  notes: string;
  createdAt: number;
  likedBy: string[];
  comments: Comment[];
};

export type NewPost = Pick<Post, 'imageUri' | 'title' | 'grade' | 'location' | 'notes'>;
export type ProfileChanges = Partial<Pick<User, 'username' | 'bio' | 'climbingSince'>>;

/** signed-out: no session. loading: first load after sign-in. error: that load failed. */
export type StoreStatus = 'signed-out' | 'loading' | 'ready' | 'error';

const FEED_SIZE = 50;

// ---------------------------------------------------------------------------
// Database rows and how they map to app types
// ---------------------------------------------------------------------------

const PROFILE_COLUMNS = 'id, username, bio, climbing_since, avatar_url';
// The foreign key names (!posts_user_id_fkey) are needed because likes and comments
// also link posts to profiles, so a bare `profiles(...)` would be ambiguous.
const POST_SELECT = `
  id, user_id, image_url, title, grade, location, notes, created_at,
  author:profiles!posts_user_id_fkey(${PROFILE_COLUMNS}),
  likes(user_id),
  comments(id, user_id, text, created_at, author:profiles!comments_user_id_fkey(${PROFILE_COLUMNS}))
`;

type ProfileRow = {
  id: string;
  username: string;
  bio: string | null;
  climbing_since: number | null;
  avatar_url: string | null;
};

type PostRow = {
  id: string;
  user_id: string;
  image_url: string | null;
  title: string;
  grade: string;
  location: string | null;
  notes: string | null;
  created_at: string;
  author: ProfileRow | null;
  likes: { user_id: string }[] | null;
  comments:
    | { id: string; user_id: string; text: string; created_at: string; author: ProfileRow | null }[]
    | null;
};

const toUser = (r: ProfileRow): User => ({
  id: r.id,
  username: r.username,
  bio: r.bio ?? '',
  climbingSince: r.climbing_since ?? new Date().getFullYear(),
  avatarUri: r.avatar_url,
});

const toPost = (r: PostRow): Post => ({
  id: r.id,
  userId: r.user_id,
  imageUri: r.image_url,
  title: r.title,
  grade: r.grade,
  location: r.location ?? '',
  notes: r.notes ?? '',
  createdAt: Date.parse(r.created_at),
  likedBy: (r.likes ?? []).map((l) => l.user_id),
  comments: (r.comments ?? [])
    .map((c) => ({ id: c.id, userId: c.user_id, text: c.text, createdAt: Date.parse(c.created_at) }))
    .sort((a, b) => a.createdAt - b.createdAt),
});

/** Everyone who wrote one of these posts or comments, keyed by id. */
function usersIn(rows: PostRow[]): Record<string, User> {
  const users: Record<string, User> = {};
  for (const r of rows) {
    if (r.author) users[r.author.id] = toUser(r.author);
    for (const c of r.comments ?? []) if (c.author) users[c.author.id] = toUser(c.author);
  }
  return users;
}

const newestFirst = (a: Post, b: Post) => b.createdAt - a.createdAt;

function startOfMonthUtc() {
  const now = new Date();
  return new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1)).toISOString();
}

/** Throws a readable Error if a Supabase call failed. */
function check<T>(result: { data: T | null; error: { message: string; code?: string } | null }): T {
  if (result.error) throw new Error(friendlyError(result.error));
  return result.data as T;
}

// ---------------------------------------------------------------------------
// Store
// ---------------------------------------------------------------------------

type AppStore = {
  status: StoreStatus;
  /** Why the first load failed, when status is 'error'. */
  loadError: string;
  /** The logged-in climber. A blank placeholder while signed out. */
  currentUser: User;
  users: Record<string, User>;
  /** Every post loaded so far, newest first. */
  posts: Post[];
  /** The home feed: the latest posts from everyone, newest first. */
  feed: Post[];
  refreshing: boolean;
  /** Reload everything from the database. */
  refresh: () => Promise<void>;
  getUser: (id: string) => User | undefined;
  /** Uploads the photo (if any) and saves the post. Throws an Error with a readable message. */
  createPost: (post: NewPost) => Promise<void>;
  toggleLike: (postId: string) => void;
  addComment: (postId: string, text: string) => void;
  /** Throws an Error with a readable message (for example, username taken). */
  updateProfile: (changes: ProfileChanges) => Promise<void>;
  /** Uploads a new profile picture from a local photo URI. Throws on failure. */
  updateAvatar: (localUri: string) => Promise<void>;
  signOut: () => Promise<void>;
};

const SIGNED_OUT_USER: User = {
  id: '',
  username: '',
  bio: '',
  climbingSince: new Date().getFullYear(),
  avatarUri: null,
};

const AppStoreContext = createContext<AppStore | null>(null);

export function AppStoreProvider({ children }: { children: ReactNode }) {
  const { session, ready: authReady } = useAuth();
  const userId = session?.user.id ?? null;

  // Which account the loaded data belongs to, and whether that load worked. Data from a
  // previous account is never shown: everything below is derived from userId.
  const [loaded, setLoaded] = useState<{ uid: string; ok: boolean; error: string } | null>(null);
  const [me, setMe] = useState<User | null>(null);
  const [users, setUsers] = useState<Record<string, User>>({});
  const [posts, setPosts] = useState<Post[]>([]);
  const [feedIds, setFeedIds] = useState<string[]>([]);
  const [refreshing, setRefreshing] = useState(false);

  const isCurrent = !!userId && loaded?.uid === userId;
  const status: StoreStatus = !userId
    ? 'signed-out'
    : !isCurrent
      ? 'loading'
      : loaded.ok
        ? 'ready'
        : 'error';

  // Ignore a load that finishes after the user signed out or switched accounts.
  const loadToken = useRef(0);

  /** Loads everything for this user. Returns false if a newer load replaced it. */
  const loadAll = useCallback(async (uid: string): Promise<boolean> => {
    const token = ++loadToken.current;

    // A profile is normally created by the sign-up trigger. Create one here if it is
    // missing (for example, an account made before supabase/schema.sql was run).
    let profile: ProfileRow | null = check(
      await supabase.from('profiles').select(PROFILE_COLUMNS).eq('id', uid).maybeSingle<ProfileRow>(),
    );
    if (!profile) {
      profile = check(
        await supabase
          .from('profiles')
          .insert({ id: uid, username: `climber_${uid.replace(/-/g, '').slice(0, 8)}` })
          .select(PROFILE_COLUMNS)
          .single<ProfileRow>(),
      );
    }

    const postsQuery = () =>
      supabase
        .from('posts')
        .select(POST_SELECT)
        .order('created_at', { ascending: false })
        .order('created_at', { referencedTable: 'comments', ascending: true });

    const [feedRows, myRows, monthRows] = await Promise.all([
      postsQuery().limit(FEED_SIZE).then((r) => check(r) as unknown as PostRow[]),
      postsQuery().eq('user_id', uid).limit(1000).then((r) => check(r) as unknown as PostRow[]),
      // Leaderboard scores this month's climbs on the device for now. Move this to a
      // Supabase Edge Function + Redis (see services/leaderboard.ts) once there are many users.
      postsQuery().gte('created_at', startOfMonthUtc()).limit(5000).then((r) => check(r) as unknown as PostRow[]),
    ]);

    if (token !== loadToken.current) return false;

    const byId = new Map<string, Post>();
    for (const r of [...monthRows, ...myRows, ...feedRows]) byId.set(r.id, toPost(r));
    const meUser = toUser(profile);

    setMe(meUser);
    setUsers({ ...usersIn([...monthRows, ...myRows, ...feedRows]), [meUser.id]: meUser });
    setPosts([...byId.values()].sort(newestFirst));
    setFeedIds(feedRows.map((r) => r.id));
    return true;
  }, []);

  const loadInto = useCallback(
    (uid: string) =>
      loadAll(uid).then(
        (applied) => {
          if (applied) setLoaded({ uid, ok: true, error: '' });
        },
        (e: Error) => setLoaded({ uid, ok: false, error: e.message }),
      ),
    [loadAll],
  );

  // Load when someone signs in. Signing out needs no cleanup: status and data are
  // derived from userId, and the next sign-in replaces everything before showing it.
  useEffect(() => {
    if (!authReady) return;
    if (!userId) {
      loadToken.current++;
      return;
    }
    loadInto(userId);
  }, [authReady, userId, loadInto]);

  const refresh = useCallback(async () => {
    if (!userId) return;
    if (status === 'error') {
      setLoaded(null); // back to the splash screen while retrying
      await loadInto(userId);
      return;
    }
    setRefreshing(true);
    try {
      await loadAll(userId);
    } catch (e) {
      Alert.alert("Couldn't refresh", (e as Error).message);
    } finally {
      setRefreshing(false);
    }
  }, [userId, status, loadAll, loadInto]);

  const updatePost = (postId: string, update: (p: Post) => Post) =>
    setPosts((prev) => prev.map((p) => (p.id === postId ? update(p) : p)));

  const currentUser = (isCurrent && me) || SIGNED_OUT_USER;
  const visiblePosts = isCurrent ? posts : [];
  const postsById = new Map(visiblePosts.map((p) => [p.id, p]));

  const store: AppStore = {
    status,
    loadError: isCurrent ? loaded.error : '',
    currentUser,
    users: isCurrent ? users : {},
    posts: visiblePosts,
    feed: (isCurrent ? feedIds : []).map((id) => postsById.get(id)).filter((p): p is Post => !!p),
    refreshing,
    refresh,
    getUser: (id) => users[id],

    createPost: async (post) => {
      if (!userId) throw new Error('You are signed out.');
      const imageUrl = post.imageUri ? await uploadPhoto('post-images', userId, post.imageUri) : null;
      const row = check(
        await supabase
          .from('posts')
          .insert({
            image_url: imageUrl,
            title: post.title,
            grade: post.grade,
            location: post.location,
            notes: post.notes,
          })
          .select(POST_SELECT)
          .single(),
      ) as unknown as PostRow;
      const created = toPost(row);
      setPosts((prev) => [created, ...prev]);
      setFeedIds((prev) => [created.id, ...prev]);
    },

    toggleLike: (postId) => {
      const post = postsById.get(postId);
      if (!post || !userId) return;
      const wasLiked = post.likedBy.includes(userId);
      const setLiked = (liked: boolean) =>
        updatePost(postId, (p) => ({
          ...p,
          likedBy: liked
            ? [...p.likedBy.filter((id) => id !== userId), userId]
            : p.likedBy.filter((id) => id !== userId),
        }));

      setLiked(!wasLiked); // show it right away, undo if the database says no
      const request = wasLiked
        ? supabase.from('likes').delete().match({ post_id: postId, user_id: userId })
        : supabase.from('likes').insert({ post_id: postId });
      request.then(({ error }) => {
        if (!error || error.code === '23505') return; // 23505: already liked elsewhere
        setLiked(wasLiked);
        Alert.alert("Couldn't save your like", friendlyError(error));
      });
    },

    addComment: (postId, text) => {
      if (!userId) return;
      const tempId = `pending_${Date.now()}`;
      updatePost(postId, (p) => ({
        ...p,
        comments: [...p.comments, { id: tempId, userId, text, createdAt: Date.now() }],
      }));

      supabase
        .from('comments')
        .insert({ post_id: postId, text })
        .select('id, created_at')
        .single<{ id: string; created_at: string }>()
        .then(({ data, error }) => {
          updatePost(postId, (p) => ({
            ...p,
            comments: error
              ? p.comments.filter((c) => c.id !== tempId)
              : p.comments.map((c) =>
                  c.id === tempId ? { ...c, id: data!.id, createdAt: Date.parse(data!.created_at) } : c,
                ),
          }));
          if (error) Alert.alert("Couldn't post your comment", friendlyError(error));
        });
    },

    updateProfile: async (changes) => {
      if (!userId) throw new Error('You are signed out.');
      const row = check(
        await supabase
          .from('profiles')
          .update({
            ...(changes.username !== undefined && { username: changes.username }),
            ...(changes.bio !== undefined && { bio: changes.bio }),
            ...(changes.climbingSince !== undefined && { climbing_since: changes.climbingSince }),
          })
          .eq('id', userId)
          .select(PROFILE_COLUMNS)
          .single<ProfileRow>(),
      );
      const updated = toUser(row);
      setMe(updated);
      setUsers((prev) => ({ ...prev, [updated.id]: updated }));
    },

    updateAvatar: async (localUri) => {
      if (!userId) throw new Error('You are signed out.');
      const url = await uploadPhoto('avatars', userId, localUri);
      const row = check(
        await supabase
          .from('profiles')
          .update({ avatar_url: url })
          .eq('id', userId)
          .select(PROFILE_COLUMNS)
          .single<ProfileRow>(),
      );
      const updated = toUser(row);
      setMe(updated);
      setUsers((prev) => ({ ...prev, [updated.id]: updated }));
    },

    signOut: async () => {
      const { error } = await supabase.auth.signOut();
      if (error) Alert.alert("Couldn't sign out", friendlyError(error));
    },
  };

  return <AppStoreContext.Provider value={store}>{children}</AppStoreContext.Provider>;
}

export function useAppStore() {
  const store = useContext(AppStoreContext);
  if (!store) throw new Error('useAppStore must be used inside AppStoreProvider');
  return store;
}

export function timeAgo(timestamp: number) {
  const seconds = Math.floor((Date.now() - timestamp) / 1000);
  if (seconds < 60) return 'just now';
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes}m`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `${days}d`;
  return new Date(timestamp).toLocaleDateString();
}
