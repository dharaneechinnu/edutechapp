import { Feather } from '@expo/vector-icons';
import React from 'react';
import { Pressable, View } from 'react-native';
import { BackHeader, Card, ProgressBar, Screen, Txt } from '@/components/ui';
import { router } from '@/lib/router';
import { useApp } from '@/store/AppStore';
import { useContent } from '@/store/ContentStore';
import { font } from '@/theme/tokens';

/**
 * My learning: the paths a teacher gave this student, and topics worth another look from recent quizzes.
 * The wording stays encouraging: a missed question is a normal part of learning, never a failure.
 */
export default function MyLearning() {
  const { paths, weakTopics } = useContent();
  const { colors: c } = useApp();
  const open = paths.filter((p) => !p.complete);
  const finished = paths.filter((p) => p.complete);

  return (
    <Screen>
      <BackHeader title="My learning" />

      <Txt variant="title" style={{ marginTop: 8 }} accessibilityRole="header">Your paths</Txt>
      {!paths.length ? (
        <Txt variant="body" muted style={{ marginTop: 6 }}>When your teacher gives you a learning path, it shows here.</Txt>
      ) : (
        <View style={{ marginTop: 10, gap: 10 }}>
          {[...open, ...finished].map((p) => (
            <Pressable key={p.id} onPress={() => router.push(`/path/${p.id}`)} accessibilityRole="button" accessibilityLabel={`${p.title}. ${p.complete ? 'Finished' : `${p.done} of ${p.total} steps done`}`}>
              <Card style={{ padding: 14, gap: 8 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                  <Txt variant="body" style={{ flex: 1, fontFamily: font.semibold }} numberOfLines={1}>{p.title}</Txt>
                  {p.complete ? <Feather name="check-circle" size={18} color={c.greenText} /> : <Feather name="chevron-right" size={18} color={c.muted} />}
                </View>
                <ProgressBar value={p.percent / 100} height={4} track={c.lineSoft} />
                <Txt variant="caption" muted>{p.complete ? 'Finished' : p.next ? `Next: ${p.next.title}` : `${p.done} of ${p.total} steps done`}</Txt>
              </Card>
            </Pressable>
          ))}
        </View>
      )}

      <Txt variant="title" style={{ marginTop: 26 }} accessibilityRole="header">Worth another look</Txt>
      {!weakTopics.length ? (
        <Txt variant="body" muted style={{ marginTop: 6 }}>Nothing right now. Topics you find tricky in quizzes show here, with a short refresher.</Txt>
      ) : (
        <View style={{ marginTop: 10, gap: 10 }}>
          {weakTopics.map((w) => (
            <Card key={w.topic} style={{ padding: 14, gap: 6 }}>
              <Txt variant="body" style={{ fontFamily: font.semibold }}>{w.topic}</Txt>
              <Txt variant="caption" muted>A few questions on this were tricky lately. That’s how learning works: a quick refresher helps it stick.</Txt>
              {w.suggestion ? (
                <Pressable
                  onPress={() => router.push(w.suggestion!.route)}
                  accessibilityRole="button"
                  accessibilityLabel={`Refresher: ${w.suggestion.title}`}
                  style={{ minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 8 }}
                >
                  <Feather name="play-circle" size={18} color={c.primaryText} />
                  <Txt variant="small" color={c.primaryText} style={{ flex: 1, fontFamily: font.semibold }} numberOfLines={1}>{w.suggestion.title}</Txt>
                  <Feather name="chevron-right" size={16} color={c.muted} />
                </Pressable>
              ) : null}
            </Card>
          ))}
        </View>
      )}
    </Screen>
  );
}
