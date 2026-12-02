-- SendIt database schema for Supabase.
-- Paste this whole file into Supabase > SQL Editor > New query, and click Run.
-- Safe to run again: it skips or replaces what already exists.
--
-- How it maps to the app types in src/store/AppStore.tsx:
--   User.climbingSince  -> profiles.climbing_since
--   User.avatarUri      -> profiles.avatar_url
--   Post.imageUri       -> posts.image_url
--   Post.createdAt (ms) -> posts.created_at (timestamptz)
--   Post.likedBy        -> rows in likes
--   Post.comments       -> rows in comments


-- ---------------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------------

-- One profile per signed-up user. Created automatically by the trigger below.
create table if not exists public.profiles (
  id             uuid primary key references auth.users (id) on delete cascade,
  username       text not null unique
                   check (username ~ '^[a-z0-9_]{3,24}$'),
  bio            text not null default '' check (char_length(bio) <= 300),
  climbing_since int  check (climbing_since between 1950 and 2100),
  avatar_url     text,
  created_at     timestamptz not null default now()
);

create table if not exists public.posts (
  id         uuid primary key default gen_random_uuid(),
  user_id    uuid not null default auth.uid()
               references public.profiles (id) on delete cascade,
  image_url  text,
  title      text not null check (char_length(title) between 1 and 120),
  grade      text not null,                 -- 'V5', '5.12c', ...
  location   text not null default '',
  notes      text not null default '' check (char_length(notes) <= 2000),
  created_at timestamptz not null default now()
);

-- One like per user per post (the primary key enforces it).
create table if not exists public.likes (
  post_id    uuid not null references public.posts (id) on delete cascade,
  user_id    uuid not null default auth.uid()
               references public.profiles (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (post_id, user_id)
);

create table if not exists public.comments (
  id         uuid primary key default gen_random_uuid(),
  post_id    uuid not null references public.posts (id) on delete cascade,
  user_id    uuid not null default auth.uid()
               references public.profiles (id) on delete cascade,
  text       text not null check (char_length(text) between 1 and 1000),
  created_at timestamptz not null default now()
);

-- Indexes for the feed, profile pages, and the monthly leaderboard.
create index if not exists posts_created_at_idx      on public.posts (created_at desc);
create index if not exists posts_user_created_at_idx on public.posts (user_id, created_at desc);
create index if not exists likes_user_idx            on public.likes (user_id);
create index if not exists comments_post_idx         on public.comments (post_id, created_at);


-- ---------------------------------------------------------------------------
-- Create a profile automatically when someone signs up
-- ---------------------------------------------------------------------------
-- The app passes the username at sign-up:
--   supabase.auth.signUp({ email, password, options: { data: { username } } })
-- Without one, the user gets a placeholder like climber_1a2b3c4d to change later.

create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.profiles (id, username, climbing_since)
  values (
    new.id,
    coalesce(
      nullif(lower(new.raw_user_meta_data ->> 'username'), ''),
      'climber_' || substr(replace(new.id::text, '-', ''), 1, 8)
    ),
    extract(year from now())::int
  );
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();


-- ---------------------------------------------------------------------------
-- Row Level Security: everyone can read, users can only change their own rows
-- ---------------------------------------------------------------------------

alter table public.profiles enable row level security;
alter table public.posts    enable row level security;
alter table public.likes    enable row level security;
alter table public.comments enable row level security;

grant select on public.profiles, public.posts, public.likes, public.comments to anon, authenticated;
grant insert, update on public.profiles to authenticated;
grant insert, update, delete on public.posts, public.comments to authenticated;
grant insert, delete on public.likes to authenticated;

-- profiles (normally inserted by the trigger; the app only inserts one if it is missing)
drop policy if exists "Profiles are public"        on public.profiles;
drop policy if exists "Users create their own profile" on public.profiles;
drop policy if exists "Users edit their own profile" on public.profiles;
create policy "Profiles are public" on public.profiles
  for select using (true);
create policy "Users create their own profile" on public.profiles
  for insert to authenticated with check ((select auth.uid()) = id);
create policy "Users edit their own profile" on public.profiles
  for update to authenticated
  using ((select auth.uid()) = id) with check ((select auth.uid()) = id);

-- posts
drop policy if exists "Posts are public"         on public.posts;
drop policy if exists "Users create their posts" on public.posts;
drop policy if exists "Users edit their posts"   on public.posts;
drop policy if exists "Users delete their posts" on public.posts;
create policy "Posts are public" on public.posts
  for select using (true);
create policy "Users create their posts" on public.posts
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "Users edit their posts" on public.posts
  for update to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "Users delete their posts" on public.posts
  for delete to authenticated using ((select auth.uid()) = user_id);

-- likes
drop policy if exists "Likes are public"   on public.likes;
drop policy if exists "Users like posts"   on public.likes;
drop policy if exists "Users unlike posts" on public.likes;
create policy "Likes are public" on public.likes
  for select using (true);
create policy "Users like posts" on public.likes
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "Users unlike posts" on public.likes
  for delete to authenticated using ((select auth.uid()) = user_id);

-- comments
drop policy if exists "Comments are public"         on public.comments;
drop policy if exists "Users write comments"        on public.comments;
drop policy if exists "Users edit their comments"   on public.comments;
drop policy if exists "Users delete their comments" on public.comments;
create policy "Comments are public" on public.comments
  for select using (true);
create policy "Users write comments" on public.comments
  for insert to authenticated with check ((select auth.uid()) = user_id);
create policy "Users edit their comments" on public.comments
  for update to authenticated
  using ((select auth.uid()) = user_id) with check ((select auth.uid()) = user_id);
create policy "Users delete their comments" on public.comments
  for delete to authenticated using ((select auth.uid()) = user_id);


-- ---------------------------------------------------------------------------
-- Photo storage
-- ---------------------------------------------------------------------------
-- Two public buckets. Files go in a folder named after the uploader's user id,
-- e.g. post-images/<user id>/<random>.jpg, and only that user can change them.

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values
  ('post-images', 'post-images', true, 10485760, array['image/jpeg', 'image/png', 'image/webp', 'image/heic']),
  ('avatars',     'avatars',     true,  5242880, array['image/jpeg', 'image/png', 'image/webp', 'image/heic'])
on conflict (id) do nothing;

drop policy if exists "Anyone can view photos" on storage.objects;
drop policy if exists "Users upload their own photos" on storage.objects;
drop policy if exists "Users replace their own photos" on storage.objects;
drop policy if exists "Users delete their own photos" on storage.objects;
-- Needed for overwriting a file (upsert), e.g. replacing a profile picture.
create policy "Anyone can view photos" on storage.objects
  for select using (bucket_id in ('post-images', 'avatars'));
create policy "Users upload their own photos" on storage.objects
  for insert to authenticated
  with check (
    bucket_id in ('post-images', 'avatars')
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );
create policy "Users replace their own photos" on storage.objects
  for update to authenticated
  using (
    bucket_id in ('post-images', 'avatars')
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );
create policy "Users delete their own photos" on storage.objects
  for delete to authenticated
  using (
    bucket_id in ('post-images', 'avatars')
    and (storage.foldername(name))[1] = (select auth.uid())::text
  );
