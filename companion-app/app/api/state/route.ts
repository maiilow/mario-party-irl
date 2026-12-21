// GET /api/state
// Returns the current game state. Used on initial page load.
// Clients then switch to Supabase Realtime for live updates.
import { NextResponse } from 'next/server';
import { loadStore } from '@/lib/db';

export async function GET() {
  const store = await loadStore();
  return NextResponse.json(store.current);
}
