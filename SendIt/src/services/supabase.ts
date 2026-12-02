// Supabase client shared by the whole app. The URL and publishable (anon) key come
// from SendIt/.env.local; see the Database section of the README. The publishable key
// is safe to ship in the app: Row Level Security (supabase/schema.sql) protects the data.
import AsyncStorage from '@react-native-async-storage/async-storage';
import { createClient, processLock } from '@supabase/supabase-js';
import { AppState, Platform } from 'react-native';

const url = process.env.EXPO_PUBLIC_SUPABASE_URL;
const key = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY;

if (!url || !key) {
  throw new Error(
    'Supabase is not configured. Add EXPO_PUBLIC_SUPABASE_URL and EXPO_PUBLIC_SUPABASE_ANON_KEY ' +
      'to SendIt/.env.local, then restart `npm start`.',
  );
}

export const supabase = createClient(url, key, {
  auth: {
    // Native: keep the login in AsyncStorage. Web: Supabase's default (localStorage in
    // the browser, memory during server rendering, where there is no window).
    ...(Platform.OS !== 'web' ? { storage: AsyncStorage } : {}),
    autoRefreshToken: true,
    persistSession: true,
    detectSessionInUrl: false,
    lock: processLock,
  },
});

// Only refresh the login token while the app is in the foreground.
if (Platform.OS !== 'web') {
  AppState.addEventListener('change', (state) => {
    if (state === 'active') supabase.auth.startAutoRefresh();
    else supabase.auth.stopAutoRefresh();
  });
}

/** Uploads a local photo (from the image picker) to a bucket and returns its public URL. */
export async function uploadPhoto(
  bucket: 'post-images' | 'avatars',
  userId: string,
  localUri: string,
): Promise<string> {
  const ext = (localUri.match(/\.(jpe?g|png|webp|heic)(?:\?|$)/i)?.[1] ?? 'jpg').toLowerCase();
  const contentType = `image/${ext === 'jpg' ? 'jpeg' : ext}`;
  // The first folder must be the user's id: the storage policies only allow that.
  const path = `${userId}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${ext}`;

  const body = await fetch(localUri).then((res) => res.arrayBuffer());
  const { error } = await supabase.storage.from(bucket).upload(path, body, { contentType });
  if (error) throw new Error(`Photo upload failed: ${error.message}`);

  return supabase.storage.from(bucket).getPublicUrl(path).data.publicUrl;
}
