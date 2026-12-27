// GET /api/party-key: the party password, for the QR code on the TV lobby.
// Only for a device that is already signed in (checked in proxy.ts).
// Without a party password set, guests sign in with the host PIN, which is not handed out.
import { NextResponse, connection } from 'next/server';
import { partyPassword } from '@/lib/auth';

export async function GET() {
  await connection(); // read the env var on each request, not once at build time
  return NextResponse.json({ key: partyPassword() ?? null }, { headers: { 'Cache-Control': 'no-store' } });
}
