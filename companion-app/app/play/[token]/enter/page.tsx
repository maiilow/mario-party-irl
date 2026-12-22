import { notFound } from 'next/navigation';
import { getSession } from '@/lib/db';
import EnterSpaceView from './EnterSpaceView';

export default async function EnterSpacePage({
  params,
}: {
  params: Promise<{ token: string }>;
}) {
  const { token } = await params;
  const playerId = await getSession(token);
  if (!playerId) notFound();
  return <EnterSpaceView token={token} playerId={playerId} />;
}
