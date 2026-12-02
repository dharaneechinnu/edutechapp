import { Feather } from '@expo/vector-icons';
import { router } from 'expo-router';
import React from 'react';
import { Pressable, View } from 'react-native';
import { Card, Txt } from '@/components/ui';
import { useApp } from '@/store/AppStore';
import { brand, font } from '@/theme/tokens';
import { sessionTime, startsIn } from './format';
import { useCohorts } from './useCohorts';

/** On Home: the learner's running cohort and its next live session. Shows nothing if they're in none. */
export function NextSessionCard() {
  const { colors: c } = useApp();
  const { list } = useCohorts();
  const cohort = list?.find((x) => x.phase !== 'finished');
  if (!cohort) return null;
  const s = cohort.next_session;
  return (
    <Pressable onPress={() => router.push(`/cohort/${cohort.id}`)} accessibilityRole="button" accessibilityLabel={`Your cohort, ${cohort.name}`}>
      <Card style={{ padding: 16, gap: 10, borderLeftWidth: 4, borderLeftColor: brand.green }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <Feather name="users" size={16} color={c.greenText} />
          <Txt variant="caption" color={c.greenText} style={{ fontFamily: font.bold, flex: 1 }} numberOfLines={1}>
            {cohort.name}
            {cohort.week ? ` · week ${cohort.week}` : ''}
          </Txt>
          <Feather name="chevron-right" size={18} color={c.muted} />
        </View>
        {s ? (
          <>
            <Txt variant="title">{s.live ? `Live now: ${s.title}` : s.title}</Txt>
            <Txt variant="caption" muted>
              {sessionTime(s.starts_at)} · {s.live ? 'join from the cohort page' : startsIn(s.starts_at)}
            </Txt>
          </>
        ) : (
          <Txt variant="title">{cohort.progress.percent}% of {cohort.course_title} done</Txt>
        )}
      </Card>
    </Pressable>
  );
}
