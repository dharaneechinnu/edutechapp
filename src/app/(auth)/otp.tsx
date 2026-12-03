import { Feather } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { router, useLocalSearchParams } from 'expo-router';
import React, { useEffect, useState } from 'react';
import { Animated, Platform, Pressable, View } from 'react-native';
import { hasApi, setTokens } from '@/api/client';
import { api } from '@/api/endpoints';
import { IconButton, Row, Screen, Txt } from '@/components/ui';
import { useLayout } from '@/layout/useLayout';
import { useApp } from '@/store/AppStore';
import { brand, font, radius } from '@/theme/tokens';

const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '', '0', 'del'];
const OFFLINE_CODE = '4827';

export default function Otp() {
  const { colors: c, state, update } = useApp();
  const params = useLocalSearchParams<{ demo?: string; length?: string }>();
  const len = Math.min(8, Math.max(4, Number(params.length) || 4));
  const { wide } = useLayout();
  const [code, setCode] = useState('');
  const [resend, setResend] = useState(30);
  const [verified, setVerified] = useState<null | { newUser: boolean }>(null);
  const [error, setError] = useState<string | null>(null);
  // Test mode: the server returns the code so you can sign in without SMS.
  const [demoCode, setDemoCode] = useState<string | undefined>(hasApi ? params.demo : OFFLINE_CODE);
  const pop = useState(() => new Animated.Value(0))[0];
  const status = verified ? 'verified' : code.length === len && !error ? 'verifying' : 'idle';
  const phone = state.phone || '9876543210';
  const phoneFmt = `${phone.slice(0, 5)} ${phone.slice(5)}`;

  useEffect(() => {
    if (resend <= 0 || status !== 'idle') return;
    const t = setTimeout(() => setResend((r) => r - 1), 1000);
    return () => clearTimeout(t);
  }, [resend, status]);

  useEffect(() => {
    if (code.length !== len || error) return;
    let alive = true;
    const timers: ReturnType<typeof setTimeout>[] = [];
    const succeed = (newUser: boolean) => {
      setVerified({ newUser });
      Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
      Animated.spring(pop, { toValue: 1, useNativeDriver: true, bounciness: 12 }).start();
      timers.push(
        setTimeout(() => {
          update((s) => ({ signedIn: true, onboarded: s.onboarded || !newUser }));
          router.replace(newUser && !state.onboarded ? '/onboarding' : '/home');
        }, 1200),
      );
    };
    if (!hasApi) {
      timers.push(setTimeout(() => alive && succeed(!state.onboarded), 900));
    } else {
      api
        .verifyOtp(phone, code)
        .then(async (r) => {
          if (!alive) return;
          await setTokens({ access: r.access, refresh: r.refresh });
          if (r.user.name) update({ name: r.user.name, xp: r.user.xp });
          succeed(r.is_new);
        })
        .catch((e: Error) => {
          if (!alive) return;
          Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error).catch(() => {});
          setError(e.message);
        });
    }
    return () => {
      alive = false;
      timers.forEach(clearTimeout);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [code, error]);

  const resendCode = async () => {
    setResend(30);
    setCode('');
    setError(null);
    if (!hasApi) return;
    try {
      const r = await api.requestOtp(phone);
      setDemoCode(r.debug_code);
    } catch (e) {
      setError((e as Error).message);
    }
  };

  const press = (k: string) => {
    if (status !== 'idle') return;
    Haptics.selectionAsync().catch(() => {});
    // Typing after a wrong code starts a fresh attempt.
    if (error) {
      setError(null);
      setCode(k && k !== 'del' ? k : '');
      return;
    }
    if (k === 'del') setCode((v) => v.slice(0, -1));
    else if (k) setCode((v) => (v.length < len ? v + k : v));
  };

  // Laptops: type or paste the code on the keyboard (the on-screen keypad is for touch screens).
  useEffect(() => {
    if (Platform.OS !== 'web') return;
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      if (/^[0-9]$/.test(e.key)) press(e.key);
      else if (e.key === 'Backspace') press('del');
    };
    const onPaste = (e: ClipboardEvent) => {
      const digits = (e.clipboardData?.getData('text') ?? '').replace(/\D/g, '').slice(0, len);
      if (digits.length === len && status === 'idle') {
        setError(null);
        setCode(digits);
      }
    };
    window.addEventListener('keydown', onKey);
    window.addEventListener('paste', onPaste);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('paste', onPaste);
    };
  });

  const paste = () => {
    if (status !== 'idle' || !demoCode) return;
    setError(null);
    setCode('');
    demoCode.split('').forEach((d, i) => setTimeout(() => setCode((v) => (v.length < len ? v + d : v)), 140 * (i + 1)));
  };

  if (status === 'verified') {
    return (
      <Screen scroll={false} contentStyle={{ alignItems: 'center', justifyContent: 'center', gap: 14 }}>
        <Animated.View style={{ transform: [{ scale: pop }], width: 76, height: 76, borderRadius: 38, backgroundColor: brand.green, alignItems: 'center', justifyContent: 'center' }}>
          <Feather name="check" size={38} color="#FFFFFF" />
        </Animated.View>
        <Txt variant="h1">Verified</Txt>
        <Txt muted>{verified?.newUser ? 'Just 4 quick questions to set you up.' : 'Welcome back!'}</Txt>
      </Screen>
    );
  }

  return (
    <Screen scroll={false}>
      <IconButton icon="arrow-left" label="Change number" onPress={() => router.back()} />
      {wide ? <View style={{ height: 110 }} /> : null}
      <Txt variant="overline" color={c.primaryText} style={{ marginTop: 28 }}>02 / 02 — Verify</Txt>
      <Txt variant="h1" style={{ marginTop: 10, fontSize: 40, lineHeight: 42 }}>
        Enter the <Txt variant="h1" style={{ fontFamily: font.displayItalic, fontSize: 40, lineHeight: 42 }}>code.</Txt>
      </Txt>
      <Txt muted style={{ marginTop: 10 }}>
        Sent to <Txt style={{ fontFamily: font.mono }}>+91 {phoneFmt}</Txt> ·{' '}
        <Txt color={c.primaryText} style={{ fontFamily: font.semibold }} onPress={() => router.back()}>Change</Txt>
      </Txt>

      <Row gap={10} style={{ marginTop: 30 }}>
        {Array.from({ length: len }, (_, i) => i).map((i) => {
          const d = code[i];
          const active = i === code.length && status === 'idle';
          const done = status === 'verifying';
          const bad = !!error && code.length === len;
          return (
            <View
              key={i}
              accessibilityLabel={d ? `Digit ${i + 1}: ${d}` : `Digit ${i + 1}: empty`}
              style={{
                flex: 1,
                height: len > 4 ? 56 : 64,
                borderRadius: radius.md,
                borderWidth: active ? 1.5 : 1,
                borderColor: bad ? c.danger : done ? brand.green : active ? brand.primary : d ? c.text : c.line,
                backgroundColor: c.surface,
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              {d ? <Txt style={{ fontFamily: font.mono, fontSize: 26, color: c.text }}>{d}</Txt> : active ? <View style={{ width: 2, height: 26, backgroundColor: brand.primary }} /> : null}
            </View>
          );
        })}
      </Row>

      <Row style={{ marginTop: 16, minHeight: 40, justifyContent: 'space-between' }}>
        {status === 'verifying' ? (
          <Txt variant="title" color={c.primaryText}>Verifying…</Txt>
        ) : error ? (
          <Txt variant="title" color={c.danger} style={{ flex: 1 }} accessibilityLiveRegion="polite">{error}</Txt>
        ) : demoCode ? (
          <Pressable onPress={paste} accessibilityRole="button" style={{ height: 34, paddingHorizontal: 12, borderRadius: radius.sm, borderWidth: 1, borderColor: c.line, backgroundColor: c.surface, justifyContent: 'center' }}>
            <Txt variant="overline" color={c.text2}>Paste code from SMS</Txt>
          </Pressable>
        ) : (
          <View />
        )}
        {resend > 0 ? (
          <Txt variant="mono" muted>Resend in 0:{String(resend).padStart(2, '0')}</Txt>
        ) : (
          <Pressable onPress={resendCode} accessibilityRole="button" hitSlop={8}>
            <Txt variant="title" color={c.primaryText}>Resend code</Txt>
          </Pressable>
        )}
      </Row>
      {!hasApi ? <Txt variant="small" muted style={{ marginTop: 6 }}>Demo: type any 4 digits.</Txt> : null}

      <View style={{ flex: 1 }} />
      {wide ? (
        <Txt variant="small" muted style={{ textAlign: 'center', marginBottom: 24 }}>Type or paste the code on your keyboard.</Txt>
      ) : (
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
      )}
    </Screen>
  );
}
