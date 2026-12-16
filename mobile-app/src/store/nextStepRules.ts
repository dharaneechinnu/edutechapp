/**
 * Which suggestions a student sees: the same rules as backend/learning/recommend.py, so next steps work offline.
 * Both are checked against backend/learning/fixtures/next_steps_cases.json (scripts/check-next-steps.mjs runs this
 * file in Node), so keep this file free of imports.
 *
 * 1. Only relations that fit the place. A "before this" link shows only while it isn't done.
 * 2. Hidden targets are dropped (not in the app's content, or closed for this student).
 * 3. Not-done items first, then preferred ones (e.g. on the topic a quiz question was missed on), then the order
 *    staff set. At most 3. One target only once.
 */

export type Surface = 'reel' | 'lesson' | 'quiz_fail' | 'quiz_pass' | 'course_done';
export type RuleLink = { target: string; relation: string; order?: number };

export const SURFACE_RELATIONS: Record<Surface, readonly string[]> = {
  reel: ['next', 'related', 'practice'],
  lesson: ['prerequisite', 'related', 'practice'],
  quiz_fail: ['alternative', 'practice'],
  quiz_pass: ['next', 'advanced'],
  course_done: ['next', 'advanced'],
};
export const LIMIT = 3;

export function nextSteps<L extends RuleLink>(links: L[], surface: Surface, done: Set<string> = new Set(), hidden: Set<string> = new Set(), limit = LIMIT, preferred: Set<string> = new Set()): L[] {
  const allowed = SURFACE_RELATIONS[surface] ?? [];
  const seen = new Set<string>();
  const rows: { done: boolean; pref: boolean; order: number; i: number; link: L }[] = [];
  links.forEach((link, i) => {
    if (!allowed.includes(link.relation) || hidden.has(link.target) || seen.has(link.target)) return;
    if (link.relation === 'prerequisite' && done.has(link.target)) return;
    seen.add(link.target);
    rows.push({ done: done.has(link.target), pref: preferred.has(link.target), order: link.order ?? 0, i, link });
  });
  rows.sort((a, b) => Number(a.done) - Number(b.done) || Number(b.pref) - Number(a.pref) || a.order - b.order || a.i - b.i);
  return rows.slice(0, limit).map((r) => r.link);
}
