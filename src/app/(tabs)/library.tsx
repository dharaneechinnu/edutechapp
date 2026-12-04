import { Feather } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { router, useLocalSearchParams } from 'expo-router';
import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Animated, Pressable, ScrollView, View, type ImageSourcePropType } from 'react-native';
import { Card, ChipRow, FadeIn, IconButton, ProgressBar, Row, Screen, Tap, Txt, type IconName } from '@/components/ui';
import { Grid } from '@/layout/Grid';
import { cell, useLayout } from '@/layout/useLayout';
import { useActions } from '@/store/actions';
import { useContent } from '@/store/ContentStore';
import { useApp, useStreak } from '@/store/AppStore';
import { brand, font } from '@/theme/tokens';

type Tab = 'video' | 'notes' | 'reels' | 'mylist' | 'activity';
const TABS: { key: Tab; label: string }[] = [
  { key: 'video', label: 'Video' },
  { key: 'notes', label: 'Notes' },
  { key: 'reels', label: 'Reels' },
  { key: 'mylist', label: 'My List' },
  { key: 'activity', label: 'Activity' },
];

export default function Library() {
  const { colors: c } = useApp();
  const params = useLocalSearchParams<{ tab?: string }>();
  const fromUrl = TABS.some((t) => t.key === params.tab) ? (params.tab as Tab) : 'video';
  const [picked, setPicked] = useState<{ tab: Tab; url: Tab } | null>(null);
  // A new ?tab= link wins over an earlier manual pick.
  const tab = picked && picked.url === fromUrl ? picked.tab : fromUrl;
  const setTab = (t: Tab) => setPicked({ tab: t, url: fromUrl });

  return (
    <Screen bottomSpace={110} padded={false}>
      <Row style={{ paddingHorizontal: 20, justifyContent: 'space-between' }}>
        <Txt variant="h1" style={{ fontSize: 32, lineHeight: 38 }}>Library</Txt>
        <IconButton icon="search" label="Search library" onPress={() => router.push('/search')} />
      </Row>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 20, gap: 22 }} style={{ marginTop: 10, borderBottomWidth: 1, borderBottomColor: c.lineSoft, flexGrow: 0 }} accessibilityRole="tablist">
        {TABS.map((t) => {
          const on = tab === t.key;
          return (
            <Pressable key={t.key} onPress={() => setTab(t.key)} accessibilityRole="tab" accessibilityState={{ selected: on }} style={{ height: 48, justifyContent: 'center' }}>
              <Txt variant="title" color={on ? c.text : c.muted} style={{ fontSize: 14.5 }}>{t.label}</Txt>
              {on ? <View style={{ position: 'absolute', left: 0, right: 0, bottom: -1, height: 3, borderTopLeftRadius: 3, borderTopRightRadius: 3, backgroundColor: brand.primary }} /> : null}
            </Pressable>
          );
        })}
      </ScrollView>
      <View style={{ paddingHorizontal: 20 }}>
        {tab === 'video' && <VideoTab />}
        {tab === 'notes' && <NotesTab />}
        {tab === 'reels' && <ReelsTab />}
        {tab === 'mylist' && <MyListTab />}
        {tab === 'activity' && <ActivityTab />}
      </View>
    </Screen>
  );
}

function SaveButton({ saved, onPress }: { saved: boolean; onPress: () => void }) {
  const { colors: c } = useApp();
  return (
    <Pressable onPress={onPress} hitSlop={8} accessibilityRole="button" accessibilityLabel={saved ? 'Remove from My List' : 'Save to My List'} style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}>
      <Feather name="bookmark" size={20} color={saved ? c.primaryText : c.muted} style={saved ? { opacity: 1 } : undefined} />
      {saved ? <View style={{ position: 'absolute', width: 8, height: 8, borderRadius: 4, backgroundColor: c.primaryText, top: 9, right: 9 }} /> : null}
    </Pressable>
  );
}

function VideoTab() {
  const cols = useListCols();
  const { colors: c, state } = useApp();
  const { videos, courses, courseById, coverOf } = useContent();
  const { toggleSave } = useActions();
  const [filter, setFilter] = useState('All');
  const tags = ['All', ...Array.from(new Set(courses.map((x) => x.tag)))];
  const list = videos.filter((v) => filter === 'All' || courseById(v.course).tag === filter);
  const resume = videos.find((v) => v.progress > 0 && v.progress < 100) ?? videos[0];
  const openVideo = (v: { id: string; course: string }) => router.push({ pathname: '/player/[id]', params: { id: v.course, video: v.id } });
  return (
    <FadeIn>
      {resume ? (
      <Tap onPress={() => openVideo(resume)} accessibilityRole="button" accessibilityLabel={`Continue ${resume.title}`} style={{ marginTop: 18 }}>
        <View style={{ height: 186, borderRadius: 24, overflow: 'hidden' }}>
          <Image source={coverOf(resume.course)} style={{ flex: 1 }} contentFit="cover" />
          <View style={{ position: 'absolute', left: 14, top: 14, height: 26, paddingHorizontal: 10, borderRadius: 13, backgroundColor: 'rgba(11,18,32,0.65)', justifyContent: 'center' }}>
            <Txt variant="overline" color="#FFFFFF" style={{ fontSize: 11 }}>Continue</Txt>
          </View>
          <View style={{ position: 'absolute', alignSelf: 'center', top: 63, width: 60, height: 60, borderRadius: 30, backgroundColor: brand.primary, alignItems: 'center', justifyContent: 'center' }}>
            <Feather name="play" size={24} color="#FFFFFF" />
          </View>
          <View style={{ position: 'absolute', left: 0, right: 0, bottom: 0 }}>
            <ProgressBar value={resume.progress / 100} height={5} track="rgba(255,255,255,0.25)" />
          </View>
        </View>
        <Row style={{ marginTop: 10, justifyContent: 'space-between' }}>
          <Txt variant="title" style={{ fontSize: 16, flex: 1 }} numberOfLines={1}>{resume.title}</Txt>
          <Txt variant="caption" color={c.primaryText} style={{ fontFamily: font.semibold }}>{resume.progress ? `${resume.progress}% watched` : resume.duration}</Txt>
        </Row>
      </Tap>
      ) : null}
      <View style={{ marginTop: 18 }}>
        <ChipRow options={tags} value={filter} onChange={setFilter} />
      </View>
      <Grid cols={cols} gap={12} style={{ marginTop: 16 }}>
        {list.map((v) => {
          const saved = !!state.saved[`v:${v.id}`];
          return (
            <Row key={v.id} gap={6}>
              <Tap onPress={() => openVideo(v)} accessibilityRole="button" accessibilityLabel={v.title} style={{ flex: 1, flexDirection: 'row', gap: 14, alignItems: 'center' }}>
                <View style={{ width: 120, height: 76, borderRadius: 18, overflow: 'hidden' }}>
                  <Image source={coverOf(v.course)} style={{ flex: 1 }} contentFit="cover" />
                  <View style={{ position: 'absolute', right: 6, bottom: 9, height: 20, paddingHorizontal: 7, borderRadius: 10, backgroundColor: 'rgba(11,18,32,0.78)', justifyContent: 'center' }}>
                    <Txt variant="caption" color="#FFFFFF" style={{ fontSize: 11, fontFamily: font.bold }}>{v.duration}</Txt>
                  </View>
                  <View style={{ position: 'absolute', left: 0, right: 0, bottom: 0 }}><ProgressBar value={v.progress / 100} height={4} track="rgba(255,255,255,0.2)" /></View>
                </View>
                <View style={{ flex: 1, gap: 4 }}>
                  <Txt variant="title">{v.title}</Txt>
                  <Txt variant="caption" color={v.progress === 100 ? c.muted : v.progress ? c.primaryText : c.purpleText} style={{ fontFamily: font.semibold }}>
                    {v.progress === 100 ? 'Watched' : v.progress ? `${v.progress}% watched` : 'New'}
                  </Txt>
                </View>
              </Tap>
              <SaveButton saved={saved} onPress={() => toggleSave(`v:${v.id}`)} />
            </Row>
          );
        })}
        {list.length === 0 ? <Txt muted style={{ textAlign: 'center', paddingVertical: 30 }}>No videos in this track yet</Txt> : null}
      </Grid>
    </FadeIn>
  );
}

/** Two columns of rows on laptops, three on big screens; one on phones. */
const useListCols = () => {
  const { wide, full } = useLayout();
  return wide ? (full ? 3 : 2) : 1;
};

const tintOf = (t: 'orange' | 'blue' | 'purple') => (t === 'orange' ? brand.orange : t === 'blue' ? brand.primary : brand.purple);

function NotesTab() {
  const cols = useListCols();
  const { colors: c, state, update, toast } = useApp();
  const { notes, flag } = useContent();
  const download = (id: string) => {
    if (state.downloads[id]) return;
    update((s) => ({ downloads: { ...s.downloads, [id]: 'loading' } }));
    setTimeout(() => {
      update((s) => ({ downloads: { ...s.downloads, [id]: 'done' } }));
      toast('Saved for offline');
    }, 1200);
  };
  return (
    <FadeIn>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -20, marginTop: 18 }} contentContainerStyle={{ paddingHorizontal: 20, gap: 12 }}>
        {notes.slice(0, 3).map((n) => {
          const id = n.id;
          return (
            <Tap key={id} onPress={() => router.push(`/note/${id}`)} accessibilityRole="button" accessibilityLabel={n.title} style={{ width: 150, height: 190, borderRadius: 20, borderTopRightRadius: 4, backgroundColor: tintOf(n.tint), padding: 16, justifyContent: 'space-between' }}>
              <View style={{ alignSelf: 'flex-start', height: 24, paddingHorizontal: 9, borderRadius: 12, backgroundColor: 'rgba(11,18,32,0.85)', justifyContent: 'center' }}>
                <Txt variant="caption" color="#FFFFFF" style={{ fontSize: 11, fontFamily: font.bold }}>{n.kind}</Txt>
              </View>
              <View style={{ gap: 6 }}>
                {[0.9, 0.7, 0.8].map((w, i) => <View key={i} style={{ height: 5, width: `${w * 100}%`, borderRadius: 3, backgroundColor: 'rgba(255,255,255,0.35)' }} />)}
              </View>
              <View>
                <Txt variant="h3" color="#FFFFFF" style={{ fontSize: 16, lineHeight: 20 }}>{n.title}</Txt>
                <Txt variant="caption" color="rgba(255,255,255,0.85)">{n.read} read</Txt>
              </View>
            </Tap>
          );
        })}
      </ScrollView>
      <Grid cols={cols} gap={10} style={{ marginTop: 18 }}>
        {notes.map((n) => {
          const dl = state.downloads[n.id];
          return (
            <Card key={n.id} style={{ padding: 10, paddingRight: 8, flexDirection: 'row', alignItems: 'center', gap: 6, borderRadius: 22 }}>
              <Pressable onPress={() => router.push(`/note/${n.id}`)} accessibilityRole="button" accessibilityLabel={n.title} style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 14 }}>
                <View style={{ width: 48, height: 56, borderRadius: 10, borderTopRightRadius: 4, backgroundColor: tintOf(n.tint), alignItems: 'center', justifyContent: 'flex-end', paddingBottom: 8 }}>
                  <Txt variant="caption" color="#FFFFFF" style={{ fontSize: 10.5, fontFamily: font.bold }}>{n.kind}</Txt>
                </View>
                <View style={{ flex: 1, gap: 3 }}>
                  <Txt variant="title" style={{ fontSize: 14.5 }}>{n.title}</Txt>
                  <Txt variant="caption" muted>{n.meta}{state.notesRead[n.id] ? ' · Read' : ''}</Txt>
                </View>
              </Pressable>
              {flag('offline_downloads') ? (
              <Pressable
                onPress={() => download(n.id)}
                accessibilityRole="button"
                accessibilityLabel={dl === 'done' ? 'Downloaded for offline' : 'Download for offline'}
                style={{ width: 44, height: 44, borderRadius: 22, borderWidth: 1.5, borderColor: dl === 'done' ? brand.primary : c.line, backgroundColor: dl === 'done' ? brand.primary : 'transparent', alignItems: 'center', justifyContent: 'center' }}
              >
                {dl === 'loading' ? <ActivityIndicator size="small" color={brand.primary} /> : <Feather name={dl === 'done' ? 'check' : 'download'} size={18} color={dl === 'done' ? '#FFFFFF' : c.text} />}
              </Pressable>
              ) : null}
            </Card>
          );
        })}
      </Grid>
    </FadeIn>
  );
}

function ReelsTab() {
  const { wide, full } = useLayout();
  const reelCols = wide ? (full ? 6 : 5) : 3;
  const { colors: c, state } = useApp();
  const { reels, coverOf } = useContent();
  const [filter, setFilter] = useState('All');
  const list = reels.filter((r) => filter === 'All' || state.saved[`r:${r.id}`]);
  return (
    <FadeIn>
      <View style={{ marginTop: 18 }}><ChipRow options={['All', 'Saved']} value={filter} onChange={setFilter} /></View>
      <View style={{ marginTop: 14, flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {list.map((r) => (
          <Tap key={r.id} onPress={() => router.navigate(`/reels?start=${r.id}`)} accessibilityRole="button" accessibilityLabel={r.title} style={{ width: cell(reelCols, 8), height: 188, borderRadius: 18, overflow: 'hidden' }}>
            <Image source={coverOf(r.course)} style={{ position: 'absolute', width: '100%', height: '100%' }} contentFit="cover" />
            <View style={{ position: 'absolute', width: '100%', height: '100%', backgroundColor: 'rgba(5,8,18,0.45)' }} />
            <View style={{ flex: 1, padding: 10, justifyContent: 'space-between' }}>
              <Row style={{ justifyContent: 'space-between' }}>
                <View style={{ height: 20, paddingHorizontal: 7, borderRadius: 10, backgroundColor: 'rgba(11,18,32,0.6)', justifyContent: 'center' }}>
                  <Txt variant="caption" color="#FFFFFF" style={{ fontSize: 10.5, fontFamily: font.bold }}>{r.duration}</Txt>
                </View>
                {state.saved[`r:${r.id}`] ? <Feather name="bookmark" size={14} color="#FFFFFF" /> : null}
              </Row>
              <View style={{ alignSelf: 'center', width: 38, height: 38, borderRadius: 19, backgroundColor: 'rgba(255,255,255,0.2)', alignItems: 'center', justifyContent: 'center' }}>
                <Feather name="play" size={16} color="#FFFFFF" />
              </View>
              <Txt variant="caption" color="#FFFFFF" numberOfLines={3} style={{ fontSize: 12.5, fontFamily: font.bold }}>{r.title}</Txt>
            </View>
          </Tap>
        ))}
      </View>
      {list.length === 0 ? (
        <View style={{ alignItems: 'center', gap: 10, paddingVertical: 40 }}>
          <Feather name="bookmark" size={32} color={c.muted} />
          <Txt muted>No saved reels yet</Txt>
        </View>
      ) : null}
    </FadeIn>
  );
}

function MyListTab() {
  const cols = useListCols();
  const { colors: c, state } = useApp();
  const { courses, videos, notes, reels, coverOf } = useContent();
  const { toggleSave } = useActions();
  const [filter, setFilter] = useState('All');
  type Item = { key: string; kind: string; type: string; title: string; meta: string; image?: ImageSourcePropType; icon: IconName; color: string; open: () => void };
  const items: Item[] = [];
  courses.forEach((x) => state.saved[`c:${x.id}`] && items.push({ key: `c:${x.id}`, kind: 'Courses', type: 'Course', title: x.title, meta: `${x.lessons} lessons`, image: coverOf(x.id), icon: 'book', color: c.primaryText, open: () => router.push(`/course/${x.id}`) }));
  videos.forEach((v) => state.saved[`v:${v.id}`] && items.push({ key: `v:${v.id}`, kind: 'Videos', type: 'Video', title: v.title, meta: v.duration, image: coverOf(v.course), icon: 'play', color: c.purpleText, open: () => router.push({ pathname: '/player/[id]', params: { id: v.course, video: v.id } }) }));
  notes.forEach((n) => state.saved[`n:${n.id}`] && items.push({ key: `n:${n.id}`, kind: 'Notes', type: 'Note', title: n.title, meta: `${n.read} read`, icon: 'file-text', color: c.orangeText, open: () => router.push(`/note/${n.id}`) }));
  reels.forEach((r) => state.saved[`r:${r.id}`] && items.push({ key: `r:${r.id}`, kind: 'Reels', type: 'Reel', title: r.title, meta: r.duration, image: coverOf(r.course), icon: 'film', color: c.greenText, open: () => router.navigate(`/reels?start=${r.id}`) }));
  const list = items.filter((i) => filter === 'All' || i.kind === filter);
  const count = (k: string) => (k === 'All' ? items.length : items.filter((i) => i.kind === k).length);

  return (
    <FadeIn>
      <View style={{ marginTop: 18 }}>
        <ChipRow options={['All', 'Courses', 'Videos', 'Notes', 'Reels'].map((k) => `${k} ${count(k)}`)} value={`${filter} ${count(filter)}`} onChange={(v) => setFilter(v.replace(/ \d+$/, ''))} />
      </View>
      <Grid cols={cols} gap={10} style={{ marginTop: 16 }}>
        {list.map((i) => (
          <Card key={i.key} style={{ padding: 10, paddingRight: 6, flexDirection: 'row', alignItems: 'center', gap: 6, borderRadius: 22 }}>
            <Pressable onPress={i.open} accessibilityRole="button" accessibilityLabel={i.title} style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 14 }}>
              {i.image ? (
                <Image source={i.image} style={{ width: 54, height: 54, borderRadius: 16 }} contentFit="cover" />
              ) : (
                <View style={{ width: 54, height: 54, borderRadius: 16, backgroundColor: c.warm, alignItems: 'center', justifyContent: 'center' }}>
                  <Feather name={i.icon} size={21} color={c.orangeText} />
                </View>
              )}
              <View style={{ flex: 1, gap: 3 }}>
                <Txt variant="title" style={{ fontSize: 14.5 }}>{i.title}</Txt>
                <Txt variant="caption" muted><Txt variant="caption" color={i.color} style={{ fontFamily: font.bold }}>{i.type}</Txt> · {i.meta}</Txt>
              </View>
            </Pressable>
            <Pressable onPress={() => toggleSave(i.key)} accessibilityRole="button" accessibilityLabel="Remove from My List" style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}>
              <Feather name="x" size={19} color={c.muted} />
            </Pressable>
          </Card>
        ))}
        {list.length === 0 ? (
          <View style={{ alignItems: 'center', gap: 12, paddingVertical: 44 }}>
            <View style={{ width: 72, height: 72, borderRadius: 24, backgroundColor: c.purpleSoft, alignItems: 'center', justifyContent: 'center' }}>
              <Feather name="bookmark" size={30} color={c.purpleText} />
            </View>
            <Txt variant="h3">Nothing saved yet</Txt>
            <Txt muted>Tap the bookmark on anything</Txt>
          </View>
        ) : null}
      </Grid>
    </FadeIn>
  );
}

function ActivityTab() {
  const cols = useListCols();
  const { colors: c, state } = useApp();
  const { exercises } = useContent();
  const streak = useStreak();
  const today = exercises.find((e) => e.status !== 'Done') ?? exercises[0];
  const [filter, setFilter] = useState('All');
  const [flipped, setFlipped] = useState(false);
  const flip = useState(() => new Animated.Value(0))[0];
  useEffect(() => {
    Animated.spring(flip, { toValue: flipped ? 1 : 0, useNativeDriver: true, friction: 7 }).start();
  }, [flipped, flip]);
  const FILTER_TYPE: Record<string, string> = { Quiz: 'quiz', Code: 'code', Cards: 'cards', Interactive: 'web' };
  const list = exercises.filter((e) => filter === 'All' || e.type === FILTER_TYPE[filter]);
  const typeIcon: Record<string, IconName> = { quiz: 'help-circle', code: 'code', cards: 'layers', web: 'mouse-pointer' };
  const typeColor: Record<string, string> = { quiz: brand.purple, code: brand.orange, cards: brand.primary, web: brand.green };
  const todayStats = today?.type === 'web' ? ['Interactive', `+${today.xp} XP`] : [`${today?.questions.length ?? 0} Qs`, `~${Math.max(1, Math.round((today?.questions.length ?? 0) * 1.2))} min`, `+${today?.xp ?? 0} XP`];
  const statusColor = (s: string) => (s === 'Today' ? c.purpleText : s === 'Done' ? c.muted : c.orangeText);

  return (
    <FadeIn>
      <Row gap={8} style={{ marginTop: 18 }}>
        {[
          { v: String(streak), l: 'Streak', icon: 'zap' as IconName, bg: brand.orange },
          { v: String(state.xp), l: 'XP', icon: 'award' as IconName, bg: brand.primary },
          { v: '86%', l: 'Accuracy', icon: 'target' as IconName, bg: brand.purple },
        ].map((s) => (
          <Card key={s.l} style={{ flex: 1, height: 64, borderRadius: 18, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 9 }}>
            <View style={{ width: 32, height: 32, borderRadius: 11, backgroundColor: s.bg, alignItems: 'center', justifyContent: 'center' }}>
              <Feather name={s.icon} size={16} color="#FFFFFF" />
            </View>
            <View>
              <Txt variant="h3" style={{ fontSize: 18, lineHeight: 21 }}>{s.v}</Txt>
              <Txt variant="caption" muted style={{ fontSize: 11 }}>{s.l}</Txt>
            </View>
          </Card>
        ))}
      </Row>

      <Tap onPress={() => router.push(`/exercise/${today?.id ?? 'cpp'}`)} accessibilityRole="button" accessibilityLabel={`Start today's exercise, ${today?.title ?? ''}`} style={{ marginTop: 12, borderRadius: 28, backgroundColor: brand.purple, padding: 18, gap: 12 }}>
        <View style={{ alignSelf: 'flex-start', height: 26, paddingHorizontal: 10, borderRadius: 13, backgroundColor: 'rgba(11,18,32,0.85)', justifyContent: 'center' }}>
          <Txt variant="overline" color="#FFFFFF" style={{ fontSize: 11 }}>Today</Txt>
        </View>
        <Txt variant="h2" color="#FFFFFF" style={{ fontSize: 25, lineHeight: 30 }}>{today?.title}</Txt>
        <Row gap={16}>
          {todayStats.map((t) => <Txt key={t} variant="caption" color="#FFFFFF" style={{ fontFamily: font.bold, fontSize: 13 }}>{t}</Txt>)}
        </Row>
        <View style={{ alignSelf: 'flex-start', height: 46, paddingHorizontal: 22, borderRadius: 23, backgroundColor: '#FFFFFF', flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <Feather name="play" size={15} color={brand.purple} />
          <Txt variant="title" color={brand.purple}>Start</Txt>
        </View>
      </Tap>

      <View style={{ marginTop: 18 }}><ChipRow options={exercises.some((e) => e.type === 'web') ? ['All', 'Quiz', 'Code', 'Cards', 'Interactive'] : ['All', 'Quiz', 'Code', 'Cards']} value={filter} onChange={setFilter} /></View>
      <Grid cols={cols} gap={10} style={{ marginTop: 14 }}>
        {list.map((e) => (
          <Tap key={e.id} onPress={() => router.push(`/exercise/${e.id}`)} accessibilityRole="button" accessibilityLabel={e.title}>
            <Card style={{ padding: 12, flexDirection: 'row', alignItems: 'center', gap: 12, borderRadius: 22 }}>
              <View style={{ width: 46, height: 46, borderRadius: 15, backgroundColor: typeColor[e.type], alignItems: 'center', justifyContent: 'center' }}>
                <Feather name={typeIcon[e.type]} size={21} color="#FFFFFF" />
              </View>
              <View style={{ flex: 1, gap: 3 }}>
                <Txt variant="title">{e.title}</Txt>
                <Txt variant="caption" muted>{e.meta} · <Txt variant="caption" color={c.primaryText} style={{ fontFamily: font.bold }}>+{e.xp} XP</Txt></Txt>
              </View>
              <View style={{ height: 26, paddingHorizontal: 10, borderRadius: 13, borderWidth: 1.5, borderColor: statusColor(e.status), justifyContent: 'center' }}>
                <Txt variant="caption" color={statusColor(e.status)} style={{ fontSize: 11.5, fontFamily: font.bold }}>{e.status}</Txt>
              </View>
            </Card>
          </Tap>
        ))}
      </Grid>

      <Pressable onPress={() => setFlipped((f) => !f)} accessibilityRole="button" accessibilityLabel={flipped ? 'Flashcard answer. Tap to see the question' : 'Flashcard: What does Big-O measure? Tap to flip'} style={{ marginTop: 16, height: 170 }}>
        <Animated.View style={{ position: 'absolute', width: '100%', height: '100%', backfaceVisibility: 'hidden', borderRadius: 26, backgroundColor: brand.orange, padding: 18, justifyContent: 'space-between', transform: [{ perspective: 1000 }, { rotateY: flip.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '180deg'] }) }] }}>
          <Txt variant="overline" color="#FFFFFF">Quick revise · DSA</Txt>
          <Txt variant="h2" color="#FFFFFF" style={{ fontSize: 24, lineHeight: 28 }}>What does Big-O measure?</Txt>
          <Row gap={6}><Feather name="refresh-cw" size={14} color="#FFFFFF" /><Txt variant="caption" color="#FFFFFF" style={{ fontFamily: font.bold }}>Tap to flip</Txt></Row>
        </Animated.View>
        <Animated.View style={{ position: 'absolute', width: '100%', height: '100%', backfaceVisibility: 'hidden', borderRadius: 26, backgroundColor: brand.primary, padding: 18, justifyContent: 'center', transform: [{ perspective: 1000 }, { rotateY: flip.interpolate({ inputRange: [0, 1], outputRange: ['180deg', '360deg'] }) }] }}>
          <Txt variant="h3" color="#FFFFFF" style={{ fontSize: 20, lineHeight: 26 }}>How time or memory grows as the input grows.</Txt>
        </Animated.View>
      </Pressable>
    </FadeIn>
  );
}
