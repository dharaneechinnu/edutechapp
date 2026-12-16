import { Feather } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { router } from '@/lib/router';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, AppState, BackHandler, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Button, IconButton, ProgressBar, Row, Sheet, Txt } from '@/components/ui';
import { PERCENT_SCORING, type ExerciseSet } from '@/data/content';
import { useApp } from '@/store/AppStore';
import { brand } from '@/theme/tokens';
import { ActivityFrame } from './ActivityFrame';
import type { FrameHandle } from './bridge';
import { lmsTheme, mergeText, readLms, type LmsMessage } from './lms';

/** How long a loaded page may take to say it's ready (lms.js says so on load anyway). */
const READY_TIMEOUT_MS = 10000;

/**
 * A custom bundle activity: a reusable template from the CMS catalog, handed this activity's text,
 * payload and the app's theme in lms:init (the LMSBridge contract).
 */
export function CustomActivityScreen({ set, lesson }: { set: ExerciseSet; lesson?: string }) {
  const { colors: c, isDark, state, update } = useApp();
  const insets = useSafeAreaInsets();
  const frame = useRef<FrameHandle | null>(null);
  const [progress, setProgress] = useState(0);
  const [loaded, setLoaded] = useState(false);
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [quit, setQuit] = useState(false);
  const [started] = useState(() => Date.now());
  const submitted = useRef(false);
  const custom = set.custom;

  // Android back asks before leaving, like the quiz.
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      setQuit(true);
      return true;
    });
    return () => sub.remove();
  }, []);

  const sendInit = useCallback(() => {
    if (!custom) return;
    frame.current?.send({
      type: 'init',
      detail: {
        activityId: set.id,
        attemptId: `att_${started}`,
        language: state.language,
        mode: 'learn',
        resumeState: {},
        text: mergeText(state.language, custom.bundle_text, custom.text),
        payload: custom.payload,
        media: {},
        theme: lmsTheme(c, isDark, brand.green),
        // How the game is scored, so it can show "out of 5,000" or "fewest moves wins" itself.
        scoring: custom.scoring ?? PERCENT_SCORING,
      },
    });
  }, [custom, set.id, started, state.language, c, isDark]);

  // First init once the page is ready, then again when the language or theme changes.
  useEffect(() => {
    if (ready) sendInit();
  }, [ready, sendInit]);

  // The page arrived but never said it was ready: offer a retry instead of a spinner forever.
  useEffect(() => {
    if (!loaded || ready || failed) return;
    const t = setTimeout(() => setFailed(true), READY_TIMEOUT_MS);
    return () => clearTimeout(t);
  }, [loaded, ready, failed]);

  // Pause and resume with the app, so timers and sounds in the page stop in the background.
  useEffect(() => {
    const sub = AppState.addEventListener('change', (s) => {
      if (s === 'background') frame.current?.send({ type: 'lms:pause' });
      else if (s === 'active') frame.current?.send({ type: 'lms:resume' });
    });
    return () => sub.remove();
  }, []);

  const onMessage = useCallback(
    (m: LmsMessage) => {
      switch (m.type) {
        case 'ready':
          setReady(true);
          break;
        case 'updateProgress':
          setProgress(m.total > 0 ? Math.min(1, m.current / m.total) : 0);
          break;
        case 'haptic':
          if (m.hapticType === 'notificationSuccess') Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
          else if (m.hapticType === 'notificationError') Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error).catch(() => {});
          else if (m.hapticType === 'notificationWarning') Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning).catch(() => {});
          else if (m.hapticType === 'selection') Haptics.selectionAsync().catch(() => {});
          else Haptics.impactAsync(m.hapticType === 'impactMedium' ? Haptics.ImpactFeedbackStyle.Medium : Haptics.ImpactFeedbackStyle.Light).catch(() => {});
          break;
        case 'playSound':
          // Right/wrong feedback is a vibration here; the app has no sound effects yet.
          if (m.sound === 'correctAnswer') Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
          else if (m.sound === 'wrongAnswer') Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error).catch(() => {});
          break;
        case 'exitReview':
          router.back();
          break;
        case 'submit':
          if (submitted.current) return;
          submitted.current = true;
          {
            // A percent game sends 0-100; a points game its own points, capped at its max. The server also gets a
            // score out of 100 (full marks for a finished "fewest wins" game, where a percent means nothing).
            const sc = custom?.scoring ?? PERCENT_SCORING;
            const value = Math.min(m.rawScore, sc.max);
            const pct = sc.type === 'percent' ? value : sc.better === 'lower' ? (m.status === 'completed' ? 100 : 0) : Math.round((100 * value) / sc.max);
            update({ lastResult: { setId: set.id, score: pct, total: 100, seconds: Math.round((Date.now() - started) / 1000), web: true, status: m.status, ...(sc.type === 'points' ? { points: value } : {}) } });
          }
          router.replace({ pathname: '/result', params: lesson ? { lesson } : {} });
          break;
        default:
          break;
      }
    },
    [set.id, lesson, started, update, custom?.scoring],
  );

  const retry = () => {
    setFailed(false);
    setLoaded(false);
    setReady(false);
    setAttempt((n) => n + 1);
  };

  return (
    <View style={{ flex: 1, backgroundColor: c.bg, paddingTop: insets.top + 8 }}>
      <Row style={{ paddingHorizontal: 16, paddingBottom: 10 }} gap={12}>
        <IconButton icon="x" label="Quit activity" onPress={() => setQuit(true)} />
        <View style={{ flex: 1, gap: 6 }}>
          <Txt variant="title" numberOfLines={1}>{set.title}</Txt>
          <View accessibilityRole="progressbar" accessibilityValue={{ min: 0, max: 100, now: Math.round(progress * 100) }}>
            <ProgressBar value={progress} height={6} color={brand.green} />
          </View>
        </View>
      </Row>

      <View style={{ flex: 1, paddingBottom: insets.bottom }}>
        {!custom?.url ? (
          <Notice icon="wifi-off" title="This activity needs the internet" text="Connect and open it again." />
        ) : failed ? (
          <Notice icon="alert-circle" title="This activity didn't load" text="Check your connection and try again.">
            <Button label="Try again" onPress={retry} style={{ alignSelf: 'stretch', marginTop: 8 }} />
          </Notice>
        ) : (
          <>
            <ActivityFrame<LmsMessage>
              key={attempt}
              url={custom.url}
              config={{ name: state.name, language: state.language, theme: isDark ? 'dark' : 'light' }}
              parse={readLms}
              handle={frame}
              onMessage={onMessage}
              onLoaded={() => setLoaded(true)}
              onFailed={() => setFailed(true)}
            />
            {!ready ? (
              <View pointerEvents="none" style={{ position: 'absolute', inset: 0, alignItems: 'center', justifyContent: 'center', backgroundColor: c.bg }}>
                <ActivityIndicator color={brand.primary} accessibilityLabel="Loading the activity" />
              </View>
            ) : null}
          </>
        )}
      </View>

      <Sheet visible={quit} onClose={() => setQuit(false)} label="Quit activity">
        <Txt variant="h3">Quit this activity?</Txt>
        <Txt muted>You’ll lose your progress in it.</Txt>
        <Row gap={10}>
          <Button label="Keep going" style={{ flex: 1 }} onPress={() => setQuit(false)} />
          <Button label="Quit" variant="outline" style={{ flex: 1 }} onPress={() => { setQuit(false); router.back(); }} />
        </Row>
      </Sheet>
    </View>
  );
}

function Notice({ icon, title, text, children }: { icon: React.ComponentProps<typeof Feather>['name']; title: string; text: string; children?: React.ReactNode }) {
  const { colors: c } = useApp();
  return (
    <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: 32, gap: 8 }}>
      <Feather name={icon} size={36} color={c.muted} />
      <Txt variant="h3" style={{ textAlign: 'center' }}>{title}</Txt>
      <Txt muted style={{ textAlign: 'center' }}>{text}</Txt>
      {children}
    </View>
  );
}
