import { Feather } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { router, useIsFocused, useLocalSearchParams } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Animated, FlatList, Pressable, Share, View, type ViewToken } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { CommentsSheet } from '@/components/CommentsSheet';
import { Sheet, Txt, type IconName } from '@/components/ui';
import { useLayout } from '@/layout/useLayout';
import type { Reel } from '@/data/content';
import { useActions } from '@/store/actions';
import { useApp } from '@/store/AppStore';
import { useContent } from '@/store/ContentStore';
import { brand, font } from '@/theme/tokens';

const toSeconds = (d: string) => {
  const [m, s] = d.split(':').map(Number);
  return m * 60 + s;
};

export default function Reels() {
  const { state } = useApp();
  const insets = useSafeAreaInsets();
  const focused = useIsFocused();
  const params = useLocalSearchParams<{ start?: string }>();
  const [height, setHeight] = useState(0);
  const { wide, height: winHeight } = useLayout();
  const [mode, setMode] = useState<'all' | 'saved'>('all');
  const [active, setActive] = useState(0);
  const [quizFor, setQuizFor] = useState<Reel | null>(null);
  const [commentsFor, setCommentsFor] = useState<Reel | null>(null);
  const { reels, patchReel } = useContent();
  const listRef = useRef<FlatList<Reel>>(null);

  const list = mode === 'all' ? reels : reels.filter((r) => state.saved[`r:${r.id}`]);

  // Jump to a reel opened from the Library, Search or a notification.
  const [handledStart, setHandledStart] = useState<string | undefined>();
  if (params.start && params.start !== handledStart) {
    setHandledStart(params.start);
    setMode('all');
    const i = reels.findIndex((r) => r.id === params.start);
    if (i >= 0) setActive(i);
  }
  const startIndex = params.start ? reels.findIndex((r) => r.id === params.start) : -1;
  useEffect(() => {
    if (startIndex < 0 || !height) return;
    requestAnimationFrame(() => listRef.current?.scrollToOffset({ offset: startIndex * height, animated: false }));
  }, [startIndex, height]);

  const onViewable = useCallback(({ viewableItems }: { viewableItems: ViewToken<Reel>[] }) => {
    const first = viewableItems[0];
    if (first?.index != null) setActive(first.index);
  }, []);

  return (
    <View style={{ flex: 1, backgroundColor: '#05080F' }}>
    {/* Wide windows: a phone-shaped 9:16 feed in the middle, like short-video sites on desktop. */}
    <View style={wide ? { flex: 1, width: Math.min(winHeight * (9 / 16), 560), alignSelf: 'center' } : { flex: 1 }} onLayout={(e) => setHeight(e.nativeEvent.layout.height)}>
      {focused ? <StatusBar style="light" /> : null}
      {height > 0 && list.length > 0 ? (
        <FlatList
          ref={listRef}
          data={list}
          keyExtractor={(r) => r.id}
          pagingEnabled
          showsVerticalScrollIndicator={false}
          decelerationRate="fast"
          snapToInterval={height}
          getItemLayout={(_, index) => ({ length: height, offset: height * index, index })}
          onViewableItemsChanged={onViewable}
          viewabilityConfig={{ itemVisiblePercentThreshold: 60 }}
          renderItem={({ item, index }) => (
            <ReelItem reel={item} height={height} playing={focused && index === active && !quizFor && !commentsFor} topInset={insets.top} onQuiz={() => setQuizFor(item)} onComments={() => setCommentsFor(item)} />
          )}
        />
      ) : null}

      {height > 0 && list.length === 0 ? (
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12, padding: 40 }}>
          <Feather name="bookmark" size={34} color="rgba(255,255,255,0.7)" />
          <Txt variant="h3" color="#FFFFFF">No saved reels yet</Txt>
          <Txt color="rgba(255,255,255,0.7)" style={{ textAlign: 'center' }}>Tap the bookmark on any reel to keep it here.</Txt>
        </View>
      ) : null}

      {/* Feed switch */}
      <View pointerEvents="box-none" style={{ position: 'absolute', top: insets.top + 10, left: 0, right: 0, flexDirection: 'row', justifyContent: 'center', gap: 22 }}>
        {(['all', 'saved'] as const).map((m) => {
          const on = mode === m;
          return (
            <Pressable
              key={m}
              onPress={() => {
                setMode(m);
                setActive(0);
                listRef.current?.scrollToOffset({ offset: 0, animated: false });
              }}
              accessibilityRole="tab"
              accessibilityState={{ selected: on }}
              hitSlop={10}
              style={{ alignItems: 'center', gap: 5, paddingVertical: 6 }}
            >
              <Txt variant="title" color={on ? '#FFFFFF' : 'rgba(255,255,255,0.65)'} style={{ fontSize: 16 }}>{m === 'all' ? 'For you' : 'Saved'}</Txt>
              <View style={{ width: on ? 20 : 0, height: 3, borderRadius: 2, backgroundColor: '#FFFFFF' }} />
            </Pressable>
          );
        })}
      </View>

      <QuizSheet key={quizFor?.id ?? 'none'} reel={quizFor} onClose={() => setQuizFor(null)} />
      {commentsFor ? (
        <CommentsSheet
          reelId={commentsFor.id}
          visible
          onClose={() => setCommentsFor(null)}
          onCount={(n) => patchReel(commentsFor.id, { comments: n })}
        />
      ) : null}
    </View>
    </View>
  );
}

const compact = (n: number) => (n >= 1000 ? `${(n / 1000).toFixed(n >= 10000 ? 0 : 1)}k` : String(n));

function ReelItem({ reel, height, playing, topInset, onQuiz, onComments }: { reel: Reel; height: number; playing: boolean; topInset: number; onQuiz: () => void; onComments: () => void }) {
  const { state } = useApp();
  const { courseById, coverOf, flag } = useContent();
  const actionsApi = useActions();
  const course = courseById(reel.course);
  const [paused, setPaused] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const progress = useState(() => new Animated.Value(0))[0];
  const pausedAt = useRef(0);
  const pulse = useState(() => new Animated.Value(0))[0];
  const liked = !!state.liked[reel.id];
  const saved = !!state.saved[`r:${reel.id}`];

  // Simulated playback: a progress line that runs for the reel's duration and loops.
  useEffect(() => {
    if (!playing || paused) {
      progress.stopAnimation((v) => (pausedAt.current = v));
      return;
    }
    const total = toSeconds(reel.duration) * 1000;
    const run = (from: number) => {
      progress.setValue(from);
      Animated.timing(progress, { toValue: 1, duration: total * (1 - from), useNativeDriver: false }).start(({ finished }) => {
        if (finished) run(0);
      });
    };
    run(pausedAt.current >= 1 ? 0 : pausedAt.current);
    return () => progress.stopAnimation((v) => (pausedAt.current = v));
  }, [playing, paused, reel.duration, progress]);

  // Scrolling away resets the pause, so the reel plays again when you come back.
  const [wasPlaying, setWasPlaying] = useState(playing);
  if (playing !== wasPlaying) {
    setWasPlaying(playing);
    if (!playing) setPaused(false);
  }

  const like = useCallback(() => {
    const on = actionsApi.toggleLike(reel.id);
    if (on) {
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
      pulse.setValue(0);
      Animated.sequence([
        Animated.spring(pulse, { toValue: 1, useNativeDriver: true, speed: 30, bounciness: 12 }),
        Animated.timing(pulse, { toValue: 0, duration: 300, delay: 250, useNativeDriver: true }),
      ]).start();
    }
  }, [actionsApi, reel.id, pulse]);

  const lastTap = useRef(0);
  const onSurface = () => {
    const now = Date.now();
    if (now - lastTap.current < 280) {
      if (!liked) like();
      lastTap.current = 0;
      return;
    }
    lastTap.current = now;
    setTimeout(() => {
      if (lastTap.current === now) setPaused((p) => !p);
    }, 290);
  };

  const share = () => {
    Share.share({ message: `${reel.title} — a ${reel.duration} reel on Curiomate` })
      .then((r) => {
        if (r.action === Share.sharedAction) actionsApi.share(reel.id);
      })
      .catch(() => {});
  };

  const count = (n: number | undefined, word: string) => (n ? compact(n) : word);
  const actions: { icon: IconName; label: string; a11y: string; on?: boolean; onColor?: string; press: () => void }[] = [
    { icon: 'heart', label: count(reel.likes, liked ? 'Liked' : 'Like'), a11y: liked ? 'Unlike' : 'Like', on: liked, onColor: '#F04438', press: like },
    ...(flag('reel_comments') ? [{ icon: 'message-circle' as IconName, label: count(reel.comments, 'Comment'), a11y: 'Comments', press: onComments }] : []),
    { icon: 'bookmark', label: saved ? 'Saved' : 'Save', a11y: saved ? 'Remove from My List' : 'Save', on: saved, onColor: brand.orangeBright, press: () => actionsApi.toggleSave(`r:${reel.id}`) },
    ...(reel.quiz ? [{ icon: 'check-square' as IconName, label: 'Check', a11y: 'Quick check', press: onQuiz }] : []),
    { icon: 'share-2', label: count(reel.shares, 'Share'), a11y: 'Share', press: share },
  ];

  return (
    <View style={{ height, overflow: 'hidden' }}>
      <Pressable onPress={onSurface} style={{ flex: 1 }} accessibilityRole="button" accessibilityLabel={paused ? 'Play reel' : 'Pause reel'}>
        <Image source={coverOf(reel.course)} style={{ position: 'absolute', width: '100%', height: '100%' }} contentFit="cover" />
        <LinearGradient colors={['rgba(5,8,15,0.55)', 'rgba(5,8,15,0)', 'rgba(5,8,15,0.15)', 'rgba(5,8,15,0.92)']} locations={[0, 0.22, 0.5, 1]} style={{ position: 'absolute', width: '100%', height: '100%' }} />
        {paused ? (
          <View style={{ position: 'absolute', alignSelf: 'center', top: height / 2 - 36, width: 72, height: 72, borderRadius: 36, backgroundColor: 'rgba(11,18,32,0.55)', alignItems: 'center', justifyContent: 'center' }}>
            <Feather name="play" size={30} color="#FFFFFF" />
          </View>
        ) : null}
        <Animated.View pointerEvents="none" style={{ position: 'absolute', alignSelf: 'center', top: height / 2 - 50, opacity: pulse, transform: [{ scale: pulse.interpolate({ inputRange: [0, 1], outputRange: [0.4, 1.15] }) }] }}>
          <Feather name="heart" size={100} color="#FFFFFF" />
        </Animated.View>
      </Pressable>

      <View style={{ position: 'absolute', top: topInset + 58, left: 16, height: 26, paddingHorizontal: 10, borderRadius: 13, backgroundColor: 'rgba(11,18,32,0.6)', justifyContent: 'center' }}>
        <Txt variant="caption" color="#FFFFFF" style={{ fontFamily: font.bold, fontSize: 11.5 }}>{reel.topic} · {reel.duration}</Txt>
      </View>

      {/* Right rail */}
      <View style={{ position: 'absolute', right: 10, bottom: 120, gap: 16, alignItems: 'center' }}>
        {actions.map((a) => (
          <Pressable key={a.icon} onPress={a.press} accessibilityRole="button" accessibilityLabel={a.a11y} accessibilityState={a.on !== undefined ? { selected: a.on } : undefined} style={{ alignItems: 'center', gap: 4, width: 56 }}>
            <View style={{ width: 48, height: 48, borderRadius: 24, backgroundColor: a.on ? a.onColor : 'rgba(255,255,255,0.16)', alignItems: 'center', justifyContent: 'center' }}>
              <Feather name={a.icon} size={21} color="#FFFFFF" />
            </View>
            <Txt variant="caption" color="#FFFFFF" style={{ fontFamily: font.semibold, fontSize: 11 }}>{a.label}</Txt>
          </Pressable>
        ))}
      </View>

      {/* Bottom info */}
      <View style={{ position: 'absolute', left: 16, right: 82, bottom: 22, gap: 10 }}>
        <Pressable onPress={() => router.push(`/course/${course.id}`)} accessibilityRole="button" accessibilityLabel={`Open course ${course.title}`} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, alignSelf: 'flex-start', paddingRight: 12, paddingLeft: 4, paddingVertical: 4, borderRadius: 16, backgroundColor: 'rgba(255,255,255,0.14)' }}>
          <Image source={coverOf(course.id)} style={{ width: 38, height: 38, borderRadius: 12, borderWidth: 1.5, borderColor: 'rgba(255,255,255,0.7)' }} contentFit="cover" />
          <View style={{ maxWidth: 180 }}>
            <Txt variant="caption" color="#FFFFFF" numberOfLines={1} style={{ fontFamily: font.bold, fontSize: 13 }}>{course.title}</Txt>
            <Txt variant="caption" color="rgba(255,255,255,0.75)" style={{ fontSize: 11 }}>Open course</Txt>
          </View>
          <Feather name="chevron-right" size={16} color="#FFFFFF" />
        </Pressable>
        <Txt variant="h2" color="#FFFFFF" style={{ fontSize: 23, lineHeight: 28 }}>{reel.title}</Txt>
        <Pressable onPress={() => setExpanded((e) => !e)} accessibilityRole="button" accessibilityLabel={expanded ? 'Show less' : 'Show full description'}>
          <Txt color="rgba(255,255,255,0.88)" numberOfLines={expanded ? undefined : 2} style={{ fontSize: 14, lineHeight: 20 }}>{reel.description}</Txt>
          <Txt variant="caption" color="#FFFFFF" style={{ fontFamily: font.bold, marginTop: 4 }}>{expanded ? 'less' : 'more'}</Txt>
        </Pressable>
      </View>

      <View style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: 3, backgroundColor: 'rgba(255,255,255,0.2)' }}>
        <Animated.View style={{ height: 3, backgroundColor: '#FFFFFF', width: progress.interpolate({ inputRange: [0, 1], outputRange: ['0%', '100%'] }) }} />
      </View>
    </View>
  );
}

function QuizSheet({ reel, onClose }: { reel: Reel | null; onClose: () => void }) {
  const { colors: c, toast } = useApp();
  const { answerQuiz } = useActions();
  const [pick, setPick] = useState<number | null>(null);
  if (!reel?.quiz) return <Sheet visible={false} onClose={onClose} label="Quick check" />;
  const { q, options, answer, why } = reel.quiz;
  const answered = pick !== null;
  const right = pick === answer;
  return (
    <Sheet visible onClose={onClose} label="Quick check">
      <Txt variant="overline" color={c.purpleText}>Quick check</Txt>
      <Txt variant="h3">{q}</Txt>
      <View style={{ gap: 10 }}>
        {options.map((o, i) => {
          const isAns = answered && i === answer;
          const isWrong = answered && i === pick && !right;
          return (
            <Pressable
              key={o}
              disabled={answered}
              onPress={() => {
                setPick(i);
                answerQuiz(reel.id, i, i === answer);
                if (i === answer) {
                  Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
                } else {
                  Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error).catch(() => {});
                }
              }}
              accessibilityRole="radio"
              accessibilityState={{ checked: pick === i }}
              style={{ minHeight: 54, paddingHorizontal: 16, borderRadius: 16, borderWidth: 1.5, borderColor: isAns ? brand.green : isWrong ? c.danger : c.line, backgroundColor: isAns ? c.greenSoft : isWrong ? c.dangerSoft : 'transparent', flexDirection: 'row', alignItems: 'center', gap: 10 }}
            >
              <Txt variant="bodyStrong" style={{ flex: 1 }}>{o}</Txt>
              {isAns ? <Feather name="check-circle" size={20} color={c.greenText} /> : isWrong ? <Feather name="x-circle" size={20} color={c.danger} /> : null}
            </Pressable>
          );
        })}
      </View>
      {answered ? (
        <View style={{ borderRadius: 16, padding: 14, backgroundColor: right ? c.greenSoft : c.warm, gap: 4 }}>
          <Txt variant="title" color={right ? c.greenText : c.warmText}>{right ? 'Correct · +5 XP' : 'Not quite'}</Txt>
          <Txt variant="small" color={right ? c.greenText : c.warmText}>{why}</Txt>
        </View>
      ) : null}
      <Pressable
        onPress={() => {
          if (answered && right) toast('Nice! Keep scrolling');
          onClose();
        }}
        accessibilityRole="button"
        style={{ height: 52, borderRadius: 14, backgroundColor: answered ? brand.primary : c.surface2, alignItems: 'center', justifyContent: 'center' }}
      >
        <Txt variant="title" color={answered ? '#FFFFFF' : c.text}>{answered ? 'Continue' : 'Skip'}</Txt>
      </Pressable>
    </Sheet>
  );
}
