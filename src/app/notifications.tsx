import { Feather } from '@expo/vector-icons';
import { router } from 'expo-router';
import React from 'react';
import { Pressable, View } from 'react-native';
import { BackHeader, Card, FadeIn, Screen, Txt, type IconName } from '@/components/ui';
import { NARROW } from '@/layout/useLayout';
import type { Notif } from '@/data/content';
import { useActions } from '@/store/actions';
import { useContent } from '@/store/ContentStore';
import { useApp } from '@/store/AppStore';
import { brand, font } from '@/theme/tokens';

const ICON: Record<Notif['icon'], { icon: IconName; bg: string }> = {
  code: { icon: 'code', bg: brand.purple },
  flame: { icon: 'zap', bg: brand.orange },
  reel: { icon: 'film', bg: brand.green },
  play: { icon: 'play', bg: brand.primary },
  badge: { icon: 'award', bg: brand.orangeBright },
};

export default function Notifications() {
  const { colors: c, state } = useApp();
  const { notifications } = useContent();
  const learn = useActions();
  const unread = notifications.filter((n) => !state.notifRead[n.id]).length;
  const markAll = () => learn.readAllNotifications(notifications.map((n) => n.id));

  return (
    <Screen maxWidth={NARROW}>
      <BackHeader
        title="Notifications"
        right={
          unread ? (
            <Pressable onPress={markAll} hitSlop={8} accessibilityRole="button" style={{ height: 44, justifyContent: 'center' }}>
              <Txt variant="title" color={c.primaryText} style={{ fontSize: 13.5 }}>Mark all read</Txt>
            </Pressable>
          ) : undefined
        }
      />
      {(['Today', 'Earlier'] as const).map((g, gi) => (
        <FadeIn key={g} delay={gi * 80}>
          <Txt variant="overline" muted style={{ marginTop: 18, marginBottom: 8, marginLeft: 4 }}>{g}</Txt>
          <Card style={{ overflow: 'hidden' }}>
            {notifications
              .filter((n) => n.group === g)
              .map((n, i) => {
                const isUnread = !state.notifRead[n.id];
                const meta = ICON[n.icon] ?? ICON.play;
                return (
                  <Pressable
                    key={n.id}
                    onPress={() => {
                      learn.readNotification(n.id);
                      if (n.to) router.push(n.to as never);
                    }}
                    accessibilityRole="button"
                    accessibilityLabel={`${isUnread ? 'Unread. ' : ''}${n.title}. ${n.sub}. ${n.time}`}
                    style={({ pressed }) => ({ minHeight: 74, paddingHorizontal: 14, paddingVertical: 12, flexDirection: 'row', alignItems: 'center', gap: 12, borderTopWidth: i ? 1 : 0, borderTopColor: c.lineSoft, backgroundColor: pressed ? c.surface2 : isUnread ? c.sel : 'transparent' })}
                  >
                    <View style={{ width: 44, height: 44, borderRadius: 14, backgroundColor: meta.bg, alignItems: 'center', justifyContent: 'center' }}>
                      <Feather name={meta.icon} size={19} color="#FFFFFF" />
                    </View>
                    <View style={{ flex: 1, gap: 2 }}>
                      <Txt variant="title" style={{ fontFamily: isUnread ? font.bold : font.semibold }}>{n.title}</Txt>
                      <Txt variant="caption" muted>{n.sub}</Txt>
                    </View>
                    <View style={{ alignItems: 'flex-end', gap: 6 }}>
                      <Txt variant="caption" muted>{n.time}</Txt>
                      {isUnread ? <View style={{ width: 9, height: 9, borderRadius: 5, backgroundColor: brand.primary }} /> : null}
                    </View>
                  </Pressable>
                );
              })}
          </Card>
        </FadeIn>
      ))}
      {!state.notifOn ? (
        <Pressable onPress={() => router.navigate('/settings')} accessibilityRole="button" style={{ marginTop: 18, borderRadius: 16, backgroundColor: c.warm, padding: 14, flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <Feather name="bell-off" size={18} color={c.orangeText} />
          <Txt variant="small" color={c.warmText} style={{ flex: 1 }}>Push notifications are off. Turn them on in Settings.</Txt>
        </Pressable>
      ) : null}
    </Screen>
  );
}
