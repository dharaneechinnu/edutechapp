import { Feather } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { router } from 'expo-router';
import React, { useEffect, useState } from 'react';
import { Animated, Pressable, View } from 'react-native';
import { IconButton, Row, Screen, Txt } from '@/components/ui';
import { useApp } from '@/store/AppStore';
import { brand, font, radius } from '@/theme/tokens';

const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '', '0', 'del'];
const DEMO_CODE = '4827';

export default function Otp() {
  const { colors: c, state, update } = useApp();
  const [code, setCode] = useState('');
  const [resend, setResend] = useState(30);
  const [verified, setVerified] = useState(false);
  const pop = useState(() => new Animated.Value(0))[0];
  const status = verified ? 'verified' : code.length === 4 ? 'verifying' : 'idle';
  const phone = state.phone || '9876543210';
  const phoneFmt = `${phone.slice(0, 5)} ${phone.slice(5)}`;

  useEffect(() => {
    if (resend <= 0 || status !== 'idle') return;
    const t = setTimeout(() => setResend((r) => r - 1), 1000);
    return () => clearTimeout(t);
  }, [resend, status]);

  useEffect(() => {
    if (code.length !== 4) return;
    const t1 = setTimeout(() => {
      setVerified(true);
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      Animated.spring(pop, { toValue: 1, useNativeDriver: true, bounciness: 12 }).start();
    }, 900);
    const t2 = setTimeout(() => {
      update({ signedIn: true });
      router.replace(state.onboarded ? '/home' : '/onboarding');
    }, 2100);
    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [code]);

  const press = (k: string) => {
    if (status !== 'idle') return;
    Haptics.selectionAsync().catch(() => {});
    if (k === 'del') setCode((v) => v.slice(0, -1));
    else if (k) setCode((v) => (v.length < 4 ? v + k : v));
  };

  const paste = () => {
    if (status !== 'idle') return;
    setCode('');
    DEMO_CODE.split('').forEach((d, i) => setTimeout(() => setCode((v) => (v.length < 4 ? v + d : v)), 140 * (i + 1)));
  };

  if (status === 'verified') {
    return (
      <Screen scroll={false} contentStyle={{ alignItems: 'center', justifyContent: 'center', gap: 14 }}>
        <Animated.View style={{ transform: [{ scale: pop }], width: 76, height: 76, borderRadius: 38, backgroundColor: brand.green, alignItems: 'center', justifyContent: 'center' }}>
          <Feather name="check" size={38} color="#FFFFFF" />
        </Animated.View>
        <Txt variant="h1">Verified</Txt>
        <Txt muted>Just 4 quick questions to set you up.</Txt>
      </Screen>
    );
  }

  return (
    <Screen scroll={false}>
      <IconButton icon="chevron-left" label="Change number" onPress={() => router.back()} />
      <Txt variant="h1" style={{ marginTop: 24, fontSize: 32, lineHeight: 36 }}>Enter the code</Txt>
      <Txt muted style={{ marginTop: 8 }}>
        Sent to <Txt style={{ fontFamily: font.semibold }}>+91 {phoneFmt}</Txt> ·{' '}
        <Txt color={c.primaryText} style={{ fontFamily: font.semibold }} onPress={() => router.back()}>Change</Txt>
      </Txt>

      <Row gap={10} style={{ marginTop: 30 }}>
        {[0, 1, 2, 3].map((i) => {
          const d = code[i];
          const active = i === code.length && status === 'idle';
          const done = status === 'verifying';
          return (
            <View
              key={i}
              accessibilityLabel={d ? `Digit ${i + 1}: ${d}` : `Digit ${i + 1}: empty`}
              style={{
                flex: 1,
                height: 64,
                borderRadius: radius.md,
                borderWidth: 1.5,
                borderColor: done ? brand.green : d ? brand.primary : active ? brand.primary : c.line,
                backgroundColor: c.surface,
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <Txt variant="h1">{d ?? ''}</Txt>
            </View>
          );
        })}
      </Row>

      <Row style={{ marginTop: 16, minHeight: 40, justifyContent: 'space-between' }}>
        {status === 'verifying' ? (
          <Txt variant="title" color={c.primaryText}>Verifying…</Txt>
        ) : (
          <Pressable onPress={paste} accessibilityRole="button" style={{ height: 36, paddingHorizontal: 12, borderRadius: 10, borderWidth: 1, borderColor: c.line, backgroundColor: c.surface, justifyContent: 'center' }}>
            <Txt variant="caption" style={{ fontFamily: font.semibold }}>Paste code from SMS</Txt>
          </Pressable>
        )}
        {resend > 0 ? (
          <Txt variant="small" muted>Resend in 0:{String(resend).padStart(2, '0')}</Txt>
        ) : (
          <Pressable onPress={() => { setResend(30); setCode(''); }} accessibilityRole="button" hitSlop={8}>
            <Txt variant="title" color={c.primaryText}>Resend code</Txt>
          </Pressable>
        )}
      </Row>
      <Txt variant="small" muted style={{ marginTop: 6 }}>Demo: type any 4 digits.</Txt>

      <View style={{ flex: 1 }} />
      <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
        {KEYS.map((k, i) => (
          <Pressable
            key={i}
            disabled={!k}
            onPress={() => press(k)}
            accessibilityRole={k ? 'button' : undefined}
            accessibilityLabel={k === 'del' ? 'Delete digit' : k}
            style={({ pressed }) => ({ width: '33.33%', height: 60, alignItems: 'center', justifyContent: 'center', borderRadius: 14, backgroundColor: pressed && k ? c.surface2 : 'transparent' })}
          >
            {k === 'del' ? <Feather name="delete" size={24} color={c.text} /> : <Txt variant="h2" style={{ fontSize: 24 }}>{k}</Txt>}
          </Pressable>
        ))}
      </View>
    </Screen>
  );
}
