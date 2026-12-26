import { redirect } from 'next/navigation';
import { getSession, loadStore } from '@/lib/db';
import EnterSpaceView from './EnterSpaceView';

export default async function EnterSpacePage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;
  const store = await loadStore();
  const playerId = await getSession(token, store.current.gameId);
  if (!playerId) redirect('/');
  return <EnterSpaceView token={token} playerId={playerId} />;
}
