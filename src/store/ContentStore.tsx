import AsyncStorage from '@react-native-async-storage/async-storage';
import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import type { ImageSourcePropType } from 'react-native';
import { hasApi, isAuthed, loadTokens } from '@/api/client';
import { api, type Bootstrap } from '@/api/endpoints';
import * as sample from '@/data/content';
import type { Course, ExerciseSet, Note, Notif, Reel, Video } from '@/data/content';
import { images } from '@/data/images';
import { useApp } from './AppStore';

export type Content = { courses: Course[]; videos: Video[]; notes: Note[]; reels: Reel[]; exercises: ExerciseSet[]; notifications: Notif[] };

const SAMPLE: Content = {
  courses: sample.courses,
  videos: sample.videos,
  notes: sample.notes,
  reels: sample.reels,
  exercises: sample.exercises,
  notifications: sample.notifications,
};
const CACHE_KEY = 'curiomate:content:v1';
const bundledCovers = images.cover as Record<string, ImageSourcePropType>;

type Ctx = Content & {
  /** 'sample' = bundled demo data, 'cache' = last API copy, 'live' = fresh from the API. */
  source: 'sample' | 'cache' | 'live';
  refreshing: boolean;
  refresh: () => Promise<void>;
  patchReel: (id: string, patch: Partial<Reel>) => void;
  courseById: (id: string) => Course;
  noteById: (id: string) => Note;
  exerciseById: (id: string) => ExerciseSet;
  coverOf: (courseId: string) => ImageSourcePropType;
};

const ContentContext = createContext<Ctx | null>(null);

const toMap = (keys: string[]) => Object.fromEntries(keys.map((k) => [k, true]));

export function ContentProvider({ children }: { children: React.ReactNode }) {
  const { update, state } = useApp();
  const [content, setContent] = useState<Content>(SAMPLE);
  const [source, setSource] = useState<Ctx['source']>('sample');
  const [refreshing, setRefreshing] = useState(false);
  const started = useRef(false);

  const apply = useCallback(
    (data: Bootstrap) => {
      const { me, ...rest } = data;
      setContent(rest);
      setSource('live');
      AsyncStorage.setItem(CACHE_KEY, JSON.stringify(rest)).catch(() => {});
      if (me) {
        update((s) => ({
          name: me.name || s.name,
          stage: me.stage || s.stage,
          interests: me.interests.length ? me.interests : s.interests,
          dailyMin: me.daily_min,
          reminder: me.reminder,
          language: me.language,
          xp: me.xp,
          streak: me.streak,
          saved: toMap(me.saved),
          liked: toMap(me.liked),
          notesRead: toMap(me.notesRead),
          notifRead: Object.fromEntries(rest.notifications.map((n) => [n.id, !!n.read])),
          onboarded: s.onboarded || !!me.name,
        }));
      }
    },
    [update],
  );

  const refresh = useCallback(async () => {
    if (!hasApi) return;
    setRefreshing(true);
    try {
      apply(await api.bootstrap());
    } catch {
      // Offline or server down: keep showing cached / sample content.
    } finally {
      setRefreshing(false);
    }
  }, [apply]);

  // First launch: show the cached copy instantly, then fetch fresh data.
  useEffect(() => {
    if (!hasApi || started.current) return;
    started.current = true;
    (async () => {
      await loadTokens();
      try {
        const raw = await AsyncStorage.getItem(CACHE_KEY);
        if (raw) {
          setContent(JSON.parse(raw) as Content);
          setSource('cache');
        }
      } catch {
        // ignore a bad cache
      }
      refresh();
    })();
  }, [refresh]);

  // Signing in or out changes the personal parts (likes, saves, progress).
  const prevSignedIn = useRef(state.signedIn);
  useEffect(() => {
    if (prevSignedIn.current !== state.signedIn && (isAuthed() || !state.signedIn)) refresh();
    prevSignedIn.current = state.signedIn;
  }, [state.signedIn, refresh]);

  const patchReel = useCallback((id: string, patch: Partial<Reel>) => {
    setContent((c) => ({ ...c, reels: c.reels.map((r) => (r.id === id ? { ...r, ...patch } : r)) }));
  }, []);

  const value = useMemo<Ctx>(() => {
    const first = <T,>(list: T[], fallback: T) => list[0] ?? fallback;
    return {
      ...content,
      source,
      refreshing,
      refresh,
      patchReel,
      courseById: (id) => content.courses.find((c) => c.id === id) ?? first(content.courses, sample.courses[0]),
      noteById: (id) => content.notes.find((n) => n.id === id) ?? first(content.notes, sample.notes[0]),
      exerciseById: (id) => content.exercises.find((e) => e.id === id) ?? first(content.exercises, sample.exercises[0]),
      coverOf: (courseId) => {
        const cover = content.courses.find((c) => c.id === courseId)?.cover;
        if (cover) return { uri: cover };
        return bundledCovers[courseId] ?? images.cover.cpp;
      },
    };
  }, [content, source, refreshing, refresh, patchReel]);

  return <ContentContext.Provider value={value}>{children}</ContentContext.Provider>;
}

export function useContent() {
  const ctx = useContext(ContentContext);
  if (!ctx) throw new Error('useContent must be used inside <ContentProvider>');
  return ctx;
}
