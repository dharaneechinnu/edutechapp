import { Feather } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { router, useLocalSearchParams } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Animated, Pressable, ScrollView, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Button, Card, FadeIn, Row, Sheet, Txt, type IconName } from '@/components/ui';
import { useLayout } from '@/layout/useLayout';
import { currentLesson } from '@/data/content';
import { useActions } from '@/store/actions';
import { useApp } from '@/store/AppStore';
import { useMentor } from '@/mentor/MentorProvider';
import { useContent } from '@/store/ContentStore';
import { brand, font } from '@/theme/tokens';

const SPEEDS = [1, 1.25, 1.5, 2, 0.75];
const fmt = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

export default function Player() {
  const { wide, height: winHeight } = useLayout();
  const mentor = useMentor();
  const { id, video: videoParam, lesson } = useLocalSearchParams<{ id: string; video?: string; lesson?: string }>();
  const { courseById, videos, coverOf, flag } = useContent();
  const course = courseById(id ?? 'cpp');
  // The requested video, else the course's current lesson video, else its first video.
  const current = currentLesson(course).lesson;
  const video =
    videos.find((v) => v.id === videoParam) ??
    videos.find((v) => v.id === current.video) ??
    videos.find((v) => v.course === course.id) ??
    videos[0];
  const { colors: c, state, update, toast } = useApp();
  const learn = useActions();
  const insets = useSafeAreaInsets();

  const [mins, secs] = video.duration.split(':').map(Number);
  const total = mins * 60 + secs;
  const [time, setTime] = useState(Math.round((total * Math.min(video.progress, 99)) / 100));
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState(1);
  const [tab, setTab] = useState<'overview' | 'code'>('overview');
  const [ran, setRan] = useState(false);
  const [askOpen, setAskOpen] = useState(false);
  const [question, setQuestion] = useState('');
  const [answer, setAnswer] = useState<'idle' | 'thinking' | 'done'>('idle');
  const [controls, setControls] = useState(true);
  const fade = useState(() => new Animated.Value(1))[0];
  const dlKey = `vid:${video.id}`;
  const dl = state.downloads[dlKey];

  // Simulated playback clock (swap for expo-video once lessons have real video links).
  const timeRef = useRef(time);
  const actionsRef = useRef(learn);
  const completed = useRef(video.progress >= 100);
  useEffect(() => {
    actionsRef.current = learn;
  }, [learn]);

  const finish = useCallback(() => {
    if (completed.current) return;
    completed.current = true;
    toast('Lesson complete');
    actionsRef.current.videoProgress(video.id, 100);
    actionsRef.current.lessonDone(lesson);
  }, [toast, video.id, lesson]);

  useEffect(() => {
    if (!playing) return;
    const t = setInterval(() => {
      const next = Math.min(total, timeRef.current + speed);
      timeRef.current = next;
      setTime(next);
      if (next >= total) {
        setPlaying(false);
        finish();
      }
    }, 1000);
    return () => clearInterval(t);
  }, [playing, speed, total, finish]);

  // Save how far the learner got when they leave the player.
  useEffect(() => {
    const start = video.progress;
    return () => {
      const pct = Math.round((timeRef.current / total) * 100);
      if (pct > start && pct < 100) actionsRef.current.videoProgress(video.id, pct);
    };
  }, [video.id, video.progress, total]);

  // Controls fade away while playing.
  useEffect(() => {
    Animated.timing(fade, { toValue: controls ? 1 : 0, duration: 200, useNativeDriver: true }).start();
    if (!controls || !playing) return;
    const t = setTimeout(() => setControls(false), 2600);
    return () => clearTimeout(t);
  }, [controls, playing, fade]);

  const seek = (d: number) => {
    const next = Math.max(0, Math.min(total, timeRef.current + d));
    timeRef.current = next;
    setTime(next);
  };
  const download = () => {
    if (dl) return toast(dl === 'done' ? 'Already downloaded' : 'Downloading…');
    update((s) => ({ downloads: { ...s.downloads, [dlKey]: 'loading' } }));
    setTimeout(() => {
      update((s) => ({ downloads: { ...s.downloads, [dlKey]: 'done' } }));
      toast('Video saved for offline');
    }, 1500);
  };
  const ask = () => {
    if (!question.trim()) return;
    setAnswer('thinking');
    setTimeout(() => setAnswer('done'), 1300);
  };

  const actions: { icon: IconName; label: string; press: () => void; busy?: boolean; on?: boolean }[] = [
    { icon: 'file-text', label: 'Notes', press: () => router.push(`/note/${course.noteIds[0]}`) },
    ...(flag('ask_ai') || mentor.available ? [{ icon: 'message-circle' as IconName, label: 'Ask a doubt', press: () => (mentor.available ? mentor.open({ screen: 'player', course: course.id, ...(videoParam ? { video: videoParam } : {}) }) : (setAnswer('idle'), setQuestion(''), setAskOpen(true))) }] : []),
    ...(flag('offline_downloads') ? [{ icon: (dl === 'done' ? 'check' : 'download') as IconName, label: dl === 'done' ? 'Saved' : 'Download', press: download, busy: dl === 'loading', on: dl === 'done' }] : []),
  ];

  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <StatusBar style="light" />
      <View style={[{ backgroundColor: '#05080F', paddingTop: insets.top }, wide && { marginTop: 20, marginHorizontal: 24, borderRadius: 20, overflow: 'hidden' }]}>
        <View style={{ aspectRatio: 16 / 10, width: '100%', maxHeight: wide ? winHeight * 0.6 : undefined }}>
          <Pressable onPress={() => setControls((v) => !v)} accessibilityRole="button" accessibilityLabel={controls ? 'Hide video controls' : 'Show video controls'} style={{ position: 'absolute', width: '100%', height: '100%' }}>
            <Image source={coverOf(course.id)} style={{ width: '100%', height: '100%', opacity: 0.85 }} contentFit="cover" />
          </Pressable>
          <Animated.View pointerEvents={controls ? 'box-none' : 'none'} style={{ position: 'absolute', width: '100%', height: '100%', backgroundColor: 'rgba(5,8,15,0.45)', opacity: fade }}>
            <Row style={{ padding: 12, justifyContent: 'space-between' }}>
              <Pressable onPress={() => (router.canGoBack() ? router.back() : router.replace('/home'))} accessibilityRole="button" accessibilityLabel="Close player" style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}>
                <Feather name="chevron-down" size={26} color="#FFFFFF" />
              </Pressable>
              <Pressable onPress={() => setSpeed((s) => SPEEDS[(SPEEDS.indexOf(s) + 1) % SPEEDS.length])} accessibilityRole="button" accessibilityLabel={`Playback speed ${speed}x`} style={{ height: 32, paddingHorizontal: 12, borderRadius: 16, backgroundColor: 'rgba(255,255,255,0.18)', justifyContent: 'center' }}>
                <Txt variant="caption" color="#FFFFFF" style={{ fontFamily: font.bold }}>{speed}x</Txt>
              </Pressable>
            </Row>
            <Row gap={36} style={{ flex: 1, justifyContent: 'center' }}>
              <Pressable onPress={() => seek(-10)} accessibilityRole="button" accessibilityLabel="Back 10 seconds" hitSlop={10}>
                <Feather name="rotate-ccw" size={26} color="#FFFFFF" />
              </Pressable>
              <Pressable onPress={() => { if (time >= total) { timeRef.current = 0; setTime(0); } setPlaying((p) => !p); setControls(true); }} accessibilityRole="button" accessibilityLabel={playing ? 'Pause' : 'Play'} style={{ width: 68, height: 68, borderRadius: 34, backgroundColor: brand.primary, alignItems: 'center', justifyContent: 'center' }}>
                <Feather name={playing ? 'pause' : 'play'} size={28} color="#FFFFFF" style={playing ? undefined : { marginLeft: 3 }} />
              </Pressable>
              <Pressable onPress={() => seek(10)} accessibilityRole="button" accessibilityLabel="Forward 10 seconds" hitSlop={10}>
                <Feather name="rotate-cw" size={26} color="#FFFFFF" />
              </Pressable>
            </Row>
            <Row style={{ paddingHorizontal: 14, paddingBottom: 6, justifyContent: 'space-between' }}>
              <Txt variant="caption" color="#FFFFFF" style={{ fontFamily: font.semibold }}>{fmt(time)}</Txt>
              <Txt variant="caption" color="rgba(255,255,255,0.75)">{video.duration}</Txt>
            </Row>
          </Animated.View>
          <View style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: 4, backgroundColor: 'rgba(255,255,255,0.25)' }}>
            <View style={{ height: 4, width: `${(time / total) * 100}%`, backgroundColor: brand.primary }} />
          </View>
        </View>
      </View>

      <ScrollView contentContainerStyle={{ padding: 20, paddingBottom: insets.bottom + 110 }} showsVerticalScrollIndicator={false}>
        <Txt variant="overline" color={c.purpleText}>{course.title}</Txt>
        <Txt variant="h2" style={{ marginTop: 6 }}>{video.title}</Txt>
        <Txt variant="small" muted style={{ marginTop: 4 }}>{video.duration} · {Math.round((time / total) * 100)}% watched</Txt>

        <Row gap={10} style={{ marginTop: 16 }}>
          {actions.map((a) => (
            <Pressable key={a.label} onPress={a.press} accessibilityRole="button" accessibilityLabel={a.label} style={{ flex: 1, height: 70, borderRadius: 18, backgroundColor: a.on ? c.sel : c.surface, borderWidth: 1, borderColor: c.lineSoft, alignItems: 'center', justifyContent: 'center', gap: 6 }}>
              {a.busy ? <ActivityIndicator size="small" color={brand.primary} /> : <Feather name={a.icon} size={19} color={a.on ? c.primaryText : c.text} />}
              <Txt variant="caption" color={a.on ? c.primaryText : c.text} style={{ fontFamily: font.semibold }}>{a.label}</Txt>
            </Pressable>
          ))}
        </Row>

        <Row gap={24} style={{ marginTop: 22, borderBottomWidth: 1, borderBottomColor: c.lineSoft }}>
          {(['overview', 'code'] as const).map((t) => {
            const on = tab === t;
            return (
              <Pressable key={t} onPress={() => setTab(t)} accessibilityRole="tab" accessibilityState={{ selected: on }} style={{ height: 44, justifyContent: 'center' }}>
                <Txt variant="title" color={on ? c.text : c.muted}>{t === 'overview' ? 'Key ideas' : 'Try the code'}</Txt>
                {on ? <View style={{ position: 'absolute', left: 0, right: 0, bottom: -1, height: 3, borderRadius: 2, backgroundColor: brand.primary }} /> : null}
              </Pressable>
            );
          })}
        </Row>

        {tab === 'overview' ? (
          <FadeIn key="o" style={{ marginTop: 14, gap: 10 }}>
            {course.ideas.map((idea, i) => (
              <Card key={idea} style={{ padding: 14, flexDirection: 'row', gap: 12, alignItems: 'flex-start', borderRadius: 18 }}>
                <View style={{ width: 26, height: 26, borderRadius: 13, backgroundColor: c.sel, alignItems: 'center', justifyContent: 'center' }}>
                  <Txt variant="caption" color={c.primaryText} style={{ fontFamily: font.bold }}>{i + 1}</Txt>
                </View>
                <Txt style={{ flex: 1 }}>{idea}</Txt>
              </Card>
            ))}
          </FadeIn>
        ) : (
          <FadeIn key="c" style={{ marginTop: 14 }}>
            <View style={{ borderRadius: 12, backgroundColor: '#17160F', overflow: 'hidden' }}>
              <Row style={{ paddingHorizontal: 14, height: 42, justifyContent: 'space-between', borderBottomWidth: 1, borderBottomColor: '#222C44' }}>
                <Txt variant="caption" color="#98A2B3" style={{ fontFamily: font.semibold }}>{course.code.file}</Txt>
                <Pressable onPress={() => setRan(true)} accessibilityRole="button" accessibilityLabel="Run code" style={{ height: 28, paddingHorizontal: 12, borderRadius: 14, backgroundColor: brand.green, flexDirection: 'row', alignItems: 'center', gap: 5 }}>
                  <Feather name="play" size={12} color="#FFFFFF" />
                  <Txt variant="caption" color="#FFFFFF" style={{ fontFamily: font.bold }}>Run</Txt>
                </Pressable>
              </Row>
              <View style={{ padding: 14, gap: 4 }}>
                {course.code.lines.map((l, i) => (
                  <Row key={i} gap={12}>
                    <Txt variant="caption" color="#475467" style={{ width: 14, textAlign: 'right' }}>{i + 1}</Txt>
                    <Txt style={{ color: '#E9E4D6', fontFamily: font.monoRegular, fontSize: 13.5 }}>{l}</Txt>
                  </Row>
                ))}
              </View>
              {ran ? (
                <View style={{ padding: 14, borderTopWidth: 1, borderTopColor: '#222C44', gap: 4 }}>
                  <Txt variant="overline" color="#47CD89">Output</Txt>
                  <Txt style={{ color: '#F2EFE6', fontFamily: font.monoRegular, fontSize: 13.5 }}>{course.code.lines.at(-1)?.split('//')[1]?.trim() ?? 'Done'}</Txt>
                </View>
              ) : null}
            </View>
          </FadeIn>
        )}
      </ScrollView>

      <View style={{ position: 'absolute', left: 0, right: 0, bottom: 0, paddingHorizontal: 16, paddingTop: 12, paddingBottom: insets.bottom + 14, backgroundColor: c.navBg, borderTopWidth: 1, borderTopColor: c.lineSoft }}>
        <Button label="Practise this lesson" icon="zap" onPress={() => router.push(`/exercise/${course.id === 'da' ? 'sql' : course.id === 'ds' ? 'py' : 'cpp'}`)} />
      </View>

      <Sheet visible={askOpen} onClose={() => setAskOpen(false)} label="Ask a doubt">
        <Txt variant="h3">Ask a doubt</Txt>
        <Txt variant="small" muted>About “{video.title}” at {fmt(time)}</Txt>
        <TextInput
          value={question}
          onChangeText={setQuestion}
          placeholder="e.g. Why do we need pointers at all?"
          placeholderTextColor={c.dim}
          multiline
          accessibilityLabel="Your question"
          style={{ minHeight: 90, borderRadius: 14, borderWidth: 1.5, borderColor: c.line, padding: 14, color: c.text, fontSize: 15, fontFamily: font.regular, textAlignVertical: 'top' }}
        />
        {answer !== 'idle' ? (
          <View style={{ borderRadius: 16, backgroundColor: c.purpleSoft, padding: 14, gap: 6 }}>
            <Row gap={8}>
              <Feather name="cpu" size={15} color={c.purpleText} />
              <Txt variant="title" color={c.purpleText}>Curio AI</Txt>
            </Row>
            {answer === 'thinking' ? <ActivityIndicator color={c.purpleText} style={{ alignSelf: 'flex-start' }} /> : <Txt color={c.text}>{course.ideas[0]} {course.ideas[1]}</Txt>}
          </View>
        ) : null}
        {answer === 'done' ? (
          <Button label="Got it" onPress={() => setAskOpen(false)} />
        ) : (
          <Button label="Ask" icon="send" disabled={!question.trim()} loading={answer === 'thinking'} onPress={ask} />
        )}
      </Sheet>
    </View>
  );
}
