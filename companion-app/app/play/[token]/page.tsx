import { redirect } from 'next/navigation';
import { getSession, loadStore } from '@/lib/db';
import PlayerView from './PlayerView';

// Looks the player up in the database on every visit, so the page can't be prerendered.
export const instant = false;

export default async function PlayerPage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;
  const store = await loadStore();
  const playerId = await getSession(token, store.current.gameId);
  if (!playerId) redirect('/');

  return <PlayerView token={token} playerId={playerId} />;
}
