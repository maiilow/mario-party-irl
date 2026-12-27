import { redirect } from 'next/navigation';
import { getSession, loadGameId } from '@/lib/db';
import PlayerView from './PlayerView';

// Looks the player up in the database on every visit, so the page can't be prerendered.
export const instant = false;

export default async function PlayerPage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;
  // Only the game id, not the whole saved game with its undo history
  const playerId = await getSession(token, await loadGameId());
  if (!playerId) redirect('/');

  return <PlayerView token={token} playerId={playerId} />;
}
