import { useEffect, useRef } from 'react';
import { AppState } from 'react-native';
import { hasApi } from '@/api/client';
import { api } from '@/api/endpoints';

/**
 * Times how long a reel is actually playing and reports it once the learner
 * leaves it: swipes on, leaves the Reels tab, or sends the app to the
 * background. One session per watch,
 * flushed on blur and background. Pauses for the quiz or comments sheet
 * stop the clock but don't end the watch.
 *
 * The server ignores watches under a second, so a fast scroll is not a view.
 */
export function useWatchTracker(reelId: string, current: boolean, live: boolean, durationMs: number, enabled: boolean) {
  const watched = useRef(0);
  const since = useRef<number | null>(null);
  const opts = useRef({ reelId, durationMs, enabled });
  useEffect(() => {
    opts.current = { reelId, durationMs, enabled };
  }, [reelId, durationMs, enabled]);

  // The clock runs only while the video plays.
  useEffect(() => {
    if (!live) return;
    since.current = Date.now();
    return () => {
      if (since.current !== null) watched.current += Date.now() - since.current;
      since.current = null;
    };
  }, [live]);

  // Leaving the reel ends the watch.
  useEffect(() => {
    if (!current) return;
    const flush = () => {
      if (since.current !== null) {
        watched.current += Date.now() - since.current;
        since.current = Date.now();
      }
      const ms = Math.round(watched.current);
      watched.current = 0;
      const { reelId: id, durationMs: total, enabled: on } = opts.current;
      if (!on || !hasApi || ms < 1000) return;
      api.reelView(id, { watched_ms: ms, duration_ms: total, completed: total > 0 && ms >= total * 0.9 }).catch(() => {});
    };
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'background') flush();
    });
    return () => {
      sub.remove();
      flush();
    };
  }, [current]);
}
