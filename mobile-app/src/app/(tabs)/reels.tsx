import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { useIsFocused, useLocalSearchParams } from 'expo-router';
import { router } from '@/lib/router';
import { StatusBar } from 'expo-status-bar';
import { useVideoPlayer, VideoView } from 'expo-video';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Animated, Easing, FlatList, Platform, Pressable, Share, View, type GestureResponderEvent, type TextStyle, type ViewToken } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { CommentsSheet } from '@/components/CommentsSheet';
import { Button, Sheet, Txt, useReducedMotion } from '@/components/ui';
import type { Reel } from '@/data/content';
import { useT } from '@/i18n/strings';
import { useActions } from '@/store/actions';
import { usePressGuard } from '@/lib/pressGuard';
import { useApp } from '@/store/AppStore';
import { useContent } from '@/store/ContentStore';
import { useLayout } from '@/layout/useLayout';
import { useWatchTracker } from '@/reels/useWatchTracker';
import { brand, font, radius, routeCode, ticketFor } from '@/theme/tokens';

type IonName = React.ComponentProps<typeof Ionicons>['name'];

const toSeconds = (d: string) => {
  const [m, s] = d.split(':').map(Number);
  return (m || 0) * 60 + (s || 0);
};

/** White text over moving video: a small offset shadow keeps it readable on any frame. */
const LIFT: TextStyle = { textShadowColor: 'rgba(0,0,0,0.6)', textShadowOffset: { width: 0, height: 1 }, textShadowRadius: 4 };
const SOFT_WHITE = 'rgba(255,255,255,0.88)';
const DIM_WHITE = 'rgba(255,255,255,0.66)';

export default function Reels() {
  const { state } = useApp();
  const t = useT();
  const insets = useSafeAreaInsets();
  const focused = useIsFocused();
  const params = useLocalSearchParams<{ start?: string }>();
  const [height, setHeight] = useState(0);
  const { wide, height: winHeight } = useLayout();
  const [mode, setMode] = useState<'all' | 'saved'>('all');
  const [active, setActive] = useState(0);
  // Browsers block autoplay with sound, so the web build starts muted; phones start with sound.
  const [muted, setMuted] = useState(Platform.OS === 'web');
  const [quizFor, setQuizFor] = useState<Reel | null>(null);
  const [commentsFor, setCommentsFor] = useState<Reel | null>(null);
  const { reels, patchReel } = useContent();
  const listRef = useRef<FlatList<Reel>>(null);

  const list = mode === 'all' ? reels : reels.filter((r) => state.saved[`r:${r.id}`]);
  const current = list[active];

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

  const switchTo = (m: 'all' | 'saved') => {
    setMode(m);
    setActive(0);
    listRef.current?.scrollToOffset({ offset: 0, animated: false });
  };

  return (
    <View style={{ flex: 1, backgroundColor: '#000' }}>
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
          windowSize={3}
          initialNumToRender={2}
          renderItem={({ item, index }) => (
            <ReelItem
              reel={item}
              height={height}
              // Only reels next to the one on screen hold a player.
              near={Math.abs(index - active) <= 1}
              current={focused && index === active}
              playing={focused && index === active && !quizFor && !commentsFor}
              muted={muted}
              onQuiz={() => setQuizFor(item)}
              onComments={() => setCommentsFor(item)}
            />
          )}
        />
      ) : null}

      {height > 0 && list.length === 0 ? (
        <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', gap: 10, padding: 40 }}>
          <Ionicons name={mode === 'saved' ? 'bookmark-outline' : 'film-outline'} size={40} color="#FFFFFF" />
          <Txt variant="h3" color="#FFFFFF" style={{ textAlign: 'center' }}>{mode === 'saved' ? t.noSavedReels : t.noReels}</Txt>
          <Txt color={DIM_WHITE} style={{ textAlign: 'center' }}>{mode === 'saved' ? t.noSavedReelsHint : t.noReelsHint}</Txt>
        </View>
      ) : null}

      {/* Top bar: feed switch on the left, sound on the right, floating over the video. */}
      <View pointerEvents="box-none" style={{ position: 'absolute', top: insets.top + 4, left: 0, right: 0, height: 52, paddingHorizontal: 8, flexDirection: 'row', alignItems: 'center' }}>
        <View accessibilityRole="tablist" style={{ flexDirection: 'row', alignItems: 'center' }}>
          {(['all', 'saved'] as const).map((m) => {
            const on = mode === m;
            return (
              <Pressable key={m} onPress={() => switchTo(m)} accessibilityRole="tab" accessibilityState={{ selected: on }} style={{ minHeight: 44, paddingHorizontal: 10, justifyContent: 'center', alignItems: 'center' }}>
                <Txt color={on ? '#FFFFFF' : DIM_WHITE} style={[LIFT, { fontFamily: font.bold, fontSize: 19, lineHeight: 28 }]}>{m === 'all' ? t.forYou : t.saved}</Txt>
                <View style={{ height: 2.5, width: 22, borderRadius: 2, marginTop: 1, backgroundColor: on ? '#FFFFFF' : 'transparent' }} />
              </Pressable>
            );
          })}
        </View>
        <View style={{ flex: 1 }} />
        {current?.url ? (
          <Pressable onPress={() => setMuted((m) => !m)} accessibilityRole="button" accessibilityLabel={muted ? t.soundOn : t.soundOff} hitSlop={6} style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}>
            <Ionicons name={muted ? 'volume-mute' : 'volume-high'} size={24} color="#FFFFFF" style={LIFT} />
          </Pressable>
        ) : null}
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

/** The reel's video, laid over its course cover so there is never a black flash while it loads. */
function ReelVideo({ url, playing, muted, progress }: { url?: string; playing: boolean; muted: boolean; progress: Animated.Value }) {
  const player = useVideoPlayer(url ? { uri: url } : null, (p) => {
    p.loop = true;
    p.timeUpdateEventInterval = 0.25;
  });
  useEffect(() => {
    // expo-video players are mutable native objects; setting muted is the documented API.
    // eslint-disable-next-line react-hooks/immutability
    player.muted = muted;
  }, [player, muted]);
  useEffect(() => {
    if (playing) player.play();
    else player.pause();
  }, [player, playing]);
  useEffect(() => {
    const sub = player.addListener('timeUpdate', ({ currentTime }) => {
      if (player.duration > 0) progress.setValue(Math.min(1, currentTime / player.duration));
    });
    return () => sub.remove();
  }, [player, progress]);
  return <VideoView player={player} style={{ position: 'absolute', width: '100%', height: '100%' }} contentFit="cover" nativeControls={false} />;
}

/**
 * A button on the right-hand rail. Like and save react to every tap (the server is told once,
 * see settle()); buttons that open something, such as share, pass `guard` so a double tap
 * opens it only once.
 */
function RailButton({ icon, label, a11y, selected, onPress, guard = false, children }: { icon: IonName; label?: string; a11y: string; selected?: boolean; onPress: () => unknown; guard?: boolean; children?: React.ReactNode }) {
  const guarded = usePressGuard(onPress).onPress;
  return (
    <Pressable
      onPress={guard ? guarded : onPress}
      accessibilityRole="button"
      accessibilityLabel={a11y}
      accessibilityState={selected !== undefined ? { selected } : undefined}
      style={({ pressed }) => ({ alignItems: 'center', minWidth: 56, minHeight: 52, justifyContent: 'center', transform: [{ scale: pressed ? 0.9 : 1 }] })}
    >
      {children ?? <Ionicons name={icon} size={30} color="#FFFFFF" style={LIFT} />}
      {label ? <Txt color="#FFFFFF" numberOfLines={1} style={[LIFT, { fontFamily: font.semibold, fontSize: 13, lineHeight: 19, marginTop: 1 }]}>{label}</Txt> : null}
    </Pressable>
  );
}

function ReelItem({ reel, height, near, current, playing, muted, onQuiz, onComments }: { reel: Reel; height: number; near: boolean; current: boolean; playing: boolean; muted: boolean; onQuiz: () => void; onComments: () => void }) {
  const { state } = useApp();
  const t = useT();
  const reduced = useReducedMotion();
  const { courseById, coverOf, flag } = useContent();
  const actionsApi = useActions();
  const course = courseById(reel.course);
  const ticket = ticketFor(course.tag);
  const code = routeCode(course.tag);
  const hasVideo = !!reel.url;
  const [paused, setPaused] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const progress = useState(() => new Animated.Value(0))[0];
  const pausedAt = useRef(0);
  const liked = !!state.liked[reel.id];
  const saved = !!state.saved[`r:${reel.id}`];
  const live = playing && !paused;
  useWatchTracker(reel.id, current, live, toSeconds(reel.duration) * 1000, flag('reel_watch_tracking'));

  // Heart burst where the double tap landed, and a pop on the rail heart when it turns red.
  const burst = useState(() => new Animated.Value(0))[0];
  const [burstAt, setBurstAt] = useState<{ x: number; y: number; tilt: number } | null>(null);
  const pop = useState(() => new Animated.Value(1))[0];

  // Without a video file the progress line is a clock that runs for the reel's length and loops.
  useEffect(() => {
    if (hasVideo) return;
    if (!live) {
      progress.stopAnimation((v) => (pausedAt.current = v));
      return;
    }
    const total = toSeconds(reel.duration) * 1000;
    const run = (from: number) => {
      progress.setValue(from);
      Animated.timing(progress, { toValue: 1, duration: total * (1 - from), easing: (x) => x, useNativeDriver: false }).start(({ finished }) => {
        if (finished) run(0);
      });
    };
    run(pausedAt.current >= 1 ? 0 : pausedAt.current);
    return () => progress.stopAnimation((v) => (pausedAt.current = v));
  }, [hasVideo, live, reel.duration, progress]);

  // Scrolling away resets pause and the open caption, so the reel starts fresh when you come back.
  const [wasPlaying, setWasPlaying] = useState(playing);
  if (playing !== wasPlaying) {
    setWasPlaying(playing);
    if (!playing) {
      setPaused(false);
      setExpanded(false);
    }
  }

  const like = useCallback(
    (at?: { x: number; y: number }) => {
      const on = actionsApi.toggleLike(reel.id);
      if (!on) return;
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
      if (reduced) return;
      pop.setValue(0.6);
      Animated.spring(pop, { toValue: 1, friction: 4, tension: 180, useNativeDriver: true }).start();
      if (!at) return;
      setBurstAt({ ...at, tilt: Math.round(Math.random() * 30 - 15) });
      burst.setValue(0);
      Animated.sequence([
        Animated.spring(burst, { toValue: 1, friction: 5, tension: 160, useNativeDriver: true }),
        Animated.timing(burst, { toValue: 2, duration: 380, delay: 180, easing: Easing.out(Easing.quad), useNativeDriver: true }),
      ]).start(() => setBurstAt(null));
    },
    [actionsApi, reel.id, reduced, pop, burst],
  );

  // One tap pauses (or closes an open caption); a double tap likes, and never un-likes.
  const lastTap = useRef(0);
  const onSurface = (e: GestureResponderEvent) => {
    const { locationX, locationY } = e.nativeEvent;
    const now = Date.now();
    if (now - lastTap.current < 280) {
      lastTap.current = 0;
      if (!liked) like({ x: locationX, y: locationY });
      return;
    }
    lastTap.current = now;
    setTimeout(() => {
      if (lastTap.current !== now) return;
      if (expanded) setExpanded(false);
      else setPaused((p) => !p);
    }, 290);
  };

  // Returns the promise so the rail button stays locked until the share sheet closes.
  const share = () =>
    Share.share({ message: t.reelShare(reel.title, reel.duration) })
      .then((r) => {
        if (r.action === Share.sharedAction) actionsApi.share(reel.id);
      })
      .catch(() => {});

  const count = (n: number | undefined) => (n ? compact(n) : undefined);
  const openCourse = () => router.push(`/course/${course.id}`);

  return (
    <View style={{ height, overflow: 'hidden', backgroundColor: '#000' }}>
      <Pressable onPress={onSurface} style={{ flex: 1 }} accessibilityRole="button" accessibilityLabel={paused ? t.playReel : t.pauseReel}>
        <Image source={coverOf(reel.course)} style={{ position: 'absolute', width: '100%', height: '100%' }} contentFit="cover" />
        {near && hasVideo ? <ReelVideo url={reel.url} playing={live} muted={muted} progress={progress} /> : null}
        {paused ? (
          <View pointerEvents="none" style={{ position: 'absolute', top: height / 2 - 40, alignSelf: 'center', width: 80, height: 80, borderRadius: 40, backgroundColor: 'rgba(0,0,0,0.38)', alignItems: 'center', justifyContent: 'center' }}>
            <Ionicons name="play" size={40} color="#FFFFFF" style={{ marginLeft: 5 }} />
          </View>
        ) : null}
        {burstAt ? (
          <Animated.View
            pointerEvents="none"
            style={{
              position: 'absolute',
              left: burstAt.x - 56,
              top: burstAt.y - 56,
              opacity: burst.interpolate({ inputRange: [0, 0.3, 1, 2], outputRange: [0, 1, 1, 0] }),
              transform: [
                { translateY: burst.interpolate({ inputRange: [0, 1, 2], outputRange: [0, 0, -90] }) },
                { scale: burst.interpolate({ inputRange: [0, 1, 2], outputRange: [0.3, 1, 1.25] }) },
                { rotate: `${burstAt.tilt}deg` },
              ],
            }}
          >
            <Ionicons name="heart" size={112} color={brand.red} style={LIFT} />
          </Animated.View>
        ) : null}
      </Pressable>

      {/* Scrims so white text reads over any frame: light under the top bar, deeper under the caption. */}
      <LinearGradient pointerEvents="none" colors={['rgba(0,0,0,0.45)', 'rgba(0,0,0,0)']} style={{ position: 'absolute', top: 0, left: 0, right: 0, height: 150 }} />
      <LinearGradient pointerEvents="none" colors={['rgba(0,0,0,0)', expanded ? 'rgba(0,0,0,0.85)' : 'rgba(0,0,0,0.62)']} style={{ position: 'absolute', bottom: 0, left: 0, right: 0, height: expanded ? height * 0.7 : 360 }} />

      {/* Right rail */}
      <View style={{ position: 'absolute', right: 4, bottom: 20, alignItems: 'center', gap: 8 }}>
        <RailButton icon="heart-outline" label={count(reel.likes) ?? t.like} a11y={liked ? t.unlike : t.like} selected={liked} onPress={() => like()}>
          <Animated.View style={{ transform: [{ scale: pop }] }}>
            <Ionicons name={liked ? 'heart' : 'heart-outline'} size={32} color={liked ? brand.red : '#FFFFFF'} style={LIFT} />
          </Animated.View>
        </RailButton>
        {flag('reel_comments') ? <RailButton icon="chatbubble-outline" label={count(reel.comments) ?? t.comment} a11y={t.comments} onPress={onComments} /> : null}
        <RailButton icon="paper-plane-outline" label={count(reel.shares) ?? t.share} a11y={t.share} onPress={share} guard />
        <RailButton icon={saved ? 'bookmark' : 'bookmark-outline'} label={saved ? t.saved : t.save} a11y={saved ? t.removeFromList : t.save} selected={saved} onPress={() => actionsApi.toggleSave(`r:${reel.id}`)} />
        {/* The track's ticket sits where a music app shows its record: one tap to the course. */}
        <Pressable onPress={openCourse} accessibilityRole="button" accessibilityLabel={`${t.openCourse}: ${course.title}`} style={{ marginTop: 6, width: 44, height: 44, borderRadius: 10, borderWidth: 2, borderColor: '#FFFFFF', backgroundColor: ticket.fill, alignItems: 'center', justifyContent: 'center' }}>
          <Txt color={ticket.on} style={{ fontFamily: font.bold, fontSize: 13, lineHeight: 18 }}>{code}</Txt>
        </Pressable>
      </View>

      {/* Caption: whose it is, what it is, and the quick check */}
      <View style={{ position: 'absolute', left: 14, right: 80, bottom: 20, gap: 8 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <Pressable onPress={openCourse} accessibilityRole="button" accessibilityLabel={`${t.openCourse}: ${course.title}`} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, flexShrink: 1, minHeight: 44 }}>
            <View style={{ width: 34, height: 34, borderRadius: 17, backgroundColor: ticket.fill, borderWidth: 1.5, borderColor: '#FFFFFF', alignItems: 'center', justifyContent: 'center' }}>
              <Txt color={ticket.on} style={{ fontFamily: font.bold, fontSize: 11, lineHeight: 16 }}>{code}</Txt>
            </View>
            <Txt color="#FFFFFF" numberOfLines={1} style={[LIFT, { flexShrink: 1, fontFamily: font.bold, fontSize: 15, lineHeight: 22 }]}>{course.title}</Txt>
          </Pressable>
          <Pressable onPress={openCourse} accessibilityRole="button" accessibilityLabel={`${t.openCourse}: ${course.title}`} hitSlop={8} style={({ pressed }) => ({ height: 30, paddingHorizontal: 12, borderRadius: 8, borderWidth: 1, borderColor: 'rgba(255,255,255,0.8)', justifyContent: 'center', backgroundColor: pressed ? 'rgba(255,255,255,0.18)' : 'transparent' })}>
            <Txt color="#FFFFFF" numberOfLines={1} style={{ fontFamily: font.semibold, fontSize: 13, lineHeight: 19 }}>{t.open}</Txt>
          </Pressable>
        </View>

        <Txt color="#FFFFFF" style={[LIFT, { fontFamily: font.bold, fontSize: 17, lineHeight: 25 }]}>{reel.title}</Txt>
        {reel.description ? (
          <Pressable onPress={() => setExpanded((x) => !x)} accessibilityRole="button" accessibilityLabel={expanded ? t.showLess : t.showMore}>
            <Txt color={SOFT_WHITE} numberOfLines={expanded ? undefined : 2} style={[LIFT, { fontSize: 14, lineHeight: 21 }]}>{reel.description}</Txt>
            <Txt color="#FFFFFF" style={[LIFT, { fontFamily: font.bold, fontSize: 14, lineHeight: 21 }]}>{expanded ? t.less : t.more}</Txt>
          </Pressable>
        ) : null}

        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
          {reel.quiz ? (
            <Pressable onPress={onQuiz} accessibilityRole="button" accessibilityLabel={t.quickCheck} style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 6, height: 34, paddingHorizontal: 12, borderRadius: radius.pill, backgroundColor: pressed ? 'rgba(0,0,0,0.72)' : 'rgba(0,0,0,0.5)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.3)' })}>
              <Ionicons name="checkmark-circle-outline" size={18} color="#FFFFFF" />
              <Txt color="#FFFFFF" numberOfLines={1} style={{ fontFamily: font.semibold, fontSize: 13, lineHeight: 19 }}>{t.answerQuick}</Txt>
            </Pressable>
          ) : null}
          <Txt color={DIM_WHITE} style={[LIFT, { fontSize: 13, lineHeight: 19, fontFamily: font.semibold }]}>{reel.topic} · {reel.duration}</Txt>
        </View>
      </View>

      {/* Playback line along the bottom edge */}
      <View pointerEvents="none" style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: 2, backgroundColor: 'rgba(255,255,255,0.22)' }}>
        <Animated.View style={{ height: 2, backgroundColor: '#FFFFFF', width: progress.interpolate({ inputRange: [0, 1], outputRange: ['0%', '100%'] }) }} />
      </View>
    </View>
  );
}

function QuizSheet({ reel, onClose }: { reel: Reel | null; onClose: () => void }) {
  const { colors: c, toast } = useApp();
  const t = useT();
  const { answerQuiz } = useActions();
  const [pick, setPick] = useState<number | null>(null);
  if (!reel?.quiz) return <Sheet visible={false} onClose={onClose} label={t.quickCheck} />;
  const { q, options, answer, why } = reel.quiz;
  const answered = pick !== null;
  const right = pick === answer;
  return (
    <Sheet visible onClose={onClose} label={t.quickCheck}>
      <Txt variant="h3">{q}</Txt>
      <View style={{ gap: 10 }} accessibilityRole="radiogroup">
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
                Haptics.notificationAsync(i === answer ? Haptics.NotificationFeedbackType.Success : Haptics.NotificationFeedbackType.Error).catch(() => {});
              }}
              accessibilityRole="radio"
              accessibilityState={{ checked: pick === i, disabled: answered }}
              style={{
                minHeight: 54,
                paddingHorizontal: 16,
                borderRadius: radius.lg,
                borderWidth: 2,
                borderStyle: isWrong ? 'dashed' : 'solid',
                borderColor: isAns ? c.primaryText : isWrong ? c.danger : c.line,
                backgroundColor: isAns ? c.greenSoft : isWrong ? c.dangerSoft : 'transparent',
                flexDirection: 'row',
                alignItems: 'center',
                gap: 10,
              }}
            >
              <Txt variant="bodyStrong" style={{ flex: 1 }}>{o}</Txt>
              {isAns ? <Ionicons name="checkmark" size={20} color={c.greenText} /> : isWrong ? <Ionicons name="close" size={20} color={c.danger} /> : null}
            </Pressable>
          );
        })}
      </View>
      {answered ? (
        <View accessibilityLiveRegion="polite" style={{ borderRadius: radius.lg, padding: 14, borderWidth: 1, borderColor: c.line, gap: 4 }}>
          <Txt variant="title" color={right ? c.greenText : c.text}>{right ? t.correctXp : t.notQuite}</Txt>
          <Txt variant="small" muted>{why}</Txt>
        </View>
      ) : null}
      <Button
        label={answered ? t.continue : t.skip}
        variant={answered ? 'primary' : 'outline'}
        onPress={() => {
          if (answered && right) toast(t.keepScrolling);
          onClose();
        }}
      />
    </Sheet>
  );
}
