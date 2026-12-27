import { describe, it, expect, beforeEach } from 'vitest';
import { NextRequest, NextResponse } from 'next/server';
import { GUEST_COOKIE, HOST_COOKIE, roleFor, signIn, signedInAs } from '../auth';

beforeEach(() => {
  process.env.HOST_PIN = '4242';
  process.env.PARTY_PASSWORD = 'midnight';
  process.env.SUPABASE_SERVICE_KEY = 'service';
});

/** Signs in as a role and returns a request carrying the cookies that came back. */
async function requestSignedInAs(role: 'guest' | 'host', url = 'https://x.test/') {
  const res = NextResponse.json({});
  await signIn(res, new NextRequest(url), role);
  const cookie = res.cookies.getAll().map(c => `${c.name}=${c.value}`).join('; ');
  return { req: new NextRequest(url, { headers: { cookie } }), res };
}

describe('passwords', () => {
  it('the host PIN gives host, the party password guest, anything else nothing', () => {
    expect(roleFor('4242')).toBe('host');
    expect(roleFor(' midnight ')).toBe('guest');
    expect(roleFor('Midnight')).toBe('guest'); // capitals don't matter for the party password
    expect(roleFor('wrong')).toBeNull();
    expect(roleFor('')).toBeNull();
  });

  it('without a party password only the host PIN works', () => {
    delete process.env.PARTY_PASSWORD;
    expect(roleFor('midnight')).toBeNull();
    expect(roleFor('4242')).toBe('host');
  });

  it('a signed-in device is recognised by its cookie; the host gets both cookies', async () => {
    const guest = await requestSignedInAs('guest');
    expect(guest.res.cookies.get(HOST_COOKIE)).toBeUndefined();
    expect(await signedInAs(guest.req)).toBe('guest');
    const host = await requestSignedInAs('host');
    expect(host.res.cookies.get(GUEST_COOKIE)).toBeDefined();
    expect(await signedInAs(host.req)).toBe('host');
  });

  it('the cookie holds no password and stops working when the password changes', async () => {
    const { req, res } = await requestSignedInAs('guest');
    expect(res.cookies.get(GUEST_COOKIE)?.value).not.toContain('midnight');
    process.env.PARTY_PASSWORD = 'new';
    expect(await signedInAs(req)).toBeNull();
  });

  it('a made-up cookie is refused', async () => {
    const req = new NextRequest('https://x.test/', { headers: { cookie: `${HOST_COOKIE}=abc; ${GUEST_COOKIE}=def` } });
    expect(await signedInAs(req)).toBeNull();
  });

  it('cookies are secure on https only (phones test over http on the LAN)', async () => {
    expect((await requestSignedInAs('guest', 'https://x.test/')).res.cookies.get(GUEST_COOKIE)?.secure).toBe(true);
    expect((await requestSignedInAs('guest', 'http://192.168.0.2:3000/')).res.cookies.get(GUEST_COOKIE)?.secure).toBe(false);
  });
});
