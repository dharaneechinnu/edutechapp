import { Feather } from '@expo/vector-icons';
import { router } from 'expo-router';
import React, { useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, TextInput, View } from 'react-native';
import { Button, FadeIn, LogoMark, Row, Screen, Txt } from '@/components/ui';
import { hasApi } from '@/api/client';
import { api } from '@/api/endpoints';
import { CodeCard } from '@/layout/AuthFrame';
import { useLayout } from '@/layout/useLayout';
import { useApp } from '@/store/AppStore';
import { brand, font, radius } from '@/theme/tokens';

export default function Login() {
  const { colors: c, update } = useApp();
  const [phone, setPhone] = useState('');
  const [focused, setFocused] = useState(false);
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const valid = phone.length === 10;
  const { wide } = useLayout();

  const send = async () => {
    if (!valid || sending) return;
    setSending(true);
    setError(null);
    update({ phone });
    if (!hasApi) {
      // Offline demo: no server, any code works.
      setTimeout(() => {
        setSending(false);
        router.push('/otp');
      }, 700);
      return;
    }
    try {
      const r = await api.requestOtp(phone);
      router.push({ pathname: '/otp', params: { length: String(r.length), ...(r.debug_code ? { demo: r.debug_code } : {}) } });
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setSending(false);
    }
  };

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <Screen contentStyle={{ flexGrow: 1 }}>
        {/* On wide windows the ink panel beside the form already carries the brand and the code card. */}
        {wide ? <View style={{ flex: 1, maxHeight: 150 }} /> : (
          <>
            <FadeIn>
              <Row gap={10} style={{ justifyContent: 'space-between' }}>
                <Row gap={10}>
                  <LogoMark size={30} />
                  <Txt style={{ fontFamily: font.display, fontSize: 24, lineHeight: 28 }}>Curiomate</Txt>
                </Row>
                <Txt variant="overline" muted>Learn to code</Txt>
              </Row>
            </FadeIn>

            <FadeIn delay={60} style={{ marginTop: 26 }}>
              <CodeCard compact />
            </FadeIn>
          </>
        )}

        <FadeIn delay={120} style={{ marginTop: 30, gap: 10 }}>
          <Txt variant="overline" color={c.primaryText}>01 / 02 — Sign in</Txt>
          <Txt variant="h1" style={{ fontSize: 40, lineHeight: 42 }}>
            Welcome to{'\n'}<Txt variant="h1" style={{ fontFamily: font.displayItalic, fontSize: 40, lineHeight: 42 }}>Curiomate.</Txt>
          </Txt>
          <Txt muted>Sign in or sign up with your mobile number. No password needed.</Txt>
        </FadeIn>

        <FadeIn delay={180} style={{ marginTop: 28, gap: 8 }}>
          <Txt variant="overline" color={c.text2}>Mobile number</Txt>
          <Row
            gap={10}
            style={{
              height: 56,
              borderRadius: radius.md,
              borderWidth: 1,
              borderColor: valid ? brand.green : focused ? c.text : c.line,
              backgroundColor: c.surface,
              paddingLeft: 14,
              paddingRight: 8,
            }}
          >
            <Txt style={{ fontFamily: font.mono, fontSize: 16, color: c.muted }}>+91</Txt>
            <View style={{ width: 1, height: 24, backgroundColor: c.line }} />
            <TextInput
              value={phone}
              onChangeText={(t) => {
                setPhone(t.replace(/\D/g, '').slice(0, 10));
                setError(null);
              }}
              onFocus={() => setFocused(true)}
              onBlur={() => setFocused(false)}
              keyboardType="number-pad"
              textContentType="telephoneNumber"
              autoComplete="tel"
              placeholder="98765 43210"
              placeholderTextColor={c.dim}
              accessibilityLabel="Mobile number"
              returnKeyType="done"
              onSubmitEditing={send}
              style={{ flex: 1, minWidth: 0, height: 52, color: c.text, fontSize: 18, fontFamily: font.mono, letterSpacing: 1.2 }}
            />
            {valid ? (
              <View style={{ width: 26, height: 26, borderRadius: 13, backgroundColor: brand.green, alignItems: 'center', justifyContent: 'center' }}>
                <Feather name="check" size={14} color="#FFFFFF" />
              </View>
            ) : null}
          </Row>
          {error ? (
            <Txt variant="small" color={c.danger} accessibilityLiveRegion="polite">{error}</Txt>
          ) : (
            <Txt variant="small" muted>We’ll send a 4-digit code by SMS.</Txt>
          )}
        </FadeIn>

        <FadeIn delay={240}>
          <Button label={sending ? 'Sending code' : 'Get OTP'} onPress={send} disabled={!valid} loading={sending} style={{ marginTop: 22 }} />
          <Pressable onPress={() => setPhone('9876543210')} style={{ alignSelf: 'center', paddingVertical: 14 }} accessibilityRole="button">
            <Txt variant="title" color={c.primaryText} style={{ fontSize: 14 }}>Use demo number</Txt>
          </Pressable>
        </FadeIn>

        <View style={{ flex: 1, minHeight: 16 }} />
        <Txt variant="small" muted style={{ textAlign: 'center' }}>
          By continuing you agree to our <Txt variant="small" style={{ fontFamily: font.semibold }}>Terms</Txt> and{' '}
          <Txt variant="small" style={{ fontFamily: font.semibold }}>Privacy Policy</Txt>.
        </Txt>
      </Screen>
    </KeyboardAvoidingView>
  );
}
