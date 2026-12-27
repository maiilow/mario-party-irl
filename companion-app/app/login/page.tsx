'use client';
// /login?next=<page>[&host=1]: type the party password (guests) or the host PIN,
// then go on to the page you wanted. proxy.ts sends you here.
import { Suspense, useState } from 'react';
import { useSearchParams } from 'next/navigation';

function LoginForm() {
  const params = useSearchParams();
  const host = params.get('host') === '1';
  const wanted = params.get('next') ?? '/';
  // Only pages on this site.
  const next = wanted.startsWith('/') && !wanted.startsWith('//') ? wanted : '/';
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    if (!password.trim() || busy) return;
    setBusy(true);
    setError('');
    try {
      const res = await fetch('/api/login', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password, host }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error ?? 'Could not sign in');
      // A full load, so the page is fetched again with the new cookie.
      window.location.replace(next);
    } catch (err) {
      setError((err as Error).message);
      setBusy(false);
    }
  }

  return (
    <div className="min-h-screen flex flex-col items-center justify-center gap-6 px-8" style={{ background: '#1b2745' }}>
      <h1 className="text-3xl sm:text-4xl font-black text-center" style={{ color: '#d4a93e' }}>Race to Midnight</h1>
      <form onSubmit={submit} className="cc-card p-6 w-full max-w-xs flex flex-col gap-4">
        <p className="text-center font-bold text-white/70">
          {host ? 'Host only. Enter the host PIN.' : 'Enter the party password.'}
        </p>
        <input
          type="password"
          autoFocus
          autoComplete="current-password"
          autoCapitalize="none"
          autoCorrect="off"
          spellCheck={false}
          placeholder={host ? 'Host PIN' : 'Party password'}
          value={password}
          onChange={e => { setPassword(e.target.value); setError(''); }}
          className="w-full px-4 py-3 rounded-xl font-bold text-white text-center text-xl"
          style={{ background: '#2d3f7a', border: 'none', outline: 'none' }}
        />
        {error && <p className="text-center text-sm font-bold" style={{ color: '#e05252' }}>{error}</p>}
        <button type="submit" disabled={busy || !password.trim()} className="cc-btn py-3 font-black text-base">
          {busy ? 'Checking…' : 'Go'}
        </button>
      </form>
    </div>
  );
}

export default function LoginPage() {
  return (
    <Suspense>
      <LoginForm />
    </Suspense>
  );
}
