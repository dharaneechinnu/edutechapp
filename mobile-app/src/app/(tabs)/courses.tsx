import { Feather } from '@expo/vector-icons';
import { useLocalSearchParams } from 'expo-router';
import { router } from '@/lib/router';
import React, { useState } from 'react';
import { ActivityIndicator, Platform, Pressable, ScrollView, View } from 'react-native';
import { Button, ChipRow, FadeIn, IconButton, LedBoard, onBarBg, Row, StepBar, TopBar, Txt } from '@/components/ui';
import { EmptyNote, ListRow, TabList } from '@/components/lists';
import { useActions } from '@/store/actions';
import type { IconName } from '@/components/ui';
import { currentLesson, type Course } from '@/data/content';
import { formatLeft, minutesLeft, nextLesson, finishLabel } from '@/lib/progress';
import { lessonHref, lessonVerb } from '@/store/lessonRoute';
import { useContent } from '@/store/ContentStore';
import { useApp } from '@/store/AppStore';
import { brand, font, radius, routeCode, ticketFor } from '@/theme/tokens';

/**
 * Courses: the learner's list of courses. A course holds its own videos, documents, quizzes and
 * interactive activities as lessons, so they are not listed here again. The standalone Notes list
 * is a separate tab that only appears while the `notes` feature flag is on (off by default).
 */
type Tab = 'courses' | 'saved' | 'notes';

export default function Courses() {
  const { colors: c } = useApp();
  const { flag } = useContent();
  const notesOn = flag('notes', false);
  const agenda = flag('learning_agenda', true);
  const params = useLocalSearchParams<{ tab?: string }>();
  const [picked, setPicked] = useState<Tab | null>(null);
  // Saved lives here beside Courses once the agenda flag is on; before that it stays under Settings.
  const want = picked ?? params.tab;
  const tab: Tab = want === 'saved' && agenda ? 'saved' : want === 'notes' && notesOn ? 'notes' : 'courses';
  const tabs: [Tab, string][] = [['courses', 'Courses'], ...(agenda ? ([['saved', 'Saved']] as [Tab, string][]) : []), ...(notesOn ? ([['notes', 'Notes']] as [Tab, string][]) : [])];

  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <TopBar title="Courses">
        <IconButton icon="search" label="Search courses" color="#FFFFFF" bg={onBarBg} onPress={() => router.push('/search')} />
      </TopBar>
      {tabs.length > 1 ? (
        <View style={{ borderBottomWidth: 1, borderBottomColor: c.lineSoft }}>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 20, gap: 22 }} accessibilityRole="tablist">
            {tabs.map(([key, label]) => {
              const on = tab === key;
              return (
                <Pressable key={key} onPress={() => setPicked(key)} accessibilityRole="tab" accessibilityState={{ selected: on }} style={{ minHeight: 48, justifyContent: 'center' }}>
                  <Txt variant="title" color={on ? c.text : c.muted} style={{ fontSize: 15 }}>{label}</Txt>
                  {on ? <View style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: 3, borderTopLeftRadius: 3, borderTopRightRadius: 3, backgroundColor: brand.route }} /> : null}
                </Pressable>
              );
            })}
          </ScrollView>
        </View>
      ) : null}
      {tab === 'courses' ? <CourseList /> : tab === 'saved' ? <SavedTab /> : <NotesTab />}
    </View>
  );
}

/** Saved: what the learner bookmarked, with the next unread note on top as one tap. */
function SavedTab() {
  const { colors: c, state } = useApp();
  const { courses, videos, notes, reels } = useContent();
  const { toggleSave } = useActions();
  type Item = { key: string; type: string; title: string; meta: string; icon: IconName; open: () => void };
  const items: Item[] = [];
  courses.forEach((x) => state.saved[`c:${x.id}`] && items.push({ key: `c:${x.id}`, type: 'Course', title: x.title, meta: `${x.lessons} stops`, icon: 'map', open: () => router.push(`/course/${x.id}`) }));
  videos.forEach((v) => state.saved[`v:${v.id}`] && items.push({ key: `v:${v.id}`, type: 'Video', title: v.title, meta: v.duration, icon: 'play', open: () => router.push({ pathname: '/player/[id]', params: { id: v.course, video: v.id } }) }));
  notes.forEach((n) => state.saved[`n:${n.id}`] && items.push({ key: `n:${n.id}`, type: 'Note', title: n.title, meta: `${n.read} read`, icon: 'file-text', open: () => router.push(`/note/${n.id}`) }));
  reels.forEach((r) => state.saved[`r:${r.id}`] && items.push({ key: `r:${r.id}`, type: 'Reel', title: r.title, meta: r.duration, icon: 'film', open: () => router.navigate(`/reels?start=${r.id}`) }));
  const readNext = notes.find((n) => !state.notesRead[n.id] && state.saved[`n:${n.id}`]);
  return (
    <TabList
      data={items}
      keyOf={(i) => i.key}
      header={
        readNext ? (
          <View style={{ marginTop: 16, marginBottom: 6, padding: 14, gap: 10, borderRadius: radius.lg, borderWidth: 1, borderColor: c.line }}>
            <View>
              <Txt variant="title">{readNext.title}</Txt>
              <Txt variant="caption" muted>Read next · {readNext.read}</Txt>
            </View>
            <Button label="Read now" icon="file-text" onPress={() => router.push(`/note/${readNext.id}`)} />
          </View>
        ) : <View style={{ height: 8 }} />
      }
      empty={<EmptyNote text="Nothing saved yet. Tap the bookmark on a course, video, note or reel to keep it here." icon="bookmark" />}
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
          <View style={{ width: 44, height: 44, borderRadius: radius.sm, borderWidth: 1, borderColor: c.line, alignItems: 'center', justifyContent: 'center' }}>
            <Feather name={i.icon} size={19} color={c.muted} />
          </View>
          <View style={{ flex: 1, gap: 2 }}>
            <Txt variant="title" numberOfLines={2}>{i.title}</Txt>
            <Txt variant="caption" muted>{i.type} · {i.meta}</Txt>
          </View>
        </ListRow>
      )}
    />
  );
}

type Row_ = { kind: 'head'; id: string; title: string } | { kind: 'course'; id: string; course: Course };

/** Every course as a route: its ticket code, where the learner is, what comes next and how long is left. */
function CourseList() {
  const { colors: c, state } = useApp();
  const { courses, notes, exercises, flag } = useContent();
  const agenda = flag('learning_agenda', true);
  const interests = state.interests;
  const [filter, setFilter] = useState('All');
  const tags = ['All', ...Array.from(new Set(courses.map((x) => x.tag)))];
  const list = [...courses]
    .filter((x) => filter === 'All' || x.tag === filter)
    // Started routes first, then the learner's interests.
    .sort((a, b) => Number(b.done > 0) - Number(a.done > 0) || Number(interests.includes(b.tag)) - Number(interests.includes(a.tag)));

  // With the agenda on, started courses and new ones sit under their own headings.
  const started = list.filter((x) => x.done > 0 && x.done < x.lessons);
  const rows: Row_[] = agenda
    ? [
        ...(started.length ? [{ kind: 'head' as const, id: 'h1', title: 'In progress' }] : []),
        ...started.map((course) => ({ kind: 'course' as const, id: course.id, course })),
        ...(list.length > started.length ? [{ kind: 'head' as const, id: 'h2', title: started.length ? 'More courses' : 'All courses' }] : []),
        ...list.filter((x) => !started.includes(x)).map((course) => ({ kind: 'course' as const, id: course.id, course })),
      ]
    : list.map((course) => ({ kind: 'course' as const, id: course.id, course }));

  // The Continue card: the course furthest along, opened straight at its next stop.
  const focus = [...started].sort((a, b) => b.done / b.lessons - a.done / a.lessons)[0];
  const up = focus ? nextLesson(focus) : null;
  const continueCard = agenda && focus && up && filter === 'All' ? (
    <FadeIn>
      <View style={{ marginTop: 16 }}>
        <View style={{ borderRadius: radius.lg, overflow: 'hidden' }}>
          <LedBoard
            code={`${routeCode(focus.tag)} ${String(up.number).padStart(2, '0')}`}
            title={up.lesson.title}
            meta={`${focus.title} · ${lessonVerb[up.lesson.type]}${up.lesson.meta ? ` · ${up.lesson.meta}` : ''}`}
            style={{ borderTopWidth: 0, borderBottomWidth: 0 }}
          />
          <View style={{ backgroundColor: brand.board, paddingHorizontal: 16, paddingBottom: 16 }}>
            <Button
              label={up.lesson.meta ? `Continue · ${up.lesson.meta}` : 'Continue'}
              icon="play"
              onPress={() => {
                const href = lessonHref(focus, up.lesson, { notes, exercises });
                router.push(href ?? `/course/${focus.id}`);
              }}
            />
          </View>
        </View>
      </View>
    </FadeIn>
  ) : null;

  return (
    <TabList
      data={rows}
      keyOf={(x) => x.id}
      header={
        <>
          {continueCard}
          {tags.length > 2 ? <View style={{ marginTop: 16, marginBottom: 8 }}><ChipRow options={tags} value={filter} onChange={setFilter} /></View> : <View style={{ height: 8 }} />}
        </>
      }
      empty={<EmptyNote text={courses.length ? 'No courses in this track yet' : 'No courses yet. New ones show up here.'} icon="book-open" />}
      renderItem={({ item }) => {
        if (item.kind === 'head') return <Txt variant="h3" style={{ marginTop: 14, marginBottom: 2 }} accessibilityRole="header">{item.title}</Txt>;
        const { course } = item;
        const t = ticketFor(course.tag);
        const at = course.lessons ? currentLesson(course).number : 0;
        const next = agenda && course.done > 0 && course.done < course.lessons ? nextLesson(course)?.lesson : undefined;
        const left = formatLeft(minutesLeft(course));
        const finish = agenda && course.done > 0 && course.done < course.lessons ? finishLabel(course, state.dailyMin) : null;
        const status = !course.lessons ? 'Stops coming soon' : course.done >= course.lessons ? 'Route finished' : course.done ? `Stop ${at} of ${course.lessons}` : `${course.lessons} stops · ${course.hours}`;
        const line1 = next ? `Next: ${next.title}${next.meta ? ` · ${next.meta}` : ''}` : `${status} · ${course.level}`;
        const line2 = next ? `${status}${left ? ` · about ${left} left` : ''}${finish ? ` · finish by ${finish}` : ''}` : null;
        return (
          <Pressable
            onPress={() => router.push(`/course/${course.id}`)}
            accessibilityRole="button"
            accessibilityLabel={`${course.title}, ${line1}${line2 ? `, ${line2}` : ''}`}
            android_ripple={{ color: c.lineSoft }}
            style={({ pressed }) => ({ paddingVertical: 14, gap: 10, borderBottomWidth: 1, borderBottomColor: c.lineSoft, backgroundColor: pressed && Platform.OS !== 'android' ? c.surface2 : 'transparent' })}
          >
            <Row gap={12}>
              <View style={{ minWidth: 48, minHeight: 32, paddingHorizontal: 6, borderRadius: 6, backgroundColor: t.fill, alignItems: 'center', justifyContent: 'center' }}>
                <Txt variant="caption" color={t.on} style={{ fontFamily: font.bold, fontSize: 14 }}>{routeCode(course.tag)}</Txt>
              </View>
              <View style={{ flex: 1 }}>
                <Txt variant="title" numberOfLines={2}>{course.title}</Txt>
                <Txt variant="caption" muted numberOfLines={1}>{line1}</Txt>
              </View>
              <Feather name="chevron-right" size={18} color={c.muted} />
            </Row>
            {course.lessons ? <StepBar total={course.lessons} done={course.done} current={course.done < course.lessons ? at : undefined} /> : null}
            {line2 ? <Txt variant="caption" muted>{line2}</Txt> : null}
          </Pressable>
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
