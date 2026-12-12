import { Feather } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { router } from '@/lib/router';
import React, { useState } from 'react';
import { Pressable, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { BackHeader, ChipRow, Txt, type IconName } from '@/components/ui';
import { ListRow, TabList } from '@/components/lists';
import { useActions } from '@/store/actions';
import { useContent } from '@/store/ContentStore';
import { useApp } from '@/store/AppStore';
import { radius } from '@/theme/tokens';
import type { ImageSourcePropType } from 'react-native';

type Item = { key: string; kind: string; type: string; title: string; meta: string; image?: ImageSourcePropType; icon: IconName; open: () => void };

/** Everything the learner saved with a bookmark: courses, videos, notes and reels. Opened from Settings. */
export default function Saved() {
  const { colors: c, state } = useApp();
  const insets = useSafeAreaInsets();
  const { courses, videos, notes, reels, coverOf } = useContent();
  const { toggleSave } = useActions();
  const [filter, setFilter] = useState('All');

  const items: Item[] = [];
  courses.forEach((x) => state.saved[`c:${x.id}`] && items.push({ key: `c:${x.id}`, kind: 'Courses', type: 'Course', title: x.title, meta: `${x.lessons} stops`, image: coverOf(x.id), icon: 'map', open: () => router.push(`/course/${x.id}`) }));
  videos.forEach((v) => state.saved[`v:${v.id}`] && items.push({ key: `v:${v.id}`, kind: 'Videos', type: 'Video', title: v.title, meta: v.duration, image: coverOf(v.course), icon: 'play', open: () => router.push({ pathname: '/player/[id]', params: { id: v.course, video: v.id } }) }));
  notes.forEach((n) => state.saved[`n:${n.id}`] && items.push({ key: `n:${n.id}`, kind: 'Notes', type: 'Note', title: n.title, meta: `${n.read} read`, icon: 'file-text', open: () => router.push(`/note/${n.id}`) }));
  reels.forEach((r) => state.saved[`r:${r.id}`] && items.push({ key: `r:${r.id}`, kind: 'Reels', type: 'Reel', title: r.title, meta: r.duration, image: coverOf(r.course), icon: 'film', open: () => router.navigate(`/reels?start=${r.id}`) }));
  const list = items.filter((i) => filter === 'All' || i.kind === filter);
  const count = (k: string) => (k === 'All' ? items.length : items.filter((i) => i.kind === k).length);

  return (
    <View style={{ flex: 1, backgroundColor: c.bg, paddingTop: insets.top + 12 }}>
      <View style={{ paddingHorizontal: 20 }}>
        <BackHeader title="Saved" />
      </View>
      <TabList
        data={list}
        keyOf={(i) => i.key}
        header={
          <View style={{ marginTop: 10, marginBottom: 8 }}>
            <ChipRow options={['All', 'Courses', 'Videos', 'Notes', 'Reels'].map((k) => `${k} ${count(k)}`)} value={`${filter} ${count(filter)}`} onChange={(v) => setFilter(v.replace(/ \d+$/, ''))} />
          </View>
        }
        empty={
          <View style={{ alignItems: 'center', gap: 8, paddingVertical: 44 }}>
            <Feather name="bookmark" size={28} color={c.muted} />
            <Txt variant="h3">Nothing saved yet</Txt>
            <Txt muted style={{ textAlign: 'center' }}>Tap the bookmark on a course, video, note or reel to keep it here.</Txt>
          </View>
        }
        renderItem={({ item: i }) => (
          <ListRow
            onPress={i.open}
            label={`${i.type}: ${i.title}`}
            right={
              <Pressable onPress={() => toggleSave(i.key)} accessibilityRole="button" accessibilityLabel={`Remove ${i.title} from Saved`} style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}>
                <Feather name="x" size={19} color={c.muted} />
              </Pressable>
            }
          >
            {i.image ? (
              <Image source={i.image} style={{ width: 52, height: 52, borderRadius: radius.sm }} contentFit="cover" />
            ) : (
              <View style={{ width: 52, height: 52, borderRadius: radius.sm, borderWidth: 1, borderColor: c.line, alignItems: 'center', justifyContent: 'center' }}>
                <Feather name={i.icon} size={20} color={c.muted} />
              </View>
            )}
            <View style={{ flex: 1, gap: 2 }}>
              <Txt variant="title" numberOfLines={2}>{i.title}</Txt>
              <Txt variant="caption" muted>{i.type} · {i.meta}</Txt>
            </View>
          </ListRow>
        )}
      />
    </View>
  );
}
