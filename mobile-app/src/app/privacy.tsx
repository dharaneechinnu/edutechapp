import { Feather } from '@expo/vector-icons';
import React, { useState } from 'react';
import { ActivityIndicator, Pressable, Switch, View } from 'react-native';
import { BackHeader, Card, Screen, Sheet, Txt, Button, type IconName } from '@/components/ui';
import { NARROW } from '@/layout/useLayout';
import { useActions } from '@/store/actions';
import { useApp, type AppState } from '@/store/AppStore';
import { router } from '@/lib/router';
import { brand } from '@/theme/tokens';

type Key = keyof AppState['privacy'];
const SWITCHES: { key: Key; icon: IconName; title: string; sub: string }[] = [
  { key: 'showProfile', icon: 'user', title: 'Show me on leaderboards', sub: 'Your first name and best scores on game leaderboards. You always see your own' },
  { key: 'personalised', icon: 'sliders', title: 'Personalised picks', sub: 'Use my activity for recommendations' },
  { key: 'analytics', icon: 'bar-chart-2', title: 'Share usage data', sub: 'Help improve Curiomate' },
];

const POLICY = [
  ['What we collect', 'Your phone number, name, learning stage, interests and learning activity.'],
  ['Why', 'To log you in, save your progress and suggest what to learn next.'],
  ['What we never do', 'Sell your data or show your phone number to other learners.'],
  ['Your control', 'Download or delete your data at any time from this screen.'],
];

export default function Privacy() {
  const { colors: c, state, update, toast } = useApp();
  const account = useActions();
  const [exporting, setExporting] = useState(false);
  const [policy, setPolicy] = useState(false);
  const [del, setDel] = useState(false);

  const exportData = () => {
    setExporting(true);
    setTimeout(() => {
      setExporting(false);
      toast('Your data file is on its way by SMS link');
    }, 1500);
  };

  return (
    <Screen maxWidth={NARROW}>
      <BackHeader title="Privacy" />
      <Card style={{ marginTop: 8, overflow: 'hidden' }}>
        {SWITCHES.map((s, i) => (
          <View key={s.key} style={{ minHeight: 70, paddingHorizontal: 14, flexDirection: 'row', alignItems: 'center', gap: 12, borderTopWidth: i ? 1 : 0, borderTopColor: c.lineSoft }}>
            <View style={{ width: 36, height: 36, borderRadius: 12, backgroundColor: c.surface2, alignItems: 'center', justifyContent: 'center' }}>
              <Feather name={s.icon} size={17} color={c.text} />
            </View>
            <View style={{ flex: 1, gap: 2 }}>
              <Txt variant="title">{s.title}</Txt>
              <Txt variant="caption" muted>{s.sub}</Txt>
            </View>
            <Switch
              value={state.privacy[s.key]}
              onValueChange={(v) => (s.key === 'showProfile' ? account.setOnLeaderboards(v) : update((st) => ({ privacy: { ...st.privacy, [s.key]: v } })))}
              trackColor={{ true: brand.primary, false: c.line }}
              thumbColor="#FFFFFF"
              accessibilityLabel={s.title}
            />
          </View>
        ))}
      </Card>

      <Card style={{ marginTop: 16, overflow: 'hidden' }}>
        <Row2 icon="download" label="Download my data" onPress={exportData} right={exporting ? <ActivityIndicator color={brand.primary} /> : undefined} />
        <Row2 icon="file-text" label="Privacy policy" onPress={() => setPolicy(true)} border />
        <Row2 icon="trash-2" label="Delete account" danger onPress={() => setDel(true)} border />
      </Card>

      <Sheet visible={policy} onClose={() => setPolicy(false)} label="Privacy policy">
        <Txt variant="h3">Privacy in short</Txt>
        {POLICY.map(([h, t]) => (
          <View key={h} style={{ gap: 2 }}>
            <Txt variant="title">{h}</Txt>
            <Txt variant="small" muted>{t}</Txt>
          </View>
        ))}
        <Button label="Close" variant="outline" onPress={() => setPolicy(false)} />
      </Sheet>

      <Sheet visible={del} onClose={() => setDel(false)} label="Delete account">
        <Txt variant="h3">Delete your account?</Txt>
        <Txt muted>Everything is removed and can’t be recovered.</Txt>
        <Button label="Delete account" variant="danger" onPress={async () => { if (!(await account.deleteAccount())) return; setDel(false); router.replace('/login'); }} />
        <Button label="Cancel" variant="ghost" onPress={() => setDel(false)} />
      </Sheet>
    </Screen>
  );
}

function Row2({ icon, label, onPress, danger, border, right }: { icon: IconName; label: string; onPress: () => void; danger?: boolean; border?: boolean; right?: React.ReactNode }) {
  const { colors: c } = useApp();
  return (
    <Pressable onPress={onPress} accessibilityRole="button" style={({ pressed }) => ({ minHeight: 60, paddingHorizontal: 14, flexDirection: 'row', alignItems: 'center', gap: 12, borderTopWidth: border ? 1 : 0, borderTopColor: c.lineSoft, backgroundColor: pressed ? c.surface2 : 'transparent' })}>
      <View style={{ width: 36, height: 36, borderRadius: 12, backgroundColor: danger ? c.dangerSoft : c.surface2, alignItems: 'center', justifyContent: 'center' }}>
        <Feather name={icon} size={17} color={danger ? c.danger : c.text} />
      </View>
      <Txt variant="bodyStrong" color={danger ? c.danger : undefined} style={{ flex: 1 }}>{label}</Txt>
      {right ?? <Feather name="chevron-right" size={18} color={c.muted} />}
    </Pressable>
  );
}
