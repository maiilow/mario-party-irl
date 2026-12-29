import type { LogEntry } from './game.types';

/** Log lines in a row about the same player, in one group (the log's order is kept). */
export type LogGroup = { playerId: string | null; entries: LogEntry[] };

export function groupLog(log: LogEntry[]): LogGroup[] {
  const groups: LogGroup[] = [];
  for (const e of log) {
    const last = groups[groups.length - 1];
    if (last && last.playerId === e.playerId) last.entries.push(e);
    else groups.push({ playerId: e.playerId, entries: [e] });
  }
  return groups;
}

/** A line's text under its player's name: a landing reads "📍 Landed on Space 7 (Gift Space)". */
export function groupedText(e: LogEntry): string {
  // Games before 30 Dec wrote "Kidus landed on space 7 (Gift)"
  return e.landed !== undefined ? `📍 ${e.description.replace(/^.+ landed on space /, 'Landed on Space ')}` : e.description;
}

/** Just the space of a landing line: "Space 7 (Gift Space)". */
export function landedSpace(e: LogEntry): string {
  return e.description.replace(/^.*?landed on s/i, 'S');
}
