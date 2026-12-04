import { Feather } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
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
import { brand, font } from '@/theme/tokens';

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
          <View key={label} style={{ flex: 1, height: 84, borderRadius: 18, backgroundColor: bg, alignItems: 'center', justifyContent: 'center', gap: 4 }}>
            <Feather name={icon} size={18} color={fg} />
            <Txt variant="h3" color={fg}>{v}</Txt>
            <Txt variant="caption" color={fg}>{label}</Txt>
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
        <View style={{ height: wide ? 260 : 300 }}>
          <Image source={coverOf(course.id)} style={{ position: 'absolute', width: '100%', height: '100%' }} contentFit="cover" />
          <LinearGradient colors={['rgba(5,8,15,0.45)', 'rgba(5,8,15,0)', 'rgba(5,8,15,0.55)']} locations={[0, 0.4, 1]} style={{ position: 'absolute', width: '100%', height: '100%' }} />
          <Row style={{ position: 'absolute', top: insets.top + (wide ? 20 : 8), left: wide ? 32 : 16, right: wide ? 32 : 16, justifyContent: 'space-between' }}>
            <IconButton icon="chevron-left" label="Back" bg="rgba(255,255,255,0.92)" color="#101828" onPress={() => (router.canGoBack() ? router.back() : router.replace('/home'))} />
            <IconButton
              icon="bookmark"
              label={saved ? 'Remove from My List' : 'Save course'}
              bg={saved ? brand.primary : 'rgba(255,255,255,0.92)'}
              color={saved ? '#FFFFFF' : '#101828'}
              onPress={() => toggleSave(`c:${course.id}`)}
            />
          </Row>
        </View>

        {/* Desktop: a centred column with the lessons on the left and a sticky summary on the right. */}
        <View style={wide ? { width: '100%', maxWidth: CONTENT_MAX + 64, alignSelf: 'center', paddingHorizontal: 32, flexDirection: 'row', gap: 28, alignItems: 'flex-start' } : undefined}>
        <View style={wide ? { flex: 1, minWidth: 0 } : undefined}>
        <FadeIn style={{ marginTop: -44, paddingHorizontal: wide ? 0 : 16 }}>
          <Card style={{ padding: 18, gap: 10 }}>
            <Txt variant="overline" color={c.purpleText}>{course.tag} · {course.level}</Txt>
            <Txt variant="h1" style={{ fontSize: 26, lineHeight: 31 }}>{course.title}</Txt>
            <Row gap={16}>
              {[
                ['layers', `${course.lessons} lessons`],
                ['clock', course.hours],
              ].map(([icon, label]) => (
                <Row key={label} gap={6}>
                  <Feather name={icon as IconName} size={14} color={c.muted} />
                  <Txt variant="small" muted>{label}</Txt>
                </Row>
              ))}
            </Row>
            <Row gap={10} style={{ marginTop: 4 }}>
              <View style={{ flex: 1 }}><ProgressBar value={pct} /></View>
              <Txt variant="caption" color={c.primaryText} style={{ fontFamily: font.bold }}>{course.done}/{course.lessons} done</Txt>
            </Row>
          </Card>
        </FadeIn>

        <Row gap={24} style={{ marginTop: 18, paddingHorizontal: wide ? 4 : 20, borderBottomWidth: 1, borderBottomColor: c.lineSoft }}>
          {tabs.map((t) => {
            const on = tab === t;
            return (
              <Pressable key={t} onPress={() => setTab(t)} accessibilityRole="tab" accessibilityState={{ selected: on }} style={{ height: 46, justifyContent: 'center' }}>
                <Txt variant="title" color={on ? c.text : c.muted}>{t[0].toUpperCase() + t.slice(1)}</Txt>
                {on ? <View style={{ position: 'absolute', left: 0, right: 0, bottom: -1, height: 3, borderRadius: 2, backgroundColor: brand.primary }} /> : null}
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
                  <Txt variant="overline" muted style={{ marginLeft: 4, marginBottom: 8 }}>Module {mi + 1} · {m.title}</Txt>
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
                          style={({ pressed }) => ({ minHeight: 66, paddingHorizontal: 14, flexDirection: 'row', alignItems: 'center', gap: 12, borderTopWidth: li ? 1 : 0, borderTopColor: c.lineSoft, backgroundColor: current ? c.sel : pressed ? c.surface2 : 'transparent' })}
                        >
                          <View style={{ width: 40, height: 40, borderRadius: 13, backgroundColor: locked ? c.surface2 : typeColor[l.type], alignItems: 'center', justifyContent: 'center' }}>
                            <Feather name={typeIcon[l.type]} size={17} color={locked ? c.muted : '#FFFFFF'} />
                          </View>
                          <View style={{ flex: 1, gap: 2 }}>
                            <Txt variant="title" color={locked ? c.muted : c.text}>{firstNumber[mi] + li}. {l.title}</Txt>
                            <Txt variant="caption" muted>{typeLabel[l.type]} · {l.meta}</Txt>
                          </View>
                          {done ? (
                            <View style={{ width: 24, height: 24, borderRadius: 12, backgroundColor: brand.green, alignItems: 'center', justifyContent: 'center' }}>
                              <Feather name="check" size={13} color="#FFFFFF" />
                            </View>
                          ) : locked ? (
                            <Feather name="lock" size={16} color={c.muted} />
                          ) : (
                            <View style={{ height: 30, paddingHorizontal: 12, borderRadius: 15, backgroundColor: brand.primary, justifyContent: 'center' }}>
                              <Txt variant="caption" color="#FFFFFF" style={{ fontFamily: font.bold }}>Start</Txt>
                            </View>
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
