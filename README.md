# SendIt

A social app for climbers. Log the climbs you send, share them with the community, get a personalized training plan, and see how you stack up against other climbers.

## Features

### Community feed (Home)
- Scrollable feed of climbs posted by the community
- Each post shows the climber, location, title and grade, a photo, and notes
- Like posts and join the conversation in the comments
- Quick "Log a climb..." bar at the top of the feed

### Log a climb
- Upload a photo of the climb
- Title
- Grade, picked from either scale:
  - **Boulder:** V0 – V17
  - **Route:** 5.6 – 5.15d
- Location (crag, gym, or area)
- Notes for beta, conditions, or how it felt

### Profile
- Profile picture
- Username, with a "Climbing since YYYY" line underneath
- Bio section to write about yourself
- Stats for number of climbs logged and years climbing
- Grid of every climb you've posted; tap one to open it with its full photo and comments

### Train
- A climbing coach chatbot built into the app
- Tell it your current grade, goals, schedule, and any injuries, and it generates a personalized training plan
- Ask follow-up questions about technique, finger strength, recovery, and projecting
- Adjust the plan as you progress

### Finder
- Enter a zip code to find climbing gyms within 25 miles
- Gyms are pinned on an interactive map and listed nearest first
- Each gym shows its address, distance, and rating, with buttons for directions, the gym's website, and calling
- Tap a gym in the list to fly to it on the map, or tap a pin to highlight it in the list

### Rank
- Monthly leaderboard of the top 25 climbers in your tier, reset at the start of every month
- Points: **5 per climb posted + 10 per grade** (V0 = 5, V1 = 15, V4 = 45). Routes count as their V-scale equivalent (5.12d = V5)
- Seven stone tiers, climbed by earning points during the month:

| Tier | Monthly points |
|---|---|
| Emerald | 4000+ |
| Diamond | 2500+ |
| Ruby | 1500+ |
| Quartz | 800+ |
| Granite | 400+ |
| Silver | 150+ |
| Bedrock | 0+ |

- Your card shows your tier, points, position, and progress to the next tier

## Tech stack

| | |
|---|---|
| **Language** | TypeScript |
| **Framework** | [React Native](https://reactnative.dev) 0.86 with [React](https://react.dev) 19 |
| **Platform / tooling** | [Expo](https://expo.dev) SDK 57 |
| **Navigation** | [Expo Router](https://docs.expo.dev/router/introduction/) (file-based routing, typed routes) |
| **Backend** | [Supabase](https://supabase.com): Postgres database, authentication, and photo storage |
| **Leaderboard** | [Redis](https://redis.io) sorted sets, one per month, for fast ranking queries |
| **Maps** | `react-native-maps` (Apple Maps on iOS, Google Maps on Android) |
| **Training coach** | [OpenAI API](https://platform.openai.com) (`openai` SDK, Responses API) via an Expo Router API route |
| **Gym search** | [Google Places API](https://developers.google.com/maps/documentation/places/web-service/text-search), with [OpenStreetMap](https://www.openstreetmap.org) as a fallback, and [Zippopotam.us](https://zippopotam.us) for zip code lookup |
| **Images** | `expo-image` for display, `expo-image-picker` for uploads |
| **Icons** | `@expo/vector-icons` (Ionicons) |
| **State** | React Context (`src/store/AppStore.tsx`) |

Runs on iOS, Android, and web.

## Getting started

### Prerequisites
- [Node.js](https://nodejs.org) 20 or newer
- The [Expo Go](https://expo.dev/go) app on your phone, or an iOS Simulator / Android Emulator

### Install and run

```bash
cd SendIt
npm install
npm start
```

Then scan the QR code with Expo Go (Android) or the Camera app (iOS), or press `i` for the iOS Simulator, `a` for the Android Emulator, or `w` for web.

Other scripts:

| Command | What it does |
|---|---|
| `npm start` | Start the Expo dev server |
| `npm run ios` | Start and open the iOS Simulator |
| `npm run android` | Start and open the Android Emulator |
| `npm run web` | Start and open in the browser |
| `npm run lint` | Run the linter |

### Google Places API key

The Finder tab uses Google Places to find climbing gyms. Without a key it falls back to OpenStreetMap, which is free but has fewer gyms and is sometimes slow.

1. In the [Google Cloud Console](https://console.cloud.google.com), create a project and enable **Places API (New)**
2. Create an API key and restrict it to the Places API
3. Create `SendIt/.env.local` (already git-ignored) with:

   ```
   EXPO_PUBLIC_GOOGLE_PLACES_API_KEY=your-key-here
   ```

4. Restart `npm start`

### Training coach (OpenAI API key)

The Train tab's coach chatbot is powered by the [OpenAI API](https://platform.openai.com) (`gpt-5.5` by default). The key is only read by the server route `src/app/api/coach+api.ts`, so it is never bundled into the app.

1. Create an API key in the [OpenAI dashboard](https://platform.openai.com/api-keys), or reuse one you already have
2. Add it to `SendIt/.env.local` (no `EXPO_PUBLIC_` prefix, so it stays server-side):

   ```
   OPENAI_API_KEY=your-key-here
   # Optional: use a different model
   # OPENAI_MODEL=gpt-5.5
   ```

3. Restart `npm start`

In development the app reaches the coach route through the Expo dev server. For production builds, deploy the server (for example with [EAS Hosting](https://docs.expo.dev/eas/hosting/introduction/)) and set its URL as the expo-router `origin` in `app.json` so native apps know where to send requests:

```json
"plugins": [["expo-router", { "origin": "https://your-deployment.expo.app" }]]
```

## Project structure

```
SendIt/
├── app.json                  Expo app config
├── assets/                   App icons and splash images
└── src/
    ├── app/                  Screens (each file is a route)
    │   ├── _layout.tsx       Root stack and app-wide providers
    │   ├── (tabs)/           Tab screens (top nav bar)
    │   │   ├── _layout.tsx   Tab bar setup
    │   │   ├── index.tsx     Home / community feed
    │   │   ├── profile.tsx   Profile
    │   │   ├── train.tsx     Training chatbot
    │   │   ├── finder.tsx    Climbing gym finder (map + zip search)
    │   │   └── ranked.tsx    Monthly leaderboard
    │   ├── api/coach+api.ts  Server route: training coach chat (calls OpenAI)
    │   ├── create-climb.tsx  Log a climb (opens as a modal)
    │   ├── sign-in.tsx       Sign in / create account
    │   └── post/[id].tsx     Single climb with all comments
    ├── components/           Reusable UI (PostCard, Avatar, TopNavBar, GymMap, ...)
    ├── constants/theme.ts    Colors, spacing, font sizes, grade lists
    ├── constants/ranks.ts    Point rules and rank tiers
    ├── services/coach.ts     Training coach client (talks to /api/coach)
    ├── services/gyms.ts      Zip code lookup and climbing gym search
    ├── services/leaderboard.ts  Monthly scores and leaderboard
    ├── services/supabase.ts  Supabase client and photo uploads
    ├── store/Auth.tsx        Login session
    ├── store/AppStore.tsx    App data and actions (loads and saves to Supabase)
    └── utils/pickImage.ts    Photo library picker helper
```

## Theme

The app uses a forest green background with beige and stone grey accents. All colors are defined in one place, [`src/constants/theme.ts`](SendIt/src/constants/theme.ts). Screens use role names (`background`, `surface`, `text`, `primary`, …) rather than raw colors, so the look can be changed from that one file.

## Database

SendIt uses Supabase for its backend:
- **Auth:** sign up and log in with Supabase Auth
- **Storage:** buckets for climb photos and profile pictures
- **Tables:**

| Table | Columns |
|---|---|
| `profiles` | `id` (matches the auth user), `username`, `bio`, `climbing_since`, `avatar_url` |
| `posts` | `id`, `user_id`, `image_url`, `title`, `grade`, `location`, `notes`, `created_at` |
| `likes` | `post_id`, `user_id` (one like per user per post) |
| `comments` | `id`, `post_id`, `user_id`, `text`, `created_at` |

Row Level Security ensures users can only edit their own profile, posts, likes, and comments.

### Setting up Supabase

1. Create a project at [supabase.com](https://supabase.com/dashboard)
2. In **SQL Editor**, paste and run [`SendIt/supabase/schema.sql`](SendIt/supabase/schema.sql). It creates the tables, security rules, the sign-up trigger that makes each user's profile, and the `post-images` and `avatars` photo buckets. It is safe to run again after changes.
3. Click **Connect** at the top of the project page and copy the Project URL and publishable key into `SendIt/.env.local`:

   ```
   EXPO_PUBLIC_SUPABASE_URL=https://<project-id>.supabase.co
   EXPO_PUBLIC_SUPABASE_ANON_KEY=sb_publishable_...
   ```

   Use the bare project URL, without `/rest/v1`. Never put the secret (`service_role`) key in the app.
4. Restart `npm start`

For quicker testing, turn off **Authentication → Sign In / Providers → Email → Confirm email**; turn it back on before launch.

The app code that talks to Supabase is in `src/services/supabase.ts` (client and photo uploads), `src/store/Auth.tsx` (login session), and `src/store/AppStore.tsx` (loading and saving data).
