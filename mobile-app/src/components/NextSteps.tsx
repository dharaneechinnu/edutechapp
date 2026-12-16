import { Feather } from '@expo/vector-icons';
import React, { useEffect, useRef } from 'react';
import { Pressable, View, type StyleProp, type ViewStyle } from 'react-native';
import { hasApi } from '@/api/client';
import { api } from '@/api/endpoints';
import { Button, Card, Txt } from '@/components/ui';
import { router } from '@/lib/router';
import { useApp } from '@/store/AppStore';
import { useNextSteps, type Step, type Surface } from '@/store/nextSteps';
import { radius } from '@/theme/tokens';

// The suggestion each target was last opened from, so finishing it can be counted as "completed".
const opened = new Map<string, { link: string; surface: Surface }>();

/** Call when the student finishes something ("activity:cpp"); counts it if a suggestion led there. */
export function markCompleted(target: string) {
  const from = opened.get(target);
  if (!from) return;
  opened.delete(target);
  if (hasApi) api.recEvents({ events: [{ link: from.link, surface: from.surface, event: 'completed' }] }).catch(() => {});
}

/** Plain, kind headings: no pressure, no "don't break your streak". */
const HEADING: Record<Surface, string> = {
  reel: 'Keep going',
  lesson: 'Helpful with this lesson',
  quiz_fail: 'Try it another way',
  quiz_pass: 'Up next',
  course_done: 'Where to next',
};

// Each suggestion counts as shown once per screen visit, not on every re-render.
function useShownOnce(steps: Step[], surface: Surface) {
  const sent = useRef('');
  useEffect(() => {
    const key = steps.map((s) => s.link.id).join(',');
    if (!hasApi || !key || sent.current === key) return;
    sent.current = key;
    api.recEvents({ shown: steps.map((s) => ({ link: s.link.id, surface, n: 1 })) }).catch(() => {});
  }, [steps, surface]);
}

/**
 * Up to three suggestions after something the student just did, from links staff set in the CMS.
 * The first is the main one (a button); the others are quiet rows. Nothing renders when there is nothing to suggest
 * or the `connected_learning` flag is off.
 */
export function NextSteps({ source, surface, style, replace = false, onOpen }: { source: string | null; surface: Surface; style?: StyleProp<ViewStyle>; replace?: boolean; onOpen?: () => void }) {
  const { colors: c } = useApp();
  const steps = useNextSteps(source, surface);
  useShownOnce(steps, surface);
  if (!steps.length) return null;

  const open = (s: Step) => {
    opened.set(s.link.target, { link: s.link.id, surface });
    if (hasApi) api.recEvents({ events: [{ link: s.link.id, surface, event: 'opened' }] }).catch(() => {});
    onOpen?.();
    if (replace) router.replace(s.route);
    else router.push(s.route);
  };
  const [main, ...rest] = steps;
  return (
    <View style={[{ gap: 10 }, style]} accessibilityRole="summary" accessibilityLabel={HEADING[surface]}>
      <Txt variant="title" accessibilityRole="header">{HEADING[surface]}</Txt>
      <Card style={{ padding: 14, gap: 10 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <View style={{ width: 40, height: 40, borderRadius: radius.sm, backgroundColor: c.surface2, alignItems: 'center', justifyContent: 'center' }}>
            <Feather name={main.icon} size={20} color={c.text} />
          </View>
          <View style={{ flex: 1 }}>
            <Txt variant="title" numberOfLines={2}>{main.title}</Txt>
            <Txt variant="caption" muted>{main.kind}{main.done ? ' · done' : ''}</Txt>
          </View>
        </View>
        {main.link.note ? <Txt variant="body" muted>{main.link.note}</Txt> : null}
        <Button label={main.done ? 'Open again' : 'Open'} icon="arrow-right" onPress={() => open(main)} />
      </Card>
      {rest.map((s) => (
        <Pressable
          key={s.link.id}
          onPress={() => open(s)}
          accessibilityRole="button"
          accessibilityLabel={`${s.title}, ${s.kind}${s.done ? ', done' : ''}`}
          style={({ pressed }) => ({ minHeight: 56, flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 8, paddingHorizontal: 4, borderRadius: radius.md, backgroundColor: pressed ? c.surface2 : 'transparent' })}
        >
          <Feather name={s.icon} size={18} color={c.muted} />
          <View style={{ flex: 1 }}>
            <Txt variant="body" numberOfLines={2}>{s.title}</Txt>
            <Txt variant="caption" muted>{s.kind}{s.done ? ' · done' : ''}{s.link.note ? ` · ${s.link.note}` : ''}</Txt>
          </View>
          <Feather name="chevron-right" size={18} color={c.muted} />
        </Pressable>
      ))}
    </View>
  );
}
