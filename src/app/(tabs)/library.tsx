import { Feather } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { useLocalSearchParams } from 'expo-router';
import { router } from '@/lib/router';
import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Animated, FlatList, Platform, Pressable, RefreshControl, ScrollView, View, type ImageSourcePropType, type ListRenderItem } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Button, ChipRow, IconButton, onBarBg, ProgressBar, Row, StepBar, Tap, TopBar, Txt, useReducedMotion, type IconName } from '@/components/ui';
import { currentLesson } from '@/data/content';
import { useActions } from '@/store/actions';
import { useContent } from '@/store/ContentStore';
import { useApp, useStreak } from '@/store/AppStore';
import { useLayout } from '@/layout/useLayout';
import { brand, font, radius, routeCode, ticketFor } from '@/theme/tokens';

type Tab = 'routes' | 'video' | 'notes' | 'reels' | 'mylist' | 'activity';
const TABS: { key: Tab; label: string }[] = [
  { key: 'routes', label: 'Routes' },
  { key: 'video', label: 'Video' },
  { key: 'notes', label: 'Notes' },
  { key: 'reels', label: 'Reels' },
  { key: 'mylist', label: 'My List' },
  // "Practise" is the centre button of the tab bar; this tab is the full list of sets.
  { key: 'activity', label: 'Exercises' },
];

export default function Library() {
  const { colors: c } = useApp();
  const params = useLocalSearchParams<{ tab?: string }>();
  const fromUrl = TABS.some((t) => t.key === params.tab) ? (params.tab as Tab) : 'routes';
  const [picked, setPicked] = useState<{ tab: Tab; url: Tab } | null>(null);
  // A new ?tab= link wins over an earlier manual pick.
  const tab = picked && picked.url === fromUrl ? picked.tab : fromUrl;
  const setTab = (t: Tab) => setPicked({ tab: t, url: fromUrl });

  // Keep the chosen tab fully in view, including when a link opens a tab that starts off-screen.
  const strip = useRef<ScrollView>(null);
  const [stripW, setStripW] = useState(0);
  const [tabX, setTabX] = useState<Partial<Record<Tab, { x: number; w: number }>>>({});
  useEffect(() => {
    const at = tabX[tab];
    if (!at || !stripW) return;
    strip.current?.scrollTo({ x: Math.max(0, at.x + at.w / 2 - stripW / 2), animated: true });
  }, [tab, tabX, stripW]);

  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <TopBar title="Library">
        <IconButton icon="search" label="Search library" color="#FFFFFF" bg={onBarBg} onPress={() => router.push('/search')} />
      </TopBar>
      <View style={{ borderBottomWidth: 1, borderBottomColor: c.lineSoft }} onLayout={(e) => setStripW(e.nativeEvent.layout.width)}>
        <ScrollView ref={strip} horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 20, gap: 22 }} accessibilityRole="tablist">
          {TABS.map((t) => {
            const on = tab === t.key;
            return (
              <Pressable
                key={t.key}
                onPress={() => setTab(t.key)}
                onLayout={(e) => {
                  const { x, width } = e.nativeEvent.layout;
                  setTabX((m) => (m[t.key]?.x === x && m[t.key]?.w === width ? m : { ...m, [t.key]: { x, w: width } }));
                }}
                accessibilityRole="tab"
                accessibilityState={{ selected: on }}
                style={{ minHeight: 48, justifyContent: 'center' }}
              >
                <Txt variant="title" color={on ? c.text : c.muted} style={{ fontSize: 15 }}>{t.label}</Txt>
                {on ? <View style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: 3, borderTopLeftRadius: 3, borderTopRightRadius: 3, backgroundColor: brand.route }} /> : null}
              </Pressable>
            );
          })}
        </ScrollView>
      </View>
      {tab === 'routes' && <RoutesTab />}
      {tab === 'video' && <VideoTab />}
      {tab === 'notes' && <NotesTab />}
      {tab === 'reels' && <ReelsTab />}
      {tab === 'mylist' && <MyListTab />}
      {tab === 'activity' && <ActivityTab />}
    </View>
  );
}

/**
 * One tab's content as a virtualised list: rows are drawn as they scroll into view, so a long CMS
 * catalogue stays smooth on budget phones. Pull down to fetch fresh content.
 */
function TabList<T>({
  data,
  renderItem,
  keyOf,
  header,
  footer,
  empty,
  columns,
}: {
  data: T[];
  renderItem: ListRenderItem<T>;
  keyOf: (item: T) => string;
  header?: React.ReactElement | null;
  footer?: React.ReactElement | null;
  empty?: React.ReactElement | null;
  columns?: number;
}) {
  const { colors: c } = useApp();
  const { source, refreshing, refresh } = useContent();
  const insets = useSafeAreaInsets();
  return (
    <FlatList
      key={columns ?? 1}
      data={data}
      renderItem={renderItem}
      keyExtractor={keyOf}
      numColumns={columns}
      columnWrapperStyle={columns ? { gap: 8 } : undefined}
      ListHeaderComponent={header}
      ListFooterComponent={footer}
      ListEmptyComponent={empty}
      contentContainerStyle={{ paddingHorizontal: 20, paddingBottom: insets.bottom + 110, gap: columns ? 8 : 0 }}
      style={{ flex: 1, backgroundColor: c.bg }}
      showsVerticalScrollIndicator={false}
      keyboardShouldPersistTaps="handled"
      initialNumToRender={8}
      windowSize={7}
      removeClippedSubviews={Platform.OS === 'android'}
      refreshControl={source === 'sample' ? undefined : <RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={brand.primary} colors={[brand.primary]} />}
    />
  );
}

/** Two columns of rows on laptops, three on big screens; one on phones. */
const useListCols = () => {
  const { wide, full } = useLayout();
  return wide ? (full ? 3 : 2) : 1;
};

function EmptyNote({ text, icon }: { text: string; icon?: IconName }) {
  const { colors: c } = useApp();
  return (
    <View style={{ alignItems: 'center', gap: 10, paddingVertical: 40 }}>
      {icon ? <Feather name={icon} size={28} color={c.muted} /> : null}
      <Txt muted style={{ textAlign: 'center' }}>{text}</Txt>
    </View>
  );
}

/** A list row on the page ground: 1px rule under it, press shade (ripple on Android), 64pt tall. */
function ListRow({ onPress, label, children, right }: { onPress: () => void; label: string; children: React.ReactNode; right?: React.ReactNode }) {
  const { colors: c } = useApp();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', borderBottomWidth: 1, borderBottomColor: c.lineSoft }}>
      <Pressable
        onPress={onPress}
        accessibilityRole="button"
        accessibilityLabel={label}
        android_ripple={{ color: c.lineSoft }}
        style={({ pressed }) => ({ flex: 1, minHeight: 64, paddingVertical: 10, flexDirection: 'row', alignItems: 'center', gap: 12, backgroundColor: pressed && Platform.OS !== 'android' ? c.surface2 : 'transparent' })}
      >
        {children}
      </Pressable>
      {right}
    </View>
  );
}

function SaveButton({ saved, onPress }: { saved: boolean; onPress: () => void }) {
  const { colors: c } = useApp();
  return (
    <Pressable onPress={onPress} hitSlop={4} accessibilityRole="button" accessibilityLabel={saved ? 'Remove from My List' : 'Save to My List'} accessibilityState={{ selected: saved }} style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}>
      <Feather name="bookmark" size={20} color={saved ? c.primaryText : c.muted} />
      {saved ? <View style={{ position: 'absolute', width: 8, height: 8, borderRadius: 4, backgroundColor: c.primaryText, top: 9, right: 9 }} /> : null}
    </Pressable>
  );
}

/** Small time label over a thumbnail; grows with the text size instead of clipping. */
function Duration({ text }: { text: string }) {
  return (
    <View style={{ position: 'absolute', right: 5, bottom: 8, minHeight: 20, paddingHorizontal: 6, paddingVertical: 1, borderRadius: 4, backgroundColor: 'rgba(18,20,22,0.85)', justifyContent: 'center' }}>
      <Txt variant="caption" color="#FFFFFF" style={{ fontSize: 12, lineHeight: 16, fontFamily: font.bold }}>{text}</Txt>
    </View>
  );
}

/** Every course as a route: its ticket code, where the learner is, and its length as stops. */
function RoutesTab() {
  const { colors: c, state } = useApp();
  const { courses } = useContent();
  const interests = state.interests;
  const [filter, setFilter] = useState('All');
  const tags = ['All', ...Array.from(new Set(courses.map((x) => x.tag)))];
  const list = [...courses]
    .filter((x) => filter === 'All' || x.tag === filter)
    // Started routes first, then the learner's interests.
    .sort((a, b) => Number(b.done > 0) - Number(a.done > 0) || Number(interests.includes(b.tag)) - Number(interests.includes(a.tag)));
  return (
    <TabList
      data={list}
      keyOf={(x) => x.id}
      header={<View style={{ marginTop: 16, marginBottom: 8 }}><ChipRow options={tags} value={filter} onChange={setFilter} /></View>}
      empty={<EmptyNote text="No routes in this track yet" />}
      renderItem={({ item: course }) => {
        const t = ticketFor(course.tag);
        const at = course.lessons ? currentLesson(course).number : 0;
        const status = !course.lessons ? 'Stops coming soon' : course.done >= course.lessons ? 'Route finished' : course.done ? `Stop ${at} of ${course.lessons}` : `${course.lessons} stops · ${course.hours}`;
        return (
          <Pressable
            onPress={() => router.push(`/course/${course.id}`)}
            accessibilityRole="button"
            accessibilityLabel={`${course.title}, ${status}`}
            android_ripple={{ color: c.lineSoft }}
            style={({ pressed }) => ({ paddingVertical: 14, gap: 10, borderBottomWidth: 1, borderBottomColor: c.lineSoft, backgroundColor: pressed && Platform.OS !== 'android' ? c.surface2 : 'transparent' })}
          >
            <Row gap={12}>
              <View style={{ minWidth: 48, minHeight: 32, paddingHorizontal: 6, borderRadius: 6, backgroundColor: t.fill, alignItems: 'center', justifyContent: 'center' }}>
                <Txt variant="caption" color={t.on} style={{ fontFamily: font.bold, fontSize: 14 }}>{routeCode(course.tag)}</Txt>
              </View>
              <View style={{ flex: 1 }}>
                <Txt variant="title" numberOfLines={2}>{course.title}</Txt>
                <Txt variant="caption" muted>{status} · {course.level}</Txt>
              </View>
              <Feather name="chevron-right" size={18} color={c.muted} />
            </Row>
            {course.lessons ? <StepBar total={course.lessons} done={course.done} current={course.done < course.lessons ? at : undefined} /> : null}
          </Pressable>
        );
      }}
    />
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
  const resume = videos.find((v) => v.progress > 0 && v.progress < 100);
  const openVideo = (v: { id: string; course: string }) => router.push({ pathname: '/player/[id]', params: { id: v.course, video: v.id } });
  const header = (
    <View>
      {resume ? (
        <View style={{ marginTop: 18, gap: 10 }}>
          <Tap onPress={() => openVideo(resume)} accessibilityRole="button" accessibilityLabel={`Continue ${resume.title}, ${resume.progress}% watched`}>
            <View style={{ height: 186, borderRadius: radius.lg, overflow: 'hidden', backgroundColor: brand.board }}>
              <Image source={coverOf(resume.course)} style={{ flex: 1 }} contentFit="cover" />
              <View style={{ position: 'absolute', alignSelf: 'center', top: 65, width: 56, height: 56, borderRadius: 28, backgroundColor: brand.route, alignItems: 'center', justifyContent: 'center' }}>
                <Feather name="play" size={22} color="#FFFFFF" />
              </View>
              <View style={{ position: 'absolute', left: 0, right: 0, bottom: 0 }}>
                <ProgressBar value={resume.progress / 100} height={5} color="#FFFFFF" track="rgba(255,255,255,0.3)" />
              </View>
            </View>
          </Tap>
          <View>
            <Txt variant="title" numberOfLines={2}>{resume.title}</Txt>
            <Txt variant="caption" muted>Pick up where you stopped · {resume.progress}% watched</Txt>
          </View>
        </View>
      ) : null}
      <View style={{ marginTop: 18, marginBottom: 8 }}>
        <ChipRow options={tags} value={filter} onChange={setFilter} />
      </View>
    </View>
  );
  return (
    <TabList
      data={list}
      keyOf={(v) => v.id}
      header={header}
      empty={<EmptyNote text="No videos in this track yet" />}
      renderItem={({ item: v }) => {
        const saved = !!state.saved[`v:${v.id}`];
        const status = v.progress === 100 ? 'Watched' : v.progress ? `${v.progress}% watched` : 'Not started';
        return (
          <ListRow onPress={() => openVideo(v)} label={`${v.title}, ${v.duration}, ${status}`} right={<SaveButton saved={saved} onPress={() => toggleSave(`v:${v.id}`)} />}>
            <View style={{ width: 112, height: 68, borderRadius: radius.sm, overflow: 'hidden', backgroundColor: c.surface2 }}>
              <Image source={coverOf(v.course)} style={{ flex: 1 }} contentFit="cover" />
              <Duration text={v.duration} />
              <View style={{ position: 'absolute', left: 0, right: 0, bottom: 0 }}><ProgressBar value={v.progress / 100} height={4} color="#FFFFFF" track="rgba(255,255,255,0.25)" /></View>
            </View>
            <View style={{ flex: 1, gap: 2 }}>
              <Txt variant="title" numberOfLines={2}>{v.title}</Txt>
              <Txt variant="caption" color={v.progress && v.progress < 100 ? c.primaryText : c.muted}>{status}</Txt>
            </View>
          </ListRow>
        );
      }}
    />
  );
}

/** A note's mark: a printed sheet with its kind on it, the same in every theme. */
function NoteSheet({ kind }: { kind: string }) {
  const { colors: c } = useApp();
  return (
    <View style={{ width: 44, height: 54, borderRadius: 6, borderTopRightRadius: 2, borderWidth: 1, borderColor: c.line, backgroundColor: c.surface2, alignItems: 'center', justifyContent: 'flex-end', paddingBottom: 6 }}>
      <View style={{ position: 'absolute', top: 10, left: 8, right: 8, gap: 4 }}>
        {[1, 0.7].map((w, i) => <View key={i} style={{ height: 2, width: `${w * 100}%`, backgroundColor: c.line }} />)}
      </View>
      <Txt variant="caption" style={{ fontSize: 11, lineHeight: 14, fontFamily: font.bold }}>{kind}</Txt>
    </View>
  );
}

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
  const unread = notes.find((n) => !state.notesRead[n.id]);
  // The note in the "next to read" card is not repeated in the list below it.
  const rest = unread ? notes.filter((n) => n.id !== unread.id) : notes;
  const header = unread ? (
    <View style={{ marginTop: 18, marginBottom: 8, padding: 16, gap: 10, borderRadius: radius.lg, borderWidth: 1, borderColor: c.line }}>
      <View>
        <Txt variant="h3">{unread.title}</Txt>
        <Txt variant="caption" muted>Next to read · {unread.read}</Txt>
      </View>
      <Button label="Read now" icon="file-text" onPress={() => router.push(`/note/${unread.id}`)} />
    </View>
  ) : (
    <View style={{ height: 8 }} />
  );
  return (
    <TabList
      data={rest}
      keyOf={(n) => n.id}
      header={header}
      empty={unread ? null : <EmptyNote text="No notes yet" icon="file-text" />}
      renderItem={({ item: n }) => {
        const dl = state.downloads[n.id];
        return (
          <ListRow
            onPress={() => router.push(`/note/${n.id}`)}
            label={`${n.title}, ${n.meta}${state.notesRead[n.id] ? ', read' : ''}`}
            right={
              flag('offline_downloads') ? (
                <Pressable
                  onPress={() => download(n.id)}
                  accessibilityRole="button"
                  accessibilityLabel={dl === 'done' ? 'Downloaded for offline' : 'Download for offline'}
                  style={{ width: 44, height: 44, borderRadius: 22, borderWidth: 1.5, borderColor: dl === 'done' ? brand.route : c.line, backgroundColor: dl === 'done' ? brand.route : 'transparent', alignItems: 'center', justifyContent: 'center' }}
                >
                  {dl === 'loading' ? <ActivityIndicator size="small" color={c.primaryText} /> : <Feather name={dl === 'done' ? 'check' : 'download'} size={18} color={dl === 'done' ? '#FFFFFF' : c.text} />}
                </Pressable>
              ) : undefined
            }
          >
            <NoteSheet kind={n.kind} />
            <View style={{ flex: 1, gap: 2 }}>
              <Txt variant="title" numberOfLines={2}>{n.title}</Txt>
              <Txt variant="caption" muted>{n.meta}{state.notesRead[n.id] ? ' · Read' : ''}</Txt>
            </View>
          </ListRow>
        );
      }}
    />
  );
}

function ReelsTab() {
  const { state } = useApp();
  const { reels, coverOf } = useContent();
  const [filter, setFilter] = useState('All');
  const list = reels.filter((r) => filter === 'All' || state.saved[`r:${r.id}`]);
  return (
    <TabList
      data={list}
      columns={3}
      keyOf={(r) => r.id}
      header={<View style={{ marginTop: 18, marginBottom: 6 }}><ChipRow options={['All', 'Saved']} value={filter} onChange={setFilter} /></View>}
      empty={<EmptyNote text="No saved reels yet" icon="bookmark" />}
      renderItem={({ item: r }) => (
        <Tap onPress={() => router.navigate(`/reels?start=${r.id}`)} accessibilityRole="button" accessibilityLabel={`${r.title}, ${r.duration}`} style={{ flex: 1 / 3, maxWidth: '32%', height: 188, borderRadius: radius.md, overflow: 'hidden', backgroundColor: brand.board }}>
          <Image source={coverOf(r.course)} style={{ position: 'absolute', width: '100%', height: '100%' }} contentFit="cover" />
          <View style={{ position: 'absolute', width: '100%', height: '100%', backgroundColor: 'rgba(18,20,22,0.3)' }} />
          <View style={{ flex: 1, padding: 6, justifyContent: 'space-between' }}>
            <Row style={{ justifyContent: 'space-between' }}>
              <View style={{ paddingHorizontal: 5, borderRadius: 4, backgroundColor: 'rgba(18,20,22,0.85)' }}>
                <Txt variant="caption" color="#FFFFFF" style={{ fontSize: 12, lineHeight: 18, fontFamily: font.bold }}>{r.duration}</Txt>
              </View>
              {state.saved[`r:${r.id}`] ? <Feather name="bookmark" size={14} color="#FFFFFF" /> : null}
            </Row>
            {/* A solid plate under the title keeps it readable on any cover. */}
            <View style={{ padding: 6, borderRadius: 6, backgroundColor: 'rgba(18,20,22,0.85)' }}>
              <Txt variant="caption" color="#FFFFFF" numberOfLines={3} style={{ fontSize: 13, fontFamily: font.bold }}>{r.title}</Txt>
            </View>
          </View>
        </Tap>
      )}
    />
  );
}

function MyListTab() {
  const cols = useListCols();
  const { colors: c, state } = useApp();
  const { courses, videos, notes, reels, coverOf } = useContent();
  const { toggleSave } = useActions();
  const [filter, setFilter] = useState('All');
  type Item = { key: string; kind: string; type: string; title: string; meta: string; image?: ImageSourcePropType; icon: IconName; open: () => void };
  const items: Item[] = [];
  courses.forEach((x) => state.saved[`c:${x.id}`] && items.push({ key: `c:${x.id}`, kind: 'Courses', type: 'Course', title: x.title, meta: `${x.lessons} stops`, image: coverOf(x.id), icon: 'map', open: () => router.push(`/course/${x.id}`) }));
  videos.forEach((v) => state.saved[`v:${v.id}`] && items.push({ key: `v:${v.id}`, kind: 'Videos', type: 'Video', title: v.title, meta: v.duration, image: coverOf(v.course), icon: 'play', open: () => router.push({ pathname: '/player/[id]', params: { id: v.course, video: v.id } }) }));
  notes.forEach((n) => state.saved[`n:${n.id}`] && items.push({ key: `n:${n.id}`, kind: 'Notes', type: 'Note', title: n.title, meta: `${n.read} read`, icon: 'file-text', open: () => router.push(`/note/${n.id}`) }));
  reels.forEach((r) => state.saved[`r:${r.id}`] && items.push({ key: `r:${r.id}`, kind: 'Reels', type: 'Reel', title: r.title, meta: r.duration, image: coverOf(r.course), icon: 'film', open: () => router.navigate(`/reels?start=${r.id}`) }));
  const list = items.filter((i) => filter === 'All' || i.kind === filter);
  const count = (k: string) => (k === 'All' ? items.length : items.filter((i) => i.kind === k).length);

  return (
    <TabList
      data={list}
      keyOf={(i) => i.key}
      header={
        <View style={{ marginTop: 18, marginBottom: 8 }}>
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
            <Pressable onPress={() => toggleSave(i.key)} accessibilityRole="button" accessibilityLabel={`Remove ${i.title} from My List`} style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}>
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
  );
}

const TYPE_ICON: Record<string, IconName> = { quiz: 'help-circle', code: 'code', cards: 'layers', web: 'mouse-pointer' };
const TYPE_LABEL: Record<string, string> = { quiz: 'Quiz', code: 'Code', cards: 'Cards', web: 'Interactive' };

/** The revise card. The front sits in the flow so the card grows with its text; the back covers it when flipped. */
function Flashcard() {
  const { colors: c } = useApp();
  const reduced = useReducedMotion();
  const [flipped, setFlipped] = useState(false);
  const flip = useState(() => new Animated.Value(0))[0];
  useEffect(() => {
    if (reduced) flip.setValue(flipped ? 1 : 0);
    else Animated.timing(flip, { toValue: flipped ? 1 : 0, duration: 320, useNativeDriver: true }).start();
  }, [flipped, flip, reduced]);
  const face = { backfaceVisibility: 'hidden' as const, borderRadius: radius.lg, padding: 18 };
  return (
    <Pressable
      onPress={() => setFlipped((f) => !f)}
      accessibilityRole="button"
      accessibilityLabel={flipped ? 'Answer: how time or memory grows as the input grows. Tap to see the question' : 'Question: what does Big-O measure? Tap to see the answer'}
    >
      <Animated.View style={[face, { minHeight: 160, gap: 16, justifyContent: 'space-between', borderWidth: 1, borderColor: c.line, backgroundColor: c.surface, transform: [{ perspective: 1000 }, { rotateY: flip.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '180deg'] }) }] }]}>
        <Txt variant="h2">What does Big-O measure?</Txt>
        <Row gap={6}><Feather name="refresh-cw" size={14} color={c.muted} /><Txt variant="caption" muted>DSA · tap to see the answer</Txt></Row>
      </Animated.View>
      <Animated.View style={[face, { position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: brand.route, justifyContent: 'center', transform: [{ perspective: 1000 }, { rotateY: flip.interpolate({ inputRange: [0, 1], outputRange: ['180deg', '360deg'] }) }] }]}>
        <Txt variant="h3" color="#FFFFFF">How time or memory grows as the input grows.</Txt>
      </Animated.View>
    </Pressable>
  );
}

function ActivityTab() {
  const cols = useListCols();
  const { colors: c, state } = useApp();
  const { exercises } = useContent();
  const streak = useStreak();
  const today = exercises.find((e) => e.status !== 'Done') ?? exercises[0];
  const [filter, setFilter] = useState('All');
  const FILTER_TYPE: Record<string, string> = { Quiz: 'quiz', Code: 'code', Cards: 'cards', Interactive: 'web' };
  const list = exercises.filter((e) => filter === 'All' || e.type === FILTER_TYPE[filter]);
  const todayMeta = today ? (today.type === 'web' ? `Interactive · +${today.xp} XP` : `${today.questions.length} questions · about ${Math.max(1, Math.round(today.questions.length * 1.2))} min · +${today.xp} XP`) : '';

  const header = (
    <View>
      <Txt variant="small" muted style={{ marginTop: 16 }}>
        {streak} {streak === 1 ? 'day' : 'days'} in a row · {state.xp} XP so far
      </Txt>
      {today ? (
        <View style={{ marginTop: 12, padding: 16, gap: 10, borderRadius: radius.lg, borderWidth: 1, borderColor: c.line }}>
          <View>
            <Txt variant="h3">{today.title}</Txt>
            <Txt variant="caption" muted>Practise next · {todayMeta}</Txt>
          </View>
          <Button label="Start" icon="zap" onPress={() => router.push(`/exercise/${today.id}`)} />
        </View>
      ) : null}
      <View style={{ marginTop: 18, marginBottom: 8 }}>
        <ChipRow options={exercises.some((e) => e.type === 'web') ? ['All', 'Quiz', 'Code', 'Cards', 'Interactive'] : ['All', 'Quiz', 'Code', 'Cards']} value={filter} onChange={setFilter} />
      </View>
    </View>
  );

  return (
    <TabList
      data={list}
      keyOf={(e) => e.id}
      header={header}
      empty={<EmptyNote text="No exercises of this kind yet" />}
      footer={
        <View>
          <Txt variant="h3" style={{ marginTop: 24, marginBottom: 10 }}>Quick revise</Txt>
          <Flashcard />
        </View>
      }
      renderItem={({ item: e }) => {
        const done = e.status === 'Done';
        return (
          <ListRow
            onPress={() => router.push(`/exercise/${e.id}`)}
            label={`${e.title}, ${TYPE_LABEL[e.type] ?? e.type}, ${e.status}`}
            right={<Txt variant="caption" color={done ? c.muted : e.status === 'Today' ? c.primaryText : c.text} style={{ fontFamily: font.bold, paddingHorizontal: 4 }}>{e.status}</Txt>}
          >
            <View style={{ width: 44, height: 44, borderRadius: radius.sm, borderWidth: 1, borderColor: c.line, alignItems: 'center', justifyContent: 'center' }}>
              <Feather name={done ? 'check' : TYPE_ICON[e.type] ?? 'zap'} size={19} color={done ? c.primaryText : c.text} />
            </View>
            <View style={{ flex: 1, gap: 2 }}>
              <Txt variant="title" numberOfLines={2}>{e.title}</Txt>
              <Txt variant="caption" muted>{e.meta} · +{e.xp} XP</Txt>
            </View>
          </ListRow>
        );
      }}
    />
  );
}
