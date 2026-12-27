'use client';
// The TV's sounds for the big moments (decided 27 Dec): the Star moves (or is bought), a
// minigame or Stadt Land Fluss letter is drawn, new rules are announced, a quiz
// answer is revealed. (The Bowser wheel plays its own, in app/BowserWheel.tsx.)
// The TV page itself cues a bonus Star landing and the winner's crown (useCue below).
// Each cue plays when the moment happens, never for what is already on screen
// when the page opens. Sound is off until someone taps the 🔊 button: browsers
// don't allow sound before a tap.
import { useEffect, useRef, useState } from 'react';
import type { GameState } from '@/lib/game.types';
import { TV_ONLY } from '@/lib/reducer';
import { playAnnouncement, playLetter, playMinigame, playReveal, playSoundOn, playStarBought, playStarMoved, setSound, soundPlaying, soundWanted } from '@/lib/sound';

/** What the cues listen to: when one of these changes to something new, its sound plays. */
function moments(state: GameState) {
  const step = state.pendingQueue[0];
  const starMove = (state.changes ?? []).find(c => c.starMovedTo && c.playerId === TV_ONLY) ?? (state.changes ?? []).find(c => c.starMovedTo); // newest first
  return {
    star: starMove && starMove.starMovedTo === state.starSpot ? starMove.id : null,
    starBought: !!starMove?.reason?.endsWith('bought the Star'),
    minigame: state.minigameId ? `${state.round}:${state.minigameId}` : null,
    letters: state.minigameLetters?.length ?? 0,
    announcement: state.announcement && state.phase === 'playing' ? `${state.announcement.round}` : null,
    reveal: step?.type === 'vsBattle' && step.quiz?.answer ? step.quiz.id : null,
  };
}

export default function SoundCues({ state }: { state: GameState }) {
  const now = moments(state);
  const last = useRef(now);

  useEffect(() => {
    const before = last.current;
    last.current = now;
    if (document.visibilityState !== 'visible') return;
    if (now.star && now.star !== before.star) (now.starBought ? playStarBought : playStarMoved)();
    if (now.minigame && now.minigame !== before.minigame) playMinigame();
    else if (now.letters > before.letters) playLetter();
    if (now.announcement && now.announcement !== before.announcement) playAnnouncement();
    if (now.reveal && now.reveal !== before.reveal) playReveal();
  }, [now.star, now.minigame, now.letters, now.announcement, now.reveal]); // eslint-disable-line react-hooks/exhaustive-deps

  return <SoundButton />;
}

/** 🔊 / 🔇 in the corner. After a reload the browser needs a tap again: then it says so. */
function SoundButton() {
  const [, redraw] = useState(0);
  // Re-check now and then: the browser may only allow sound after a tap
  useEffect(() => {
    const t = setInterval(() => redraw(n => n + 1), 2000);
    return () => clearInterval(t);
  }, []);

  const wanted = typeof window !== 'undefined' && soundWanted();
  const playing = typeof window !== 'undefined' && soundPlaying();

  async function toggle() {
    if (playing) await setSound(false);
    else { await setSound(true); playSoundOn(); }
    redraw(n => n + 1);
  }

  return (
    <button onClick={toggle} aria-label={playing ? 'Turn sound off' : 'Turn sound on'}
      className="fixed bottom-4 right-4 z-[60] flex items-center gap-2 rounded-full px-3 py-2 text-sm font-black transition-opacity"
      style={{ background: 'rgba(15,24,48,0.85)', color: 'white', opacity: playing ? 0.35 : 0.9, border: '1px solid rgba(255,255,255,0.15)' }}>
      <span className="text-lg leading-none">{playing ? '🔊' : '🔇'}</span>
      {!playing && <span>{wanted ? 'Tap to turn sound back on' : 'Tap for sound'}</span>}
    </button>
  );
}

/**
 * Plays `play` when `on` turns true (not when it is already true as the page opens).
 * Used for moments the TV page times itself: a bonus Star landing, the winner's crown.
 */
export function useCue(on: boolean, play: () => void) {
  const was = useRef(on);
  useEffect(() => {
    if (on && !was.current && document.visibilityState === 'visible') play();
    was.current = on;
  }, [on]); // eslint-disable-line react-hooks/exhaustive-deps
}
