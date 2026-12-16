import { Feather } from '@expo/vector-icons';
import { useLocalSearchParams } from 'expo-router';
import { router } from '@/lib/router';
import React, { useState } from 'react';
import { Platform, Pressable, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Button, Card, FadeIn, IconButton, LedBoard, RouteLine, Row, Txt, type IconName, type RouteStopData } from '@/components/ui';
import { currentLesson, type Lesson, type LessonType } from '@/data/content';
import { CONTENT_MAX, useLayout } from '@/layout/useLayout';
import { useActions } from '@/store/actions';
import { useApp } from '@/store/AppStore';
import { NextSteps } from '@/components/NextSteps';
import { CourseCertificateCard } from '@/certificates/CourseCertificateCard';
import { useContent } from '@/store/ContentStore';
import { lessonHref } from '@/store/lessonRoute';
import { brand, font, radius, routeCode } from '@/theme/tokens';

const typeLabel: Record<LessonType, string> = { video: 'Video', doc: 'Notes', activity: 'Activity' };

export default function CourseScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { courseById, noteById, notes, exercises } = useContent();
  const course = courseById(id ?? 'cpp');
  const { colors: c, state, toast } = useApp();
  const { toggleSave } = useActions();
  const insets = useSafeAreaInsets();
  const { wide } = useLayout();
  const [tab, setTab] = useState<'lessons' | 'notes' | 'activities' | 'about'>('lessons');
  const saved = !!state.saved[`c:${course.id}`];
  const { lesson, number } = currentLesson(course);

  const openLesson = (l: Lesson) => {
    const href = lessonHref(course, l, { notes, exercises });
    if (href) router.push(href);
    else toast('This stop opens soon', 'info');
  };

  const cta = <Button label={course.done ? `Continue · Lesson ${number}` : 'Start course'} icon="play" onPress={() => openLesson(lesson)} />;
  const about = (
  <FadeIn key="about" style={{ gap: 14 }}>
      <Card style={{ padding: 16, gap: 12 }}>
        <Txt variant="h3">You will learn</Txt>
        {course.outcomes.map((o) => (
          <Row key={o} gap={10} style={{ alignItems: 'flex-start' }}>
            <View style={{ width: 22, height: 22, borderRadius: 11, backgroundColor: c.greenSoft, alignItems: 'center', justifyContent: 'center', marginTop: 1 }}>
              <Feather name="check" size={13} color={c.greenText} />
            </View>
            <Txt style={{ flex: 1 }}>{o}</Txt>
          </Row>
        ))}
      </Card>
      <Row gap={8}>
        {(
          [
            ['play', 'Videos', course.mix[0], c.sel, c.primaryText],
            ['file-text', 'Notes', course.mix[1], c.warm, c.orangeText],
            ['code', 'Activities', course.mix[2], c.purpleSoft, c.purpleText],
          ] as [IconName, string, number, string, string][]
        ).map(([icon, label, v, bg, fg]) => (
          <View key={label} style={{ flex: 1, borderWidth: 1, borderColor: c.line, borderRadius: radius.md, backgroundColor: c.surface, padding: 12, gap: 6 }}>
            <Feather name={icon} size={16} color={fg} />
            <Txt style={{ fontFamily: font.display, fontSize: 26, lineHeight: 30, color: c.text }}>{v}</Txt>
            <Txt variant="caption" muted>{label}</Txt>
          </View>
        ))}
      </Row>
    </FadeIn>
  );
  const tabs = wide ? (['lessons', 'notes', 'activities'] as const) : (['lessons', 'notes', 'activities', 'about'] as const);

  // Every activity in the course (its lessons first, in order), once each, open for practice whatever the lesson order says (like Notes).
  // The lesson id goes along only when that lesson is already open, so practice never marks a closed lesson done.
  const activities = (() => {
    const seen = new Set<string>();
    const out: { set: (typeof exercises)[number]; lesson?: number }[] = [];
    for (const m of course.modules) {
      for (const l of m.lessons) {
        if (l.type !== 'activity' || !l.exercise || seen.has(l.exercise)) continue;
        const set = exercises.find((e) => e.id === l.exercise);
        if (!set) continue;
        seen.add(l.exercise);
        out.push({ set, lesson: l.state !== 'locked' && l.id ? l.id : undefined });
      }
    }
    // Then activities made for this course in the CMS that no lesson uses yet (custom bundles, Interactive, quizzes).
    for (const set of exercises) {
      if (set.course === course.id && !seen.has(set.id)) {
        seen.add(set.id);
        out.push({ set });
      }
    }
    return out;
  })();
  const activityIcon = (t: string): IconName => (t === 'web' || t === 'custom' ? 'mouse-pointer' : t === 'code' ? 'code' : t === 'cards' ? 'layers' : 'check-square');
  const activityKind: Record<string, string> = { quiz: 'Quiz', code: 'Code', cards: 'Cards', web: 'Interactive', custom: 'Game' };

  const firstNumber = course.modules.map((_, mi) => course.modules.slice(0, mi).reduce((a, m) => a + m.lessons.length, 1));
  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: insets.bottom + 110 }}>
        <View style={{ backgroundColor: brand.route, paddingTop: insets.top + 8, paddingHorizontal: 16, paddingBottom: 16, gap: 12 }}>
          <Row style={{ justifyContent: 'space-between' }}>
            <IconButton icon="chevron-left" label="Back" bg="rgba(0,0,0,0.22)" color="#FFFFFF" onPress={() => (router.canGoBack() ? router.back() : router.replace('/home'))} />
            <IconButton
              icon="bookmark"
              label={saved ? 'Remove from My List' : 'Save course'}
              bg={saved ? '#FFFFFF' : 'rgba(0,0,0,0.22)'}
              color={saved ? brand.route : '#FFFFFF'}
              onPress={() => toggleSave(`c:${course.id}`)}
            />
          </Row>
          <View style={{ paddingHorizontal: 4, gap: 4 }}>
            <Txt variant="h1" color="#FFFFFF" accessibilityRole="header">{course.title}</Txt>
            <Row gap={16} style={{ flexWrap: 'wrap' }}>
              {[
                ['bar-chart-2', course.level],
                ['map-pin', `${course.lessons} stops`],
                ['clock', course.hours],
              ].map(([icon, label]) => (
                <Row key={label} gap={6}>
                  <Feather name={icon as IconName} size={14} color="#FFFFFF" />
                  <Txt variant="small" color="#FFFFFF">{label}</Txt>
                </Row>
              ))}
            </Row>
          </View>
        </View>
        {number ? (
          <LedBoard
            code={`${routeCode(course.tag)} ${String(number).padStart(2, '0')}`}
            title={lesson.title}
            meta={`${course.done} of ${course.lessons} stops passed`}
          />
        ) : null}
        {course.lessons > 0 && course.done >= course.lessons ? (
          <NextSteps source={`course:${course.id}`} surface="course_done" style={{ marginTop: 16, paddingHorizontal: wide ? 0 : 20 }} />
        ) : null}

        <Row gap={24} style={{ marginTop: 8, paddingHorizontal: wide ? 0 : 20, borderBottomWidth: 1, borderBottomColor: c.line }}>
          {tabs.map((t) => {
            const on = tab === t;
            return (
              <Pressable key={t} onPress={() => setTab(t)} accessibilityRole="tab" accessibilityState={{ selected: on }} style={{ height: 46, justifyContent: 'center' }}>
                <Txt variant="title" color={on ? c.text : c.muted} style={{ fontSize: 15 }}>{t[0].toUpperCase() + t.slice(1)}</Txt>
                {on ? <View style={{ position: 'absolute', left: 0, right: 0, bottom: -1, height: 2, backgroundColor: brand.primary }} /> : null}
              </Pressable>
            );
          })}
        </Row>

        <View style={{ paddingHorizontal: wide ? 0 : 16, paddingTop: 16 }}>
          {tab === 'lessons' && (
            <FadeIn key="lessons" style={{ gap: 18 }}>
              <CourseCertificateCard course={course} />
              {(() => {
                // The first open lesson is "now"; when a course lets several open at once, the rest are upcoming stops you can still tap.
                let nowTaken = false;
                return course.modules.map((m, mi) => {
                  const stops: RouteStopData[] = m.lessons.map((l, li) => {
                    const n = firstNumber[mi] + li;
                    let st: RouteStopData['state'] = l.state === 'done' ? 'done' : l.state === 'current' ? 'now' : 'locked';
                    if (st === 'now') {
                      if (nowTaken) st = 'up';
                      nowTaken = true;
                    }
                    const kind = `${typeLabel[l.type]}${l.meta ? ` · ${l.meta}` : ''}`;
                    return {
                      key: `${mi}-${li}`,
                      title: `${n}. ${l.title}`,
                      // A closed stop says why, e.g. when it opens, instead of a generic lock.
                      meta: st === 'locked' && l.unlock_message ? l.unlock_message : kind,
                      state: st,
                      onPress: st === 'locked' ? () => toast(l.unlock_message || 'Finish the stop before this one to unlock it', 'blocked') : () => openLesson(l),
                    };
                  });
                  const opens = m.opens_on && new Date(m.opens_on).getTime() > Date.now() ? new Date(m.opens_on).toLocaleDateString(undefined, { day: 'numeric', month: 'short' }) : null;
                  return (
                    <View key={m.title}>
                      <Txt variant="h3" style={{ marginLeft: 4, marginBottom: opens ? 0 : 4 }}>Module {mi + 1} · {m.title}</Txt>
                      {opens ? <Txt variant="caption" muted style={{ marginLeft: 4, marginBottom: 4 }}>Opens {opens}</Txt> : null}
                      <RouteLine stops={stops} />
                    </View>
                  );
                });
              })()}
            </FadeIn>
          )}

          {tab === 'notes' && (
            <FadeIn key="notes" style={{ gap: 10 }}>
              {course.noteIds.map((nid) => {
                const note = noteById(nid);
                return (
                  <Pressable key={nid} onPress={() => router.push(`/note/${nid}`)} accessibilityRole="button" accessibilityLabel={note.title}>
                    <Card style={{ padding: 12, flexDirection: 'row', alignItems: 'center', gap: 14 }}>
                      <View style={{ width: 46, height: 54, borderRadius: 10, borderTopRightRadius: 4, backgroundColor: c.surface2, borderWidth: 1, borderColor: c.line, alignItems: 'center', justifyContent: 'flex-end', paddingBottom: 7 }}>
                        <Txt variant="caption" color={c.text} style={{ fontSize: 12, fontFamily: font.bold }}>{note.kind}</Txt>
                      </View>
                      <View style={{ flex: 1, gap: 3 }}>
                        <Txt variant="title">{note.title}</Txt>
                        <Txt variant="caption" muted>{note.meta} · {note.read} read</Txt>
                      </View>
                      <Feather name="chevron-right" size={18} color={c.muted} />
                    </Card>
                  </Pressable>
                );
              })}
            </FadeIn>
          )}

          {tab === 'activities' && (
            <FadeIn key="activities" style={{ gap: 10 }}>
              {activities.length === 0 ? (
                <Card style={{ padding: 20, alignItems: 'center', gap: 6 }}>
                  <Feather name="zap" size={22} color={c.muted} />
                  <Txt variant="title">No activities in this course yet</Txt>
                  <Txt variant="caption" muted style={{ textAlign: 'center' }}>Your teacher adds them from the CMS. Check back later.</Txt>
                </Card>
              ) : (
                activities.map(({ set, lesson: lid }) => (
                  <Pressable
                    key={set.id}
                    onPress={() => router.push({ pathname: '/exercise/[id]', params: { id: set.id, ...(lid ? { lesson: String(lid) } : {}) } })}
                    accessibilityRole="button"
                    accessibilityLabel={`${set.title}, ${activityKind[set.type] ?? 'Activity'}`}
                  >
                    <Card style={{ padding: 12, flexDirection: 'row', alignItems: 'center', gap: 14 }}>
                      <View style={{ width: 46, height: 46, borderRadius: 12, backgroundColor: c.purpleSoft, alignItems: 'center', justifyContent: 'center' }}>
                        <Feather name={activityIcon(set.type)} size={20} color={c.purpleText} />
                      </View>
                      <View style={{ flex: 1, gap: 3 }}>
                        <Txt variant="title">{set.title}</Txt>
                        <Txt variant="caption" muted>
                          {[activityKind[set.type] ?? 'Activity', set.meta, `+${set.xp} XP`].filter(Boolean).join(' · ')}
                        </Txt>
                      </View>
                      <Feather name="chevron-right" size={18} color={c.muted} />
                    </Card>
                  </Pressable>
                ))
              )}
            </FadeIn>
          )}

          {tab === 'about' && (
            <FadeIn key="about" style={{ gap: 14 }}>
              <Card style={{ padding: 16, gap: 12 }}>
                <Txt variant="h3">You will learn</Txt>
                {course.outcomes.map((o) => (
                  <Row key={o} gap={10} style={{ alignItems: 'flex-start' }}>
                    <View style={{ width: 22, height: 22, borderRadius: 11, backgroundColor: c.greenSoft, alignItems: 'center', justifyContent: 'center', marginTop: 1 }}>
                      <Feather name="check" size={13} color={c.greenText} />
                    </View>
                    <Txt style={{ flex: 1 }}>{o}</Txt>
                  </Row>
                ))}
              </Card>
              <Row gap={8}>
                {(
                  [
                    ['play', 'Videos', course.mix[0]],
                    ['file-text', 'Notes', course.mix[1]],
                    ['code', 'Activities', course.mix[2]],
                  ] as [IconName, string, number][]
                ).map(([icon, label, v]) => (
                  <View key={label} style={{ flex: 1, minHeight: 84, borderRadius: 14, borderWidth: 1, borderColor: c.lineSoft, alignItems: 'center', justifyContent: 'center', gap: 2 }}>
                    <Feather name={icon} size={18} color={c.muted} />
                    <Txt variant="h3">{v}</Txt>
                    <Txt variant="caption" muted>{label}</Txt>
                  </View>
                ))}
              </Row>
            </FadeIn>
          )}
        </View>
      </ScrollView>

      <View style={{ position: 'absolute', left: 0, right: 0, bottom: 0, paddingHorizontal: 16, paddingTop: 12, paddingBottom: insets.bottom + 14, backgroundColor: c.navBg, borderTopWidth: 1, borderTopColor: c.lineSoft }}>
        <Button label={course.done ? `Continue · Stop ${number}` : 'Start route'} icon="play" onPress={() => openLesson(lesson)} />
      </View>
    </View>
  );
}
