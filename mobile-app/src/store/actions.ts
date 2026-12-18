import { useCallback, useMemo } from 'react';
import { isAuthed, refreshToken, setTokens } from '@/api/client';
import { api } from '@/api/endpoints';
import { celebrateBadges } from '@/store/celebrate';
import { settle } from '@/lib/settle';
import { useMessages } from '@/messages/MessageHost';
import { todayOf, useApp } from './AppStore';
import { useContent } from './ContentStore';

/**
 * Things a learner does. Each one updates the screen right away, then tells the server
 * (when an API is set and the learner is signed in). Server XP wins when it answers.
 */
export function useActions() {
  const { update, toggle, toast, signOut, deleteAccount } = useApp();
  const { reels, patchReel, courses } = useContent();
  const fire = useMessages();

  const quiet = useCallback(<T,>(p: Promise<T>, onOk?: (v: T) => void) => {
    p.then((v) => onOk?.(v)).catch(() => {
      // Offline: the change stays on this phone and the next sync corrects it.
    });
  }, []);
  const setXp = useCallback((r: { xp: number; streak?: number }) => update(r.streak === undefined ? { xp: r.xp } : { xp: r.xp, streak: r.streak }), [update]);

  return useMemo(
    () => ({
      toggleSave(key: string) {
        const on = toggle('saved', key);
        toast(on ? 'Saved to My List' : 'Removed from My List');
        // Tap it ten times and the server still hears once: the value the learner settles on.
        if (isAuthed()) settle(`save:${key}`, on, (v) => api.setSaved(key, v));
        return on;
      },

      toggleLike(reelId: string) {
        const on = toggle('liked', reelId);
        const reel = reels.find((r) => r.id === reelId);
        if (reel?.likes !== undefined) patchReel(reelId, { likes: Math.max(0, reel.likes + (on ? 1 : -1)) });
        if (isAuthed()) settle(`like:${reelId}`, on, (v) => api.like(reelId, v), (r) => patchReel(reelId, { likes: r.likes }));
        return on;
      },

      share(reelId: string) {
        const reel = reels.find((r) => r.id === reelId);
        if (reel?.shares !== undefined) patchReel(reelId, { shares: reel.shares + 1 });
        quiet(api.share(reelId), (r) => patchReel(reelId, { shares: r.shares }));
      },

      answerQuiz(reelId: string, answer: number, correct: boolean) {
        if (isAuthed()) quiet(api.quiz(reelId, answer), setXp);
        else if (correct) update((s) => ({ xp: s.xp + 5 }));
      },

      markNoteRead(noteId: string) {
        update((s) => ({ notesRead: { ...s.notesRead, [noteId]: true }, ...(isAuthed() ? {} : { xp: s.xp + 10 }) }));
        if (isAuthed()) quiet(api.noteRead(noteId), setXp);
      },

      videoProgress(videoId: string, percent: number) {
        if (isAuthed()) quiet(api.videoProgress(videoId, Math.round(percent)), setXp);
        else if (percent >= 100) update((s) => ({ xp: s.xp + 20 }));
      },

      finishPractice(setId: string, answers: number[], seconds: number, localXp: number) {
        update((s) => ({ practisedToday: true, ...(isAuthed() ? {} : { xp: s.xp + localXp }) }));
        if (isAuthed() && answers.length) quiet(api.attempt(setId, answers, seconds), setXp);
        fire('practice_done', setId);
      },

      /**
       * A finished custom bundle activity. For a game it also keeps the best score: on this phone at once (most or
       * fewest wins, as the game says), then the server's answer, which carries the rank, replaces it.
       */
      finishWebActivity(setId: string, score: number, total: number, seconds: number, localXp: number, game?: { value: number; better: 'higher' | 'lower'; points?: number; status: 'completed' | 'expired' | 'abandoned' }) {
        update((s) => {
          const prev = s.gameBest[setId];
          const better = game && game.status === 'completed' && (prev === undefined || (game.better === 'lower' ? game.value < prev : game.value > prev));
          return { practisedToday: true, ...(isAuthed() ? {} : { xp: s.xp + localXp }), ...(better ? { gameBest: { ...s.gameBest, [setId]: game.value } } : {}) };
        });
        if (isAuthed()) {
          quiet(api.attemptWeb(setId, score, total, seconds, game ? { points: game.points, status: game.status } : {}), (r) => {
            setXp(r);
            const g = r.game;
            // A badge just earned gets the full celebration (components/BadgeCelebration).
            if (g?.overall) celebrateBadges(g.overall.new_badges);
            if (g) update((s) => ({ gameBest: { ...s.gameBest, [setId]: g.best }, ...(g.overall ? { gameRank: g.overall } : {}), lastResult: s.lastResult?.setId === setId ? { ...s.lastResult, game: g } : s.lastResult }));
          });
        }
        fire('practice_done', setId);
      },

      /** "Show me on leaderboards" (Privacy). Saved on the phone, and on the server when signed in. */
      setOnLeaderboards(on: boolean) {
        update((s) => ({ privacy: { ...s.privacy, showProfile: on } }));
        if (isAuthed()) settle('on_leaderboards', on, (v) => api.updateMe({ on_leaderboards: v }));
      },

      /** Finishing something opened from a course lesson counts that lesson as done. */
      lessonDone(lessonId: string | number | undefined) {
        // Counts toward today's ticket even in sample mode, where lessons have no server id.
        update((s) => ({ today: { ...todayOf(s), steps: todayOf(s).steps + 1 } }));
        const id = Number(lessonId);
        if (!Number.isFinite(id) || id <= 0) return;
        fire('lesson_done', id);
        if (isAuthed())
          quiet(api.lessonDone(id), (r) => {
            setXp(r);
            if (r.course_done) {
              fire('course_done', r.course);
              const rule = courses.find((x) => x.id === r.course)?.certificate;
              if (rule) toast(rule.mode === 'auto' ? 'Course finished! Your certificate is ready in Settings › Certificates' : rule.requires_project ? 'Course finished! Send your project to get the certificate' : 'Course finished! Your certificate is being reviewed');
            }
          });
      },

      readNotification(id: string) {
        update((s) => ({ notifRead: { ...s.notifRead, [id]: true } }));
        if (isAuthed()) quiet(api.readNotifications({ ids: [id] }));
      },

      readAllNotifications(ids: string[]) {
        update({ notifRead: Object.fromEntries(ids.map((i) => [i, true])) });
        if (isAuthed()) quiet(api.readNotifications({ all: true }));
      },

      saveProfile(patch: { name?: string; stage?: string | null; interests?: string[]; dailyMin?: number; reminder?: string; language?: string }) {
        update(patch);
        if (!isAuthed()) return;
        const body = {
          ...(patch.name !== undefined ? { name: patch.name } : {}),
          ...(patch.stage ? { stage: patch.stage } : {}),
          ...(patch.interests ? { interests: patch.interests } : {}),
          ...(patch.dailyMin ? { daily_min: patch.dailyMin } : {}),
          ...(patch.reminder ? { reminder: patch.reminder } : {}),
          ...(patch.language ? { language: patch.language } : {}),
        };
        if (Object.keys(body).length) quiet(api.updateMe(body));
      },

      async logOut() {
        const refresh = refreshToken();
        if (isAuthed() && refresh) await api.logout(refresh).catch(() => {});
        if (isAuthed()) update({ saved: {}, liked: {}, notesRead: {}, notifRead: {}, xp: 0, streak: null, name: '', stage: null, interests: [], gameBest: {}, gameRank: null });
        await setTokens(null);
        signOut();
      },

      /** Deletes on the server first; only clears the phone when that worked (or there is no server). */
      async deleteAccount(): Promise<boolean> {
        if (isAuthed()) {
          try {
            await api.deleteMe();
          } catch (e) {
            toast((e as Error).message);
            return false;
          }
        }
        await setTokens(null);
        deleteAccount();
        return true;
      },
    }),
    [toggle, toast, quiet, reels, patchReel, setXp, update, signOut, deleteAccount, fire, courses],
  );
}
