import { RANK_BADGES } from '@/data/content';

/**
 * The badge celebration's trigger. Anything that learns of a new badge (the bootstrap, a finished game) calls
 * `celebrateBadges`; the one <BadgeCelebration /> in the root layout listens and plays it. A module-level channel
 * keeps it out of the app state, so a celebration is never saved to the phone or replayed on the next launch.
 */
type Listener = (key: string) => void;
const listeners = new Set<Listener>();
const shown = new Set<string>();

export function onCelebrate(fn: Listener): () => void {
  listeners.add(fn);
  return () => {
    listeners.delete(fn);
  };
}

/** Plays the hardest of the badges just earned, once per badge per app session. */
export function celebrateBadges(keys: string[] | undefined) {
  const badge = [...RANK_BADGES].reverse().find((b) => keys?.includes(b.key) && !shown.has(b.key));
  if (!badge) return;
  shown.add(badge.key);
  listeners.forEach((fn) => fn(badge.key));
}

// In development, `__celebrate('top10')` in the browser console plays it without a server.
if (__DEV__) (globalThis as { __celebrate?: (key: string) => void }).__celebrate = (key: string) => listeners.forEach((fn) => fn(key));
