import { Feather } from '@expo/vector-icons';
import { router } from '@/lib/router';
import React, { useEffect, useRef, useState } from 'react';
import { Pressable, RefreshControl, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Button, FadeIn, IconButton, LedBoard, LiveFlame, onBarBg, ProgressBar, TopBar, RouteLine, Row, Screen, SectionHeader, Tap, Txt, useReducedMotion, type RouteStopData } from '@/components/ui';
import { currentLesson, type Course, type Lesson } from '@/data/content';
import { useContent } from '@/store/ContentStore';
import { lessonHref, lessonVerb } from '@/store/lessonRoute';
import { NextSessionCard } from '@/cohorts/NextSessionCard';
import { finishLabel, nextLesson } from '@/lib/progress';
import { todayOf, useApp, useStreak } from '@/store/AppStore';
import { useLayout } from '@/layout/useLayout';
import { brand, font, radius, routeCode, ticketFor } from '@/theme/tokens';


/** Every lesson of a course in route order, numbered from 1. */
function stopsOf(course: Course) {
  const out: { lesson: Lesson; number: number }[] = [];
  for (const m of course.modules) for (const l of m.lessons) out.push({ lesson: l, number: out.length + 1 });
  return out;
}

export default function Home() {
  const { colors: c, state } = useApp();
  const { courses, notes, exercises, notifications, source, refreshing, refresh, flag, paths } = useContent();
  const activePath = paths.find((p) => !p.complete && p.next);
  const insets = useSafeAreaInsets();
  const streak = useStreak();
  const { wide, cols } = useLayout();
  const unread = notifications.filter((n) => !state.notifRead[n.id]).length;
  // Tapping the streak makes the flame flare up first, then opens the streak page.
  const reduced = useReducedMotion();
  const [kick, setKick] = useState(0);
  const opening = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(() => () => { if (opening.current) clearTimeout(opening.current); }, []);
  const openStreak = () => {
    setKick((k) => k + 1);
    if (opening.current) clearTimeout(opening.current);
    opening.current = setTimeout(() => router.push('/streak'), reduced ? 0 : 320);
  };
  const interests = state.interests.length ? state.interests : ['C++', 'Data Science'];

  // The route in front: the course furthest along, else the learner's first interest.
  const withLessons = courses.filter((x) => x.lessons > 0);
  const started = withLessons.filter((x) => x.done > 0 && x.done < x.lessons).sort((a, b) => b.done / b.lessons - a.done / a.lessons);
  const ranked = started.length ? started : [...withLessons].sort((a, b) => Number(interests.includes(b.tag)) - Number(interests.includes(a.tag)));
  const focus = ranked[0];
  const others = [...ranked.slice(1), ...withLessons.filter((x) => !ranked.includes(x))].slice(0, 3);

  const now = focus ? currentLesson(focus) : null;
  const next = now?.lesson ?? null;
  const open = (course: Course, l: Lesson) => {
    const href = lessonHref(course, l, { notes, exercises });
    if (href) router.push(href);
    else router.push(`/course/${course.id}`);
  };

  // Four stops around the current one: the last one passed, this one, and the next two.
  let routeStops: RouteStopData[] = [];
  if (focus && now) {
    const all = stopsOf(focus);
    const at = Math.max(0, all.findIndex((s) => s.number === now.number));
    const from = Math.max(0, Math.min(at - 1, all.length - 4));
    routeStops = all.slice(from, from + 4).map(({ lesson, number }) => {
      const st: RouteStopData['state'] = lesson.state === 'done' ? 'done' : number === now.number ? 'now' : 'up';
      return {
        key: `${focus.id}-${number}`,
        title: lesson.title,
        meta: `Stop ${number} · ${lessonVerb[lesson.type]}${lesson.meta ? ` · ${lesson.meta}` : ''}`,
        state: st,
        onPress: st === 'up' ? undefined : () => open(focus, lesson),
      };
    });
  }

  const left = focus && now ? Math.max(0, focus.lessons - now.number) : 0;
  const ending = focus?.certificate ? 'to certificate' : 'to the last stop';
  const boardMeta = next && now?.number ? `${lessonVerb[next.type]}${next.meta ? ` · ${next.meta}` : ''} · ${left === 0 ? 'last stop' : `${left} ${left === 1 ? 'stop' : 'stops'} ${ending}`}` : undefined;
  const code = focus && now?.number ? `${routeCode(focus.tag)} ${String(now.number).padStart(2, '0')}` : '--';

  // Today's ticket: the lesson above, one practice set and one quick read.
  // Prefer a practice set from the course on the board, so Data Science's ticket doesn't ask for C++ pointers.
  const practice = (focus && exercises.find((e) => e.course === focus.id && e.status !== 'Done')) ?? exercises.find((e) => e.status !== 'Done') ?? exercises[0];
  // The "read a note" step only exists while the Notes flag is on; notes inside courses still open from their lessons.
  const reading = flag('notes', false) ? (notes.find((n) => !state.notesRead[n.id]) ?? notes[0]) : undefined;
  const punches: { key: string; label: string; done: boolean }[] = [];
  // The lesson's step is punched once the learner has finished a lesson today (the board then moves on to the next stop).
  const finishedToday = todayOf(state).steps > 0;
  if (focus && next && now?.number) punches.push({ key: 'lesson', label: `${lessonVerb[next.type]}: ${next.title}`, done: finishedToday });
  if (practice) punches.push({ key: 'practise', label: `Practise: ${practice.title}`, done: !!state.practisedToday });
  if (reading) punches.push({ key: 'read', label: `Read: ${reading.title}`, done: !!state.notesRead[reading.id] });
  const punched = punches.filter((p) => p.done).length;
  // Every step punched: say well done, show where tomorrow starts, and keep one more stop optional.
  const allDone = punches.length > 0 && punched === punches.length;
  const agenda = flag('learning_agenda', true);
  const finish = focus ? finishLabel(focus, state.dailyMin) : null;
  const ticket = ticketFor(focus?.tag ?? 'today');

  // Learning paths a teacher assigned: the next step of the first unfinished one.
  const pathCard = activePath?.next ? (
    <Pressable
      onPress={() => router.push(`/path/${activePath.id}`)}
      accessibilityRole="button"
      accessibilityLabel={`Continue your path ${activePath.title}. ${activePath.done} of ${activePath.total} steps done. Next: ${activePath.next.title}`}
      style={({ pressed }) => ({ marginTop: agenda ? 0 : 18, opacity: pressed ? 0.85 : 1 })}
    >
      <View style={{ borderWidth: 1, borderColor: c.line, borderRadius: radius.lg, backgroundColor: c.surface, padding: 14, gap: 8 }}>
        <Row style={{ justifyContent: 'space-between' }}>
          <Txt variant="caption" muted style={{ fontFamily: font.semibold }}>Your path · {activePath.done} of {activePath.total}</Txt>
          <Feather name="chevron-right" size={18} color={c.muted} />
        </Row>
        <Txt variant="title" numberOfLines={1}>{activePath.title}</Txt>
        <ProgressBar value={activePath.percent / 100} height={4} track={c.lineSoft} />
        <Txt variant="small" color={c.primaryText} numberOfLines={1}>Next: {activePath.next.title}</Txt>
      </View>
    </Pressable>
  ) : null;

  return (
    <Screen
      padded={false}
      bottomSpace={110}
      contentStyle={{ paddingTop: 0 }}
      refreshControl={source === 'sample' ? undefined : <RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={brand.primary} colors={[brand.primary]} progressViewOffset={insets.top} />}
    >
      {/* Top bar */}
      <TopBar logo>
        <Tap
          onPress={openStreak}
          accessibilityRole="button"
          accessibilityLabel={`${streak} day streak, open streak`}
          style={{ minHeight: 44, paddingHorizontal: 14, borderRadius: radius.pill, backgroundColor: onBarBg, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 }}
        >
          {/* The flame drawing is narrower than its square box; this slot is the flame's own width so the pill's
              contents sit centred, and nudges it down to the text's middle. */}
          <View style={{ width: 16, height: 30, alignItems: 'center', justifyContent: 'center', transform: [{ translateY: 1 }] }}>
            <LiveFlame size={30} kick={kick} />
          </View>
          <Txt variant="caption" color="#FFFFFF" style={{ fontFamily: font.bold, fontSize: 17, lineHeight: 24 }}>{streak} {streak === 1 ? 'day' : 'days'}</Txt>
        </Tap>
        <IconButton icon="search" label="Search" color="#FFFFFF" bg={onBarBg} onPress={() => router.push('/search')} />
        <IconButton icon="bell" label={unread ? `Notifications, ${unread} unread` : 'Notifications'} color="#FFFFFF" bg={onBarBg} badge={unread || undefined} onPress={() => router.push('/notifications')} />
      </TopBar>

      {/* The board */}
      <LedBoard code={code} title={next && now?.number ? next.title : 'Pick a route to start'} meta={boardMeta} label={allDone ? 'Tomorrow starts here' : undefined} />

      <View style={{ paddingHorizontal: 20 }}>
        {focus && now?.number ? (
          <>
            <Row style={{ marginTop: 18, marginBottom: 6, justifyContent: 'space-between' }}>
              <View style={{ flex: 1 }}>
                <Txt variant="title" numberOfLines={1}>{focus.title}</Txt>
                <Txt variant="caption" muted>Stop {now.number} of {focus.lessons}</Txt>
              </View>
              <Pressable onPress={() => router.push(`/course/${focus.id}`)} hitSlop={10} accessibilityRole="button" style={{ minHeight: 44, justifyContent: 'center' }}>
                <Txt variant="title" color={c.primaryText} style={{ fontSize: 14 }}>Full route</Txt>
              </Pressable>
            </Row>
            <FadeIn delay={40}>
              <RouteLine stops={routeStops} />
            </FadeIn>
            {allDone ? (
              <View style={{ marginTop: 14, gap: 4 }}>
                <Txt variant="title">Nice work today{state.name ? `, ${state.name}` : ''}.</Txt>
                <Txt variant="small" muted>Want one more? It&apos;s optional. Tomorrow&apos;s stop is ready whenever you are.</Txt>
              </View>
            ) : null}
            <Button
              label={allDone ? (next?.meta ? `One more stop · ${next.meta}` : 'One more stop') : next?.meta ? `Start · ${next.meta}` : 'Start'}
              icon="play"
              variant={allDone ? 'outline' : 'primary'}
              onPress={() => next && open(focus, next)}
              style={{ marginTop: allDone ? 10 : 14 }}
            />
          </>
        ) : (
          <View style={{ marginTop: 18, gap: 12 }}>
            <Txt variant="body" muted>No route yet. Choose a course and today&apos;s first stop will light up here.</Txt>
            <Button label="Browse courses" icon="book-open" onPress={() => router.navigate('/courses')} />
          </View>
        )}

        {/* Coming up: the live class, the teacher's path and the finish line, so the learner sees what is ahead. */}
        {agenda ? (
          <FadeIn delay={60}>
            <SectionHeader title="Coming up" />
            <View style={{ gap: 10 }}>
              <NextSessionCard />
              {pathCard}
              {focus && finish ? (
                <Row style={{ minHeight: 56, paddingVertical: 8, borderTopWidth: 1, borderTopColor: c.lineSoft, justifyContent: 'space-between' }}>
                  <View style={{ flex: 1 }}>
                    <Txt variant="title">Finish by {finish}</Txt>
                    <Txt variant="caption" muted>At {state.dailyMin} min a day you reach {focus.certificate ? 'the certificate' : 'the last stop'}</Txt>
                  </View>
                  <Pressable onPress={() => router.push('/settings')} hitSlop={10} accessibilityRole="button" accessibilityLabel="Change your daily goal" style={{ minHeight: 44, justifyContent: 'center' }}>
                    <Txt variant="title" color={c.primaryText} style={{ fontSize: 14 }}>Change</Txt>
                  </Pressable>
                </Row>
              ) : null}
            </View>
          </FadeIn>
        ) : null}

        {/* Today's ticket */}
        {punches.length ? (
          <FadeIn delay={80}>
            <View
              style={{ marginTop: 26, flexDirection: 'row', borderRadius: radius.lg, overflow: 'hidden', borderWidth: 1, borderColor: c.line, backgroundColor: c.surface }}
            >
              <View style={{ width: 92, backgroundColor: ticket.fill, padding: 12, justifyContent: 'center', alignItems: 'center', gap: 2 }}>
                <Txt variant="caption" color={ticket.on} style={{ fontFamily: font.semibold }}>Today</Txt>
                <Txt variant="h2" color={ticket.on}>{state.dailyMin}</Txt>
                <Txt variant="caption" color={ticket.on}>min goal</Txt>
              </View>
              <View style={{ width: 1, borderLeftWidth: 1.5, borderStyle: 'dashed', borderColor: c.line }} />
              <View style={{ flex: 1, paddingVertical: 8 }} accessible accessibilityLabel={`Today's ticket, ${state.dailyMin} minute goal. ${punches.map((p) => `${p.label}, ${p.done ? 'done' : 'not done'}`).join('. ')}`}>
                {punches.map((p) => (
                  <View key={p.key} style={{ minHeight: 34, paddingHorizontal: 12, flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                    {/* A punched hole when done, a printed ring when not. */}
                    <View style={{ width: 16, height: 16, borderRadius: 8, borderWidth: p.done ? 0 : 1.5, borderColor: c.stopUp, backgroundColor: p.done ? c.text : 'transparent' }} />
                    <Txt variant="small" numberOfLines={1} color={p.done ? c.muted : c.text} style={{ flex: 1, textDecorationLine: p.done ? 'line-through' : 'none' }}>{p.label}</Txt>
                  </View>
                ))}
                <Txt variant="caption" muted style={{ paddingHorizontal: 12, paddingTop: 4 }}>{punched} of {punches.length} punched</Txt>
              </View>
            </View>
          </FadeIn>
        ) : null}

        {/* Without the agenda flag the path card keeps its old place under the ticket. */}
        {agenda ? null : pathCard}

        {/* Other routes */}
        {others.length ? (
          <>
            <SectionHeader title="Your other routes" action="All courses" onAction={() => router.navigate('/courses')} />
            <View style={{ borderTopWidth: 1, borderTopColor: c.lineSoft }}>
              {others.map((course) => {
                const t = ticketFor(course.tag);
                const at = course.done ? Math.min(course.done + 1, course.lessons) : 0;
                const upNext = agenda && at ? nextLesson(course)?.lesson : undefined;
                return (
                  <Pressable
                    key={course.id}
                    onPress={() => router.push(`/course/${course.id}`)}
                    accessibilityRole="button"
                    accessibilityLabel={`${course.title}, ${at ? `stop ${at} of ${course.lessons}` : `${course.lessons} stops, not started`}`}
                    style={({ pressed }) => ({ minHeight: 64, paddingVertical: 10, flexDirection: 'row', alignItems: 'center', gap: 12, borderBottomWidth: 1, borderBottomColor: c.lineSoft, backgroundColor: pressed ? c.surface2 : 'transparent' })}
                  >
                    <View style={{ minWidth: 48, height: 32, paddingHorizontal: 6, borderRadius: 6, backgroundColor: t.fill, alignItems: 'center', justifyContent: 'center' }}>
                      <Txt variant="caption" color={t.on} style={{ fontFamily: font.bold, fontSize: 14 }}>{routeCode(course.tag)}</Txt>
                    </View>
                    <View style={{ flex: 1 }}>
                      <Txt variant="title" numberOfLines={1}>{course.title}</Txt>
                      <Txt variant="caption" muted numberOfLines={1}>{upNext ? `Next: ${upNext.title}${upNext.meta ? ` · ${upNext.meta}` : ''}` : at ? `Stop ${at} of ${course.lessons}` : `${course.lessons} stops · ${course.level}`}</Txt>
                    </View>
                    <Feather name="chevron-right" size={18} color={c.muted} />
                  </Pressable>
                );
              })}
            </View>
          </>
        ) : null}
      </View>
    </Screen>
  );
}
