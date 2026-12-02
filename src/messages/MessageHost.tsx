import { Feather } from '@expo/vector-icons';
import { Image } from 'expo-image';
import * as Linking from 'expo-linking';
import { router, usePathname } from 'expo-router';
import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { Animated, AppState, Modal, Pressable, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { hasApi } from '@/api/client';
import { api, type InAppMessage, type MessageTrigger } from '@/api/endpoints';
import { Button, Txt, type IconName } from '@/components/ui';
import { useApp } from '@/store/AppStore';
import { useLayout } from '@/layout/useLayout';
import { useContent } from '@/store/ContentStore';
import { brand, type Palette } from '@/theme/tokens';

/**
 * In-app messages from the CMS: popups, top banners and full pages.
 * The CMS decides what they say, when they show and to whom, so no app update is needed.
 */

type Fire = (trigger: MessageTrigger, value?: string | number) => void;
const MessagesContext = createContext<Fire>(() => {});

/** Tell the message host something happened, e.g. fire('course_done', 'cpp'). */
export const useMessages = () => useContext(MessagesContext);

const DAY = 20 * 60 * 60 * 1000; // "once a day" = not again within 20 hours
const BATCH_MS = 350; // several triggers at once (app open + Home) → show only the best one
const BANNER_MS = 6000;
// When two match at the same priority, the bigger moment wins.
const RANK: Record<MessageTrigger, number> = { course_done: 6, streak: 5, practice_done: 4, lesson_done: 3, screen: 2, app_open: 1 };
// App routes → screen keys the CMS offers.
const SCREEN_OF = (path: string) =>
  path === '/home' ? 'home' : path === '/library' ? 'library' : path === '/reels' ? 'reels' : path === '/settings' ? 'settings' : path === '/notifications' ? 'notifications' : path.startsWith('/exercise') ? 'practice' : null;
const MAIN = new Set(['home', 'library', 'reels', 'settings']);

const tone = (m: InAppMessage, c: Palette) =>
  ({
    blue: { main: brand.primary, soft: c.sel, text: c.primaryText },
    green: { main: brand.green, soft: c.greenSoft, text: c.greenText },
    orange: { main: brand.orangeBright, soft: c.warm, text: c.orangeText },
    purple: { main: brand.purple, soft: c.purpleSoft, text: c.purpleText },
  })[m.color] ?? { main: brand.primary, soft: c.sel, text: c.primaryText };

function matches(m: InAppMessage, trigger: MessageTrigger, value?: string | number) {
  if (m.trigger !== trigger) return false;
  if (trigger === 'screen') return m.trigger_value === value;
  if (trigger === 'course_done') return !m.trigger_value || m.trigger_value === value;
  if (trigger === 'streak') return Number(value) >= Number(m.trigger_value);
  return true;
}

export function MessagesProvider({ children }: { children: React.ReactNode }) {
  const { state, update } = useApp();
  const { messages, setMessages, source, refreshing } = useContent();
  const pathname = usePathname();
  const [current, setCurrent] = useState<InAppMessage | null>(null);
  const queue = useRef<InAppMessage[]>([]);
  const pending = useRef<InAppMessage[]>([]);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const shownThisSession = useRef(new Set<string>());
  const live = useRef({ messages, seen: state.msgSeen, current });
  useEffect(() => {
    live.current = { messages, seen: state.msgSeen, current };
  });

  const allowed = useCallback((m: InAppMessage) => {
    if (m.test) return true;
    const last = live.current.seen[m.id];
    if (m.frequency === 'once') return !last && !shownThisSession.current.has(m.id);
    if (m.frequency === 'daily') return !last || Date.now() - last > DAY;
    return true;
  }, []);

  const showNext = useCallback(() => {
    let next = queue.current.shift();
    while (next && !allowed(next)) next = queue.current.shift();
    if (!next) return;
    shownThisSession.current.add(next.id);
    update((s) => ({ msgSeen: { ...s.msgSeen, [next.id]: Date.now() } }));
    if (hasApi) api.messageEvent(next.id, 'shown').catch(() => {});
    setCurrent(next);
  }, [allowed, update]);

  const fire = useCallback<Fire>(
    (trigger, value) => {
      const found = live.current.messages.filter((m) => matches(m, trigger, value) && allowed(m));
      if (!found.length) return;
      pending.current.push(...found);
      if (timer.current) return;
      timer.current = setTimeout(() => {
        timer.current = null;
        const best = [...new Map(pending.current.map((m) => [m.id, m])).values()].sort((a, b) => b.priority - a.priority || RANK[b.trigger] - RANK[a.trigger]);
        pending.current = [];
        // One message per moment; a course or streak message may follow the one on screen.
        const top = best[0];
        if (!top) return;
        if (live.current.current) {
          if (RANK[top.trigger] >= RANK.practice_done && !queue.current.some((q) => q.id === top.id)) queue.current.push(top);
          return;
        }
        queue.current.unshift(top);
        showNext();
      }, BATCH_MS);
    },
    [allowed, showNext],
  );

  const close = useCallback(
    (kind: 'clicked' | 'dismissed') => {
      const m = live.current.current;
      if (!m) return;
      if (hasApi) api.messageEvent(m.id, kind).catch(() => {});
      setCurrent(null);
      if (kind === 'clicked' && m.button_link) {
        if (m.button_link.startsWith('/')) router.push(m.button_link as never);
        else Linking.openURL(m.button_link).catch(() => {});
      }
      // Let one close animation finish before the next message, if any.
      setTimeout(showNext, 600);
    },
    [showNext],
  );

  // Messages only count once they come from the server (or its last saved copy, when offline).
  const ready = messages.length > 0 && source !== 'sample' && !refreshing;
  const screen = SCREEN_OF(pathname);

  // App opens: once per session, on a main screen (not during login or onboarding).
  const opened = useRef(false);
  useEffect(() => {
    if (!ready || opened.current || !screen || !MAIN.has(screen)) return;
    opened.current = true;
    fire('app_open');
  }, [ready, screen, fire]);

  // A screen opens.
  useEffect(() => {
    if (ready && screen) fire('screen', screen);
  }, [ready, screen, fire]);

  // The server streak reaches a milestone.
  useEffect(() => {
    if (ready && state.streak) fire('streak', state.streak);
  }, [ready, state.streak, fire]);

  // Coming back to the app after a while picks up new messages without a full refresh.
  const lastFetch = useRef(0);
  useEffect(() => {
    if (!hasApi) return;
    lastFetch.current = Date.now();
    const sub = AppState.addEventListener('change', (s) => {
      if (s !== 'active' || Date.now() - lastFetch.current < 5 * 60 * 1000) return;
      lastFetch.current = Date.now();
      api.messages().then((r) => setMessages(r.messages)).catch(() => {});
    });
    return () => sub.remove();
  }, [setMessages]);

  useEffect(() => () => {
    if (timer.current) clearTimeout(timer.current);
  }, []);

  return (
    <MessagesContext.Provider value={fire}>
      {children}
      {current ? <MessageView m={current} onClick={() => close('clicked')} onDismiss={() => close('dismissed')} /> : null}
    </MessagesContext.Provider>
  );
}

// ---------- drawing ----------

type ViewProps = { m: InAppMessage; onClick: () => void; onDismiss: () => void };

function Art({ m, big }: { m: InAppMessage; big?: boolean }) {
  const { colors: c } = useApp();
  const t = tone(m, c);
  if (m.image) {
    return <Image source={{ uri: m.image }} contentFit="cover" accessibilityIgnoresInvertColors style={{ width: '100%', height: big ? 220 : 140, borderRadius: 20, marginBottom: 6 }} />;
  }
  if (!m.icon || m.icon === 'none') return null;
  const tile = (
    <View style={{ width: big ? 112 : 72, height: big ? 112 : 72, borderRadius: big ? 36 : 24, backgroundColor: big ? t.main : t.soft, alignItems: 'center', justifyContent: 'center' }}>
      <Feather name={m.icon as IconName} size={big ? 50 : 32} color={big ? '#FFFFFF' : t.main} />
    </View>
  );
  // Full page: the icon sits in a soft halo of its colour.
  return big ? (
    <View style={{ width: 200, height: 200, borderRadius: 100, backgroundColor: t.soft, alignItems: 'center', justifyContent: 'center', marginBottom: 10 }}>{tile}</View>
  ) : (
    <View style={{ marginBottom: 6 }}>{tile}</View>
  );
}

function TestTag({ m }: { m: InAppMessage }) {
  const { colors: c } = useApp();
  if (!m.test) return null;
  return (
    <View style={{ alignSelf: 'center', paddingHorizontal: 10, paddingVertical: 3, borderRadius: 10, backgroundColor: c.surface2 }}>
      <Txt variant="caption" muted>Test · only testers see this</Txt>
    </View>
  );
}

function Actions({ m, onClick, onDismiss }: ViewProps) {
  const { colors: c } = useApp();
  const t = tone(m, c);
  return (
    <View style={{ alignSelf: 'stretch', gap: 6, marginTop: 10 }}>
      {m.button_label && m.button_link ? <Button label={m.button_label} onPress={onClick} style={{ backgroundColor: t.main }} /> : null}
      <Button label={m.dismiss_label || (m.button_label ? 'Not now' : 'Close')} variant="ghost" onPress={onDismiss} style={{ height: 48 }} />
    </View>
  );
}

function MessageView(props: ViewProps) {
  if (props.m.style === 'banner') return <Banner {...props} />;
  if (props.m.style === 'page') return <FullPage {...props} />;
  return <Popup {...props} />;
}

function Popup(props: ViewProps) {
  const { m, onDismiss } = props;
  const { colors: c } = useApp();
  return (
    <Modal transparent animationType="fade" visible onRequestClose={onDismiss} statusBarTranslucent>
      <View style={{ flex: 1, backgroundColor: c.overlay, justifyContent: 'center', alignItems: 'center', padding: 24 }}>
        <View accessibilityViewIsModal style={{ width: '100%', maxWidth: 440, backgroundColor: c.surface, borderRadius: 28, padding: 22, paddingBottom: 12, alignItems: 'center', gap: 8 }}>
          <TestTag m={m} />
          <Art m={m} />
          <Txt variant="h2" style={{ textAlign: 'center' }} accessibilityRole="header">{m.title}</Txt>
          {m.body ? <Txt muted style={{ textAlign: 'center' }}>{m.body}</Txt> : null}
          <Actions {...props} />
        </View>
      </View>
    </Modal>
  );
}

function FullPage(props: ViewProps) {
  const { m, onDismiss } = props;
  const { colors: c } = useApp();
  const insets = useSafeAreaInsets();
  // Wide windows keep the text and buttons in a readable column instead of edge to edge.
  const column = { width: '100%', maxWidth: 560, alignSelf: 'center' } as const;
  return (
    <Modal animationType="slide" visible onRequestClose={onDismiss} statusBarTranslucent>
      <View style={{ flex: 1, backgroundColor: c.bg }}>
        <Pressable onPress={onDismiss} accessibilityRole="button" accessibilityLabel="Close" hitSlop={12} style={{ position: 'absolute', top: insets.top + 12, right: 16, zIndex: 2, width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center', backgroundColor: c.surface }}>
          <Feather name="x" size={22} color={c.text} />
        </Pressable>
        <ScrollView contentContainerStyle={[{ flexGrow: 1, justifyContent: 'center', alignItems: 'center', paddingHorizontal: 28, paddingTop: insets.top + 40, gap: 12 }, column]}>
          <TestTag m={m} />
          <Art m={m} big />
          <Txt variant="display" style={{ textAlign: 'center', fontSize: 32, lineHeight: 38 }} accessibilityRole="header">{m.title}</Txt>
          {m.body ? <Txt muted style={{ textAlign: 'center', fontSize: 17, lineHeight: 25 }}>{m.body}</Txt> : null}
        </ScrollView>
        <View style={[{ paddingHorizontal: 24, paddingBottom: insets.bottom + 12 }, column]}>
          <Actions {...props} />
        </View>
      </View>
    </Modal>
  );
}

function Banner({ m, onClick, onDismiss }: ViewProps) {
  const { colors: c } = useApp();
  const insets = useSafeAreaInsets();
  const t = tone(m, c);
  const y = useState(() => new Animated.Value(-160))[0];
  const hasLink = !!(m.button_label && m.button_link);
  const { wide } = useLayout();

  useEffect(() => {
    Animated.spring(y, { toValue: 0, useNativeDriver: true, friction: 9 }).start();
    const hide = setTimeout(onDismiss, BANNER_MS);
    return () => clearTimeout(hide);
  }, [y, onDismiss]);

  return (
    <Animated.View
      accessibilityLiveRegion="polite"
      style={{ position: 'absolute', ...(wide ? { right: 24, width: 420, top: 20 } : { left: 12, right: 12, top: insets.top + 8 }), transform: [{ translateY: y }], zIndex: 50, elevation: 12 }}
    >
      <Pressable
        onPress={hasLink ? onClick : undefined}
        accessibilityRole={hasLink ? 'button' : 'text'}
        style={{ flexDirection: 'row', gap: 12, alignItems: 'center', backgroundColor: c.surface, borderRadius: 18, padding: 12, paddingRight: 44, borderLeftWidth: 5, borderLeftColor: t.main, shadowColor: '#000', shadowOpacity: 0.16, shadowRadius: 18, shadowOffset: { width: 0, height: 8 } }}
      >
        {m.image ? (
          <Image source={{ uri: m.image }} contentFit="cover" style={{ width: 44, height: 44, borderRadius: 12 }} />
        ) : m.icon && m.icon !== 'none' ? (
          <View style={{ width: 40, height: 40, borderRadius: 12, backgroundColor: t.soft, alignItems: 'center', justifyContent: 'center' }}>
            <Feather name={m.icon as IconName} size={20} color={t.main} />
          </View>
        ) : null}
        <View style={{ flex: 1, gap: 2 }}>
          <Txt variant="title" numberOfLines={2}>{m.test ? `[Test] ${m.title}` : m.title}</Txt>
          {m.body ? <Txt variant="caption" muted numberOfLines={2}>{m.body}</Txt> : null}
          {hasLink ? <Txt variant="caption" color={t.text} style={{ fontWeight: '700', marginTop: 2 }}>{m.button_label} →</Txt> : null}
        </View>
        <Pressable onPress={onDismiss} accessibilityRole="button" accessibilityLabel="Close" hitSlop={10} style={{ position: 'absolute', right: 10, top: 10, width: 28, height: 28, alignItems: 'center', justifyContent: 'center' }}>
          <Feather name="x" size={18} color={c.muted} />
        </Pressable>
      </Pressable>
    </Animated.View>
  );
}
