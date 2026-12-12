import { Feather } from '@expo/vector-icons';
import { useLocalSearchParams } from 'expo-router';
import { router } from '@/lib/router';
import React, { useState } from 'react';
import { ActivityIndicator, Platform, Pressable, ScrollView, View } from 'react-native';
import { Button, ChipRow, IconButton, onBarBg, Row, StepBar, TopBar, Txt } from '@/components/ui';
import { EmptyNote, ListRow, TabList } from '@/components/lists';
import { currentLesson } from '@/data/content';
import { useContent } from '@/store/ContentStore';
import { useApp } from '@/store/AppStore';
import { brand, font, radius, routeCode, ticketFor } from '@/theme/tokens';

/**
 * Courses: the learner's list of courses. A course holds its own videos, documents, quizzes and
 * interactive activities as lessons, so they are not listed here again. The standalone Notes list
 * is a separate tab that only appears while the `notes` feature flag is on (off by default).
 */
type Tab = 'courses' | 'notes';

export default function Courses() {
  const { colors: c } = useApp();
  const { flag } = useContent();
  const notesOn = flag('notes', false);
  const params = useLocalSearchParams<{ tab?: string }>();
  const [picked, setPicked] = useState<Tab | null>(null);
  const tab: Tab = notesOn && (picked ?? params.tab) === 'notes' ? 'notes' : 'courses';

  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <TopBar title="Courses">
        <IconButton icon="search" label="Search courses" color="#FFFFFF" bg={onBarBg} onPress={() => router.push('/search')} />
      </TopBar>
      {notesOn ? (
        <View style={{ borderBottomWidth: 1, borderBottomColor: c.lineSoft }}>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ paddingHorizontal: 20, gap: 22 }} accessibilityRole="tablist">
            {([['courses', 'Courses'], ['notes', 'Notes']] as const).map(([key, label]) => {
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
      {tab === 'courses' ? <CourseList /> : <NotesTab />}
    </View>
  );
}

/** Every course as a route: its ticket code, where the learner is, and its length as stops. */
function CourseList() {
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
      header={tags.length > 2 ? <View style={{ marginTop: 16, marginBottom: 8 }}><ChipRow options={tags} value={filter} onChange={setFilter} /></View> : <View style={{ height: 8 }} />}
      empty={<EmptyNote text={courses.length ? 'No courses in this track yet' : 'No courses yet. New ones show up here.'} icon="book-open" />}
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
