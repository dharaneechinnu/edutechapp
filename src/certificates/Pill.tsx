import { Feather } from '@expo/vector-icons';
import React from 'react';
import { View } from 'react-native';
import type { CertificateStatus } from '@/api/endpoints';
import { Txt } from '@/components/ui';
import { useApp } from '@/store/AppStore';
import { font } from '@/theme/tokens';
import { STATUS } from './look';

export function StatusPill({ status }: { status: CertificateStatus }) {
  const { colors: c } = useApp();
  const s = STATUS[status];
  const [bg, fg] = { green: [c.greenSoft, c.greenText], blue: [c.sel, c.primaryText], orange: [c.warm, c.orangeText], red: [c.dangerSoft, c.danger], muted: [c.surface2, c.muted] }[s.tone];
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 5, alignSelf: 'flex-start', height: 26, paddingHorizontal: 10, borderRadius: 13, backgroundColor: bg }}>
      <Feather name={s.icon} size={13} color={fg} />
      <Txt variant="caption" color={fg} style={{ fontFamily: font.bold }}>{s.label}</Txt>
    </View>
  );
}
