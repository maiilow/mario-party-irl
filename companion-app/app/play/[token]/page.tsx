import { notFound } from 'next/navigation';
import { getSession } from '@/lib/db';
import PlayerView from './PlayerView';

export default async function PlayerPage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;
  const playerId = await getSession(token);
  if (!playerId) notFound();

  return <PlayerView token={token} playerId={playerId} />;
}
