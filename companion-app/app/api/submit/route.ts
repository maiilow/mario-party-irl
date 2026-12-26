// POST /api/submit  (form data: submitter, answer, kind = quote|photo, quote | photo (zoomed-in) + full)
// Stores one quiz submission from /submit. Never returns any submission.
import { NextRequest, NextResponse } from 'next/server';
import { QUIZ } from '@/lib/game.config';
import { addPhoto, addQuote, isGuest } from '@/lib/quiz';

export async function POST(req: NextRequest) {
  let form: FormData;
  try {
    form = await req.formData();
  } catch {
    return NextResponse.json({ error: 'Could not read the form' }, { status: 400 });
  }
  const submitter = form.get('submitter');
  const answer = form.get('answer');
  const kind = form.get('kind');
  if (!isGuest(submitter)) return NextResponse.json({ error: 'Pick who you are' }, { status: 400 });
  if (!isGuest(answer)) return NextResponse.json({ error: 'Pick who it is about' }, { status: 400 });

  try {
    if (kind === 'quote') {
      const quote = String(form.get('quote') ?? '').trim();
      if (!quote) return NextResponse.json({ error: 'Write the quote or description' }, { status: 400 });
      if (quote.length > QUIZ.quoteMaxLength) {
        return NextResponse.json({ error: `Up to ${QUIZ.quoteMaxLength} characters` }, { status: 400 });
      }
      await addQuote(submitter, answer, quote);
    } else if (kind === 'photo') {
      const zoomed = form.get('photo');
      const full = form.get('full');
      if (!(zoomed instanceof Blob) || zoomed.size === 0) return NextResponse.json({ error: 'Choose the zoomed-in photo' }, { status: 400 });
      if (!(full instanceof Blob) || full.size === 0) return NextResponse.json({ error: 'Choose the full photo' }, { status: 400 });
      if (!zoomed.type.startsWith('image/') || !full.type.startsWith('image/')) return NextResponse.json({ error: 'That file is not a photo' }, { status: 400 });
      await addPhoto(submitter, answer, zoomed, full);
    } else {
      return NextResponse.json({ error: 'Pick quote or photo' }, { status: 400 });
    }
  } catch (e) {
    console.error('submit failed', e);
    return NextResponse.json({ error: 'Could not save it. Try again.' }, { status: 500 });
  }
  return NextResponse.json({ ok: true });
}
