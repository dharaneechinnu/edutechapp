import React from 'react';
import { View } from 'react-native';
import { LogoMark, Txt } from '@/components/ui';
import { useApp } from '@/store/AppStore';
import { brand, font } from '@/theme/tokens';
import { useLayout } from './useLayout';

const INK = brand.ink;
const PAPER = brand.paper;
const PAPER_DIM = 'rgba(242,239,230,0.62)';
const RULE = 'rgba(242,239,230,0.14)';

const TRACKS = ['C++', 'DSA', 'Python', 'SQL', 'Full stack', 'AI'];

const CODE: { n: string; text: string; note?: string; tone?: 'comment' | 'code' }[] = [
  { n: '01', text: '// lesson 03 · pointers, visually', tone: 'comment' },
  { n: '02', text: 'int x = 7;' },
  { n: '03', text: 'int* p = &x;', note: 'p holds the address' },
  { n: '04', text: 'cout << *p;', note: 'prints 7' },
];

/** A small editor card with line numbers: the signature graphic of sign-in. `compact` for phones. */
export function CodeCard({ compact = false }: { compact?: boolean }) {
  return (
    <View style={{ backgroundColor: compact ? INK : 'rgba(242,239,230,0.04)', borderWidth: 1, borderColor: RULE, borderRadius: 12, overflow: 'hidden' }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 14, height: 36, borderBottomWidth: 1, borderBottomColor: RULE }}>
        <View style={{ flexDirection: 'row', gap: 6 }}>
          {[0, 1, 2].map((i) => <View key={i} style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: i === 0 ? brand.primary : RULE }} />)}
        </View>
        <Txt variant="overline" color={PAPER_DIM} style={{ fontSize: 10 }}>pointers.cpp</Txt>
      </View>
      <View style={{ paddingVertical: compact ? 12 : 16, gap: compact ? 4 : 7 }}>
        {CODE.map((l) => (
          <View key={l.n} style={{ flexDirection: 'row', alignItems: 'baseline', paddingHorizontal: 14, gap: 14 }}>
            <Txt style={{ fontFamily: font.monoRegular, fontSize: compact ? 12 : 13.5, color: 'rgba(242,239,230,0.3)', width: 18 }}>{l.n}</Txt>
            <Txt style={{ fontFamily: font.monoRegular, fontSize: compact ? 12.5 : 14.5, color: l.tone === 'comment' ? PAPER_DIM : PAPER }}>{l.text}</Txt>
            {l.note && !compact ? <Txt style={{ fontFamily: font.monoRegular, fontSize: 12.5, color: brand.orangeBright }}>  ← {l.note}</Txt> : null}
          </View>
        ))}
        <View style={{ flexDirection: 'row', paddingHorizontal: 14, gap: 14 }}>
          <Txt style={{ fontFamily: font.monoRegular, fontSize: compact ? 12 : 13.5, color: 'rgba(242,239,230,0.3)', width: 18 }}>05</Txt>
          <View style={{ width: 8, height: compact ? 15 : 18, backgroundColor: brand.primary }} />
        </View>
      </View>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 14, paddingVertical: 10, borderTopWidth: 1, borderTopColor: RULE }}>
        <Txt variant="overline" color={PAPER_DIM} style={{ fontSize: 10 }}>5 min</Txt>
        <View style={{ flex: 1, height: 2, backgroundColor: RULE }}>
          <View style={{ width: '62%', height: 2, backgroundColor: brand.primary }} />
        </View>
        <Txt variant="overline" color={PAPER} style={{ fontSize: 10 }}>62%</Txt>
      </View>
    </View>
  );
}

/**
 * Sign-in and onboarding frame. Phones and tablets: the screen as is.
 * Wide windows: an ink panel on the left (headline, the code card, the tracks) and the form in a 440px column on the right.
 */
export function AuthFrame({ children }: { children: React.ReactNode }) {
  const { wide, full } = useLayout();
  const { colors: c } = useApp();
  if (!wide) return <>{children}</>;
  return (
    <View style={{ flex: 1, flexDirection: 'row', backgroundColor: c.bg }}>
      <View style={{ flex: 1, backgroundColor: INK, padding: full ? 56 : 40, justifyContent: 'space-between' }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <LogoMark size={34} inverted />
            <Txt color={PAPER} style={{ fontFamily: font.display, fontSize: 28, lineHeight: 32 }}>Curiomate</Txt>
          </View>
          <Txt variant="overline" color={PAPER_DIM}>Learn to code</Txt>
        </View>

        <View style={{ maxWidth: 620, gap: 36 }}>
          <View style={{ gap: 18 }}>
            <Txt variant="overline" color={brand.orangeBright}>No. 001 — a field notebook for coders</Txt>
            <Txt color={PAPER} style={{ fontFamily: font.display, fontSize: full ? 68 : 54, lineHeight: full ? 68 : 56, letterSpacing: -1.2 }}>
              Learn to code,{'\n'}
              <Txt color={brand.primary} style={{ fontFamily: font.displayItalic, fontSize: full ? 68 : 54, lineHeight: full ? 68 : 56 }}>one small step</Txt> a day.
            </Txt>
            <Txt color={PAPER_DIM} style={{ fontFamily: font.regular, fontSize: 17, lineHeight: 26, maxWidth: 480 }}>
              Five-minute lessons, real practice and an AI mentor that knows the lesson you are on. Built for students and freshers starting a tech career.
            </Txt>
          </View>
          <CodeCard />
        </View>

        <View style={{ gap: 14 }}>
          <View style={{ height: 1, backgroundColor: RULE }} />
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 18 }}>
            {TRACKS.map((t, i) => (
              <Txt key={t} variant="overline" color={i === 0 ? PAPER : PAPER_DIM}>{t}</Txt>
            ))}
          </View>
        </View>
      </View>
      <View style={{ width: full ? 520 : 460, backgroundColor: c.bg }}>
        <View style={{ flex: 1, width: '100%', maxWidth: 440, alignSelf: 'center' }}>{children}</View>
      </View>
    </View>
  );
}
