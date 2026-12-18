import type { Course, Lesson } from '@/data/content';

/** "2 min" → 2, "4 pages" → 4 (a page is about a minute), "Notebook" → 0. Used for time-left estimates. */
export function lessonMinutes(meta: string): number {
  const m = /(\d+)\s*(min|page)/i.exec(meta);
  return m ? Number(m[1]) : 0;
}

/** "6h 10m" → 370. Course lengths from the CMS read like this. */
export function parseHours(text: string): number {
  const h = /(\d+)\s*h/i.exec(text);
  const m = /(\d+)\s*m/i.exec(text);
  return (h ? Number(h[1]) * 60 : 0) + (m ? Number(m[1]) : 0);
}

/** Minutes still to study in a course: its length scaled by the stops left. */
export function minutesLeft(course: Course): number {
  if (!course.lessons) return 0;
  return Math.round((parseHours(course.hours) * Math.max(0, course.lessons - course.done)) / course.lessons);
}

/** "2 h 40 m" for the course list. */
export function formatLeft(min: number): string {
  if (min <= 0) return '';
  const h = Math.floor(min / 60);
  const m = min % 60;
  return h ? `${h} h${m ? ` ${m} m` : ''}` : `${m} m`;
}

/** The day a course would be finished at `dailyMin` minutes a day, e.g. "13 Jan". Null when there is nothing to estimate. */
export function finishLabel(course: Course, dailyMin: number, from: Date = new Date()): string | null {
  const left = minutesLeft(course);
  if (left <= 0 || dailyMin <= 0) return null;
  const end = new Date(from);
  end.setDate(end.getDate() + Math.ceil(left / dailyMin));
  return end.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
}

/** The first lesson of the course that is not done, and its stop number. */
export function nextLesson(course: Course): { lesson: Lesson; number: number } | null {
  let n = 0;
  for (const m of course.modules) {
    for (const l of m.lessons) {
      n += 1;
      if (l.state !== 'done') return { lesson: l, number: n };
    }
  }
  return null;
}

/** Local calendar day, "2026-12-18". Daily counters reset when it changes. */
export const dayKey = (d: Date = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
