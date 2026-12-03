import { Feather } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { router, useLocalSearchParams } from 'expo-router';
import React, { useState } from 'react';
import { Platform, Pressable, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Button, Card, FadeIn, IconButton, ProgressBar, Row, Txt, type IconName } from '@/components/ui';
import { currentLesson, type Lesson, type LessonType } from '@/data/content';
import { CONTENT_MAX, useLayout } from '@/layout/useLayout';
import { useActions } from '@/store/actions';
import { useApp } from '@/store/AppStore';
import { CourseCertificateCard } from '@/certificates/CourseCertificateCard';
import { useContent } from '@/store/ContentStore';
import { lessonHref } from '@/store/lessonRoute';
import { brand, font, radius } from '@/theme/tokens';

const typeIcon: Record<LessonType, IconName> = { video: 'play', doc: 'file-text', activity: 'code' };
const typeLabel: Record<LessonType, string> = { video: 'Video', doc: 'Notes', activity: 'Activity' };

export default function CourseScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { courseById, noteById, coverOf, notes, exercises } = useContent();
  const course = courseById(id ?? 'cpp');
  const { colors: c, state, toast } = useApp();
  const { toggleSave } = useActions();
  const insets = useSafeAreaInsets();
  const { wide } = useLayout();
  const [tab, setTab] = useState<'lessons' | 'notes' | 'about'>('lessons');
  const saved = !!state.saved[`c:${course.id}`];
  const { lesson, number } = currentLesson(course);
  const pct = course.lessons ? course.done / course.lessons : 0;
  const typeColor: Record<LessonType, string> = { video: brand.primary, doc: brand.orange, activity: brand.purple };

  const openLesson = (l: Lesson) => {
    const href = lessonHref(course, l, { notes, exercises });
    if (href) router.push(href);
    else toast('Coming soon');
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
            <Txt style={{ fontFamily: font.display, fontSize: 30, lineHeight: 32, color: c.text }}>{v}</Txt>
            <Txt variant="overline" muted style={{ fontSize: 10 }}>{label}</Txt>
          </View>
        ))}
      </Row>
    </FadeIn>
  );
  const tabs = wide ? (['lessons', 'notes'] as const) : (['lessons', 'notes', 'about'] as const);

  const firstNumber = course.modules.map((_, mi) => course.modules.slice(0, mi).reduce((a, m) => a + m.lessons.length, 1));
  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={{ paddingBottom: wide ? 56 : insets.bottom + 110 }}>
        {/* Masthead: an ink band with the course as a title page. No stock-photo hero. */}
        <View style={{ backgroundColor: brand.ink, paddingTop: insets.top + (wide ? 24 : 10), paddingBottom: wide ? 44 : 28 }}>
          <View style={wide ? { width: '100%', maxWidth: CONTENT_MAX + 64, alignSelf: 'center', paddingHorizontal: 32 } : { paddingHorizontal: 20 }}>
            <Row style={{ justifyContent: 'space-between' }}>
              <IconButton icon="arrow-left" label="Back" bg="rgba(242,239,230,0.08)" color={brand.paper} onPress={() => (router.canGoBack() ? router.back() : router.replace('/home'))} />
              <IconButton
                icon="bookmark"
                label={saved ? 'Remove from My List' : 'Save course'}
                bg={saved ? brand.primary : 'rgba(242,239,230,0.08)'}
                color={brand.paper}
                onPress={() => toggleSave(`c:${course.id}`)}
              />
            </Row>
            <FadeIn style={{ flexDirection: wide ? 'row' : 'column', gap: wide ? 40 : 18, marginTop: wide ? 36 : 22, alignItems: wide ? 'flex-end' : 'stretch' }}>
              <View style={{ flex: wide ? 1 : undefined, gap: 14 }}>
                <Txt variant="overline" color={brand.orangeBright}>{course.tag} · {course.level} · {course.modules.length} modules</Txt>
                <Txt color={brand.paper} style={{ fontFamily: font.display, fontSize: wide ? 60 : 40, lineHeight: wide ? 62 : 43, letterSpacing: -1 }}>{course.title}</Txt>
                <Row gap={18} style={{ flexWrap: 'wrap' }}>
                  {[`${course.lessons} lessons`, course.hours, `${course.mix[2]} hands-on activities`].map((label) => (
                    <Txt key={label} variant="overline" color="rgba(242,239,230,0.62)">{label}</Txt>
                  ))}
                </Row>
                <Row gap={12} style={{ marginTop: 6, maxWidth: 560 }}>
                  <View style={{ flex: 1 }}><ProgressBar value={pct} height={3} track="rgba(242,239,230,0.14)" /></View>
                  <Txt variant="overline" color={brand.paper}>{course.done}/{course.lessons} · {Math.round(pct * 100)}%</Txt>
                </Row>
              </View>
              {wide ? (
                <View style={{ width: 300, height: 190, borderRadius: 10, overflow: 'hidden', borderWidth: 1, borderColor: 'rgba(242,239,230,0.14)' }}>
                  <Image source={coverOf(course.id)} style={{ width: '100%', height: '100%' }} contentFit="cover" accessibilityIgnoresInvertColors />
                </View>
              ) : null}
            </FadeIn>
          </View>
        </View>

        {/* Desktop: a centred column with the lessons on the left and a sticky summary on the right. */}
        <View style={wide ? { width: '100%', maxWidth: CONTENT_MAX + 64, alignSelf: 'center', paddingHorizontal: 32, flexDirection: 'row', gap: 28, alignItems: 'flex-start' } : undefined}>
        <View style={wide ? { flex: 1, minWidth: 0 } : undefined}>

        <Row gap={24} style={{ marginTop: 8, paddingHorizontal: wide ? 0 : 20, borderBottomWidth: 1, borderBottomColor: c.line }}>
          {tabs.map((t) => {
            const on = tab === t;
            return (
              <Pressable key={t} onPress={() => setTab(t)} accessibilityRole="tab" accessibilityState={{ selected: on }} style={{ height: 46, justifyContent: 'center' }}>
                <Txt variant="overline" color={on ? c.text : c.muted} style={{ fontSize: 12 }}>{t}</Txt>
                {on ? <View style={{ position: 'absolute', left: 0, right: 0, bottom: -1, height: 2, backgroundColor: brand.primary }} /> : null}
              </Pressable>
            );
          })}
        </Row>

        <View style={{ paddingHorizontal: wide ? 0 : 16, paddingTop: 16 }}>
          {tab === 'lessons' && (
            <FadeIn key="lessons" style={{ gap: 18 }}>
              <CourseCertificateCard course={course} />
              {course.modules.map((m, mi) => (
                <View key={m.title}>
                  <Row gap={10} style={{ marginBottom: 10, alignItems: 'baseline' }}>
                    <Txt variant="overline" color={c.primaryText}>M{String(mi + 1).padStart(2, '0')}</Txt>
                    <Txt variant="h2" style={{ fontSize: 22, lineHeight: 26 }}>{m.title}</Txt>
                  </Row>
                  <Card style={{ overflow: 'hidden' }}>
                    {m.lessons.map((l, li) => {
                      const locked = l.state === 'locked';
                      const current = l.state === 'current';
                      const done = l.state === 'done';
                      return (
                        <Pressable
                          key={l.title}
                          onPress={() => (locked ? toast('Finish the lesson before this to unlock') : openLesson(l))}
                          accessibilityRole="button"
                          accessibilityLabel={`${l.title}, ${typeLabel[l.type]}, ${l.state}`}
                          style={({ pressed }) => ({ minHeight: 64, paddingHorizontal: 16, flexDirection: 'row', alignItems: 'center', gap: 14, borderTopWidth: li ? 1 : 0, borderTopColor: c.lineSoft, borderLeftWidth: 2, borderLeftColor: current ? brand.primary : 'transparent', backgroundColor: current ? c.sel : pressed ? c.surface2 : 'transparent' })}
                        >
                          {/* Table-of-contents row: lesson number, title, type and length, status. */}
                          <Txt variant="mono" color={current ? c.primaryText : c.dim} style={{ width: 24, fontSize: 13, fontFamily: font.mono }}>{String(firstNumber[mi] + li).padStart(2, '0')}</Txt>
                          <View style={{ flex: 1, gap: 4 }}>
                            <Txt variant="title" color={locked ? c.muted : c.text} style={{ fontSize: 15.5 }}>{l.title}</Txt>
                            <Row gap={6}>
                              <Feather name={typeIcon[l.type]} size={11} color={locked ? c.dim : typeColor[l.type]} />
                              <Txt variant="overline" muted style={{ fontSize: 10.5, letterSpacing: 0.8 }}>{typeLabel[l.type]} · {l.meta}</Txt>
                            </Row>
                          </View>
                          {done ? (
                            <View accessibilityLabel="Done" style={{ width: 24, height: 24, borderRadius: 12, borderWidth: 1, borderColor: brand.green, alignItems: 'center', justifyContent: 'center' }}>
                              <Feather name="check" size={13} color={brand.green} />
                            </View>
                          ) : locked ? (
                            <Feather name="lock" size={15} color={c.dim} />
                          ) : (
                            <Row gap={6} style={{ height: 30, paddingHorizontal: 12, borderRadius: radius.sm, backgroundColor: current ? brand.primary : 'transparent', borderWidth: current ? 0 : 1, borderColor: c.line }}>
                              <Txt variant="overline" color={current ? '#FFFFFF' : c.text} style={{ fontSize: 10.5 }}>{current ? 'Continue' : 'Start'}</Txt>
                              <Feather name="arrow-right" size={12} color={current ? '#FFFFFF' : c.text} />
                            </Row>
                          )}
                        </Pressable>
                      );
                    })}
                  </Card>
                </View>
              ))}
            </FadeIn>
          )}

          {tab === 'notes' && (
            <FadeIn key="notes" style={{ gap: 10 }}>
              {course.noteIds.map((nid) => {
                const note = noteById(nid);
                return (
                  <Pressable key={nid} onPress={() => router.push(`/note/${nid}`)} accessibilityRole="button" accessibilityLabel={note.title}>
                    <Card style={{ padding: 12, flexDirection: 'row', alignItems: 'center', gap: 14 }}>
                      <View style={{ width: 46, height: 54, borderRadius: 10, borderTopRightRadius: 4, backgroundColor: note.tint === 'orange' ? brand.orange : note.tint === 'blue' ? brand.primary : brand.purple, alignItems: 'center', justifyContent: 'flex-end', paddingBottom: 7 }}>
                        <Txt variant="caption" color="#FFFFFF" style={{ fontSize: 10, fontFamily: font.bold }}>{note.kind}</Txt>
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

          {tab === 'about' && !wide && about}
        </View>
        </View>
        {wide ? (
          <View style={{ width: 340, marginTop: 24, gap: 14, ...(Platform.OS === 'web' ? { position: 'sticky' as 'absolute', top: 24 } : null) }}>
            <Card style={{ padding: 18, gap: 12 }}>
              <Txt variant="title">{course.done ? `Up next · Lesson ${number}` : 'Ready when you are'}</Txt>
              <Txt variant="small" muted numberOfLines={2}>{lesson.title}</Txt>
              {cta}
            </Card>
            {about}
          </View>
        ) : null}
        </View>
      </ScrollView>

      {wide ? null : (
        <View style={{ position: 'absolute', left: 0, right: 0, bottom: 0, paddingHorizontal: 16, paddingTop: 12, paddingBottom: insets.bottom + 14, backgroundColor: c.navBg, borderTopWidth: 1, borderTopColor: c.lineSoft }}>
          {cta}
        </View>
      )}
    </View>
  );
}
