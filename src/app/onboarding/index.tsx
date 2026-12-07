import { Feather } from '@expo/vector-icons';
import { router } from '@/lib/router';
import React, { useRef, useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Button, FadeIn, IconButton, ProgressBar, Row, Tap, Txt } from '@/components/ui';
import { dailyGoals, reminders, stages, tracks } from '@/data/content';
import { useActions } from '@/store/actions';
import { useApp } from '@/store/AppStore';
import { brand, font } from '@/theme/tokens';

function Radio({ on }: { on: boolean }) {
  const { colors: c } = useApp();
  return (
    <View style={{ width: 24, height: 24, borderRadius: 12, borderWidth: 2, borderColor: on ? brand.primary : c.line, alignItems: 'center', justifyContent: 'center' }}>
      {on ? <View style={{ width: 12, height: 12, borderRadius: 6, backgroundColor: brand.primary }} /> : null}
    </View>
  );
}

export default function Onboarding() {
  const { colors: c, state } = useApp();
  const { saveProfile } = useActions();
  const insets = useSafeAreaInsets();
  const [step, setStep] = useState(0);
  const [name, setName] = useState(state.name);
  const [stage, setStage] = useState<string | null>(state.stage);
  const [picked, setPicked] = useState<string[]>(state.interests);
  const [minutes, setMinutes] = useState(state.dailyMin);
  const [reminder, setReminder] = useState(state.reminder);
  const advanceTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const need = Math.max(0, 2 - picked.length);
  const canNext = [name.trim().length > 0, !!stage, picked.length >= 2, true][step];
  const label = step === 3 ? 'Build my plan' : step === 2 ? (need > 0 ? `Pick ${need} more` : `Continue · ${picked.length} selected`) : 'Continue';

  const finish = (skip = false) => {
    saveProfile({
      name: name.trim(),
      stage: stage ?? (skip ? 'college' : null),
      interests: picked.length ? picked : skip ? ['C++', 'Data Science'] : picked,
      dailyMin: minutes,
      reminder,
    });
    router.replace('/onboarding/ready');
  };
  const next = () => {
    if (!canNext) return;
    if (step < 3) setStep(step + 1);
    else finish();
  };
  const pickStage = (k: string) => {
    setStage(k);
    if (advanceTimer.current) clearTimeout(advanceTimer.current);
    advanceTimer.current = setTimeout(() => setStep((s) => (s === 1 ? 2 : s)), 380);
  };

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: c.bg }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <Row style={{ paddingTop: insets.top + 8, paddingHorizontal: 14 }} gap={6}>
        <View style={{ opacity: step > 0 ? 1 : 0.3 }}>
          <IconButton icon="chevron-left" label="Previous question" onPress={() => step > 0 && setStep(step - 1)} bg="transparent" />
        </View>
        <View style={{ flex: 1 }} accessibilityRole="progressbar" accessibilityValue={{ min: 1, max: 4, now: step + 1 }}>
          <ProgressBar value={(step + 1) / 4} height={4} />
        </View>
        <Pressable onPress={() => finish(true)} hitSlop={10} style={{ paddingHorizontal: 10, height: 44, justifyContent: 'center' }} accessibilityRole="button">
          <Txt variant="title" muted style={{ fontSize: 14 }}>Skip</Txt>
        </Pressable>
      </Row>

      <ScrollView contentContainerStyle={{ padding: 24, paddingTop: 24 }} keyboardShouldPersistTaps="handled">
        <Txt variant="caption" muted style={{ fontFamily: font.semibold, fontSize: 13 }}>{step + 1} of 4</Txt>

        {step === 0 && (
          <FadeIn key="s0">
            <Txt variant="h1" style={{ marginTop: 8, fontSize: 30, lineHeight: 35 }}>What’s your first name?</Txt>
            <TextInput
              value={name}
              onChangeText={(t) => setName(t.slice(0, 24))}
              placeholder="Type your name"
              placeholderTextColor={c.dim}
              autoFocus
              autoCapitalize="words"
              accessibilityLabel="First name"
              returnKeyType="next"
              onSubmitEditing={next}
              style={{ marginTop: 36, height: 60, borderBottomWidth: 2, borderBottomColor: name.trim() ? brand.primary : c.lineSoft, color: c.text, fontSize: 26, fontFamily: font.bold }}
            />
            {name.trim() ? (
              <FadeIn>
                <Txt muted style={{ marginTop: 14 }}>Nice to meet you, <Txt style={{ fontFamily: font.bold }}>{name.trim()}</Txt>.</Txt>
              </FadeIn>
            ) : null}
          </FadeIn>
        )}

        {step === 1 && (
          <FadeIn key="s1">
            <Txt variant="h1" style={{ marginTop: 8, fontSize: 30, lineHeight: 35 }}>Which best describes you?</Txt>
            <View style={{ marginTop: 22 }} accessibilityRole="radiogroup">
              {stages.map((s) => {
                const on = stage === s.key;
                return (
                  <Pressable key={s.key} onPress={() => pickStage(s.key)} accessibilityRole="radio" accessibilityState={{ checked: on }} style={{ minHeight: 72, flexDirection: 'row', alignItems: 'center', gap: 14, borderBottomWidth: 1, borderBottomColor: c.lineSoft, paddingVertical: 8 }}>
                    <View style={{ flex: 1, gap: 3 }}>
                      <Txt variant="bodyStrong" color={on ? c.primaryText : c.text} style={{ fontSize: 17, fontFamily: font.bold }}>{s.title}</Txt>
                      <Txt variant="small" muted>{s.sub}</Txt>
                    </View>
                    <Radio on={on} />
                  </Pressable>
                );
              })}
            </View>
          </FadeIn>
        )}

        {step === 2 && (
          <FadeIn key="s2">
            <Txt variant="h1" style={{ marginTop: 8, fontSize: 30, lineHeight: 35 }}>What do you want to learn?</Txt>
            <Txt muted style={{ marginTop: 8 }}>Choose 2 or more.</Txt>
            <View style={{ marginTop: 22, flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
              {tracks.map((t) => {
                const on = picked.includes(t);
                return (
                  <Tap
                    key={t}
                    onPress={() => setPicked((p) => (on ? p.filter((x) => x !== t) : [...p, t]))}
                    accessibilityRole="checkbox"
                    accessibilityState={{ checked: on }}
                    style={{ height: 46, paddingLeft: 12, paddingRight: 16, borderRadius: 23, borderWidth: 1.5, borderColor: on ? brand.primary : c.line, backgroundColor: on ? brand.primary : 'transparent', flexDirection: 'row', alignItems: 'center', gap: 8 }}
                  >
                    <Feather name={on ? 'check' : 'plus'} size={16} color={on ? '#FFFFFF' : c.text} />
                    <Txt variant="bodyStrong" color={on ? '#FFFFFF' : c.text} style={{ fontSize: 14.5 }}>{t}</Txt>
                  </Tap>
                );
              })}
            </View>
          </FadeIn>
        )}

        {step === 3 && (
          <FadeIn key="s3">
            <Txt variant="h1" style={{ marginTop: 8, fontSize: 30, lineHeight: 35 }}>Set a daily goal</Txt>
            <View style={{ marginTop: 18 }} accessibilityRole="radiogroup">
              {dailyGoals.map((g) => {
                const on = minutes === g.minutes;
                return (
                  <Pressable key={g.minutes} onPress={() => setMinutes(g.minutes)} accessibilityRole="radio" accessibilityState={{ checked: on }} style={{ minHeight: 64, flexDirection: 'row', alignItems: 'center', gap: 14, borderBottomWidth: 1, borderBottomColor: c.lineSoft }}>
                    <Txt variant="h3" color={on ? c.primaryText : c.muted} style={{ width: 70 }}>{g.minutes} min</Txt>
                    <View style={{ flex: 1 }}>
                      <Txt variant="bodyStrong" style={{ fontFamily: font.bold }}>{g.title}</Txt>
                      <Txt variant="small" muted>{g.sub}</Txt>
                    </View>
                    <Radio on={on} />
                  </Pressable>
                );
              })}
            </View>
            <Txt variant="title" style={{ marginTop: 26 }}>Daily reminder</Txt>
            <View style={{ marginTop: 10, flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              {reminders.map((r) => {
                const on = reminder === r.key;
                return (
                  <Tap key={r.key} onPress={() => setReminder(r.key)} accessibilityRole="radio" accessibilityState={{ checked: on }} style={{ height: 40, paddingHorizontal: 14, borderRadius: 20, borderWidth: 1.5, borderColor: on ? brand.primary : c.line, backgroundColor: on ? brand.primary : c.surface, justifyContent: 'center' }}>
                    <Txt variant="caption" color={on ? '#FFFFFF' : c.text} style={{ fontSize: 13.5, fontFamily: font.semibold }}>{r.label}</Txt>
                  </Tap>
                );
              })}
            </View>
          </FadeIn>
        )}
      </ScrollView>

      <View style={{ paddingHorizontal: 24, paddingTop: 12, paddingBottom: insets.bottom + 18 }}>
        <Button label={label} onPress={next} disabled={!canNext} />
      </View>
    </KeyboardAvoidingView>
  );
}
