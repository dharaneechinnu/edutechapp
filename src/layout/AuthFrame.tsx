import { Feather } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import React from 'react';
import { View } from 'react-native';
import { LogoMark, Txt, type IconName } from '@/components/ui';
import { images } from '@/data/images';
import { useApp } from '@/store/AppStore';
import { font } from '@/theme/tokens';
import { useLayout } from './useLayout';

const POINTS: { icon: IconName; title: string; text: string }[] = [
  { icon: 'play-circle', title: 'Short video lessons', text: 'C++, DSA, Python, SQL, full stack and AI, in 5–10 minute steps.' },
  { icon: 'code', title: 'Practise as you go', text: 'Quizzes, fill-in-the-code and interactive coding activities.' },
  { icon: 'message-circle', title: 'An AI mentor on every page', text: 'Stuck on an error? Ask about the exact lesson you are on.' },
  { icon: 'award', title: 'Cohorts and certificates', text: 'Learn with a batch, join live sessions, earn a shareable certificate.' },
];

/**
 * Sign-in and onboarding frame. Phones and tablets: the screen as is.
 * Wide windows: a brand panel on the left (what Curiomate is, social proof) and the form in a 480px column on the right,
 * the way most learning sites present sign-in on a laptop.
 */
export function AuthFrame({ children }: { children: React.ReactNode }) {
  const { wide, full } = useLayout();
  const { colors: c } = useApp();
  if (!wide) return <>{children}</>;
  return (
    <View style={{ flex: 1, flexDirection: 'row', backgroundColor: c.bg }}>
      <View style={{ flex: 1, overflow: 'hidden' }}>
        <Image source={images.heroLogin} style={{ position: 'absolute', width: '100%', height: '100%' }} contentFit="cover" />
        <LinearGradient colors={['rgba(31,58,170,0.94)', 'rgba(47,91,234,0.88)', 'rgba(122,90,248,0.86)']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }} style={{ position: 'absolute', width: '100%', height: '100%' }} />
        <View style={{ flex: 1, padding: full ? 56 : 40, justifyContent: 'space-between' }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
            <LogoMark size={40} inverted />
            <Txt variant="h3" color="#FFFFFF" style={{ fontSize: 22 }}>Curiomate</Txt>
          </View>
          <View style={{ maxWidth: 560, gap: 28 }}>
            <View style={{ gap: 12 }}>
              <Txt variant="display" color="#FFFFFF" style={{ fontSize: full ? 44 : 36, lineHeight: full ? 50 : 42 }}>Learn to code, one small step a day.</Txt>
              <Txt color="rgba(255,255,255,0.86)" style={{ fontSize: 17, lineHeight: 25 }}>Bite-sized lessons and real practice for students and freshers starting a tech career.</Txt>
            </View>
            <View style={{ gap: 18 }}>
              {POINTS.map((p) => (
                <View key={p.title} style={{ flexDirection: 'row', gap: 14, alignItems: 'flex-start' }}>
                  <View style={{ width: 40, height: 40, borderRadius: 12, backgroundColor: 'rgba(255,255,255,0.16)', alignItems: 'center', justifyContent: 'center' }}>
                    <Feather name={p.icon} size={19} color="#FFFFFF" />
                  </View>
                  <View style={{ flex: 1, gap: 2 }}>
                    <Txt variant="title" color="#FFFFFF" style={{ fontSize: 15.5 }}>{p.title}</Txt>
                    <Txt variant="small" color="rgba(255,255,255,0.8)" style={{ fontSize: 14, lineHeight: 20 }}>{p.text}</Txt>
                  </View>
                </View>
              ))}
            </View>
          </View>
          <Txt variant="small" color="rgba(255,255,255,0.7)">
            Made for learners in India · <Txt variant="small" color="#FFFFFF" style={{ fontFamily: font.semibold }}>Free to start</Txt>
          </Txt>
        </View>
      </View>
      <View style={{ width: full ? 520 : 460, backgroundColor: c.bg, borderLeftWidth: 1, borderLeftColor: c.lineSoft }}>
        <View style={{ flex: 1, width: '100%', maxWidth: 440, alignSelf: 'center' }}>{children}</View>
      </View>
    </View>
  );
}
