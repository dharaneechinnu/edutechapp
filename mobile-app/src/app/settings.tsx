import { Feather } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { router } from '@/lib/router';
import React, { useEffect, useState } from 'react';
import { Animated, Easing, Pressable, Switch, TextInput, View } from 'react-native';
import { beginThemeTransition } from '@/components/ThemeTransition';
import { BackHeader, Button, Card, Row, Screen, Sheet, Txt, useReducedMotion, type IconName } from '@/components/ui';
import { dailyGoals, stages } from '@/data/content';
import { images } from '@/data/images';
import { useActions } from '@/store/actions';
import { useContent } from '@/store/ContentStore';
import { useApp, useStreak, type ThemePref } from '@/store/AppStore';
import { NARROW } from '@/layout/useLayout';
import { brand, font } from '@/theme/tokens';

export default function Settings() {
  const { colors: c, state, update, toast } = useApp();
  const account = useActions();
  const { flag, courses, videos, notes, reels } = useContent();
  const streak = useStreak();
  const [deleting, setDeleting] = useState(false);
  const [editName, setEditName] = useState(false);
  const [draft, setDraft] = useState(state.name);
  const [logout, setLogout] = useState(false);
  const [del, setDel] = useState(false);
  const [understood, setUnderstood] = useState(false);

  // Count only what still exists, so this matches the Saved list (a deleted reel or course drops out).
  const exists = new Set([...courses.map((x) => `c:${x.id}`), ...videos.map((v) => `v:${v.id}`), ...notes.map((n) => `n:${n.id}`), ...reels.map((r) => `r:${r.id}`)]);
  const savedCount = Object.entries(state.saved).filter(([key, on]) => on && exists.has(key)).length;
  const dlCount = Object.values(state.downloads).filter((d) => d === 'done').length;
  // Downloads are notes, so they follow the Notes flag too.
  const showDownloads = flag('offline_downloads') && flag('notes', false);
  const stage = stages.find((s) => s.key === state.stage)?.title ?? 'Learner';
  const phone = state.phone ? `+91 ${state.phone.slice(0, 5)} ${state.phone.slice(5)}` : '+91 98765 43210';

  const cycleGoal = () => {
    const i = dailyGoals.findIndex((g) => g.minutes === state.dailyMin);
    const next = dailyGoals[(i + 1) % dailyGoals.length];
    account.saveProfile({ dailyMin: next.minutes });
    toast(`Daily goal: ${next.minutes} min`);
  };

  return (
    // Opens from the avatar in the top bar (and the desktop sidebar), on top of the screen the learner was on.
    <Screen maxWidth={NARROW} bottomSpace={40}>
      <BackHeader title="Settings" />

      {/* Profile */}
      <Card style={{ marginTop: 16, padding: 16, flexDirection: 'row', alignItems: 'center', gap: 14 }}>
        <Image source={images.avatarUser} style={{ width: 60, height: 60, borderRadius: 30 }} />
        <View style={{ flex: 1, gap: 2 }}>
          <Txt variant="h3">{state.name || 'Learner'}</Txt>
          <Txt variant="small" muted>{phone}</Txt>
          <Txt variant="caption" color={c.purpleText} style={{ fontFamily: font.semibold }}>{stage}</Txt>
        </View>
        <Pressable onPress={() => { setDraft(state.name); setEditName(true); }} accessibilityRole="button" accessibilityLabel="Edit name" style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: c.surface2, alignItems: 'center', justifyContent: 'center' }}>
          <Feather name="edit-2" size={17} color={c.text} />
        </Pressable>
      </Card>

      <Row gap={8} style={{ marginTop: 10 }}>
        {[
          { v: String(streak), l: 'Day streak', go: () => router.push('/streak') },
          { v: String(state.xp), l: 'XP', go: () => router.push('/streak') },
          { v: String(savedCount), l: 'Saved', go: () => router.push('/saved') },
        ].map((s) => (
          <Pressable key={s.l} onPress={s.go} accessibilityRole="button" accessibilityLabel={`${s.v} ${s.l}`} style={{ flex: 1 }}>
            <Card style={{ height: 66, borderRadius: 18, alignItems: 'center', justifyContent: 'center' }}>
              <Txt variant="h3" style={{ fontSize: 19 }}>{s.v}</Txt>
              <Txt variant="caption" muted>{s.l}</Txt>
            </Card>
          </Pressable>
        ))}
      </Row>

      {/* Appearance */}
      <Group title="Appearance">
        <ThemePicker />
      </Group>

      {/* Preferences */}
      <Group title="Preferences">
        <Item icon="bell" tint={c.primaryText} label="Notifications" right={<Switch value={state.notifOn} onValueChange={(v) => update({ notifOn: v })} trackColor={{ true: brand.primary, false: c.line }} thumbColor="#FFFFFF" accessibilityLabel="Notifications" />} />
        <Item icon="target" tint={c.greenText} label="Daily goal" value={`${state.dailyMin} min`} onPress={cycleGoal} last />
      </Group>

      {/* Learning */}
      <Group title="My learning">
        <Item icon="map" tint={c.primaryText} label="Paths and refreshers" onPress={() => router.push('/my-learning')} />
        <Item icon="users" tint={c.greenText} label="Cohorts" onPress={() => router.push('/cohorts')} />
        <Item icon="award" tint={c.orangeText} label="Certificates" onPress={() => router.push('/certificates')} />
        <Item icon="bookmark" tint={c.orangeText} label="Saved" value={String(savedCount)} onPress={() => router.push('/saved')} last={!showDownloads} />
        {showDownloads ? <Item icon="download" tint={c.primaryText} label="Downloads" value={String(dlCount)} onPress={() => router.navigate('/courses?tab=notes')} last /> : null}
      </Group>

      {/* Account */}
      <Group title="Account">
        <Item icon="shield" tint={c.greenText} label="Privacy" onPress={() => router.push('/privacy')} />
        <Item icon="help-circle" tint={c.purpleText} label="Help & support" onPress={() => toast('Support chat opens in the full app', 'info')} />
        <Item icon="log-out" tint={c.text} label="Log out" onPress={() => setLogout(true)} />
        <Item icon="trash-2" tint={c.danger} label="Delete account" labelColor={c.danger} onPress={() => { setUnderstood(false); setDel(true); }} last />
      </Group>

      <Row gap={8} style={{ justifyContent: 'center', marginTop: 26, opacity: 0.8 }}>
        <Txt variant="caption" muted>Curiomate · Version 1.0.0</Txt>
      </Row>

      {/* Edit name */}
      <Sheet visible={editName} onClose={() => setEditName(false)} label="Edit name">
        <Txt variant="h3">Your name</Txt>
        <TextInput
          value={draft}
          onChangeText={(t) => setDraft(t.slice(0, 24))}
          autoFocus
          placeholder="First name"
          placeholderTextColor={c.dim}
          accessibilityLabel="First name"
          style={{ height: 56, borderRadius: 14, borderWidth: 1.5, borderColor: brand.primary, paddingHorizontal: 16, color: c.text, fontSize: 17, fontFamily: font.semibold }}
        />
        <Button label="Save" disabled={!draft.trim()} onPress={() => { account.saveProfile({ name: draft.trim() }); setEditName(false); toast('Name updated'); }} />
      </Sheet>


      {/* Logout */}
      <Sheet visible={logout} onClose={() => setLogout(false)} label="Log out">
        <Txt variant="h3">Log out of Curiomate?</Txt>
        <Txt muted>Your progress is saved. Log in again with your number.</Txt>
        <Row gap={10}>
          <Button label="Cancel" variant="outline" style={{ flex: 1 }} onPress={() => setLogout(false)} />
          <Button
            label="Log out"
            style={{ flex: 1 }}
            onPress={async () => {
              setLogout(false);
              await account.logOut();
              router.replace('/login');
            }}
          />
        </Row>
      </Sheet>

      {/* Delete */}
      <Sheet visible={del} onClose={() => setDel(false)} label="Delete account">
        <View style={{ width: 52, height: 52, borderRadius: 18, backgroundColor: c.dangerSoft, alignItems: 'center', justifyContent: 'center' }}>
          <Feather name="alert-triangle" size={24} color={c.danger} />
        </View>
        <Txt variant="h3">Delete your account?</Txt>
        <Txt muted>Your XP, streak, saved items and downloads are removed. This can’t be undone.</Txt>
        <Pressable onPress={() => setUnderstood((u) => !u)} accessibilityRole="checkbox" accessibilityState={{ checked: understood }} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 44 }}>
          <View style={{ width: 24, height: 24, borderRadius: 7, borderWidth: 2, borderColor: understood ? c.danger : c.line, backgroundColor: understood ? c.dangerFill : 'transparent', alignItems: 'center', justifyContent: 'center' }}>
            {understood ? <Feather name="check" size={15} color="#FFFFFF" /> : null}
          </View>
          <Txt variant="bodyStrong">I understand</Txt>
        </Pressable>
        <Button
          label="Delete account"
          variant="danger"
          disabled={!understood}
          loading={deleting}
          onPress={async () => {
            setDeleting(true);
            const ok = await account.deleteAccount();
            setDeleting(false);
            if (!ok) return;
            setDel(false);
            router.replace('/login');
          }}
        />
      </Sheet>
    </Screen>
  );
}

function Group({ title, children }: { title: string; children?: React.ReactNode }) {
  return (
    <View style={{ marginTop: 22 }}>
      <Txt variant="title" style={{ marginBottom: 8, marginLeft: 4 }}>{title}</Txt>
      <Card style={{ overflow: 'hidden' }}>{children}</Card>
    </View>
  );
}

function Item({ icon, tint, label, labelColor, value, right, onPress, last }: { icon: IconName; tint: string; label: string; labelColor?: string; value?: string; right?: React.ReactNode; onPress?: () => void; last?: boolean }) {
  const { colors: c } = useApp();
  const body = (
    <>
      <View style={{ width: 36, height: 36, borderRadius: 12, backgroundColor: c.surface2, alignItems: 'center', justifyContent: 'center' }}>
        <Feather name={icon} size={18} color={tint} />
      </View>
      <Txt variant="bodyStrong" color={labelColor} style={{ flex: 1 }}>{label}</Txt>
      {value ? <Txt variant="small" muted>{value}</Txt> : null}
      {right ?? (onPress ? <Feather name="chevron-right" size={18} color={c.muted} /> : null)}
    </>
  );
  const style = { minHeight: 60, paddingHorizontal: 14, flexDirection: 'row' as const, alignItems: 'center' as const, gap: 12, borderBottomWidth: last ? 0 : 1, borderBottomColor: c.lineSoft };
  if (!onPress) return <View style={style}>{body}</View>;
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={value ? `${label}, ${value}` : label} style={({ pressed }) => [style, pressed && { backgroundColor: c.surface2 }]}>
      {body}
    </Pressable>
  );
}

const THEMES: [ThemePref, string, IconName][] = [
  ['light', 'Light', 'sun'],
  ['dark', 'Dark', 'moon'],
  ['system', 'System', 'smartphone'],
];

/** Light / Dark / System. The green selection slides to the new choice while the colours fade over. */
function ThemePicker() {
  const { colors: c, state, update } = useApp();
  const reduced = useReducedMotion();
  const [width, setWidth] = useState(0);
  const index = Math.max(0, THEMES.findIndex(([key]) => key === state.themePref));
  const [slide] = useState(() => new Animated.Value(index));
  const pad = 6;
  const gap = 6;
  const cell = width ? (width - pad * 2 - gap * (THEMES.length - 1)) / THEMES.length : 0;

  useEffect(() => {
    if (reduced) slide.setValue(index);
    else Animated.timing(slide, { toValue: index, duration: 380, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
  }, [index, reduced, slide]);

  return (
    <View onLayout={(e) => setWidth(e.nativeEvent.layout.width)} style={{ padding: pad, flexDirection: 'row', gap }} accessibilityRole="radiogroup">
      {/* Track: the unselected cells, under the sliding selection. */}
      <View pointerEvents="none" style={{ position: 'absolute', top: pad, left: pad, right: pad, height: 74, flexDirection: 'row', gap }}>
        {THEMES.map(([key]) => (
          <View key={key} style={{ flex: 1, borderRadius: 16, backgroundColor: c.surface2 }} />
        ))}
      </View>
      {cell ? (
        <Animated.View
          pointerEvents="none"
          style={{
            position: 'absolute',
            top: pad,
            left: pad,
            width: cell,
            height: 74,
            borderRadius: 16,
            backgroundColor: brand.primary,
            transform: [{ translateX: slide.interpolate({ inputRange: [0, THEMES.length - 1], outputRange: [0, (cell + gap) * (THEMES.length - 1)] }) }],
          }}
        />
      ) : null}
      {THEMES.map(([key, label, icon]) => {
        const on = state.themePref === key;
        return (
          <Pressable
            key={key}
            onPress={() => {
              if (on) return;
              beginThemeTransition();
              update({ themePref: key });
            }}
            accessibilityRole="radio"
            accessibilityState={{ checked: on }}
            accessibilityLabel={`${label} theme`}
            style={{ flex: 1, height: 74, borderRadius: 16, backgroundColor: cell || !on ? 'transparent' : brand.primary, alignItems: 'center', justifyContent: 'center', gap: 6 }}
          >
            <Feather name={icon} size={19} color={on ? '#FFFFFF' : c.text} />
            <Txt variant="caption" color={on ? '#FFFFFF' : c.text} style={{ fontFamily: font.bold, fontSize: 13 }}>{label}</Txt>
          </Pressable>
        );
      })}
    </View>
  );
}
