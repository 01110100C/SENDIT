// Client side of the training coach chatbot. Talks to the server route in
// src/app/api/coach+api.ts, which holds the OpenAI API key.

import type { Post, User } from '@/store/AppStore';

export type CoachMessage = {
  id: string;
  role: 'user' | 'assistant';
  text: string;
};

export type ClimbSummary = {
  title: string;
  grade: string;
  location: string;
  notes: string;
  date: string; // YYYY-MM-DD
};

export type CoachRequest = {
  messages: Pick<CoachMessage, 'role' | 'text'>[];
  climber: {
    username: string;
    bio: string;
    climbingSince: number;
    recentClimbs: ClimbSummary[];
  };
};

export type CoachResponse = { reply: string; error?: undefined } | { error: string; reply?: undefined };

const REQUEST_TIMEOUT_MS = 120000; // full training plans can take a while to write

export class CoachError extends Error {}

export function buildClimberSnapshot(user: User, posts: Post[]): CoachRequest['climber'] {
  return {
    username: user.username,
    bio: user.bio,
    climbingSince: user.climbingSince,
    recentClimbs: posts
      .filter((p) => p.userId === user.id)
      .sort((a, b) => b.createdAt - a.createdAt)
      .slice(0, 30)
      .map((p) => ({
        title: p.title,
        grade: p.grade,
        location: p.location,
        notes: p.notes,
        date: new Date(p.createdAt).toISOString().slice(0, 10),
      })),
  };
}

export async function askCoach(request: CoachRequest): Promise<string> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REQUEST_TIMEOUT_MS);

  let res: Response;
  try {
    // Relative URL: Expo serves API routes from the same origin as the app in development.
    // For production builds, set the expo-router `origin` in app.json (see README).
    res = await fetch('/api/coach', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(request),
      signal: controller.signal,
    });
  } catch {
    throw new CoachError("Couldn't reach the coach. Check your connection and try again.");
  } finally {
    clearTimeout(timer);
  }

  const data = (await res.json().catch(() => null)) as CoachResponse | null;
  if (data?.reply) return data.reply;
  throw new CoachError(data?.error ?? 'Something went wrong. Try again.');
}
