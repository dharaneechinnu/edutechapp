import { Feather } from '@expo/vector-icons';
import { router } from 'expo-router';
import React, { useState } from 'react';
import { ActivityIndicator, Pressable, TextInput, View } from 'react-native';
import { hasApi, isAuthed } from '@/api/client';
import { api } from '@/api/endpoints';
import { BackHeader, Button, Card, ProgressBar, Row, Screen, Txt } from '@/components/ui';
import { NARROW } from '@/layout/useLayout';
import { shortDate } from '@/cohorts/format';
import { useCohorts } from '@/cohorts/useCohorts';
import { useApp } from '@/store/AppStore';
import { brand, font } from '@/theme/tokens';

const PHASE = { upcoming: 'Starts', running: 'Running', finished: 'Finished' } as const;

/** Your cohorts, and joining one with a code from your mentor. */
export default function Cohorts() {
  const { colors: c, toast } = useApp();
  const { list, setList } = useCohorts();
  const [code, setCode] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const join = async () => {
    setBusy(true);
    setErr(null);
    try {
      const joined = await api.joinCohort(code);
      setList((l) => [joined, ...(l ?? []).filter((x) => x.id !== joined.id)]);
      setCode('');
      toast(`You're in ${joined.name}!`);
      router.push(`/cohort/${joined.id}`);
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen maxWidth={NARROW}>
      <BackHeader title="Cohorts" />
      <Txt muted style={{ marginBottom: 14 }}>Learn a course together with a batch: live sessions, updates from your mentor and a leaderboard.</Txt>
      {!hasApi || !isAuthed() ? (
        <Card style={{ padding: 20 }}><Txt muted>Sign in to join a cohort.</Txt></Card>
      ) : (
        <>
          <Card style={{ padding: 16, gap: 10 }}>
            <Txt variant="title">Join with a code</Txt>
            <Row gap={8}>
              <TextInput
                value={code}
                onChangeText={(t) => setCode(t.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6))}
                placeholder="ABC234"
                placeholderTextColor={c.dim}
                autoCapitalize="characters"
                autoCorrect={false}
                accessibilityLabel="Cohort join code"
                style={{ flex: 1, minWidth: 0, height: 52, borderRadius: 14, borderWidth: 1.5, borderColor: code ? brand.primary : c.line, paddingHorizontal: 14, color: c.text, fontFamily: font.bold, fontSize: 20, letterSpacing: 4, backgroundColor: c.surface }}
              />
              <Button label="Join" onPress={join} loading={busy} disabled={code.length !== 6} style={{ height: 52, paddingHorizontal: 22 }} />
            </Row>
            {err ? <Txt color={c.danger}>{err}</Txt> : <Txt variant="caption" muted>Your mentor or college shares the 6-letter code.</Txt>}
          </Card>

          <View style={{ gap: 12, marginTop: 16 }}>
            {!list ? <ActivityIndicator color={brand.primary} /> : list.length === 0 ? <Txt muted>You’re not in a cohort yet.</Txt> : null}
            {list?.map((x) => (
              <Pressable key={x.id} onPress={() => router.push(`/cohort/${x.id}`)} accessibilityRole="button" accessibilityLabel={x.name}>
                <Card style={{ padding: 16, gap: 8 }}>
                  <Row style={{ justifyContent: 'space-between' }}>
                    <Txt variant="caption" color={x.phase === 'running' ? c.greenText : c.muted} style={{ fontFamily: font.bold }}>
                      {x.phase === 'running' && x.week ? `Week ${x.week}` : PHASE[x.phase]} · {shortDate(x.starts_on)} – {shortDate(x.ends_on)}
                    </Txt>
                    <Row gap={4}><Feather name="users" size={13} color={c.muted} /><Txt variant="caption" muted>{x.members}</Txt></Row>
                  </Row>
                  <Txt variant="title">{x.name}</Txt>
                  <ProgressBar value={x.progress.percent / 100} height={6} color={brand.green} />
                  <Txt variant="caption" muted>{x.progress.done}/{x.progress.total} lessons of {x.course_title}</Txt>
                </Card>
              </Pressable>
            ))}
          </View>
        </>
      )}
    </Screen>
  );
}
