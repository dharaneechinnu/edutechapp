import { Feather } from '@expo/vector-icons';
import * as Linking from 'expo-linking';
import { router, useLocalSearchParams } from 'expo-router';
import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, View } from 'react-native';
import { api, type CohortDetail } from '@/api/endpoints';
import { BackHeader, Button, Card, ProgressBar, Row, Screen, Sheet, Txt } from '@/components/ui';
import { NARROW } from '@/layout/useLayout';
import { sessionTime, shortDate, startsIn } from '@/cohorts/format';
import { useApp } from '@/store/AppStore';
import { brand, font } from '@/theme/tokens';

type Tab = 'schedule' | 'updates' | 'leaderboard';

/** One cohort: live sessions, updates from the team, and how members are doing. */
export default function CohortScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { colors: c, toast } = useApp();
  const [d, setD] = useState<CohortDetail | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [tab, setTab] = useState<Tab>('schedule');
  const [leave, setLeave] = useState(false);

  const load = useCallback(() => {
    api.cohort(Number(id)).then(setD).catch((e) => setErr((e as Error).message));
  }, [id]);
  useEffect(load, [load]);

  if (err) return <Screen maxWidth={NARROW}><BackHeader title="Cohort" /><Txt muted>{err}</Txt></Screen>;
  if (!d) return <Screen maxWidth={NARROW}><BackHeader title="Cohort" /><ActivityIndicator color={brand.primary} style={{ marginTop: 40 }} /></Screen>;

  const upcoming = d.sessions.filter((s) => !s.past);
  const past = d.sessions.filter((s) => s.past).reverse();

  return (
    <Screen maxWidth={NARROW}>
      <BackHeader title="Cohort" right={<Pressable onPress={() => setLeave(true)} accessibilityRole="button" accessibilityLabel="Leave cohort" hitSlop={10}><Feather name="log-out" size={20} color={c.muted} /></Pressable>} />
      <Card style={{ padding: 18, gap: 8 }}>
        <Txt variant="caption" color={c.greenText} style={{ fontFamily: font.bold }}>
          {d.phase === 'running' && d.week ? `Week ${d.week}` : d.phase === 'upcoming' ? `Starts ${shortDate(d.starts_on)}` : 'Finished'} · {d.members} learners
        </Txt>
        <Txt variant="h2">{d.name}</Txt>
        {d.mentor_name ? <Txt variant="caption" muted>Mentor: {d.mentor_name}</Txt> : null}
        {d.description ? <Txt muted>{d.description}</Txt> : null}
        <ProgressBar value={d.progress.percent / 100} height={8} color={brand.green} />
        <Row style={{ justifyContent: 'space-between' }}>
          <Txt variant="caption" muted>You: {d.progress.done}/{d.progress.total} lessons{d.my_rank ? ` · #${d.my_rank} in the cohort` : ''}</Txt>
          <Pressable onPress={() => router.push(`/course/${d.course}`)} accessibilityRole="link"><Txt variant="caption" color={c.primaryText} style={{ fontFamily: font.bold }}>Open course</Txt></Pressable>
        </Row>
        {d.community_url ? (
          <Button label="Open the community group" icon="message-square" variant="outline" onPress={() => Linking.openURL(d.community_url!)} style={{ marginTop: 6 }} />
        ) : null}
      </Card>

      <Row gap={6} style={{ marginTop: 16 }}>
        {(['schedule', 'updates', 'leaderboard'] as Tab[]).map((t) => (
          <Pressable key={t} onPress={() => setTab(t)} accessibilityRole="tab" accessibilityState={{ selected: tab === t }} style={{ flex: 1, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: tab === t ? c.text : c.surface2 }}>
            <Txt variant="caption" color={tab === t ? c.bg : c.text} style={{ fontFamily: font.bold, fontSize: 13 }}>
              {t === 'schedule' ? 'Schedule' : t === 'updates' ? `Updates${d.posts.length ? ` · ${d.posts.length}` : ''}` : 'Leaderboard'}
            </Txt>
          </Pressable>
        ))}
      </Row>

      <View style={{ gap: 10, marginTop: 14 }}>
        {tab === 'schedule' ? (
          <>
            {upcoming.length === 0 && past.length === 0 ? <Txt muted>No sessions scheduled yet.</Txt> : null}
            {upcoming.map((s) => (
              <Card key={s.id} style={{ padding: 14, gap: 6, borderWidth: s.live ? 2 : 0, borderColor: brand.green }}>
                <Txt variant="caption" color={s.live ? c.greenText : c.primaryText} style={{ fontFamily: font.bold }}>{s.live ? 'LIVE NOW' : `${sessionTime(s.starts_at)} · ${startsIn(s.starts_at)}`}</Txt>
                <Txt variant="title">{s.title}</Txt>
                {s.description ? <Txt variant="caption" muted>{s.description}</Txt> : null}
                <Txt variant="caption" muted>{s.duration_minutes} min</Txt>
                {s.meeting_url ? (
                  <Button label="Join session" icon="video" onPress={() => Linking.openURL(s.meeting_url!)} style={{ backgroundColor: brand.green, marginTop: 4 }} />
                ) : (
                  <Txt variant="caption" muted>The join link appears 15 minutes before it starts.</Txt>
                )}
              </Card>
            ))}
            {past.length ? <Txt variant="h3" style={{ marginTop: 8 }}>Past sessions</Txt> : null}
            {past.map((s) => (
              <Card key={s.id} style={{ padding: 14, flexDirection: 'row', alignItems: 'center', gap: 12 }}>
                <View style={{ flex: 1, gap: 2 }}>
                  <Txt variant="title">{s.title}</Txt>
                  <Txt variant="caption" muted>{sessionTime(s.starts_at)}</Txt>
                </View>
                {s.recording_url ? (
                  <Pressable onPress={() => Linking.openURL(s.recording_url!)} accessibilityRole="button" accessibilityLabel={`Watch the recording of ${s.title}`} style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                    <Feather name="play-circle" size={18} color={c.primaryText} />
                    <Txt variant="caption" color={c.primaryText} style={{ fontFamily: font.bold }}>Recording</Txt>
                  </Pressable>
                ) : null}
              </Card>
            ))}
          </>
        ) : tab === 'updates' ? (
          d.posts.length === 0 ? (
            <Txt muted>No updates yet.</Txt>
          ) : (
            d.posts.map((p) => (
              <Card key={p.id} style={{ padding: 14, gap: 6 }}>
                <Row gap={6}>
                  {p.pinned ? <Feather name="bookmark" size={13} color={c.orangeText} /> : null}
                  <Txt variant="caption" muted>{p.pinned ? 'Pinned · ' : ''}{shortDate(p.created)}</Txt>
                </Row>
                <Txt selectable>{p.text}</Txt>
              </Card>
            ))
          )
        ) : (
          <Card style={{ padding: 6 }}>
            {d.leaderboard.map((r) => (
              <Row key={`${r.rank}-${r.name}`} gap={12} style={{ padding: 10, borderRadius: 14, backgroundColor: r.me ? c.sel : 'transparent' }}>
                <View style={{ width: 30, height: 30, borderRadius: 15, alignItems: 'center', justifyContent: 'center', backgroundColor: r.rank <= 3 ? brand.orangeBright : c.surface2 }}>
                  <Txt variant="caption" color={r.rank <= 3 ? '#FFFFFF' : c.text} style={{ fontFamily: font.bold }}>{r.rank}</Txt>
                </View>
                <View style={{ flex: 1, gap: 4 }}>
                  <Txt variant="bodyStrong">{r.me ? `${r.name} (you)` : r.name}</Txt>
                  <ProgressBar value={r.percent / 100} height={5} color={brand.primary} />
                </View>
                <Txt variant="caption" muted style={{ width: 54, textAlign: 'right' }}>{r.done}/{r.total}</Txt>
              </Row>
            ))}
            <Txt variant="caption" muted style={{ padding: 10 }}>Ranked by lessons done in {d.course_title}. Only first names are shown.</Txt>
          </Card>
        )}
      </View>

      <Sheet visible={leave} onClose={() => setLeave(false)} label="Leave cohort">
        <Txt variant="h3">Leave {d.name}?</Txt>
        <Txt muted>Your course progress stays. You’ll need the code to join again.</Txt>
        <Row gap={10}>
          <Button label="Stay" style={{ flex: 1 }} onPress={() => setLeave(false)} />
          <Button label="Leave" variant="outline" style={{ flex: 1 }} onPress={async () => { await api.leaveCohort(d.id).catch(() => {}); setLeave(false); toast('You left the cohort'); router.back(); }} />
        </Row>
      </Sheet>
    </Screen>
  );
}
