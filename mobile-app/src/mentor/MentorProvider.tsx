import { router, usePathname } from 'expo-router';
import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { AppState } from 'react-native';
import { hasApi, isAuthed } from '@/api/client';
import { api, type MentorContext, type MentorInfo } from '@/api/endpoints';
import { useApp } from '@/store/AppStore';
import { useContent } from '@/store/ContentStore';

/** Which mentor screen key a route belongs to, and what the learner is looking at there. */
export function screenOf(path: string): { key: string | null; context: MentorContext } {
  const [, first, id] = path.split('/');
  switch (first) {
    case 'courses':
      // The CMS still calls this screen "library" (its mentor screen list), so the key stays.
      return { key: 'library', context: { screen: 'library' } };
    case 'home':
    case 'settings':
    case 'search':
    case 'streak':
    case 'notifications':
      return { key: first, context: { screen: first } };
    case 'course':
      return { key: 'course', context: { screen: 'course', course: id } };
    case 'note':
      return { key: 'note', context: { screen: 'note', note: id } };
    case 'player':
      return { key: 'player', context: { screen: 'player', course: id } };
    case 'certificates':
    case 'certificate':
      return { key: 'certificates', context: { screen: 'certificates' } };
    default:
      return { key: null, context: {} }; // reels, practice, activities, sign-in, onboarding, the mentor itself
  }
}

type Ctx = {
  info: MentorInfo | null;
  /** True when the mentor is on (CMS), a provider works, the learner is signed in, and the flag allows it. */
  available: boolean;
  refresh: () => void;
  /** Open the chat, about what's on screen (or the context given). */
  open: (context?: MentorContext, question?: string) => void;
};

const MentorContextValue = createContext<Ctx>({ info: null, available: false, refresh: () => {}, open: () => {} });
export const useMentor = () => useContext(MentorContextValue);

export function MentorProvider({ children }: { children: React.ReactNode }) {
  const { state } = useApp();
  const { flag } = useContent();
  const pathname = usePathname();
  const [info, setInfo] = useState<MentorInfo | null>(null);

  const refresh = useCallback(() => {
    if (!hasApi) return;
    api.mentor().then(setInfo).catch(() => {});
  }, []);

  // On launch, after signing in or out, and when the app comes back to the front.
  useEffect(() => {
    refresh();
  }, [refresh, state.signedIn]);
  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => s === 'active' && refresh());
    return () => sub.remove();
  }, [refresh]);

  const available = !!info?.enabled && hasApi && isAuthed() && flag('ai_mentor', true);
  const open = useCallback(
    (context?: MentorContext, question?: string) => {
      const ctx = context ?? screenOf(pathname).context;
      const params: Record<string, string> = Object.fromEntries(Object.entries(ctx).filter(([, v]) => !!v)) as Record<string, string>;
      if (question) params.q = question;
      router.push({ pathname: '/mentor', params });
    },
    [pathname],
  );

  const value = useMemo(() => ({ info, available, refresh, open }), [info, available, refresh, open]);
  return <MentorContextValue.Provider value={value}>{children}</MentorContextValue.Provider>;
}
