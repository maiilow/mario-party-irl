// The server's clock, as seen from this browser. Times in the game state (a Bowser
// spin, a bonus Star, a popup) come from the server; a phone or TV whose own clock
// is off would otherwise wait too long or not at all. Every state fetch notes the
// server's Date header (whole seconds, so off by under a second at worst).
let offset = 0;

export function noteServerDate(header: string | null) {
  const t = header ? Date.parse(header) : NaN;
  if (!Number.isNaN(t)) offset = t + 500 - Date.now(); // +500: the header drops the milliseconds
}

/** Now, by the server's clock. */
export function serverNow(): number {
  return Date.now() + offset;
}
