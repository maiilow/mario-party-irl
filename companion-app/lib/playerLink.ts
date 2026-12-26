// This browser's own player link, remembered in localStorage after joining or
// rejoining, so `/` can offer "Open my page".
export const STORAGE_KEY = 'rtm-player';
export type SavedPlayer = { token: string; playerId: string; gameId?: string | null };

export function readSavedPlayer(): SavedPlayer | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    return raw ? (JSON.parse(raw) as SavedPlayer) : null;
  } catch {
    return null;
  }
}

export function savePlayer(p: SavedPlayer): void {
  localStorage.setItem(STORAGE_KEY, JSON.stringify(p));
}

/** A guest who has already joined asks for a fresh link to their player. Returns the token. */
export async function rejoinAs(realName: string): Promise<string> {
  const res = await fetch('/api/rejoin', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ realName }),
  });
  const data = await res.json();
  if (!res.ok) throw new Error(data.error ?? 'Could not get your link');
  savePlayer({ token: data.token, playerId: data.playerId, gameId: data.gameId });
  return data.token;
}

export const rejoinQuestion = (name: string) => `Are you ${name}? This opens ${name}’s page on this phone.`;
