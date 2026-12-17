import AsyncStorage from '@react-native-async-storage/async-storage';
import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { router } from '@/lib/router';
import { hasApi, isAuthed, loadSession, session, setRequestLanguage } from '@/api/client';
import { api, type AppLanguage, type Bootstrap, type InAppMessage } from '@/api/endpoints';
import * as sample from '@/data/content';
import { celebrateBadges } from '@/store/celebrate';
import type { ContentLink, ItemMeta, LearningPath, WeakTopic, Course, ExerciseSet, Note, Notif, Reel, Video } from '@/data/content';
import { images, type AppImage } from '@/data/images';
import { useFlags } from '@/flags/FlagsStore';
import { useApp } from './AppStore';

export type Content = { courses: Course[]; videos: Video[]; notes: Note[]; reels: Reel[]; exercises: ExerciseSet[]; notifications: Notif[]; links: ContentLink[]; meta: Record<string, ItemMeta> };

const SAMPLE: Content = {
  courses: sample.courses,
  videos: sample.videos,
  notes: sample.notes,
  reels: sample.reels,
  exercises: sample.exercises,
  notifications: sample.notifications,
  links: sample.links,
  meta: sample.meta,
};
// v3: content gained `links` (connected learning). An older cached copy is skipped once.
const CACHE_KEY = 'curiomate:content:v3';
// The app is English only; the server may still list other languages, which the app ignores.
const DEFAULT_LANGUAGES: AppLanguage[] = [
  { code: 'en', name: 'English', native_name: 'English', default: true },
];
const bundledCovers = images.cover as Record<string, AppImage>;

type Ctx = Content & {
  /** 'sample' = bundled demo data, 'cache' = last API copy, 'live' = fresh from the API. */
  source: 'sample' | 'cache' | 'live';
  refreshing: boolean;
  refresh: () => Promise<void>;
  /** Feature flags (see FlagsStore). Unknown flags use the fallback (on by default). */
  flag: (key: string, fallback?: boolean) => boolean;
  languages: AppLanguage[];
  /** In-app messages for this person (empty without a server). */
  messages: InAppMessage[];
  setMessages: (m: InAppMessage[]) => void;
  patchReel: (id: string, patch: Partial<Reel>) => void;
  /** Update one lesson video here so every screen (Library, Home) shows new progress at once. */
  patchVideo: (id: string, patch: Partial<Video>) => void;
  /** Learning paths assigned to this student (sample ones without a server; none when signed out). */
  paths: LearningPath[];
  /** Topics worth another look, from this student's recent quizzes (none without a server or when signed out). */
  weakTopics: WeakTopic[];
  courseById: (id: string) => Course;
  noteById: (id: string) => Note;
  exerciseById: (id: string) => ExerciseSet;
  coverOf: (courseId: string) => AppImage;
};

const ContentContext = createContext<Ctx | null>(null);

const toMap = (keys: string[]) => Object.fromEntries(keys.map((k) => [k, true]));

export function ContentProvider({ children }: { children: React.ReactNode }) {
  const { update, state, signOut, toast } = useApp();
  const { flag, applyServerFlags } = useFlags();

  // Refresh token refused (expired, logged out everywhere, account turned off): sign out here too.
  useEffect(() => {
    session.onExpired = () => {
      update({ saved: {}, liked: {}, notesRead: {}, notifRead: {}, xp: 0, streak: null });
      signOut();
      toast('Please sign in again');
      router.replace('/login');
    };
    return () => {
      session.onExpired = () => {};
    };
  }, [update, signOut, toast]);
  const langRef = useRef(state.language);
  useEffect(() => {
    langRef.current = state.language;
    setRequestLanguage(state.language);
  }, [state.language]);
  const [content, setContent] = useState<Content>(SAMPLE);
  const [source, setSource] = useState<Ctx['source']>('sample');
  const [refreshing, setRefreshing] = useState(false);
  const [languages, setLanguages] = useState<AppLanguage[]>(DEFAULT_LANGUAGES);
  const [messages, setMessages] = useState<InAppMessage[]>([]);
  // With a server, paths come from bootstrap (and its cached copy); the sample path is only for sample mode.
  const [paths, setPaths] = useState<LearningPath[]>(hasApi ? [] : sample.paths);
  const pathsRef = useRef<LearningPath[]>([]);
  const [weakTopics, setWeakTopics] = useState<WeakTopic[]>([]);
  const started = useRef(false);

  const apply = useCallback(
    (data: Bootstrap) => {
      const { me, flags: f, languages: langs, lang: _lang, messages: msgs, ...rest } = data;
      setContent({ ...rest, links: rest.links ?? [], meta: rest.meta ?? {} });
      if (f) applyServerFlags(f);
      setMessages(msgs ?? []);
      const next = me?.paths ?? [];
      // The moment a path is finished: say so once, the first time the app hears it (not on every launch after).
      const before = pathsRef.current;
      const finished = before.length ? next.filter((p) => p.complete && before.some((b) => b.id === p.id && !b.complete)) : [];
      if (finished[0]) toast(`Path finished: ${finished[0].title}. Well done!`);
      pathsRef.current = next;
      setPaths(next);
      setWeakTopics(me?.weakTopics ?? []);
      celebrateBadges(me?.gameRank?.new_badges);
      if (langs?.length) setLanguages(langs);
      setSource('live');
      AsyncStorage.setItem(CACHE_KEY, JSON.stringify({ ...rest, languages: langs, messages: msgs ?? [], paths: next, weakTopics: me?.weakTopics ?? [] })).catch(() => {});
      if (me) {
        update((s) => ({
          name: me.name || s.name,
          stage: me.stage || s.stage,
          interests: me.interests.length ? me.interests : s.interests,
          dailyMin: me.daily_min,
          reminder: me.reminder,
          language: 'en',
          xp: me.xp,
          streak: me.streak,
          saved: toMap(me.saved),
          liked: toMap(me.liked),
          notesRead: toMap(me.notesRead),
          // The server's bests win; a best set offline on this phone stays until the server knows a better one.
          gameBest: me.gameScores ? { ...s.gameBest, ...me.gameScores } : s.gameBest,
          // Older servers leave the key out: keep what the phone has. A server that sends null (flag off) clears it.
          gameRank: me.gameRank === undefined ? s.gameRank : me.gameRank,
          privacy: me.on_leaderboards === undefined ? s.privacy : { ...s.privacy, showProfile: me.on_leaderboards },
          notifRead: Object.fromEntries(rest.notifications.map((n) => [n.id, !!n.read])),
          onboarded: s.onboarded || !!me.name,
        }));
      }
    },
    [update, applyServerFlags, toast],
  );

  const refresh = useCallback(async () => {
    if (!hasApi) return;
    setRefreshing(true);
    try {
      apply(await api.bootstrap(langRef.current));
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
      await loadSession();
      try {
        const raw = await AsyncStorage.getItem(CACHE_KEY);
        if (raw) {
          const cached = JSON.parse(raw) as Content & { languages?: AppLanguage[]; messages?: InAppMessage[]; paths?: LearningPath[]; weakTopics?: WeakTopic[] };
          setContent({ ...cached, links: cached.links ?? [], meta: cached.meta ?? {} });
          setMessages(cached.messages ?? []);
          pathsRef.current = cached.paths ?? [];
          setPaths(cached.paths ?? []);
          setWeakTopics(cached.weakTopics ?? []);
          if (cached.languages?.length) setLanguages(cached.languages);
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

  // Picking another language reloads the content in it (English fills any gaps).
  const prevLang = useRef(state.language);
  useEffect(() => {
    if (prevLang.current !== state.language) refresh();
    prevLang.current = state.language;
  }, [state.language, refresh]);

  const patchReel = useCallback((id: string, patch: Partial<Reel>) => {
    setContent((c) => ({ ...c, reels: c.reels.map((r) => (r.id === id ? { ...r, ...patch } : r)) }));
  }, []);

  const patchVideo = useCallback((id: string, patch: Partial<Video>) => {
    setContent((c) => ({ ...c, videos: c.videos.map((v) => (v.id === id ? { ...v, ...patch } : v)) }));
  }, []);

  const value = useMemo<Ctx>(() => {
    const first = <T,>(list: T[], fallback: T) => list[0] ?? fallback;
    return {
      ...content,
      source,
      refreshing,
      refresh,
      flag,
      languages,
      messages,
      setMessages,
      paths: flag('learning_paths', true) ? paths : [],
      weakTopics: flag('connected_learning', true) ? weakTopics : [],
      patchReel,
      patchVideo,
      courseById: (id) => content.courses.find((c) => c.id === id) ?? first(content.courses, sample.courses[0]),
      noteById: (id) => content.notes.find((n) => n.id === id) ?? first(content.notes, sample.notes[0]),
      exerciseById: (id) => content.exercises.find((e) => e.id === id) ?? first(content.exercises, sample.exercises[0]),
      coverOf: (courseId) => {
        const cover = content.courses.find((c) => c.id === courseId)?.cover;
        if (cover) return { uri: cover };
        return bundledCovers[courseId] ?? images.cover.cpp;
      },
    };
  }, [content, source, refreshing, refresh, patchReel, patchVideo, flag, languages, messages, paths, weakTopics]);

  return <ContentContext.Provider value={value}>{children}</ContentContext.Provider>;
}

export function useContent() {
  const ctx = useContext(ContentContext);
  if (!ctx) throw new Error('useContent must be used inside <ContentProvider>');
  return ctx;
}
