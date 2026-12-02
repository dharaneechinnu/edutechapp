import { Feather } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { router } from 'expo-router';
import React from 'react';
import { Pressable, RefreshControl, ScrollView, View } from 'react-native';
import { Card, FadeIn, IconButton, ProgressBar, Row, Screen, SectionHeader, Tap, Txt, type IconName } from '@/components/ui';
import { currentLesson, weekMinutes } from '@/data/content';
import { images } from '@/data/images';
import { NextSessionCard } from '@/cohorts/NextSessionCard';
import { cell, useLayout } from '@/layout/useLayout';
import { useContent } from '@/store/ContentStore';
import { lessonHref, lessonVerb } from '@/store/lessonRoute';
import { useApp, useStreak } from '@/store/AppStore';
import { brand, font } from '@/theme/tokens';

const DAYS = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];
const TODAY = 3;

export default function Home() {
  const { colors: c, state, isDark } = useApp();
  const { courses, notes, exercises, notifications, coverOf, source, refreshing, refresh } = useContent();
  const hour = new Date().getHours();
  const greet = hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening';
  const name = state.name || 'Learner';
  const streak = useStreak();
  const { wide, cols } = useLayout();
  const unread = notifications.filter((n) => !state.notifRead[n.id]).length;
  const interests = state.interests.length ? state.interests : ['C++', 'Data Science'];

  const shortcuts: { label: string; icon: IconName; bg: string; fg: string; go: () => void }[] = [
    { label: 'Videos', icon: 'play-circle', bg: c.sel, fg: c.primaryText, go: () => router.navigate('/library?tab=video') },
    { label: 'Notes', icon: 'file-text', bg: c.warm, fg: c.orangeText, go: () => router.navigate('/library?tab=notes') },
    { label: 'My List', icon: 'bookmark', bg: c.purpleSoft, fg: c.purpleText, go: () => router.navigate('/library?tab=mylist') },
    { label: 'Reels', icon: 'film', bg: c.greenSoft, fg: c.greenText, go: () => router.navigate('/reels') },
  ];


  const wmax = Math.max(...weekMinutes, state.dailyMin) * 1.2;
  const total = weekMinutes.reduce((a, b) => a + b, 0);
  const goalY = (state.dailyMin / wmax) * 88;

  // Courses in progress first; with no progress yet, the learner's interests.
  const withLessons = courses.filter((x) => x.lessons > 0);
  const started = withLessons.filter((x) => x.done > 0 && x.done < x.lessons).sort((a, b) => b.done / b.lessons - a.done / a.lessons);
  const myCourses = (started.length ? started : [...withLessons].sort((a, b) => Number(interests.includes(b.tag)) - Number(interests.includes(a.tag)))).slice(0, 3);

  // Today's plan: the next lesson in the main course, one practice set, one quick read.
  type PlanItem = { title: string; type: string; meta: string; state: 'done' | 'current' | 'todo'; go: () => void };
  const focus = myCourses[0];
  const next = focus ? currentLesson(focus).lesson : null;
  const practice = exercises.find((e) => e.status !== 'Done') ?? exercises[0];
  const reading = notes.find((n) => !state.notesRead[n.id]) ?? notes[0];
  const plan: PlanItem[] = [];
  if (focus && next) {
    const href = lessonHref(focus, next, { notes, exercises });
    plan.push({ title: next.title, type: lessonVerb[next.type], meta: next.meta, state: next.state === 'done' ? 'done' : 'current', go: () => (href ? router.push(href) : router.push(`/course/${focus.id}`)) });
  }
  if (practice) {
    plan.push({ title: practice.title, type: 'Practise', meta: practice.type === 'web' ? 'Interactive' : `${practice.questions.length} questions`, state: state.practisedToday ? 'done' : 'todo', go: () => router.push(`/exercise/${practice.id}`) });
  }
  if (reading) {
    plan.push({ title: reading.title, type: 'Read', meta: reading.read, state: state.notesRead[reading.id] ? 'done' : 'todo', go: () => router.push(`/note/${reading.id}`) });
  }
  const planDone = plan.filter((p) => p.state === 'done').length;
  const picks = [...courses].sort((a, b) => Number(interests.includes(b.tag)) - Number(interests.includes(a.tag))).slice(0, wide ? cols * 2 : 4);

  return (
    <Screen bottomSpace={110} refreshControl={source === 'sample' ? undefined : <RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={brand.primary} colors={[brand.primary]} />}>
      <Row gap={12}>
        <Pressable onPress={() => router.navigate('/settings')} accessibilityRole="button" accessibilityLabel="Open settings">
          <Image source={images.avatarUser} style={{ width: 44, height: 44, borderRadius: 22 }} />
        </Pressable>
        <View style={{ flex: 1 }}>
          <Txt variant="small" muted>{greet}</Txt>
          <Txt variant="h3">{name}</Txt>
        </View>
        <IconButton icon="search" label="Search" onPress={() => router.push('/search')} />
        <IconButton icon="bell" label={unread ? `Notifications, ${unread} unread` : 'Notifications'} badge={unread || undefined} onPress={() => router.push('/notifications')} />
      </Row>

      {wide ? null : (
      <FadeIn delay={40}>
        <Row style={{ marginTop: 18, justifyContent: 'space-between' }} gap={8}>
          {shortcuts.map((s) => (
            <Tap key={s.label} onPress={s.go} accessibilityRole="button" accessibilityLabel={s.label} style={{ alignItems: 'center', gap: 7, flex: 1 }}>
              <View style={{ width: 58, height: 58, borderRadius: 18, backgroundColor: s.bg, alignItems: 'center', justifyContent: 'center' }}>
                <Feather name={s.icon} size={23} color={s.fg} />
              </View>
              <Txt variant="caption" style={{ fontSize: 12.5, fontFamily: font.semibold }}>{s.label}</Txt>
            </Tap>
          ))}
        </Row>
      </FadeIn>
      )}

      {/* Desktop: plan and week on the left, courses in progress on the right. Phones: one column. */}
      <View style={wide ? { flexDirection: 'row', gap: 28, alignItems: 'flex-start', marginTop: 8 } : undefined}>
      <View style={wide ? { flex: 1.6, minWidth: 0 } : undefined}>
      <View style={{ marginTop: 18 }}><NextSessionCard /></View>
      <SectionHeader title="Today's plan" style={{ marginTop: 22 }} />
      <FadeIn delay={80}>
        <Card style={{ overflow: 'hidden' }}>
          {plan.map((p, i) => {
            const done = p.state === 'done';
            const current = p.state === 'current';
            return (
              <Pressable key={p.title} onPress={p.go} accessibilityRole="button" style={({ pressed }) => ({ minHeight: 64, paddingHorizontal: 14, paddingVertical: 10, flexDirection: 'row', alignItems: 'center', gap: 12, borderTopWidth: i ? 1 : 0, borderTopColor: c.lineSoft, backgroundColor: pressed ? c.surface2 : 'transparent' })}>
                <View style={{ width: 26, height: 26, borderRadius: 13, borderWidth: 2, borderColor: done ? brand.green : current ? brand.primary : c.line, backgroundColor: done ? brand.green : current ? brand.primary : 'transparent', alignItems: 'center', justifyContent: 'center' }}>
                  {done ? <Feather name="check" size={13} color="#FFFFFF" /> : current ? <Feather name="play" size={11} color="#FFFFFF" /> : null}
                </View>
                <View style={{ flex: 1 }}>
                  <Txt variant="title" color={done ? c.muted : c.text} style={{ textDecorationLine: done ? 'line-through' : 'none' }}>{p.title}</Txt>
                  <Txt variant="caption" muted>
                    <Txt variant="caption" color={done ? brand.green : current ? c.primaryText : c.muted} style={{ fontFamily: font.bold }}>{p.type}</Txt> · {p.meta}
                  </Txt>
                </View>
                {current ? (
                  <View style={{ height: 32, paddingHorizontal: 14, borderRadius: 16, backgroundColor: brand.primary, justifyContent: 'center' }}>
                    <Txt variant="caption" color="#FFFFFF" style={{ fontFamily: font.bold, fontSize: 12.5 }}>Start</Txt>
                  </View>
                ) : !done ? (
                  <Feather name="chevron-right" size={18} color={c.muted} />
                ) : null}
              </Pressable>
            );
          })}
        </Card>
        <Txt variant="caption" muted style={{ marginTop: 8, textAlign: 'right' }}>{planDone} of {plan.length} done</Txt>
      </FadeIn>

      <FadeIn delay={120}>
        <Card style={{ marginTop: 18, padding: 16 }}>
          <Row style={{ justifyContent: 'space-between', alignItems: 'flex-start' }}>
            <View>
              <Txt variant="small" muted>This week</Txt>
              <Txt variant="h2">{total} min</Txt>
            </View>
            <Row gap={6}>
              <Tap onPress={() => router.push('/streak')} accessibilityRole="button" accessibilityLabel={`${streak} day streak, open streak`} style={{ height: 34, paddingHorizontal: 10, borderRadius: 17, backgroundColor: c.warm, flexDirection: 'row', alignItems: 'center', gap: 5 }}>
                <Feather name="zap" size={14} color={c.orangeText} />
                <Txt variant="caption" color={c.orangeText} style={{ fontFamily: font.bold, fontSize: 13 }}>{streak} {streak === 1 ? 'day' : 'days'}</Txt>
              </Tap>
              <Tap onPress={() => router.navigate('/library?tab=activity')} accessibilityRole="button" accessibilityLabel={`${state.xp} XP, open activity`} style={{ height: 34, paddingHorizontal: 10, borderRadius: 17, backgroundColor: c.purpleSoft, flexDirection: 'row', alignItems: 'center', gap: 5 }}>
                <Feather name="award" size={14} color={c.purpleText} />
                <Txt variant="caption" color={c.purpleText} style={{ fontFamily: font.bold, fontSize: 13 }}>{state.xp} XP</Txt>
              </Tap>
            </Row>
          </Row>
          <View accessible accessibilityLabel={`Minutes learned this week: ${weekMinutes.slice(0, 4).join(', ')} so far`} style={{ marginTop: 12, height: 112 }}>
            <View style={{ position: 'absolute', left: 0, right: 0, bottom: goalY + 20, borderTopWidth: 1.5, borderStyle: 'dashed', borderColor: c.line }} />
            <Txt variant="caption" muted style={{ position: 'absolute', right: 0, bottom: goalY + 23, fontSize: 10.5 }}>goal {state.dailyMin}m</Txt>
            <Row gap={10} style={{ position: 'absolute', left: 0, right: 0, bottom: 0, alignItems: 'flex-end' }}>
              {DAYS.map((d, i) => {
                const h = Math.max(4, (weekMinutes[i] / wmax) * 88);
                const color = i === TODAY ? brand.primary : weekMinutes[i] >= state.dailyMin ? brand.green : weekMinutes[i] > 0 ? (isDark ? '#2B3D7A' : '#BFCCF7') : c.lineSoft;
                return (
                  <View key={i} style={{ flex: 1, alignItems: 'center', gap: 6 }}>
                    <View style={{ width: '100%', height: h, borderRadius: 8, backgroundColor: color }} />
                    <Txt variant="caption" color={i === TODAY ? c.text : c.muted} style={{ fontSize: 11, fontFamily: i === TODAY ? font.bold : font.medium }}>{d}</Txt>
                  </View>
                );
              })}
            </Row>
          </View>
        </Card>
      </FadeIn>

      </View>
      <View style={wide ? { flex: 1, minWidth: 300 } : undefined}>
      <SectionHeader title="Continue learning" action="See all" onAction={() => router.navigate('/library?tab=video')} style={wide ? { marginTop: 18 } : undefined} />
      <ScrollView
        horizontal={!wide}
        scrollEnabled={!wide}
        showsHorizontalScrollIndicator={false}
        style={wide ? undefined : { marginHorizontal: -20 }}
        contentContainerStyle={wide ? { gap: 12 } : { paddingHorizontal: 20, gap: 12 }}
        snapToInterval={wide ? undefined : 292}
        decelerationRate="fast"
      >
        {myCourses.map((course) => {
          const id = course.id;
          const done = course.done;
          const pct = course.lessons ? done / course.lessons : 0;
          return (
            <Tap key={id} onPress={() => router.push(`/course/${id}`)} accessibilityRole="button" accessibilityLabel={`${course.title}, ${Math.round(pct * 100)} percent`}>
              <Card style={{ width: wide ? '100%' : 280, padding: 12, flexDirection: 'row', gap: 12, alignItems: 'center' }}>
                <Image source={coverOf(course.id)} style={{ width: 72, height: 72, borderRadius: 16 }} contentFit="cover" />
                <View style={{ flex: 1, gap: 6 }}>
                  <Txt variant="title" numberOfLines={2} style={{ fontSize: 14.5 }}>{course.title}</Txt>
                  <Txt variant="caption" muted>{done ? `Lesson ${Math.min(done + 1, course.lessons)} of ${course.lessons}` : `${course.lessons} lessons · Start`}</Txt>
                  <Row gap={8}>
                    <View style={{ flex: 1 }}><ProgressBar value={pct} /></View>
                    <Txt variant="caption" color={c.primaryText} style={{ fontFamily: font.bold }}>{Math.round(pct * 100)}%</Txt>
                  </Row>
                </View>
              </Card>
            </Tap>
          );
        })}
      </ScrollView>
      </View>
      </View>

      <SectionHeader title="Recommended for you" />
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12 }}>
        {picks.map((course) => (
          <Tap key={course.id} onPress={() => router.push(`/course/${course.id}`)} style={{ width: cell(wide ? cols : 2, 12) }} accessibilityRole="button" accessibilityLabel={course.title}>
            <Card style={{ overflow: 'hidden' }}>
              <Image source={coverOf(course.id)} style={{ height: wide ? 132 : 96 }} contentFit="cover" />
              <View style={{ padding: 12, gap: 4 }}>
                <Txt variant="overline" color={c.purpleText} style={{ fontSize: 10.5 }}>{course.tag}</Txt>
                <Txt variant="title" numberOfLines={2} style={{ fontSize: 14 }}>{course.title}</Txt>
                <Txt variant="caption" muted>{course.lessons} lessons · {course.level}</Txt>
              </View>
            </Card>
          </Tap>
        ))}
      </View>
    </Screen>
  );
}
