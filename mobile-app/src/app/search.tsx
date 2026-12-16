import { Feather } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { router } from '@/lib/router';
import React, { useMemo, useState } from 'react';
import { Pressable, ScrollView, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Chip, IconButton, Row, Txt, type IconName } from '@/components/ui';
import { useContent } from '@/store/ContentStore';
import { useApp } from '@/store/AppStore';
import { font } from '@/theme/tokens';
import type { AppImage } from '@/data/images';

type Hit = { key: string; kind: string; title: string; sub: string; image?: AppImage; icon: IconName; go: () => void };
const POPULAR = ['Pointers', 'SQL', 'pandas', 'React', 'Big-O', 'LLM'];

// A stable empty list, so the search results aren't rebuilt on every render while the Notes flag is off.
const NO_NOTES: typeof import('@/data/content').notes = [];

export default function Search() {
  const { colors: c } = useApp();
  const { courses, exercises, notes: allNotes, reels, videos, coverOf, flag } = useContent();
  const notes = flag('notes', false) ? allNotes : NO_NOTES;
  const insets = useSafeAreaInsets();
  const [q, setQ] = useState('');

  const all: Hit[] = useMemo(
    () => [
      ...courses.map((x) => ({ key: `c${x.id}`, kind: 'Course', title: x.title, sub: `${x.lessons} lessons · ${x.tag}`, image: coverOf(x.id), icon: 'book' as IconName, go: () => router.push(`/course/${x.id}`) })),
      ...videos.map((v) => ({ key: v.id, kind: 'Video', title: v.title, sub: v.duration, image: coverOf(v.course), icon: 'play' as IconName, go: () => router.push({ pathname: '/player/[id]', params: { id: v.course, video: v.id } }) })),
      ...notes.map((n) => ({ key: n.id, kind: 'Note', title: n.title, sub: n.meta, icon: 'file-text' as IconName, go: () => router.push(`/note/${n.id}`) })),
      ...reels.map((r) => ({ key: r.id, kind: 'Reel', title: r.title, sub: `${r.topic} · ${r.duration}`, image: coverOf(r.course), icon: 'film' as IconName, go: () => router.navigate(`/reels?start=${r.id}`) })),
      ...exercises.map((e) => ({ key: `e${e.id}`, kind: 'Practice', title: e.title, sub: e.meta, icon: 'zap' as IconName, go: () => router.push(`/exercise/${e.id}`) })),
    ],
    [courses, exercises, notes, reels, videos, coverOf],
  );

  const term = q.trim().toLowerCase();
  const hits = term ? all.filter((h) => `${h.title} ${h.sub} ${h.kind}`.toLowerCase().includes(term)) : [];

  return (
    <View style={{ flex: 1, backgroundColor: c.bg, paddingTop: insets.top + 8 }}>
      <Row style={{ paddingHorizontal: 16 }} gap={10}>
        <IconButton icon="chevron-left" label="Back" onPress={() => router.back()} />
        <View style={{ flex: 1, height: 48, borderRadius: 24, backgroundColor: c.surface, borderWidth: 1.5, borderColor: q ? c.primaryText : c.lineSoft, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 14, gap: 8 }}>
          <Feather name="search" size={18} color={c.muted} />
          <TextInput
            value={q}
            onChangeText={setQ}
            autoFocus
            placeholder={flag('notes', false) ? 'Courses, videos, notes…' : 'Courses, videos, reels…'}
            placeholderTextColor={c.dim}
            returnKeyType="search"
            accessibilityLabel="Search"
            style={{ flex: 1, minWidth: 0, color: c.text, fontSize: 15.5, fontFamily: font.medium, height: 46 }}
          />
          {q ? (
            <Pressable onPress={() => setQ('')} hitSlop={10} accessibilityRole="button" accessibilityLabel="Clear search">
              <Feather name="x-circle" size={18} color={c.muted} />
            </Pressable>
          ) : null}
        </View>
      </Row>

      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: 20, paddingBottom: insets.bottom + 40 }}>
        {!term ? (
          <>
            <Txt variant="title">Popular</Txt>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 12 }}>
              {POPULAR.map((p) => <Chip key={p} label={p} icon="trending-up" onPress={() => setQ(p)} />)}
            </View>
            <Txt variant="title" style={{ marginTop: 26 }}>Browse courses</Txt>
            <View style={{ marginTop: 12, gap: 10 }}>
              {courses.map((x) => (
                <Pressable key={x.id} onPress={() => router.push(`/course/${x.id}`)} accessibilityRole="button" style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
                  <Image source={coverOf(x.id)} style={{ width: 52, height: 52, borderRadius: 14 }} contentFit="cover" />
                  <View style={{ flex: 1 }}>
                    <Txt variant="title">{x.title}</Txt>
                    <Txt variant="caption" muted>{x.lessons} lessons · {x.level}</Txt>
                  </View>
                  <Feather name="chevron-right" size={18} color={c.muted} />
                </Pressable>
              ))}
            </View>
          </>
        ) : hits.length ? (
          <>
            <Txt variant="caption" muted>{hits.length} result{hits.length === 1 ? '' : 's'}</Txt>
            <View style={{ marginTop: 12, gap: 12 }}>
              {hits.map((h) => (
                <Pressable key={h.key} onPress={h.go} accessibilityRole="button" accessibilityLabel={`${h.kind}: ${h.title}`} style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
                  {h.image ? (
                    <Image source={h.image} style={{ width: 52, height: 52, borderRadius: 14 }} contentFit="cover" />
                  ) : (
                    <View style={{ width: 52, height: 52, borderRadius: 14, backgroundColor: c.surface2, alignItems: 'center', justifyContent: 'center' }}>
                      <Feather name={h.icon} size={20} color={c.text} />
                    </View>
                  )}
                  <View style={{ flex: 1, gap: 2 }}>
                    <Txt variant="title">{h.title}</Txt>
                    <Txt variant="caption" muted><Txt variant="caption" color={c.primaryText} style={{ fontFamily: font.bold }}>{h.kind}</Txt> · {h.sub}</Txt>
                  </View>
                </Pressable>
              ))}
            </View>
          </>
        ) : (
          <View style={{ alignItems: 'center', paddingVertical: 60, gap: 10 }}>
            <Feather name="search" size={32} color={c.muted} />
            <Txt variant="h3">No results for “{q.trim()}”</Txt>
            <Txt muted>Try a topic like SQL or React</Txt>
          </View>
        )}
      </ScrollView>
    </View>
  );
}
