// Unique id for an action sent from the browser (used by the server to ignore repeats).
// crypto.randomUUID() only exists on https:// and localhost, so phones opening the
// dev server at http://192.168.x.x need a fallback. getRandomValues works everywhere.
export function newActionId(): string {
  if (typeof crypto.randomUUID === 'function') return crypto.randomUUID();
  const bytes = crypto.getRandomValues(new Uint8Array(16));
  return Array.from(bytes, b => b.toString(16).padStart(2, '0')).join('');
}
