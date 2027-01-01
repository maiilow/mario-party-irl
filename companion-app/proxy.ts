// Runs before every matched request: guest pages need the party password (or the
// host PIN), host pages the host PIN. See lib/auth.ts.
// A link with ?key=<password> (the QR code on the TV) signs the device in and
// drops the key from the address.
import { NextRequest, NextResponse } from 'next/server';
import { roleFor, signIn, signedInAs, type Role } from './lib/auth';

const GUEST_PAGES = ['/', '/rejoin', '/submit', '/display'];
const HOST_PAGES = ['/host', '/materials', '/quizround'];
const GUEST_APIS = ['/api/join', '/api/rejoin', '/api/submit', '/api/party-key', '/api/quiz/photo/', '/api/quizround/'];

function needed(path: string): { role: Role; api: boolean } | null {
  if (HOST_PAGES.includes(path)) return { role: 'host', api: false };
  if (GUEST_PAGES.includes(path)) return { role: 'guest', api: false };
  if (GUEST_APIS.some(p => p.endsWith('/') ? path.startsWith(p) : path === p)) return { role: 'guest', api: true };
  return null;
}

export async function proxy(req: NextRequest) {
  const path = req.nextUrl.pathname;
  const need = needed(path);
  if (!need) return NextResponse.next();

  const key = req.nextUrl.searchParams.get('key');
  if (key !== null && !need.api) {
    const clean = req.nextUrl.clone();
    clean.searchParams.delete('key');
    const role = roleFor(key);
    const res = NextResponse.redirect(clean);
    if (role) await signIn(res, req, role);
    return res;
  }

  const role = await signedInAs(req);
  if (role === 'host' || (role === 'guest' && need.role === 'guest')) return NextResponse.next();

  if (need.api) return NextResponse.json({ error: 'Type the party password first' }, { status: 401 });
  const login = req.nextUrl.clone();
  login.pathname = '/login';
  login.search = '';
  login.searchParams.set('next', path + req.nextUrl.search);
  if (need.role === 'host') login.searchParams.set('host', '1');
  return NextResponse.redirect(login);
}

export const config = {
  matcher: ['/', '/rejoin', '/submit', '/display', '/host', '/materials', '/quizround', '/api/join', '/api/rejoin', '/api/submit', '/api/party-key', '/api/quiz/photo/:path*', '/api/quizround/:path*'],
};
