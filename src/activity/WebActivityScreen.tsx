import { Feather } from '@expo/vector-icons';
import { router } from '@/lib/router';
import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, BackHandler, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Button, IconButton, ProgressBar, Row, Sheet, Txt } from '@/components/ui';
import type { ExerciseSet } from '@/data/content';
import { useApp } from '@/store/AppStore';
import { brand } from '@/theme/tokens';
import { ActivityFrame } from './ActivityFrame';
import type { ActivityMessage } from './bridge';

/** An Interactive activity made in the CMS (HTML, CSS, JS), played in a WebView on Android and iOS. */
export function WebActivityScreen({ set, lesson }: { set: ExerciseSet; lesson?: string }) {
  const { colors: c, isDark, state, update } = useApp();
  const insets = useSafeAreaInsets();
  const [progress, setProgress] = useState(0);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [attempt, setAttempt] = useState(0);
  const [quit, setQuit] = useState(false);
  const [started] = useState(() => Date.now());

  // Android back button asks before leaving, like the quiz.
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      setQuit(true);
      return true;
    });
    return () => sub.remove();
  }, []);

  const onMessage = useCallback(
    (m: ActivityMessage) => {
      if (m.type === 'progress') setProgress(m.value);
      else if (m.type === 'ready') setLoading(false);
      else if (m.type === 'close') router.back();
      else if (m.type === 'complete') {
        // seconds from the app's own clock, so a page can't claim a different time
        update({ lastResult: { setId: set.id, score: m.score, total: m.total, seconds: Math.round((Date.now() - started) / 1000), web: true } });
        router.replace({ pathname: '/result', params: lesson ? { lesson } : {} });
      }
    },
    [set.id, lesson, started, update],
  );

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
        {!set.bundle_url ? (
          <Notice icon="wifi-off" title="This activity needs the internet" text="Connect and open it again." />
        ) : failed ? (
          <Notice icon="alert-circle" title="This activity didn't load" text="Check your connection and try again.">
            <Button label="Try again" onPress={() => (setFailed(false), setLoading(true), setAttempt((n) => n + 1))} style={{ alignSelf: 'stretch', marginTop: 8 }} />
          </Notice>
        ) : (
          <>
            <ActivityFrame
              key={attempt}
              url={set.bundle_url}
              config={{ name: state.name, language: state.language, theme: isDark ? 'dark' : 'light' }}
              onMessage={onMessage}
              onLoaded={() => setLoading(false)}
              onFailed={() => setFailed(true)}
            />
            {loading ? (
              <View pointerEvents="none" style={{ position: 'absolute', inset: 0, alignItems: 'center', justifyContent: 'center', backgroundColor: c.bg }}>
                <ActivityIndicator color={brand.primary} />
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
