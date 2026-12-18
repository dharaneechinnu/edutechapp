import AsyncStorage from '@react-native-async-storage/async-storage';
import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { useColorScheme } from 'react-native';
import type { GameRank, GameResult } from '@/api/endpoints';
import { streakDays } from '@/data/content';
import { dayKey } from '@/lib/progress';
import { dark, light, type Palette } from '@/theme/tokens';

export type ToastTone = 'success' | 'info' | 'blocked';
export type ThemePref = 'system' | 'light' | 'dark';
export type DownloadState = 'loading' | 'done';

export type AppState = {
  hydrated: boolean;
  signedIn: boolean;
  onboarded: boolean;
  phone: string;
  name: string;
  stage: string | null;
  interests: string[];
  dailyMin: number;
  reminder: string;
  themePref: ThemePref;
  saved: Record<string, boolean>; // keys: c:<course> v:<video> n:<note> r:<reel>
  liked: Record<string, boolean>;
  notesRead: Record<string, boolean>;
  downloads: Record<string, DownloadState>;
  notifRead: Record<string, boolean>;
  notifOn: boolean;
  language: string;
  privacy: { showProfile: boolean; personalised: boolean; analytics: boolean };
  freezeOn: boolean;
  practisedToday: boolean;
  xp: number;
  /** Day streak from the server; null in offline demo mode. */
  streak: number | null;
  lastResult: { setId: string; score: number; total: number; seconds: number; answers?: number[]; web?: boolean; points?: number; status?: 'completed' | 'expired' | 'abandoned'; game?: GameResult } | null;
  /** My best score per game ({activity id: best}), from the server and from games finished on this phone. */
  gameBest: Record<string, number>;
  /** My place by total score across all games, for the top bar. Null before a first game, or with leaderboards off. */
  gameRank: GameRank | null;
  /** In-app message id → when this phone last showed it (for "once" and "daily"). */
  msgSeen: Record<string, number>;
  /** The "swipe up" hint on Reels shows until the learner has swiped once. */
  reelHintSeen: boolean;
  /** What the learner did today on this phone: steps finished and seconds spent. Resets when the day changes (see `todayOf`). */
  today: { day: string; steps: number; sec: number };
};

/** Today's counters, zeroed when the saved ones are from an earlier day. */
export const todayOf = (s: Pick<AppState, 'today'>) => (s.today.day === dayKey() ? s.today : { day: dayKey(), steps: 0, sec: 0 });

const initial: AppState = {
  hydrated: false,
  signedIn: false,
  onboarded: false,
  phone: '',
  name: '',
  stage: null,
  interests: [],
  dailyMin: 10,
  reminder: 'evening',
  themePref: 'system',
  saved: { 'c:ds': true, 'v:v4': true, 'n:d1': true, 'r:r2': true, 'r:r5': true },
  liked: {},
  notesRead: {},
  downloads: { d2: 'done' },
  notifRead: {},
  notifOn: true,
  language: 'en',
  privacy: { showProfile: true, personalised: true, analytics: false },
  freezeOn: false,
  practisedToday: false,
  xp: 180,
  streak: null,
  lastResult: null,
  gameBest: {},
  gameRank: null,
  msgSeen: {},
  reelHintSeen: false,
  today: { day: '', steps: 0, sec: 0 },
};

const STORAGE_KEY = 'curiomate:state:v1';
// Fields that survive an app restart.
const PERSISTED: (keyof AppState)[] = [
  'signedIn', 'onboarded', 'phone', 'name', 'stage', 'interests', 'dailyMin', 'reminder', 'themePref', 'saved', 'liked', 'gameBest', 'gameRank',
  'notesRead', 'downloads', 'notifRead', 'notifOn', 'language', 'privacy', 'freezeOn', 'xp', 'streak', 'msgSeen',
  'reelHintSeen', 'today',
];

type Ctx = {
  state: AppState;
  update: (patch: Partial<AppState> | ((s: AppState) => Partial<AppState>)) => void;
  toggle: (field: 'saved' | 'liked' | 'notesRead' | 'notifRead', key: string) => boolean;
  signOut: () => void;
  deleteAccount: () => void;
  colors: Palette;
  isDark: boolean;
  /** success (default): something saved or done; info: neutral news; blocked: the action can't happen yet. */
  toast: (msg: string, tone?: ToastTone) => void;
  toastMsg: string | null;
  toastTone: ToastTone;
};

const AppContext = createContext<Ctx | null>(null);

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<AppState>(initial);
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [toastTone, setToastTone] = useState<ToastTone>('success');
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const system = useColorScheme();

  useEffect(() => {
    AsyncStorage.getItem(STORAGE_KEY)
      .then((raw) => {
        const saved = raw ? (JSON.parse(raw) as Partial<AppState>) : {};
        // The app is English only; older installs may still have another language saved.
        saved.language = 'en';
        setState((s) => ({ ...s, ...saved, hydrated: true }));
      })
      .catch(() => setState((s) => ({ ...s, hydrated: true })));
  }, []);

  useEffect(() => {
    if (!state.hydrated) return;
    const out: Partial<AppState> = {};
    for (const k of PERSISTED) (out as Record<string, unknown>)[k] = state[k];
    AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(out)).catch(() => {});
  }, [state]);

  const update = useCallback<Ctx['update']>((patch) => {
    setState((s) => ({ ...s, ...(typeof patch === 'function' ? patch(s) : patch) }));
  }, []);

  const stateRef = useRef(state);
  useEffect(() => {
    stateRef.current = state;
  }, [state]);

  const toggle = useCallback<Ctx['toggle']>((field, key) => {
    const next = !stateRef.current[field][key];
    setState((s) => ({ ...s, [field]: { ...s[field], [key]: next } }));
    return next;
  }, []);

  const toast = useCallback((msg: string, tone: ToastTone = 'success') => {
    if (toastTimer.current) clearTimeout(toastTimer.current);
    setToastTone(tone);
    setToastMsg(msg);
    toastTimer.current = setTimeout(() => setToastMsg(null), 2200);
  }, []);

  const signOut = useCallback(() => {
    setState((s) => ({ ...s, signedIn: false, phone: '' }));
  }, []);

  const deleteAccount = useCallback(() => {
    setState({ ...initial, hydrated: true, saved: {}, downloads: {}, xp: 0, themePref: state.themePref });
  }, [state.themePref]);

  const isDark = state.themePref === 'system' ? system === 'dark' : state.themePref === 'dark';
  const colors = isDark ? dark : light;

  const value = useMemo(
    () => ({ state, update, toggle, signOut, deleteAccount, colors, isDark, toast, toastMsg, toastTone }),
    [state, update, toggle, signOut, deleteAccount, colors, isDark, toast, toastMsg, toastTone],
  );
  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside <AppProvider>');
  return ctx;
}

export const useColors = () => useApp().colors;

/** Server streak when signed in to the API; the demo streak otherwise. */
export function useStreak() {
  const { state } = useApp();
  return state.streak ?? streakDays(state.practisedToday);
}
