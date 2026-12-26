'use client';
// /submit: guests send quotes and zoomed-in photos for the quiz VS battles
// before the party. The page never shows what anyone has sent: the server
// keeps the submissions locked away until a battle shows one on the TV.
import { useEffect, useState } from 'react';
import { GUESTS, QUIZ, type QuizKind } from '@/lib/game.config';

const ME_KEY = 'rtm-submitter';

/** Shrinks the photo on the phone so uploads stay small (and HEIC becomes JPEG). */
async function shrink(file: File): Promise<Blob> {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const i = new Image();
      i.onload = () => resolve(i);
      i.onerror = () => reject(new Error('This photo can’t be read. Try a JPG or PNG, or a screenshot of it.'));
      i.src = url;
    });
    const scale = Math.min(1, QUIZ.photoMaxSide / Math.max(img.naturalWidth, img.naturalHeight));
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(img.naturalWidth * scale);
    canvas.height = Math.round(img.naturalHeight * scale);
    canvas.getContext('2d')!.drawImage(img, 0, 0, canvas.width, canvas.height);
    return await new Promise<Blob>((resolve, reject) =>
      canvas.toBlob(b => (b ? resolve(b) : reject(new Error('This photo can’t be read.'))), 'image/jpeg', QUIZ.photoQuality));
  } finally {
    URL.revokeObjectURL(url);
  }
}

function GuestSelect({ value, onChange, placeholder }: { value: string; onChange: (v: string) => void; placeholder: string }) {
  return (
    <select
      value={value}
      onChange={e => onChange(e.target.value)}
      className="w-full px-4 py-3.5 rounded-2xl font-bold text-lg appearance-none"
      style={{ background: '#2d3f7a', border: 'none', outline: 'none', color: value ? 'white' : 'rgba(255,255,255,0.5)' }}
    >
      <option value="" disabled>{placeholder}</option>
      {GUESTS.map(g => <option key={g} value={g}>{g}</option>)}
    </select>
  );
}

type Picked = { file: File; preview: string };

function PhotoPicker({ title, hint, picked, onPick }: {
  title: string; hint: string; picked: Picked | null; onPick: (f: File | null) => void;
}) {
  return (
    <div>
      <div className="font-black text-sm mb-1">{title}</div>
      <label className="block w-full rounded-2xl overflow-hidden cursor-pointer" style={{ background: '#2d3f7a' }}>
        {picked
          // eslint-disable-next-line @next/next/no-img-element -- a local preview
          ? <img src={picked.preview} alt={title} className="w-full max-h-60 object-contain" />
          : <div className="py-8 text-center font-black text-white/60">Tap to choose</div>}
        <input type="file" accept="image/*" className="hidden"
          onChange={e => { onPick(e.target.files?.[0] ?? null); e.target.value = ''; }} />
      </label>
      <p className="text-xs font-bold text-white/50 mt-1.5">{hint}</p>
    </div>
  );
}

function Label({ n, children }: { n: number; children: React.ReactNode }) {
  return (
    <div className="flex items-center gap-2 font-black mb-2">
      <span className="w-6 h-6 rounded-full flex items-center justify-center text-sm" style={{ background: '#d4a93e', color: '#1b2745' }}>{n}</span>
      {children}
    </div>
  );
}

export default function SubmitPage() {
  const [me, setMe] = useState('');
  const [kind, setKind] = useState<QuizKind>('quote');
  const [quote, setQuote] = useState('');
  // Photos: the zoomed-in one players guess from, and the full one for the reveal
  const [zoomed, setZoomed] = useState<Picked | null>(null);
  const [full, setFull] = useState<Picked | null>(null);
  const [about, setAbout] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [sent, setSent] = useState(0); // sent from this page visit

  useEffect(() => {
    const saved = localStorage.getItem(ME_KEY);
    // eslint-disable-next-line react-hooks/set-state-in-effect -- read once after mount
    if (saved && (GUESTS as readonly string[]).includes(saved)) setMe(saved);
  }, []);

  function pick(set: React.Dispatch<React.SetStateAction<Picked | null>>, f: File | null) {
    set(old => {
      if (old) URL.revokeObjectURL(old.preview);
      return f ? { file: f, preview: URL.createObjectURL(f) } : null;
    });
    setError('');
  }

  const content = kind === 'quote' ? quote.trim().length > 0 : !!zoomed && !!full;
  const canSend = !!me && !!about && content && !busy;

  async function send() {
    setBusy(true);
    setError('');
    try {
      const form = new FormData();
      form.set('submitter', me);
      form.set('answer', about);
      form.set('kind', kind);
      if (kind === 'quote') form.set('quote', quote.trim());
      else {
        form.set('photo', await shrink(zoomed!.file), 'zoomed.jpg');
        form.set('full', await shrink(full!.file), 'full.jpg');
      }
      const res = await fetch('/api/submit', { method: 'POST', body: form });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error ?? 'Could not send it. Try again.');
      localStorage.setItem(ME_KEY, me);
      setSent(n => n + 1);
      setQuote('');
      pick(setZoomed, null);
      pick(setFull, null);
      setAbout('');
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="min-h-screen" style={{ background: '#1b2745' }}>
      <div className="w-full max-w-md mx-auto px-5 pt-8 pb-12">
        <h1 className="text-3xl font-black" style={{ color: '#d4a93e' }}>Race to Midnight</h1>
        <p className="font-bold text-white/70 mt-2">
          Send quotes and zoomed-in photos for the VS battles <b>Guess the quote</b> and <b>Zoomed-in photo</b>.
          Send as many as you like, about anyone (yourself too).
        </p>
        <p className="text-sm font-bold text-white/50 mt-2">
          🔒 Nobody sees them before they come up in a battle, not even the host. A battle never shows something one of its two players sent.
        </p>

        {sent > 0 && (
          <div className="cc-card cc-pop p-4 mt-6 font-black text-center" style={{ background: '#fbf1dc', color: '#1b2745' }}>
            ✅ Sent and locked away{sent > 1 ? ` (${sent} so far)` : ''}. Send another?
          </div>
        )}

        <div className="cc-card p-5 mt-6 flex flex-col gap-6">
          <div>
            <Label n={1}>Who are you?</Label>
            <GuestSelect value={me} onChange={v => { setMe(v); setError(''); }} placeholder="Pick your name" />
          </div>

          <div>
            <Label n={2}>What are you sending?</Label>
            <div className="grid grid-cols-2 gap-2 mb-3">
              {(['quote', 'photo'] as const).map(k => (
                <button
                  key={k}
                  onClick={() => { setKind(k); setError(''); }}
                  className="py-3 rounded-2xl font-black"
                  style={{ background: kind === k ? '#fbf1dc' : '#2d3f7a', color: kind === k ? '#1b2745' : 'white', outline: kind === k ? '3px solid #d4a93e' : 'none' }}
                >
                  {k === 'quote' ? '💬 Quote' : '📷 Photo'}
                </button>
              ))}
            </div>
            {kind === 'quote' ? (
              <>
                <textarea
                  value={quote}
                  maxLength={QUIZ.quoteMaxLength}
                  onChange={e => { setQuote(e.target.value); setError(''); }}
                  rows={4}
                  placeholder="Something they always say, or a description of them"
                  className="w-full px-4 py-3 rounded-2xl font-bold text-white resize-none"
                  style={{ background: '#2d3f7a', border: 'none', outline: 'none' }}
                />
                <div className="text-right text-xs font-bold text-white/40">{quote.length} / {QUIZ.quoteMaxLength}</div>
              </>
            ) : (
              <div className="flex flex-col gap-4">
                <PhotoPicker title="Zoomed-in photo" hint="Shown while the two players guess. Crop it close (an eye, a hand, a bit of hair) so it’s hard to guess. It is shown exactly as you send it."
                  picked={zoomed} onPick={f => pick(setZoomed, f)} />
                <PhotoPicker title="Full photo" hint="Shown when the answer is revealed, so everyone sees who it was."
                  picked={full} onPick={f => pick(setFull, f)} />
              </div>
            )}
          </div>

          <div>
            <Label n={3}>{kind === 'quote' ? 'Who is it about?' : 'Who is in the photo?'}</Label>
            <GuestSelect value={about} onChange={v => { setAbout(v); setError(''); }} placeholder="Pick the answer" />
          </div>

          {error && <p className="text-center text-sm font-bold" style={{ color: '#e05252' }}>{error}</p>}
          <button disabled={!canSend} onClick={send} className="cc-btn py-4 text-lg">
            {busy ? 'Sending…' : 'Send'}
          </button>
        </div>
      </div>
    </div>
  );
}
