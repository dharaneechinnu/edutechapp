import { Feather } from '@expo/vector-icons';
import { router, useLocalSearchParams } from 'expo-router';
import React, { useEffect, useRef, useState } from 'react';
import { Animated, View } from 'react-native';
import Svg, { Circle } from 'react-native-svg';
import { Button, Card, Row, Screen, Txt, type IconName } from '@/components/ui';
import { NARROW } from '@/layout/useLayout';
import { useActions } from '@/store/actions';
import { useContent } from '@/store/ContentStore';
import { useApp, useStreak } from '@/store/AppStore';
import { brand, font } from '@/theme/tokens';

const AnimatedCircle = Animated.createAnimatedComponent(Circle);
const R = 70;
const LEN = 2 * Math.PI * R;

export default function Result() {
  const { colors: c, state } = useApp();
  const { exerciseById } = useContent();
  const learn = useActions();
  const streak = useStreak();
  const { lesson } = useLocalSearchParams<{ lesson?: string }>();
  const r = state.lastResult ?? { setId: 'cpp', score: 3, total: 4, seconds: 95 };
  const set = exerciseById(r.setId);
  const pct = r.score / r.total;
  // Interactive activities give their XP for finishing, the first time.
  const earned = r.web ? (set.status === 'Done' ? 0 : set.xp) : Math.round(set.xp * pct);
  const ring = useState(() => new Animated.Value(0))[0];
  const pop = useState(() => new Animated.Value(0))[0];
  const applied = useRef(false);

  useEffect(() => {
    if (!applied.current) {
      applied.current = true;
      if (r.web) learn.finishWebActivity(set.id, r.score, r.total, r.seconds, earned);
      else learn.finishPractice(set.id, r.answers ?? [], r.seconds, earned);
      learn.lessonDone(lesson);
    }
    Animated.parallel([
      Animated.timing(ring, { toValue: pct, duration: 900, delay: 200, useNativeDriver: false }),
      Animated.spring(pop, { toValue: 1, useNativeDriver: true, friction: 6, delay: 100 }),
    ]).start();
    // Run once per result screen.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const title = pct === 1 ? 'Perfect score!' : pct >= 0.5 ? 'Nice work!' : 'Keep practising';
  const stats: { icon: IconName; v: string; l: string; bg: string; fg: string }[] = [
    { icon: 'award', v: `+${earned}`, l: 'XP earned', bg: c.sel, fg: c.primaryText },
    { icon: 'target', v: `${Math.round(pct * 100)}%`, l: 'Accuracy', bg: c.greenSoft, fg: c.greenText },
    { icon: 'clock', v: `${Math.floor(r.seconds / 60)}:${String(r.seconds % 60).padStart(2, '0')}`, l: 'Time', bg: c.purpleSoft, fg: c.purpleText },
  ];

  return (
    <Screen maxWidth={NARROW} scroll={false} contentStyle={{ paddingTop: 70 }}>
      <Animated.View style={{ alignItems: 'center', transform: [{ scale: pop.interpolate({ inputRange: [0, 1], outputRange: [0.7, 1] }) }], opacity: pop }}>
        <View style={{ width: 170, height: 170, alignItems: 'center', justifyContent: 'center' }}>
          <Svg width={170} height={170} style={{ position: 'absolute', transform: [{ rotate: '-90deg' }] }}>
            <Circle cx={85} cy={85} r={R} stroke={c.lineSoft} strokeWidth={12} fill="none" />
            <AnimatedCircle
              cx={85}
              cy={85}
              r={R}
              stroke={pct >= 0.5 ? brand.green : brand.orange}
              strokeWidth={12}
              fill="none"
              strokeLinecap="round"
              strokeDasharray={`${LEN} ${LEN}`}
              strokeDashoffset={ring.interpolate({ inputRange: [0, 1], outputRange: [LEN, 0] })}
            />
          </Svg>
          <Txt variant="display" style={{ fontSize: 40, lineHeight: 44 }}>{r.score}/{r.total}</Txt>
          <Txt variant="caption" muted>correct</Txt>
        </View>
        <Txt variant="h1" style={{ marginTop: 18 }}>{title}</Txt>
        <Txt muted style={{ marginTop: 4 }}>{set.title}</Txt>
      </Animated.View>

      <Row gap={8} style={{ marginTop: 28 }}>
        {stats.map((s) => (
          <View key={s.l} style={{ flex: 1, height: 96, borderRadius: 20, backgroundColor: s.bg, alignItems: 'center', justifyContent: 'center', gap: 4 }}>
            <Feather name={s.icon} size={18} color={s.fg} />
            <Txt variant="h3" color={s.fg}>{s.v}</Txt>
            <Txt variant="caption" color={s.fg}>{s.l}</Txt>
          </View>
        ))}
      </Row>

      <Card style={{ marginTop: 14, padding: 14, flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <View style={{ width: 40, height: 40, borderRadius: 13, backgroundColor: brand.orange, alignItems: 'center', justifyContent: 'center' }}>
          <Feather name="zap" size={19} color="#FFFFFF" />
        </View>
        <View style={{ flex: 1 }}>
          <Txt variant="title">Streak safe for today</Txt>
          <Txt variant="caption" muted>{streak} {streak === 1 ? 'day' : 'days'} and counting</Txt>
        </View>
        <Txt variant="h3" color={c.orangeText} style={{ fontFamily: font.display }}>{streak}</Txt>
      </Card>

      <View style={{ flex: 1 }} />
      <Row gap={10}>
        <Button label="Retry" variant="outline" icon="rotate-ccw" style={{ flex: 1 }} onPress={() => router.replace(`/exercise/${set.id}`)} />
        <Button label="Done" style={{ flex: 1.4 }} onPress={() => (router.canGoBack() ? router.back() : router.replace('/home'))} />
      </Row>
    </Screen>
  );
}
