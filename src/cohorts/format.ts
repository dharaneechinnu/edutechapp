/** "Thu 4 Dec, 7:00 pm" in the learner's own time zone. */
export const sessionTime = (iso: string) =>
  new Date(iso).toLocaleString(undefined, { weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });

export const shortDate = (iso: string) => new Date(iso).toLocaleDateString(undefined, { day: 'numeric', month: 'short' });

/** "in 2 days", "in 3 h", "now". */
export function startsIn(iso: string) {
  const ms = new Date(iso).getTime() - Date.now();
  if (ms <= 0) return 'now';
  const h = Math.round(ms / 36e5);
  if (h < 1) return `in ${Math.max(1, Math.round(ms / 6e4))} min`;
  if (h < 24) return `in ${h} h`;
  const d = Math.round(h / 24);
  return d === 1 ? 'tomorrow' : `in ${d} days`;
}
