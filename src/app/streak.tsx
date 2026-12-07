import { Feather } from '@expo/vector-icons';
import { router } from '@/lib/router';
import React, { useEffect, useState } from 'react';
import { Animated, Switch, View } from 'react-native';
import { BackHeader, Button, Card, FadeIn, Row, Screen, Txt, type IconName } from '@/components/ui';
import { NARROW } from '@/layout/useLayout';
import { weekMinutes } from '@/data/content';
import { useApp, useStreak } from '@/store/AppStore';
import { useContent } from '@/store/ContentStore';
import { brand, font } from '@/theme/tokens';

const DAYS = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];
const TODAY = 3;
// Last 5 weeks of activity (minutes), oldest first. Today is the 4th cell of the last row.
const HEAT = [
  [0, 6, 12, 0, 0, 3, 0],
  [8, 0, 0, 14, 10, 0, 0],
  [0, 5, 9, 18, 0, 0, 7],
  [10, 12, 0, 0, 6, 0, 0],
  [...weekMinutes],
];

const MILESTONES: { days: number; label: string; icon: IconName }[] = [
  { days: 3, label: 'Spark', icon: 'zap' },
  { days: 7, label: 'One week', icon: 'star' },
  { days: 30, label: 'Habit', icon: 'award' },
  { days: 100, label: 'Legend', icon: 'shield' },
];

export default function Streak() {
  const { colors: c, isDark, state, update, toast } = useApp();
  const days = useStreak();
  const { flag } = useContent();
  const flame = useState(() => new Animated.Value(0))[0];
  useEffect(() => {
    Animated.loop(
      Animated.sequence([
        Animated.timing(flame, { toValue: 1, duration: 900, useNativeDriver: true }),
        Animated.timing(flame, { toValue: 0, duration: 900, useNativeDriver: true }),
      ]),
    ).start();
  }, [flame]);

  const heat = (m: number) => {
    if (m === 0) return c.lineSoft;
    if (m < 8) return isDark ? '#4A3517' : '#FEDDB8';
    if (m < 14) return brand.orangeBright;
    return brand.orange;
  };

  return (
    <Screen maxWidth={NARROW}>
      <BackHeader title="Streak" />

      <FadeIn>
        <View style={{ borderRadius: 28, backgroundColor: brand.orange, padding: 22, marginTop: 6, overflow: 'hidden' }}>
          <Row style={{ justifyContent: 'space-between' }}>
            <View>
              <Txt variant="display" color="#FFFFFF" style={{ fontSize: 56, lineHeight: 60 }}>{days}</Txt>
              <Txt variant="title" color="#FFFFFF">day streak</Txt>
            </View>
            <Animated.View style={{ transform: [{ scale: flame.interpolate({ inputRange: [0, 1], outputRange: [1, 1.12] }) }, { translateY: flame.interpolate({ inputRange: [0, 1], outputRange: [0, -4] }) }] }}>
              <View style={{ width: 84, height: 84, borderRadius: 28, backgroundColor: 'rgba(255,255,255,0.2)', alignItems: 'center', justifyContent: 'center' }}>
                <Feather name="zap" size={44} color="#FFFFFF" />
              </View>
            </Animated.View>
          </Row>
          <Row gap={6} style={{ marginTop: 18 }}>
            {DAYS.map((d, i) => {
              const done = i < TODAY ? weekMinutes[i] > 0 : i === TODAY && state.practisedToday;
              const today = i === TODAY;
              return (
                <View key={i} style={{ flex: 1, alignItems: 'center', gap: 6 }}>
                  <View style={{ width: 34, height: 34, borderRadius: 17, backgroundColor: done ? '#FFFFFF' : 'rgba(255,255,255,0.18)', borderWidth: today ? 2 : 0, borderColor: '#FFFFFF', alignItems: 'center', justifyContent: 'center' }}>
                    {done ? <Feather name="check" size={16} color={brand.orange} /> : null}
                  </View>
                  <Txt variant="caption" color="#FFFFFF" style={{ fontFamily: today ? font.bold : font.medium }}>{d}</Txt>
                </View>
              );
            })}
          </Row>
        </View>
      </FadeIn>

      {!state.practisedToday ? (
        <FadeIn delay={60}>
          <Card style={{ marginTop: 14, padding: 16, gap: 12 }}>
            <Txt variant="title">Practise 5 minutes to keep it going</Txt>
            <Button label="Practise now" icon="zap" onPress={() => router.push('/exercise/cpp')} />
          </Card>
        </FadeIn>
      ) : (
        <View style={{ marginTop: 14, borderRadius: 18, backgroundColor: c.greenSoft, padding: 14, flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <Feather name="check-circle" size={20} color={c.greenText} />
          <Txt variant="title" color={c.greenText}>Today is done. See you tomorrow!</Txt>
        </View>
      )}

      <Txt variant="h3" style={{ marginTop: 24, marginBottom: 12 }}>Last 5 weeks</Txt>
      <Card style={{ padding: 14, gap: 6 }}>
        <Row gap={6}>
          {DAYS.map((d, i) => <Txt key={i} variant="caption" muted style={{ flex: 1, textAlign: 'center' }}>{d}</Txt>)}
        </Row>
        {HEAT.map((week, wi) => (
          <Row key={wi} gap={6}>
            {week.map((m, di) => {
              const future = wi === HEAT.length - 1 && di > TODAY;
              const isToday = wi === HEAT.length - 1 && di === TODAY;
              const val = isToday && state.practisedToday ? Math.max(m, 9) : m;
              return <View key={di} style={{ flex: 1, aspectRatio: 1, borderRadius: 8, backgroundColor: future ? 'transparent' : heat(val), borderWidth: isToday ? 2 : future ? 1 : 0, borderColor: isToday ? c.text : c.lineSoft }} />;
            })}
          </Row>
        ))}
        <Row gap={6} style={{ justifyContent: 'flex-end', marginTop: 6 }}>
          <Txt variant="caption" muted>Less</Txt>
          {[0, 5, 10, 16].map((m) => <View key={m} style={{ width: 14, height: 14, borderRadius: 4, backgroundColor: heat(m) }} />)}
          <Txt variant="caption" muted>More</Txt>
        </Row>
      </Card>

      <Txt variant="h3" style={{ marginTop: 24, marginBottom: 12 }}>Milestones</Txt>
      <Row gap={8}>
        {MILESTONES.map((m) => {
          const got = days >= m.days;
          return (
            <View key={m.days} style={{ flex: 1, height: 106, borderRadius: 20, backgroundColor: got ? c.warm : c.surface, borderWidth: 1, borderColor: got ? c.warmLine : c.lineSoft, alignItems: 'center', justifyContent: 'center', gap: 6 }} accessible accessibilityLabel={`${m.label}, ${m.days} days, ${got ? 'earned' : 'locked'}`}>
              <View style={{ width: 40, height: 40, borderRadius: 14, backgroundColor: got ? brand.orange : c.surface2, alignItems: 'center', justifyContent: 'center' }}>
                <Feather name={got ? m.icon : 'lock'} size={18} color={got ? '#FFFFFF' : c.muted} />
              </View>
              <Txt variant="caption" style={{ fontFamily: font.bold }} color={got ? c.warmText : c.muted}>{m.label}</Txt>
              <Txt variant="caption" muted style={{ fontSize: 11 }}>{m.days} days</Txt>
            </View>
          );
        })}
      </Row>

      {flag('streak_freeze') ? (
      <Card style={{ marginTop: 14, padding: 14, flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <View style={{ width: 40, height: 40, borderRadius: 13, backgroundColor: c.sel, alignItems: 'center', justifyContent: 'center' }}>
          <Feather name="shield" size={19} color={c.primaryText} />
        </View>
        <View style={{ flex: 1 }}>
          <Txt variant="title">Streak freeze</Txt>
          <Txt variant="caption" muted>Protects one missed day</Txt>
        </View>
        <Switch
          value={state.freezeOn}
          onValueChange={(v) => {
            update({ freezeOn: v });
            toast(v ? 'Streak freeze on' : 'Streak freeze off');
          }}
          trackColor={{ true: brand.primary, false: c.line }}
          thumbColor="#FFFFFF"
          accessibilityLabel="Streak freeze"
        />
      </Card>
      ) : null}
    </Screen>
  );
}
