import { Feather } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { router, usePathname } from 'expo-router';
import React, { useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { LogoMark, Txt, type IconName } from '@/components/ui';
import { images } from '@/data/images';
import { useMentor } from '@/mentor/MentorProvider';
import { useApp, useStreak } from '@/store/AppStore';
import { useContent } from '@/store/ContentStore';
import { brand, font } from '@/theme/tokens';

type Item = { key: string; label: string; icon: IconName; href: string; match: string[]; badge?: number };

/**
 * Desktop navigation. Replaces the bottom tab bar on wide windows and stays put on every signed-in screen,
 * so a learner on a laptop never has to go "back" to reach another section.
 * `full` shows labels (248px); otherwise it is a 76px icon rail with tooltips.
 */
export function Sidebar({ full }: { full: boolean }) {
  const { colors: c, state } = useApp();
  const { notifications, exercises } = useContent();
  const { available, open, info } = useMentor();
  const pathname = usePathname();
  const streak = useStreak();
  const unread = notifications.filter((n) => !state.notifRead[n.id]).length;
  const practice = exercises.find((e) => e.status !== 'Done') ?? exercises[0];
  const [hover, setHover] = useState(false);

  const learn: Item[] = [
    { key: 'home', label: 'Home', icon: 'home', href: '/home', match: ['/home', '/streak'] },
    { key: 'library', label: 'Library', icon: 'book-open', href: '/library', match: ['/library', '/course', '/player', '/note', '/search'] },
    { key: 'reels', label: 'Reels', icon: 'film', href: '/reels', match: ['/reels'] },
    { key: 'cohorts', label: 'Cohorts', icon: 'users', href: '/cohorts', match: ['/cohorts', '/cohort/'] },
    { key: 'certificates', label: 'Certificates', icon: 'award', href: '/certificates', match: ['/certificates', '/certificate/'] },
  ];
  const you: Item[] = [
    { key: 'notifications', label: 'Notifications', icon: 'bell', href: '/notifications', match: ['/notifications'], badge: unread || undefined },
    { key: 'settings', label: 'Settings', icon: 'settings', href: '/settings', match: ['/settings', '/privacy'] },
  ];
  const isActive = (i: Item) => i.match.some((m) => pathname === m || pathname.startsWith(m.endsWith('/') ? m : `${m}/`) || pathname.startsWith(`${m}?`));

  const width = full ? 248 : 76;
  return (
    <View role="navigation" accessibilityLabel="Main" style={{ width, backgroundColor: c.surface, borderRightWidth: 1, borderRightColor: c.lineSoft }}>
      <ScrollView contentContainerStyle={{ flexGrow: 1, paddingVertical: 18, paddingHorizontal: full ? 14 : 12, gap: 4 }} showsVerticalScrollIndicator={false}>
        <Pressable onPress={() => router.navigate('/home')} accessibilityRole="link" accessibilityLabel="Curiomate home" style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: full ? 6 : 2, marginBottom: 18 }}>
          <LogoMark size={32} />
          {full ? <Txt style={{ fontFamily: font.display, fontSize: 26, lineHeight: 30, color: c.text }}>Curiomate</Txt> : null}
        </Pressable>

        <NavButton
          full={full}
          label="Practise now"
          icon="zap"
          primary
          onPress={() => router.push(practice ? `/exercise/${practice.id}` : '/library')}
        />
        <View style={{ height: 14 }} />

        {full ? <Group label="Learn" /> : null}
        {learn.map((i) => <NavItem key={i.key} item={i} active={isActive(i)} full={full} />)}

        {available ? (
          <NavButton full={full} label={`Ask ${info?.name ?? 'AI mentor'}`} icon="message-circle" tint={brand.purple} onPress={() => open()} />
        ) : null}

        {full ? <Group label="You" /> : <View style={{ height: 1, backgroundColor: c.lineSoft, marginVertical: 10, marginHorizontal: 8 }} />}
        {you.map((i) => <NavItem key={i.key} item={i} active={isActive(i)} full={full} />)}

        <View style={{ flex: 1, minHeight: 20 }} />

        <Pressable
          onPress={() => router.navigate('/settings')}
          onHoverIn={() => setHover(true)}
          onHoverOut={() => setHover(false)}
          accessibilityRole="button"
          accessibilityLabel={`${state.name || 'Your profile'}, ${streak} day streak, ${state.xp} XP`}
          style={{ flexDirection: 'row', alignItems: 'center', gap: 10, padding: full ? 10 : 6, borderRadius: 16, backgroundColor: hover ? c.surface2 : 'transparent' }}
        >
          <Image source={images.avatarUser} style={{ width: 36, height: 36, borderRadius: 8 }} />
          {full ? (
            <View style={{ flex: 1, gap: 2 }}>
              <Txt variant="title" numberOfLines={1}>{state.name || 'Learner'}</Txt>
              <Txt variant="caption" muted>
                <Txt variant="caption" color={c.primaryText} style={{ fontFamily: font.mono, fontSize: 11 }}>{streak}D STREAK</Txt>
                <Txt variant="caption" muted style={{ fontFamily: font.mono, fontSize: 11 }}> · {state.xp} XP</Txt>
              </Txt>
            </View>
          ) : null}
        </Pressable>
      </ScrollView>
    </View>
  );
}

function Group({ label }: { label: string }) {
  return <Txt variant="overline" muted style={{ fontSize: 10.5, marginTop: 6, marginBottom: 6, marginLeft: 12 }}>{label}</Txt>;
}

function NavItem({ item, active, full }: { item: Item; active: boolean; full: boolean }) {
  const { colors: c } = useApp();
  const [hover, setHover] = useState(false);
  const fg = active ? c.text : c.muted;
  return (
    <Pressable
      onPress={() => router.navigate(item.href)}
      onHoverIn={() => setHover(true)}
      onHoverOut={() => setHover(false)}
      accessibilityRole="link"
      accessibilityState={{ selected: active }}
      accessibilityLabel={item.badge ? `${item.label}, ${item.badge} unread` : item.label}
      // @ts-expect-error `title` is a web-only prop (native tooltip on the icon rail).
      title={full ? undefined : item.label}
      style={{ height: 42, borderRadius: 8, flexDirection: 'row', alignItems: 'center', justifyContent: full ? 'flex-start' : 'center', gap: 12, paddingHorizontal: full ? 12 : 0, backgroundColor: active ? c.surface2 : hover ? c.surface2 : 'transparent' }}
    >
      {/* Vermilion tick marks the current section. */}
      {active ? <View style={{ position: 'absolute', left: 0, top: 11, bottom: 11, width: 2, backgroundColor: brand.primary }} /> : null}
      <View>
        <Feather name={item.icon} size={19} color={fg} />
        {item.badge && !full ? <View style={{ position: 'absolute', top: -3, right: -4, width: 9, height: 9, borderRadius: 5, backgroundColor: brand.orangeBright, borderWidth: 2, borderColor: c.surface }} /> : null}
      </View>
      {full ? <Txt variant="title" color={fg} style={{ flex: 1, fontFamily: active ? font.semibold : font.medium, fontSize: 14.5 }}>{item.label}</Txt> : null}
      {item.badge && full ? (
        <View style={{ minWidth: 22, height: 20, paddingHorizontal: 6, borderRadius: 4, backgroundColor: brand.primary, alignItems: 'center', justifyContent: 'center' }}>
          <Txt variant="overline" color="#FFFFFF" style={{ fontSize: 10.5, letterSpacing: 0 }}>{item.badge}</Txt>
        </View>
      ) : null}
    </Pressable>
  );
}

function NavButton({ full, label, icon, onPress, primary, tint }: { full: boolean; label: string; icon: IconName; onPress: () => void; primary?: boolean; tint?: string }) {
  const { colors: c } = useApp();
  const [hover, setHover] = useState(false);
  const bg = primary ? brand.primary : hover ? c.surface2 : 'transparent';
  const fg = primary ? '#FFFFFF' : (tint ?? c.muted);
  return (
    <Pressable
      onPress={onPress}
      onHoverIn={() => setHover(true)}
      onHoverOut={() => setHover(false)}
      accessibilityRole="button"
      accessibilityLabel={label}
      // @ts-expect-error `title` is a web-only prop.
      title={full ? undefined : label}
      style={{
        height: 44,
        borderRadius: 8,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: full ? 'flex-start' : 'center',
        gap: 12,
        paddingHorizontal: full ? 12 : 0,
        backgroundColor: bg,
        opacity: primary && hover ? 0.92 : 1,
        marginTop: primary ? 0 : 4,
      }}
    >
      <Feather name={icon} size={19} color={fg} />
      {full ? <Txt variant="title" color={fg} style={{ fontSize: 14.5 }}>{label}</Txt> : null}
    </Pressable>
  );
}
