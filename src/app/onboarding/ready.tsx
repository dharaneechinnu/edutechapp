import { Feather } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { router } from 'expo-router';
import React, { useEffect, useState } from 'react';
import { View } from 'react-native';
import { Button, Card, FadeIn, Pill, Row, Screen, Txt } from '@/components/ui';
import { NARROW } from '@/layout/useLayout';
import { currentLesson, reminders, stages } from '@/data/content';
import { useContent } from '@/store/ContentStore';
import { useApp } from '@/store/AppStore';
import { brand } from '@/theme/tokens';

const STEPS = ['Built your path', 'Mixed in reels, notes and coding labs', 'Set your daily rhythm'];

export default function Ready() {
  const { colors: c, state, update } = useApp();
  const { courses, coverOf } = useContent();
  const [ready, setReady] = useState(false);
  useEffect(() => {
    const t = setTimeout(() => setReady(true), 1900);
    return () => clearTimeout(t);
  }, []);

  const name = state.name || 'there';
  const interests = state.interests.length ? state.interests : ['C++', 'Data Science'];
  const first = courses.find((x) => interests.includes(x.tag)) ?? courses[0];
  const lesson = currentLesson(first).lesson;
  const stageTitle = stages.find((s) => s.key === state.stage)?.title ?? 'College student';
  const rem = reminders.find((r) => r.key === state.reminder)?.short ?? 'no reminder';

  if (!ready) {
    return (
      <Screen maxWidth={NARROW} scroll={false} contentStyle={{ paddingTop: 80 }}>
        <Txt variant="h1">Building your plan…</Txt>
        <Txt muted style={{ marginTop: 6 }}>Matching lessons to your answers.</Txt>
        <View style={{ marginTop: 26, gap: 12 }}>
          {STEPS.map((s, i) => (
            <FadeIn key={s} delay={300 + i * 450}>
              <Card style={{ height: 64, paddingHorizontal: 14, flexDirection: 'row', alignItems: 'center', gap: 12, borderRadius: 18 }}>
                <View style={{ width: 28, height: 28, borderRadius: 14, backgroundColor: brand.green, alignItems: 'center', justifyContent: 'center' }}>
                  <Feather name="check" size={15} color="#FFFFFF" />
                </View>
                <Txt variant="bodyStrong">{s}</Txt>
              </Card>
            </FadeIn>
          ))}
        </View>
      </Screen>
    );
  }

  const rows: [string, string][] = [
    ['You are', stageTitle],
    ['Learning', interests.slice(0, 3).join(', ')],
    ['Daily goal', `${state.dailyMin} min · ${rem}`],
  ];

  return (
    <Screen maxWidth={NARROW} scroll={false} contentStyle={{ paddingTop: 60 }}>
      <FadeIn>
        <Pill label="Plan ready" icon="check" bg={c.greenSoft} fg={c.greenText} />
        <Txt variant="h1" style={{ marginTop: 14, fontSize: 30, lineHeight: 35 }}>You’re all set, {name}</Txt>
      </FadeIn>
      <FadeIn delay={80}>
        <Card style={{ marginTop: 22, overflow: 'hidden' }}>
          {rows.map(([k, v], i) => (
            <Row key={k} style={{ minHeight: 58, paddingHorizontal: 16, justifyContent: 'space-between', borderTopWidth: i ? 1 : 0, borderTopColor: c.lineSoft }}>
              <Txt variant="small" muted>{k}</Txt>
              <Txt variant="bodyStrong" style={{ flex: 1, textAlign: 'right', marginLeft: 12 }}>{v}</Txt>
            </Row>
          ))}
        </Card>
      </FadeIn>
      <FadeIn delay={160}>
        <Txt variant="overline" muted style={{ marginTop: 22 }}>Your first lesson</Txt>
        <Card style={{ marginTop: 10, padding: 12, flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <Image source={coverOf(first.id)} style={{ width: 64, height: 64, borderRadius: 16 }} contentFit="cover" />
          <View style={{ flex: 1, gap: 3 }}>
            <Txt variant="title">{lesson.title}</Txt>
            <Txt variant="small" muted>{first.title}</Txt>
          </View>
        </Card>
      </FadeIn>
      <View style={{ flex: 1 }} />
      <Button
        label="Start learning"
        onPress={() => {
          update({ onboarded: true });
          router.replace('/home');
        }}
      />
    </Screen>
  );
}
