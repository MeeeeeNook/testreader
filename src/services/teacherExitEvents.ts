/** Device-reported times for the two existing teacher monitoring switches.
 * Counts remain authoritative for legacy clients and bounded histories. */
export const MAX_TEACHER_EXIT_EVENTS = 200;
export type TeacherExitEvent = {index: number; at: number; stage: 'listening'|'reading'};

/** Validate and project onto the only fields we retain. Never retain URLs or other device details. */
export function parseTeacherExitEvents(value: unknown, total: number): TeacherExitEvent[] | null {
  if (!Array.isArray(value) || value.length > MAX_TEACHER_EXIT_EVENTS || !Number.isSafeInteger(total) || total < 0) return null;
  const seen = new Set<number>();
  const events: TeacherExitEvent[] = [];
  for (const row of value) {
    if (!row || typeof row !== 'object' || !Number.isSafeInteger(row.index) || row.index < 1 || row.index > total ||
        !Number.isSafeInteger(row.at) || row.at < 1 || row.at > 8.64e15 ||
        (row.stage !== 'listening' && row.stage !== 'reading') || seen.has(row.index)) return null;
    seen.add(row.index);
    events.push({index: row.index, at: row.at, stage: row.stage});
  }
  return events.sort((a,b) => a.index-b.index);
}

/** Merge snapshots by their counting ordinal. Preserve already-accepted timestamps and keep the newest events. */
export function mergeTeacherExitEvents(previous: readonly TeacherExitEvent[], incoming: readonly TeacherExitEvent[]): TeacherExitEvent[] {
  const byIndex = new Map(incoming.map(e => [e.index,e]));
  for (const event of previous) byIndex.set(event.index,event);
  return [...byIndex.values()].sort((a,b) => a.index-b.index).slice(-MAX_TEACHER_EXIT_EVENTS);
}
