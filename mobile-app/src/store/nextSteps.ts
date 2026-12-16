import { useMemo } from 'react';
import type { ContentLink } from '@/data/content';
import type { IconName } from '@/components/ui';
import { useApp } from './AppStore';
import { useContent } from './ContentStore';
import { nextSteps, type Surface } from './nextStepRules';

export type { Surface } from './nextStepRules';

/** A suggestion ready to show: the link plus what the app knows about its target. */
export type Step = { link: ContentLink; title: string; kind: string; icon: IconName; route: string; done: boolean };

/**
 * Next steps after `source` ("activity:cpp", "reel:big-o", "course:ds") at one place in the app.
 * Runs on the content the app already holds, so it works offline. Targets the app can't find (not published, or
 * not loaded yet) and lessons that are closed for this student are left out.
 */
export function useNextSteps(source: string | null, surface: Surface, topics: string[] = []): Step[] {
  const { links, videos, notes, exercises, reels, courses, flag, meta, paths } = useContent();
  const { state } = useApp();
  const on = flag('connected_learning', true);
  // A string key, so a new array with the same topics on each render doesn't re-run the rules.
  const topicKey = topics.map((t) => t.toLowerCase()).join('|');

  return useMemo(() => {
    if (!on || !source) return [];
    const mine = links.filter((l) => l.source === source);
    if (!mine.length) return [];
    // A lesson is closed when every place it appears in a course is locked.
    const lockedLesson = (id: string) => {
      const states = courses.flatMap((c) => c.modules.flatMap((m) => m.lessons)).filter((l) => l.exercise === id || l.video === id || l.note === id).map((l) => l.state);
      return states.length > 0 && states.every((s) => s === 'locked');
    };
    const info = new Map<string, Omit<Step, 'link'>>();
    for (const l of mine) {
      const [kind, id] = [l.target.slice(0, l.target.indexOf(':')), l.target.slice(l.target.indexOf(':') + 1)];
      if (kind === 'course') {
        const c = courses.find((x) => x.id === id);
        if (c) info.set(l.target, { title: c.title, kind: 'Course', icon: 'map', route: `/course/${id}`, done: c.lessons > 0 && c.done >= c.lessons });
      } else if (kind === 'path') {
        const p = paths.find((x) => x.id === id);
        if (p) info.set(l.target, { title: p.title, kind: `Path · ${p.total} steps`, icon: 'map', route: `/path/${id}`, done: p.complete });
      } else if (kind === 'reel') {
        const r = reels.find((x) => x.id === id);
        if (r) info.set(l.target, { title: r.title, kind: `Reel · ${r.duration}`, icon: 'film', route: `/reels?start=${id}`, done: false });
      } else if (kind === 'activity' && !lockedLesson(id)) {
        const v = videos.find((x) => x.id === id);
        const n = notes.find((x) => x.id === id);
        const e = exercises.find((x) => x.id === id);
        if (v) info.set(l.target, { title: v.title, kind: `Video · ${v.duration}`, icon: 'play-circle', route: `/player/${id}`, done: v.progress >= 90 });
        else if (n) info.set(l.target, { title: n.title, kind: `Notes · ${n.read}`, icon: 'file-text', route: `/note/${id}`, done: !!state.notesRead[id] });
        else if (e) info.set(l.target, { title: e.title, kind: e.type === 'quiz' ? `Practice · ${e.meta}` : `Activity · ${e.meta}`, icon: 'zap', route: `/exercise/${id}`, done: e.status === 'Done' });
      }
    }
    const hidden = new Set(mine.filter((l) => !info.has(l.target)).map((l) => l.target));
    const done = new Set([...info].filter(([, v]) => v.done).map(([k]) => k));
    // After a missed question, items on that topic (from the CMS's Subject and tags) come first.
    const wanted = new Set(topicKey ? topicKey.split('|') : []);
    const preferred = new Set(mine.filter((l) => [meta[l.target]?.topic, meta[l.target]?.subtopic].some((t) => t && wanted.has(t.toLowerCase()))).map((l) => l.target));
    return nextSteps(mine, surface, done, hidden, undefined, preferred).map((link) => ({ link, ...(info.get(link.target) as Omit<Step, 'link'>) }));
  }, [on, source, surface, links, videos, notes, exercises, reels, courses, state.notesRead, meta, paths, topicKey]);
}
