import { Feather } from '@expo/vector-icons';
import { useLocalSearchParams } from 'expo-router';
import React from 'react';
import { Pressable, RefreshControl, View } from 'react-native';
import { BackHeader, Button, Card, ProgressBar, Screen, Txt } from '@/components/ui';
import type { PathStep } from '@/data/content';
import { router } from '@/lib/router';
import { useApp } from '@/store/AppStore';
import { useContent } from '@/store/ContentStore';
import { brand, font } from '@/theme/tokens';

const KIND: Record<string, string> = { course: 'Course', reel: 'Reel', path: 'Path', video: 'Video', notes: 'Notes', quiz: 'Quiz', custom: 'Activity' };
const kindOf = (s: PathStep) => (s.kind === 'activity' ? KIND[s.type ?? ''] ?? 'Activity' : KIND[s.kind]);

/**
 * A learning path, step by step. Done steps are ticked, the next open one is highlighted, and locked ones say what
 * opens them. The server works out the states; pulling to refresh (or coming back here) shows new progress.
 */
export default function PathScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { paths, refresh, refreshing, source } = useContent();
  const { colors: c } = useApp();
  const path = paths.find((p) => p.id === id);

  if (!path) {
    return (
      <Screen>
        <BackHeader title="Learning path" />
        <Card style={{ padding: 20, gap: 8 }}>
          <Txt variant="title">This path isn’t available</Txt>
          <Txt variant="body" muted>Your teacher may have taken it away, or it opens later. Your progress in each lesson is kept.</Txt>
          <Button label="Back home" variant="outline" onPress={() => router.replace('/')} />
        </Card>
      </Screen>
    );
  }

  const open = (s: PathStep) => s.state !== 'locked' && router.push(s.route);

  return (
    <Screen refreshControl={source === 'sample' ? undefined : <RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={brand.primary} colors={[brand.primary]} />}>
      <BackHeader title="Learning path" />
      <Txt variant="h2" accessibilityRole="header">{path.title}</Txt>
      {path.description ? <Txt variant="body" muted style={{ marginTop: 6 }}>{path.description}</Txt> : null}

      {path.complete ? (
        <Card style={{ marginTop: 16, padding: 16, gap: 6, backgroundColor: c.greenSoft, borderColor: c.greenSoft }}>
          <Txt variant="title" color={c.greenText}>Path finished</Txt>
          <Txt variant="body" color={c.greenText}>You finished every required step. Optional steps stay open whenever you want them.</Txt>
        </Card>
      ) : (
        <View style={{ marginTop: 16, gap: 8 }} accessible accessibilityLabel={`${path.done} of ${path.total} steps done`}>
          <ProgressBar value={path.percent / 100} height={6} track={c.lineSoft} />
          <Txt variant="caption" muted>{path.done} of {path.total} steps done</Txt>
        </View>
      )}

      {path.next && !path.complete ? (
        <Button label={`Continue: ${path.next.title}`} icon="play" style={{ marginTop: 16 }} onPress={() => open(path.next!)} />
      ) : null}

      <View style={{ marginTop: 20, gap: 10 }}>
        {path.steps.map((s, i) => {
          const isNext = path.next?.id === s.id && path.next?.kind === s.kind;
          const icon = s.state === 'done' ? 'check' : s.state === 'locked' ? 'lock' : 'circle';
          return (
            <Pressable
              key={`${s.kind}:${s.id}`}
              onPress={() => open(s)}
              disabled={s.state === 'locked'}
              accessibilityRole="button"
              accessibilityState={{ disabled: s.state === 'locked' }}
              accessibilityLabel={`Step ${i + 1}, ${kindOf(s)}: ${s.title}. ${s.state === 'done' ? 'Done' : s.state === 'locked' ? `Locked. ${s.reason}` : 'Open'}${s.required ? '' : '. Optional'}`}
              style={({ pressed }) => ({ opacity: pressed ? 0.85 : 1 })}
            >
              <Card style={{ padding: 14, flexDirection: 'row', gap: 12, alignItems: 'center', borderColor: isNext ? brand.primary : c.line, borderWidth: isNext ? 2 : 1 }}>
                <View style={{ width: 32, height: 32, borderRadius: 16, alignItems: 'center', justifyContent: 'center', backgroundColor: s.state === 'done' ? brand.primary : c.surface2 }}>
                  <Feather name={icon} size={16} color={s.state === 'done' ? '#fff' : c.muted} />
                </View>
                <View style={{ flex: 1, gap: 2 }}>
                  <Txt variant="caption" muted>{kindOf(s)}{s.required ? '' : ' · optional'}{s.minScore ? ` · pass ${s.minScore}%` : ''}</Txt>
                  <Txt variant="body" style={{ fontFamily: font.semibold }} color={s.state === 'locked' ? c.muted : c.text} numberOfLines={2}>{s.title}</Txt>
                  {s.state === 'locked' && s.reason ? <Txt variant="caption" muted>{s.reason}</Txt> : null}
                </View>
                {s.state !== 'locked' ? <Feather name="chevron-right" size={18} color={c.muted} /> : null}
              </Card>
            </Pressable>
          );
        })}
      </View>
    </Screen>
  );
}
