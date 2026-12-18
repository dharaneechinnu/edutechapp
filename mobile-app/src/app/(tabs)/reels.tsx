import { Ionicons } from '@expo/vector-icons';
import * as Haptics from 'expo-haptics';
import { Image } from 'expo-image';
import { LinearGradient } from 'expo-linear-gradient';
import { NextSteps } from '@/components/NextSteps';
import { useIsFocused, useLocalSearchParams } from 'expo-router';
import { router } from '@/lib/router';
import { StatusBar } from 'expo-status-bar';
import { useVideoPlayer, VideoView } from 'expo-video';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Animated, Easing, FlatList, Platform, Pressable, Share, View, type GestureResponderEvent, type HostInstance, type ListViewToken, type TextStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { CommentsSheet } from '@/components/CommentsSheet';
import { Button, Sheet, Txt, useReducedMotion } from '@/components/ui';
import type { Reel } from '@/data/content';
import { useT } from '@/i18n/strings';
import { useActions } from '@/store/actions';
import { usePressGuard } from '@/lib/pressGuard';
import { nextLesson } from '@/lib/progress';
import { lessonHref, lessonVerb } from '@/store/lessonRoute';
import { todayOf, useApp } from '@/store/AppStore';
import { useContent } from '@/store/ContentStore';
import { useLayout } from '@/layout/useLayout';
import { useWatchTracker } from '@/reels/useWatchTracker';
import { brand, font, radius, routeCode, ticketFor } from '@/theme/tokens';

type IonName = React.ComponentProps<typeof Ionicons>['name'];

const toSeconds = (d: string) => {
  const [m, s] = d.split(':').map(Number);
  return (m || 0) * 60 + (s || 0);
};
const clock = (sec: number) => `${Math.floor(sec / 60)}:${String(Math.floor(sec % 60)).padStart(2, '0')}`;
const clamp01 = (f: number) => Math.min(1, Math.max(0, f));
/** Two taps closer than this are a double tap (like); a lone tap waits this long, then pauses. */
const DOUBLE_TAP_MS = 260;
/** Touch strip along the bottom edge for dragging through the reel. */
const SCRUB_HEIGHT = 24;

/** White text over moving video: a small offset shadow keeps it readable on any frame. */
const LIFT: TextStyle = { textShadowColor: 'rgba(0,0,0,0.6)', textShadowOffset: { width: 0, height: 1 }, textShadowRadius: 4 };
const SOFT_WHITE = 'rgba(255,255,255,0.88)';
const DIM_WHITE = 'rgba(255,255,255,0.66)';

export default function Reels() {
  const { state, update } = useApp();
  const reduced = useReducedMotion();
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
  const { reels, patchReel, flag } = useContent();
  const agenda = flag('learning_agenda', true);
  const listRef = useRef<FlatList<Reel>>(null);

  const list = mode === 'all' ? reels : reels.filter((r) => state.saved[`r:${r.id}`]);
  const current = list[active];

  // Time spent watching today, in 5 s steps while a reel plays. It feeds the "Today" chip.
  const watching = focused && !!current && !quizFor && !commentsFor;
  useEffect(() => {
    if (!agenda || !watching) return;
    const timer = setInterval(() => update((s) => ({ today: { ...todayOf(s), sec: todayOf(s).sec + 5 } })), 5000);
    return () => clearInterval(timer);
  }, [agenda, watching, update]);
  const todayMin = Math.floor(todayOf(state).sec / 60);

  // First visit: a "swipe up" hint until the learner swipes once (or for a few seconds).
  const showHint = state.hydrated && !state.reelHintSeen && focused && mode === 'all' && list.length > 1 && height > 0;
  useEffect(() => {
    if (!showHint) return;
    const timer = setTimeout(() => update({ reelHintSeen: true }), 5000);
    return () => clearTimeout(timer);
  }, [showHint, update]);
  useEffect(() => {
    if (active > 0 && !state.reelHintSeen) update({ reelHintSeen: true });
  }, [active, state.reelHintSeen, update]);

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

  const onViewable = useCallback(({ viewableItems }: { viewableItems: ListViewToken[] }) => {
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

      {showHint ? <SwipeHint label={t.swipeHint} reduced={reduced} bottom={height * 0.1} /> : null}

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
        {current?.url || current?.video ? (
          <Pressable onPress={() => setMuted((m) => !m)} accessibilityRole="button" accessibilityLabel={muted ? t.soundOn : t.soundOff} hitSlop={6} style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}>
            <Ionicons name={muted ? 'volume-mute' : 'volume-high'} size={24} color="#FFFFFF" style={LIFT} />
          </Pressable>
        ) : null}
      </View>

      {/* Daily goal: a quiet chip, never a warning. */}
      {agenda && state.hydrated ? (
        <View pointerEvents="none" accessible accessibilityLabel={`Today ${todayMin} of ${state.dailyMin} minutes`} style={{ position: 'absolute', top: insets.top + 60, left: 16, minHeight: 36, paddingHorizontal: 12, borderRadius: radius.pill, flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: 'rgba(0,0,0,0.55)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.28)' }}>
          <Txt variant="caption" color="#FFFFFF" style={{ fontFamily: font.bold }}>Today {todayMin} of {state.dailyMin} min</Txt>
          <View style={{ width: 44, height: 4, borderRadius: 2, backgroundColor: 'rgba(255,255,255,0.3)', overflow: 'hidden' }}>
            <View style={{ width: `${Math.min(100, (todayMin / Math.max(1, state.dailyMin)) * 100)}%`, height: 4, backgroundColor: '#FFFFFF' }} />
          </View>
        </View>
      ) : null}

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
function ReelVideo({ url, video, playing, muted, progress, seekRef }: { url?: string; video?: number; playing: boolean; muted: boolean; progress: Animated.Value; seekRef: React.RefObject<((f: number) => void) | null> }) {
  // A server url wins; otherwise play the video bundled with the app (offline demo reels).
  const player = useVideoPlayer(url ? { uri: url } : (video ?? null), (p) => {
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
  // Lets the reel's scrub strip and "Watch again" move the playhead (f = 0..1).
  useEffect(() => {
    seekRef.current = (f) => {
      if (!(player.duration > 0)) return;
      player.currentTime = f * player.duration;
      progress.setValue(f);
    };
    return () => {
      seekRef.current = null;
    };
  }, [player, progress, seekRef]);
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
      style={({ pressed }) => ({ alignItems: 'center', minWidth: 56, minHeight: 56, justifyContent: 'center', transform: [{ scale: pressed ? 0.9 : 1 }] })}
    >
      {children ?? <Ionicons name={icon} size={28} color="#FFFFFF" style={LIFT} />}
      {label ? <Txt color="#FFFFFF" numberOfLines={1} style={[LIFT, { fontFamily: font.semibold, fontSize: 12, lineHeight: 16, marginTop: 2 }]}>{label}</Txt> : null}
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
  const hasVideo = !!(reel.url || reel.video);
  const [paused, setPaused] = useState(false);
  const [expanded, setExpanded] = useState(false);
  const progress = useState(() => new Animated.Value(0))[0];
  const pausedAt = useRef(0);
  const liked = !!state.liked[reel.id];
  const saved = !!state.saved[`r:${reel.id}`];
  const seekRef = useRef<((f: number) => void) | null>(null);
  // Where the finger is on the scrub strip (0..1), or null when nobody is dragging.
  const [scrub, setScrub] = useState<number | null>(null);
  // The end card: a quick-check prompt over the last frame, once per watch.
  const [ended, setEnded] = useState(false);
  const live = playing && !paused && scrub === null && !ended;
  useWatchTracker(reel.id, current, live, toSeconds(reel.duration) * 1000, flag('reel_watch_tracking'));

  // A pop on the rail heart when it turns red.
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
  const [wasCurrent, setWasCurrent] = useState(current);
  if (current !== wasCurrent) {
    setWasCurrent(current);
    if (!current) setEnded(false);
  }

  // Follow the playhead: remember it (for the screen-reader seek actions) and raise the end
  // card when the reel reaches its end. Leaving the reel re-arms the card for the next watch.
  const at = useRef(0);
  const endShown = useRef(false);
  useEffect(() => {
    if (!current) {
      endShown.current = false;
      return;
    }
    const id = progress.addListener(({ value }) => {
      at.current = value;
      if (value >= 0.98 && reel.quiz && !endShown.current) {
        endShown.current = true;
        setEnded(true);
      }
    });
    return () => progress.removeListener(id);
  }, [current, progress, reel.quiz]);

  const replay = () => {
    setEnded(false);
    pausedAt.current = 0;
    if (seekRef.current) seekRef.current(0);
    else progress.setValue(0);
  };

  // Drag along the bottom edge to move through the reel; the video holds still while you drag.
  const strip = useRef({ x: 0, w: 1 });
  const total = toSeconds(reel.duration);
  const scrubTo = useCallback((pageX: number) => {
    const f = clamp01((pageX - strip.current.x) / strip.current.w);
    setScrub(f);
    seekRef.current?.(f);
  }, []);
  const scrubber = {
    onStartShouldSetResponder: () => true,
    onMoveShouldSetResponder: () => true,
    // Keep the drag even when the finger drifts up: the feed must not scroll mid-seek.
    onResponderTerminationRequest: () => false,
    onResponderGrant: (e: GestureResponderEvent) => {
      strip.current.x = e.nativeEvent.pageX - e.nativeEvent.locationX;
      scrubTo(e.nativeEvent.pageX);
    },
    onResponderMove: (e: GestureResponderEvent) => scrubTo(e.nativeEvent.pageX),
    onResponderRelease: () => setScrub(null),
    onResponderTerminate: () => setScrub(null),
  };

  // Likes come from the heart on the rail only (no double-tap gesture). Repeated taps are
  // settled into one request with the final value (see lib/settle).
  const like = useCallback(() => {
    const on = actionsApi.toggleLike(reel.id);
    if (!on) return;
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    if (reduced) return;
    pop.setValue(0.6);
    Animated.spring(pop, { toValue: 1, friction: 4, tension: 180, useNativeDriver: true }).start();
  }, [actionsApi, reel.id, reduced, pop]);

  // One tap pauses or plays (or closes an open caption); a double tap likes, with a heart where
  // you tapped, as on Reels and Shorts. A lone tap waits DOUBLE_TAP_MS to see if a second follows.
  // A double tap only ever likes; the rail heart is the way to unlike.
  const lastTap = useRef(0);
  const tapTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [bursts, setBursts] = useState<{ id: number; x: number; y: number; tilt: number }[]>([]);
  useEffect(() => () => {
    if (tapTimer.current) clearTimeout(tapTimer.current);
  }, []);
  const surface = useRef<HostInstance>(null);
  const onSurface = (e: GestureResponderEvent) => {
    const now = Date.now();
    if (now - lastTap.current < DOUBLE_TAP_MS) {
      lastTap.current = 0;
      if (tapTimer.current) clearTimeout(tapTimer.current);
      tapTimer.current = null;
      if (!liked) like();
      else Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
      // The heart goes where the finger landed: page position minus the reel's own position.
      const { pageX, pageY } = e.nativeEvent;
      const tilt = Math.random() * 30 - 15;
      const add = (x: number, y: number) => setBursts((b) => [...b.slice(-3), { id: now, x, y, tilt }]);
      if (surface.current && Number.isFinite(pageX) && Number.isFinite(pageY)) surface.current.measureInWindow((sx, sy) => add(pageX - sx, pageY - sy));
      else add(strip.current.w / 2, height / 2);
      return;
    }
    lastTap.current = now;
    tapTimer.current = setTimeout(() => {
      tapTimer.current = null;
      if (expanded) setExpanded(false);
      else setPaused((p) => !p);
    }, DOUBLE_TAP_MS);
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
      <Pressable ref={surface} onPress={onSurface} style={{ flex: 1 }} accessibilityRole="button" accessibilityLabel={paused ? t.playReel : t.pauseReel}>
        <Image source={coverOf(reel.course)} style={{ position: 'absolute', width: '100%', height: '100%' }} contentFit="cover" />
        {near && hasVideo ? <ReelVideo url={reel.url} video={reel.video} playing={live} muted={muted} progress={progress} seekRef={seekRef} /> : null}
        {paused ? (
          <View pointerEvents="none" style={{ position: 'absolute', top: height / 2 - 40, alignSelf: 'center', width: 80, height: 80, borderRadius: 40, backgroundColor: 'rgba(0,0,0,0.38)', alignItems: 'center', justifyContent: 'center' }}>
            <Ionicons name="play" size={40} color="#FFFFFF" style={{ marginLeft: 5 }} />
          </View>
        ) : null}
        {bursts.map((b) => (
          <HeartBurst key={b.id} x={b.x} y={b.y} tilt={b.tilt} reduced={reduced} onDone={() => setBursts((all) => all.filter((o) => o.id !== b.id))} />
        ))}
      </Pressable>

      {/* End card: the reel's question over its last frame. The caption and rail stay usable above it. */}
      {ended && reel.quiz ? (
        <View style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(0,0,0,0.55)', alignItems: 'center', justifyContent: 'center', paddingHorizontal: 28, paddingBottom: height * 0.12 }}>
          <View accessibilityLiveRegion="polite" style={{ width: '100%', maxWidth: 340, borderRadius: radius.lg, backgroundColor: 'rgba(14,16,26,0.94)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.14)', padding: 20, gap: 16 }}>
            <Txt color="#FFFFFF" accessibilityRole="header" style={{ fontFamily: font.bold, fontSize: 19, lineHeight: 26 }}>{reel.quiz.q}</Txt>
            <View style={{ gap: 6 }}>
              <Button
                label={t.answer}
                icon="check-circle"
                onPress={() => {
                  setEnded(false);
                  onQuiz();
                }}
              />
              <Pressable onPress={replay} accessibilityRole="button" style={({ pressed }) => ({ minHeight: 48, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6, borderRadius: radius.md, backgroundColor: pressed ? 'rgba(255,255,255,0.12)' : 'transparent' })}>
                <Ionicons name="refresh" size={18} color="#FFFFFF" />
                <Txt color="#FFFFFF" style={{ fontFamily: font.semibold, fontSize: 15, lineHeight: 21 }}>{t.watchAgain}</Txt>
              </Pressable>
            </View>
          </View>
        </View>
      ) : null}

      {/* Scrims so white text reads over any frame: light under the top bar, deeper under the caption. */}
      <LinearGradient pointerEvents="none" colors={['rgba(0,0,0,0.45)', 'rgba(0,0,0,0)']} style={{ position: 'absolute', top: 0, left: 0, right: 0, height: 150 }} />
      <LinearGradient pointerEvents="none" colors={['rgba(0,0,0,0)', expanded ? 'rgba(0,0,0,0.85)' : 'rgba(0,0,0,0.6)']} style={{ position: 'absolute', bottom: 0, left: 0, right: 0, height: expanded ? height * 0.7 : 240 }} />

      {/* Right rail, kept short so the video above it stays clear (as on Reels and Shorts). */}
      <View pointerEvents={scrub !== null ? 'none' : 'box-none'} style={{ position: 'absolute', right: 4, bottom: SCRUB_HEIGHT - 4, alignItems: 'center', gap: 2, opacity: scrub !== null ? 0 : 1 }}>
        <RailButton icon="heart-outline" label={count(reel.likes) ?? t.like} a11y={liked ? t.unlike : t.like} selected={liked} onPress={() => like()}>
          <Animated.View style={{ transform: [{ scale: pop }] }}>
            <Ionicons name={liked ? 'heart' : 'heart-outline'} size={30} color={liked ? brand.red : '#FFFFFF'} style={LIFT} />
          </Animated.View>
        </RailButton>
        {flag('reel_comments') ? <RailButton icon="chatbubble-outline" label={count(reel.comments) ?? t.comment} a11y={t.comments} onPress={onComments} /> : null}
        <RailButton icon="paper-plane-outline" label={count(reel.shares) ?? t.share} a11y={t.share} onPress={share} guard />
        <RailButton icon={saved ? 'bookmark' : 'bookmark-outline'} label={saved ? t.saved : t.save} a11y={saved ? t.removeFromList : t.save} selected={saved} onPress={() => actionsApi.toggleSave(`r:${reel.id}`)} />
      </View>

      {/* Caption: whose it is, what it is, and the quick check. Compact like Reels and Shorts:
          the course row, a title of up to two lines, one line of description that opens on tap. */}
      <View pointerEvents={scrub !== null ? 'none' : 'box-none'} style={{ position: 'absolute', left: 12, right: 72, bottom: SCRUB_HEIGHT, gap: 4, opacity: scrub !== null ? 0 : 1 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <Pressable onPress={openCourse} accessibilityRole="button" accessibilityLabel={`${t.openCourse}: ${course.title}`} style={{ flexDirection: 'row', alignItems: 'center', gap: 8, flexShrink: 1, minHeight: 44 }}>
            <View style={{ width: 28, height: 28, borderRadius: 14, backgroundColor: ticket.fill, borderWidth: 1.5, borderColor: '#FFFFFF', alignItems: 'center', justifyContent: 'center' }}>
              <Txt color={ticket.on} style={{ fontFamily: font.bold, fontSize: 10, lineHeight: 14 }}>{code}</Txt>
            </View>
            <Txt color="#FFFFFF" numberOfLines={1} style={[LIFT, { flexShrink: 1, fontFamily: font.bold, fontSize: 14, lineHeight: 20 }]}>{course.title}</Txt>
          </Pressable>
          <Pressable onPress={openCourse} accessibilityRole="button" accessibilityLabel={`${t.openCourse}: ${course.title}`} hitSlop={10} style={({ pressed }) => ({ height: 28, paddingHorizontal: 12, borderRadius: 8, borderWidth: 1, borderColor: 'rgba(255,255,255,0.8)', justifyContent: 'center', backgroundColor: pressed ? 'rgba(255,255,255,0.18)' : 'transparent' })}>
            <Txt color="#FFFFFF" numberOfLines={1} style={{ fontFamily: font.semibold, fontSize: 13, lineHeight: 18 }}>{t.open}</Txt>
          </Pressable>
        </View>

        <Txt color="#FFFFFF" numberOfLines={expanded ? undefined : 2} style={[LIFT, { fontFamily: font.bold, fontSize: 15, lineHeight: 21 }]}>{reel.title}</Txt>
        {reel.description ? (
          <Pressable
            onPress={() => setExpanded((x) => !x)}
            accessibilityRole="button"
            accessibilityLabel={expanded ? t.showLess : t.showMore}
            hitSlop={{ top: 8, bottom: 8 }}
            // Closed: one line that ends in "… more", as Reels and Shorts do. Open: the full text, then "less".
            style={expanded ? undefined : { flexDirection: 'row', alignItems: 'flex-end', gap: 4 }}
          >
            <Txt color={SOFT_WHITE} numberOfLines={expanded ? undefined : 1} style={[LIFT, { flexShrink: 1, fontSize: 14, lineHeight: 20 }]}>{reel.description}</Txt>
            <Txt color="#FFFFFF" style={[LIFT, { fontFamily: font.bold, fontSize: 14, lineHeight: 20 }]}>{expanded ? t.less : t.more}</Txt>
          </Pressable>
        ) : null}

        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, flexWrap: 'wrap', marginTop: 4 }}>
          {reel.quiz ? (
            <Pressable onPress={onQuiz} accessibilityRole="button" accessibilityLabel={t.quickCheck} hitSlop={{ top: 8, bottom: 8 }} style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 6, height: 32, paddingHorizontal: 12, borderRadius: radius.pill, backgroundColor: pressed ? 'rgba(0,0,0,0.72)' : 'rgba(0,0,0,0.5)', borderWidth: 1, borderColor: 'rgba(255,255,255,0.3)' })}>
              <Ionicons name="checkmark-circle-outline" size={18} color="#FFFFFF" />
              <Txt color="#FFFFFF" numberOfLines={1} style={{ fontFamily: font.semibold, fontSize: 13, lineHeight: 18 }}>{t.answerQuick}</Txt>
            </Pressable>
          ) : null}
          <Txt color={DIM_WHITE} style={[LIFT, { fontSize: 13, lineHeight: 19, fontFamily: font.semibold }]}>{reel.topic} · {reel.duration}</Txt>
        </View>
      </View>

      {/* Playback line along the bottom edge. With a video it is also a scrub strip: drag to move. */}
      {scrub !== null ? (
        // While dragging, the caption and rail step aside and the time shows large, as on Shorts.
        <View pointerEvents="none" style={{ position: 'absolute', left: 0, right: 0, bottom: height * 0.2, alignItems: 'center' }}>
          <View style={{ paddingHorizontal: 18, paddingVertical: 8, borderRadius: radius.pill, backgroundColor: 'rgba(0,0,0,0.6)' }}>
            <Txt color="#FFFFFF" style={[LIFT, { fontFamily: font.bold, fontSize: 28, lineHeight: 36, fontVariant: ['tabular-nums'] }]}>
              {clock(scrub * total)} <Txt color={DIM_WHITE} style={{ fontFamily: font.semibold, fontSize: 28, lineHeight: 36 }}>/ {reel.duration}</Txt>
            </Txt>
          </View>
        </View>
      ) : null}
      <View
        {...(hasVideo ? scrubber : {})}
        pointerEvents={hasVideo ? 'auto' : 'none'}
        onLayout={(e) => (strip.current.w = Math.max(1, e.nativeEvent.layout.width))}
        accessible={hasVideo}
        accessibilityRole={hasVideo ? 'adjustable' : undefined}
        accessibilityLabel={t.seekReel}
        accessibilityActions={hasVideo ? [{ name: 'increment' }, { name: 'decrement' }] : undefined}
        onAccessibilityAction={(e) => seekRef.current?.(clamp01(at.current + (e.nativeEvent.actionName === 'increment' ? 0.1 : -0.1)))}
        style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: SCRUB_HEIGHT, justifyContent: 'flex-end' }}
      >
        <View style={{ height: scrub !== null ? 4 : 2, backgroundColor: 'rgba(255,255,255,0.22)' }}>
          <Animated.View style={{ height: '100%', backgroundColor: '#FFFFFF', width: progress.interpolate({ inputRange: [0, 1], outputRange: ['0%', '100%'] }) }} />
        </View>
        {scrub !== null ? (
          <View pointerEvents="none" style={{ position: 'absolute', bottom: -4, left: `${scrub * 100}%`, marginLeft: -6, width: 12, height: 12, borderRadius: 6, backgroundColor: '#FFFFFF' }} />
        ) : null}
      </View>
    </View>
  );
}

function QuizSheet({ reel, onClose }: { reel: Reel | null; onClose: () => void }) {
  const { colors: c, toast } = useApp();
  const t = useT();
  const { answerQuiz } = useActions();
  const { courses, notes, exercises, flag } = useContent();
  const [pick, setPick] = useState<number | null>(null);
  // One answer per reel: a fast double tap can't send two.
  const sent = useRef(false);
  // A reel from a course you are on offers that course's next stop once you've answered.
  const course = reel ? courses.find((x) => x.id === reel.course) : undefined;
  const up = course && course.done > 0 ? nextLesson(course) : null;
  const onRoute = flag('learning_agenda', true) && course && up ? { course, lesson: up.lesson } : null;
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
                if (sent.current) return;
                sent.current = true;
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
      {answered ? <NextSteps source={`reel:${reel.id}`} surface="reel" onOpen={onClose} /> : null}
      {answered && onRoute ? (
        <View style={{ borderRadius: radius.lg, padding: 14, borderWidth: 1, borderColor: c.line, gap: 8 }}>
          <Txt variant="title">Up next on your route</Txt>
          <Txt variant="small" muted numberOfLines={2}>{lessonVerb[onRoute.lesson.type]}: {onRoute.lesson.title}{onRoute.lesson.meta ? ` · ${onRoute.lesson.meta}` : ''}</Txt>
          <Button
            label={onRoute.lesson.meta ? `Go to the lesson · ${onRoute.lesson.meta}` : 'Go to the lesson'}
            variant="outline"
            icon="play"
            onPress={() => {
              onClose();
              router.push(lessonHref(onRoute.course, onRoute.lesson, { notes, exercises }) ?? `/course/${onRoute.course.id}`);
            }}
          />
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

/** The heart that pops where a double tap landed, then floats up and fades. */
function HeartBurst({ x, y, tilt, reduced, onDone }: { x: number; y: number; tilt: number; reduced: boolean; onDone: () => void }) {
  const a = useState(() => new Animated.Value(0))[0];
  const done = useRef(onDone);
  useEffect(() => {
    done.current = onDone;
  }, [onDone]);
  useEffect(() => {
    Animated.timing(a, { toValue: 1, duration: reduced ? 450 : 850, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start(() => done.current());
  }, [a, reduced]);
  const opacity = a.interpolate({ inputRange: [0, 0.08, 0.7, 1], outputRange: [0, 1, 1, 0] });
  const motion = reduced
    ? []
    : [
        { translateY: a.interpolate({ inputRange: [0, 0.6, 1], outputRange: [0, 0, -70] }) },
        { scale: a.interpolate({ inputRange: [0, 0.15, 0.3, 1], outputRange: [0.3, 1.2, 1, 1.05] }) },
        { rotate: `${tilt}deg` },
      ];
  return (
    <Animated.View pointerEvents="none" style={{ position: 'absolute', left: x - 55, top: y - 55, width: 110, height: 110, alignItems: 'center', justifyContent: 'center', opacity, transform: motion }}>
      <Ionicons name="heart" size={100} color={brand.red} style={{ textShadowColor: 'rgba(0,0,0,0.35)', textShadowOffset: { width: 0, height: 4 }, textShadowRadius: 12 }} />
    </Animated.View>
  );
}

/** First-visit hint: a chevron and a line of text, nudging upward. */
function SwipeHint({ label, reduced, bottom }: { label: string; reduced: boolean; bottom: number }) {
  const a = useState(() => new Animated.Value(0))[0];
  useEffect(() => {
    if (reduced) return;
    const loop = Animated.loop(
      Animated.sequence([
        Animated.timing(a, { toValue: 1, duration: 520, easing: Easing.out(Easing.cubic), useNativeDriver: true }),
        Animated.timing(a, { toValue: 0, duration: 520, easing: Easing.in(Easing.cubic), useNativeDriver: true }),
        Animated.delay(260),
      ]),
    );
    loop.start();
    return () => loop.stop();
  }, [a, reduced]);
  return (
    // A brief dim over the whole reel so the hint never sits on the video's own text; touches pass through.
    <View pointerEvents="none" accessibilityLiveRegion="polite" style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(0,0,0,0.5)', alignItems: 'center', justifyContent: 'center', paddingBottom: bottom }}>
      <Animated.View style={{ alignItems: 'center', gap: 10, transform: [{ translateY: a.interpolate({ inputRange: [0, 1], outputRange: [0, -18] }) }] }}>
        <Ionicons name="chevron-up" size={44} color="#FFFFFF" style={LIFT} />
        <Txt color="#FFFFFF" style={[LIFT, { fontFamily: font.bold, fontSize: 20, lineHeight: 28, textAlign: 'center' }]}>{label}</Txt>
      </Animated.View>
    </View>
  );
}
