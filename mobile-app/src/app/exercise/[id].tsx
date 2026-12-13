import { Feather } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { useLocalSearchParams } from 'expo-router';
import { router } from '@/lib/router';
import React, { useEffect, useState } from 'react';
import { Animated, Pressable, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Button, IconButton, ProgressBar, Row, Sheet, Txt, useReducedMotion } from '@/components/ui';
import { WebActivityScreen } from '@/activity/WebActivityScreen';
import { CustomActivityScreen } from '@/activity/CustomActivityScreen';
import type { ExerciseSet } from '@/data/content';
import { useContent } from '@/store/ContentStore';
import { useApp } from '@/store/AppStore';
import { brand, font } from '@/theme/tokens';

export default function Exercise() {
  const { id, lesson } = useLocalSearchParams<{ id: string; lesson?: string }>();
  const { exerciseById } = useContent();
  const set = exerciseById(id ?? 'cpp');
  // Interactive activities and custom bundles from the CMS play in a WebView; the rest are question sets.
  if (set.type === 'web') return <WebActivityScreen set={set} lesson={lesson} />;
  if (set.type === 'custom') return <CustomActivityScreen set={set} lesson={lesson} />;
  return <Quiz set={set} lesson={lesson} />;
}

function Quiz({ set, lesson }: { set: ExerciseSet; lesson?: string }) {
  const { colors: c, update } = useApp();
  const insets = useSafeAreaInsets();
  const [i, setI] = useState(0);
  const [pick, setPick] = useState<number | null>(null);
  const [checked, setChecked] = useState(false);
  const [score, setScore] = useState(0);
  const [answers, setAnswers] = useState<number[]>([]);
  const [quit, setQuit] = useState(false);
  const [started] = useState(() => Date.now());
  const panel = useState(() => new Animated.Value(0))[0];
  const shake = useState(() => new Animated.Value(0))[0];
  const reduced = useReducedMotion();

  const q = set.questions[i];
  const right = pick === q.answer;
  const last = i === set.questions.length - 1;

  useEffect(() => {
    Animated.spring(panel, { toValue: checked ? 1 : 0, useNativeDriver: true, friction: 8 }).start();
  }, [checked, panel]);

  const check = () => {
    if (pick === null) return;
    setChecked(true);
    setAnswers((a) => [...a, pick]);
    if (right) {
      setScore((s) => s + 1);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    } else {
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error).catch(() => {});
      if (!reduced) Animated.sequence(
        [10, -10, 7, -7, 0].map((v) => Animated.timing(shake, { toValue: v, duration: 55, useNativeDriver: true })),
      ).start();
    }
  };

  const next = () => {
    if (last) {
      const final = score; // already includes this answer
      update({ lastResult: { setId: set.id, score: final, total: set.questions.length, seconds: Math.round((Date.now() - started) / 1000), answers } });
      router.replace({ pathname: '/result', params: lesson ? { lesson } : {} });
      return;
    }
    setI(i + 1);
    setPick(null);
    setChecked(false);
  };

  const optionStyle = (k: number) => {
    const chosen = pick === k;
    if (checked && k === q.answer) return { borderColor: brand.green, backgroundColor: c.greenSoft };
    if (checked && chosen) return { borderColor: c.danger, backgroundColor: c.dangerSoft, borderStyle: 'dashed' as const };
    if (chosen) return { borderColor: brand.primary, backgroundColor: c.sel };
    return { borderColor: c.line, backgroundColor: c.surface };
  };

  return (
    <View style={{ flex: 1, backgroundColor: c.bg, paddingTop: insets.top + 8 }}>
      <Row style={{ paddingHorizontal: 16 }} gap={12}>
        <IconButton icon="x" label="Quit practice" onPress={() => setQuit(true)} />
        <View style={{ flex: 1 }} accessibilityRole="progressbar" accessibilityValue={{ min: 0, max: set.questions.length, now: i + (checked ? 1 : 0) }}>
          <ProgressBar value={(i + (checked ? 1 : 0)) / set.questions.length} height={8} color={brand.route} />
          <Txt variant="caption" muted numberOfLines={1} style={{ marginTop: 4 }}>{set.title}</Txt>
        </View>
        <Txt variant="title" muted>{i + 1}/{set.questions.length}</Txt>
      </Row>

      <ScrollView contentContainerStyle={{ padding: 22, paddingBottom: 220 }}>
        <Animated.View style={{ transform: [{ translateX: shake }] }}>
          <Txt variant="h1" style={{ fontSize: 26, lineHeight: 38 }}>{q.q}</Txt>

          {q.kind === 'mcq' && q.code ? (
            <View style={{ marginTop: 18, borderRadius: 12, backgroundColor: brand.board, padding: 16, gap: 4 }}>
              {q.code.map((l, k) => <Txt key={k} style={{ color: '#E8ECEF', fontFamily: 'monospace', fontSize: 15 }}>{l}</Txt>)}
            </View>
          ) : null}

          {q.kind === 'fill' ? (
            <View style={{ marginTop: 18, borderRadius: 12, backgroundColor: brand.board, padding: 18, flexDirection: 'row', alignItems: 'center', flexWrap: 'wrap' }}>
              <Txt style={{ color: '#E8ECEF', fontFamily: 'monospace', fontSize: 16 }}>{q.before}</Txt>
              <View style={{ minWidth: 44, height: 34, marginHorizontal: 4, paddingHorizontal: 8, borderRadius: 8, borderWidth: 2, borderStyle: pick === null ? 'dashed' : 'solid', borderColor: pick === null ? '#6B7580' : checked ? (right ? '#5FD1A4' : '#FF9A8C') : brand.led, alignItems: 'center', justifyContent: 'center' }}>
                <Txt style={{ color: '#FFFFFF', fontFamily: 'monospace', fontSize: 16 }}>{pick === null ? ' ' : q.options[pick]}</Txt>
              </View>
              <Txt style={{ color: '#E8ECEF', fontFamily: 'monospace', fontSize: 16 }}>{q.after}</Txt>
            </View>
          ) : null}
        </Animated.View>

        <View style={q.kind === 'mcq' ? { marginTop: 22, gap: 10 } : { marginTop: 22, gap: 10, flexDirection: 'row', flexWrap: 'wrap' }} accessibilityRole="radiogroup">
          {q.options.map((o, k) => (
            <Pressable
              key={o}
              disabled={checked}
              onPress={() => {
                setPick(k);
                Haptics.selectionAsync().catch(() => {});
              }}
              accessibilityRole="radio"
              accessibilityState={{ checked: pick === k, disabled: checked }}
              style={[
                { minHeight: 58, borderRadius: 14, borderWidth: 2, paddingHorizontal: 16, flexDirection: 'row', alignItems: 'center', gap: 12 },
                q.kind === 'mcq' ? null : { flexGrow: 1, flexBasis: q.kind === 'tf' ? '45%' : '28%', justifyContent: 'center' },
                optionStyle(k),
              ]}
            >
              {q.kind === 'mcq' ? (
                <View style={{ width: 28, height: 28, borderRadius: 9, borderWidth: 1.5, borderColor: c.line, alignItems: 'center', justifyContent: 'center' }}>
                  <Txt variant="caption" style={{ fontFamily: font.bold }}>{String.fromCharCode(65 + k)}</Txt>
                </View>
              ) : null}
              <Txt variant="bodyStrong" style={[{ fontSize: 16 }, q.kind === 'fill' ? { fontFamily: 'monospace' } : null, q.kind === 'mcq' ? { flex: 1 } : null]}>{o}</Txt>
              {checked && k === q.answer ? <Feather name="check" size={20} color={c.greenText} accessibilityLabel="Correct answer" /> : null}
              {checked && pick === k && k !== q.answer ? <Feather name="x" size={20} color={c.danger} accessibilityLabel="Your answer, wrong" /> : null}
            </Pressable>
          ))}
        </View>
      </ScrollView>

      {/* Bottom: check button, then feedback panel */}
      <View style={{ position: 'absolute', left: 0, right: 0, bottom: 0 }}>
        <Animated.View
          style={{
            backgroundColor: checked ? (right ? c.greenSoft : c.dangerSoft) : c.bg,
            paddingHorizontal: 20,
            paddingTop: 16,
            paddingBottom: insets.bottom + 16,
            gap: 12,
            borderTopLeftRadius: 16,
            borderTopRightRadius: 16,
          }}
        >
          {checked ? (
            <Animated.View style={{ gap: 4, opacity: panel, transform: [{ translateY: panel.interpolate({ inputRange: [0, 1], outputRange: [16, 0] }) }] }} accessibilityLiveRegion="polite">
              <Row gap={8}>
                <Feather name={right ? 'check-circle' : 'x-circle'} size={22} color={right ? c.greenText : c.danger} />
                <Txt variant="h3" color={right ? c.greenText : c.danger}>{right ? 'Correct!' : `Answer: ${q.options[q.answer]}`}</Txt>
              </Row>
              <Txt color={right ? c.greenText : c.danger}>{q.why}</Txt>
            </Animated.View>
          ) : null}
          {checked ? (
            <Button label={last ? 'See result' : 'Continue'} onPress={next} />
          ) : (
            <Button label="Check" disabled={pick === null} onPress={check} />
          )}
        </Animated.View>
      </View>

      <Sheet visible={quit} onClose={() => setQuit(false)} label="Quit practice">
        <Txt variant="h3">Quit this practice?</Txt>
        <Txt muted>You’ll lose progress on this set.</Txt>
        <Row gap={10}>
          <Button label="Keep going" style={{ flex: 1 }} onPress={() => setQuit(false)} />
          <Button label="Quit" variant="outline" style={{ flex: 1 }} onPress={() => { setQuit(false); router.back(); }} />
        </Row>
      </Sheet>
    </View>
  );
}
