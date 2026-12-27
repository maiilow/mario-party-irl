// Passwords (decided 27 Dec): one party password for guests (PARTY_PASSWORD) and
// the host PIN (HOST_PIN), both server env vars. A device that types one gets a
// cookie for CONFIG.signInDays. The host PIN also opens every guest page.
// Player pages (/play/<token>) need no password: their link is the secret.
//
// A cookie holds a hash of the password (salted with the service key), never the
// password itself, so it can't be read back from a stolen cookie. Changing either
// env var signs every device out.
import type { NextRequest, NextResponse } from 'next/server';
import { CONFIG } from './game.config';

export const GUEST_COOKIE = 'rtm-guest';
export const HOST_COOKIE = 'rtm-host';
export type Role = 'guest' | 'host';

/** The party password; without one set, guests need the host PIN. */
export function partyPassword(): string | undefined {
  return process.env.PARTY_PASSWORD || undefined;
}

async function sha256(text: string): Promise<string> {
  const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return Array.from(new Uint8Array(bytes), b => b.toString(16).padStart(2, '0')).join('');
}

/** The cookie value for a role, or null if its password isn't set. */
async function cookieValue(role: Role): Promise<string | null> {
  const secret = role === 'host' ? process.env.HOST_PIN : partyPassword();
  if (!secret) return null;
  return sha256(`${role}:${secret}:${process.env.SUPABASE_SERVICE_KEY ?? ''}`);
}

/** Which role this request is signed in as (host beats guest), or null. */
export async function signedInAs(req: NextRequest): Promise<Role | null> {
  const host = req.cookies.get(HOST_COOKIE)?.value;
  if (host && host === await cookieValue('host')) return 'host';
  const guest = req.cookies.get(GUEST_COOKIE)?.value;
  if (guest && guest === await cookieValue('guest')) return 'guest';
  return null;
}

/** The role a typed password gives: the host PIN gives host, the party password guest. */
export function roleFor(password: string): Role | null {
  const typed = password.trim();
  if (!typed) return null;
  if (process.env.HOST_PIN && typed === process.env.HOST_PIN) return 'host';
  // Capitals don't matter for the party password (phones capitalise the first letter).
  const party = partyPassword();
  if (party && typed.toLowerCase() === party.trim().toLowerCase()) return 'guest';
  return null;
}

/** Signs the response's device in as this role (host also gets the guest cookie). */
export async function signIn(res: NextResponse, req: NextRequest, role: Role): Promise<void> {
  const options = {
    httpOnly: true,
    sameSite: 'lax' as const,
    // Phones test over http://<LAN IP>, where a secure cookie would be dropped.
    secure: req.nextUrl.protocol === 'https:',
    path: '/',
    maxAge: CONFIG.signInDays * 24 * 60 * 60,
  };
  const roles: Role[] = role === 'host' ? ['host', 'guest'] : ['guest'];
  for (const r of roles) {
    const value = await cookieValue(r);
    if (value) res.cookies.set(r === 'host' ? HOST_COOKIE : GUEST_COOKIE, value, options);
  }
}
