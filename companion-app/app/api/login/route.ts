// POST /api/login { password, host?: boolean }
// The party password signs a device in as a guest, the host PIN as the host.
// With host: true only the host PIN is accepted (for /host and /materials).
import { NextRequest, NextResponse } from 'next/server';
import { roleFor, signIn } from '@/lib/auth';

export async function POST(req: NextRequest) {
  let body: { password?: string; host?: boolean };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 });
  }
  const role = roleFor(String(body.password ?? ''));
  if (!role || (body.host && role !== 'host')) {
    return NextResponse.json({ error: body.host ? 'Wrong PIN' : 'Wrong password' }, { status: 403 });
  }
  const res = NextResponse.json({ ok: true, role });
  await signIn(res, req, role);
  return res;
}
