import { Feather } from '@expo/vector-icons';
import { useLocalSearchParams } from 'expo-router';
import { router } from '@/lib/router';
import React, { useEffect, useRef, useState } from 'react';
import { View } from 'react-native';
import { Button, Card, Flame, RouteLine, Row, Screen, Txt, useReducedMotion, type RouteStopData } from '@/components/ui';
import { NextSteps, markCompleted } from '@/components/NextSteps';
import { currentLesson, formatScore, PERCENT_SCORING } from '@/data/content';
import { useActions } from '@/store/actions';
import { useContent } from '@/store/ContentStore';
import { useApp, useStreak } from '@/store/AppStore';
import { lessonVerb } from '@/store/lessonRoute';
import { brand, font } from '@/theme/tokens';

const EMPTY: NonNullable<ReturnType<typeof useApp>['state']['lastResult']> = { setId: '', score: 0, total: 1, seconds: 0 };

export default function Result() {
  const { state, colors: c } = useApp();
  const { exerciseById, courses, flag } = useContent();
  const learn = useActions();
  const streak = useStreak();
  const reduced = useReducedMotion();
  const { lesson } = useLocalSearchParams<{ lesson?: string }>();
  // Only a real, just-finished set is shown; there is no sample score.
  const real = state.lastResult;
  const r = real ?? EMPTY;
  const set = exerciseById(r.setId || 'cpp');
  const pct = r.score / r.total;
  // Topics of the questions missed just now (set per question in the CMS), so suggestions can start there.
  const missed = r.answers ? [...new Set(set.questions.filter((q, i) => q.topic && r.answers![i] !== undefined && r.answers![i] !== q.answer).map((q) => q.topic as string))] : [];
  // Interactive activities give their XP for finishing, the first time.
  const earned = r.web ? (set.status === 'Done' ? 0 : set.xp) : Math.round(set.xp * pct);
  // A custom bundle game: its own score (points or percent) and the student's best.
  const sc = set.custom ? set.custom.scoring ?? PERCENT_SCORING : null;
  const gameValue = r.points ?? r.score;
  const finished = (r.status ?? 'completed') === 'completed';
  const best = state.gameBest[set.id];
  const board = !!set.custom?.leaderboard && flag('game_leaderboards', true);
  const applied = useRef(false);
  // 0: the bus waits at the stop just finished; 1: the stop turns solid and the bus moves on.
  const [moved, setMoved] = useState(false);

  // The route ahead, chosen the same way Home chooses it.
  const withLessons = courses.filter((x) => x.lessons > 0);
  const focus = withLessons.filter((x) => x.done > 0 && x.done < x.lessons).sort((a, b) => b.done / b.lessons - a.done / a.lessons)[0] ?? withLessons[0];
  const next = focus ? currentLesson(focus) : null;

  useEffect(() => {
    if (!real) {
      router.replace('/home');
      return;
    }
    if (!applied.current) {
      applied.current = true;
      if (r.web) learn.finishWebActivity(set.id, r.score, r.total, r.seconds, earned, sc ? { value: gameValue, better: sc.better, points: r.points, status: r.status ?? 'completed' } : undefined);
      else learn.finishPractice(set.id, r.answers ?? [], r.seconds, earned);
      learn.lessonDone(lesson);
      markCompleted(`activity:${set.id}`);
    }
    const t = setTimeout(() => setMoved(true), reduced ? 0 : 450);
    return () => clearTimeout(t);
    // Run once per result screen.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  if (!real) return null;

  const g = r.game;
  const newBest = g ? g.new_best : finished && best === gameValue;
  const title = sc
    ? !finished ? 'Game over' : newBest ? 'New best score!' : 'Well played'
    : pct === 1 ? 'Perfect score' : pct >= 0.5 ? 'Stop passed' : 'Stop passed, worth a second look';
  const scoreText = sc ? formatScore(gameValue, sc) : `${r.score} of ${r.total} correct`;
  const time = `${Math.floor(r.seconds / 60)}:${String(r.seconds % 60).padStart(2, '0')}`;
  const stops: RouteStopData[] = [
    { key: 'passed', title: set.title, meta: `${sc ? 'Game' : 'Practice'} · ${scoreText}`, state: moved ? 'done' : 'now' },
  ];
  if (next?.number && next.lesson.title !== set.title) {
    const l = next.lesson;
    stops.push({ key: 'next', title: l.title, meta: `Stop ${next.number} · ${lessonVerb[l.type]}${l.meta ? ` · ${l.meta}` : ''}`, state: moved ? 'now' : 'up' });
  }

  return (
    <Screen contentStyle={{ paddingTop: 56 }}>
      <Txt variant="h1" accessibilityRole="header">{title}</Txt>
      <Txt variant="body" muted style={{ marginTop: 4 }}>
        {scoreText} · {time}{earned ? ` · +${earned} XP` : ''}
      </Txt>

      {sc && best !== undefined ? (
        <Card style={{ marginTop: 16, padding: 14, flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <View style={{ width: 40, height: 40, borderRadius: 8, backgroundColor: c.surface2, alignItems: 'center', justifyContent: 'center' }}>
            <Feather name="award" size={20} color={c.primaryText} />
          </View>
          <View style={{ flex: 1 }}>
            <Txt variant="title">Your best: {formatScore(g?.best ?? best, sc)}</Txt>
            {board && g ? <Txt variant="caption" muted>{g.rank === 1 ? 'Top of the leaderboard' : `#${g.rank} of ${g.players} players`}</Txt> : null}
          </View>
          {board ? <Button label="Leaderboard" variant="outline" icon="bar-chart-2" onPress={() => router.push(`/leaderboard/${set.id}`)} /> : null}
        </Card>
      ) : null}

      <View style={{ marginTop: 24 }}>
        <RouteLine stops={stops} />
      </View>

      <Card style={{ marginTop: 20, padding: 14, flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <View style={{ width: 40, height: 40, borderRadius: 8, backgroundColor: brand.board, alignItems: 'center', justifyContent: 'center' }}>
          <Flame size={20} />
        </View>
        <View style={{ flex: 1 }}>
          <Txt variant="title">Streak safe for today</Txt>
          <Txt variant="caption" muted>{streak} {streak === 1 ? 'day' : 'days'} and counting</Txt>
        </View>
        <Txt variant="h3" style={{ fontFamily: font.display }}>{streak}</Txt>
      </Card>

      {/* After a pass (or a finished activity): what's next. After a low score: another way to learn it. */}
      <NextSteps source={`activity:${set.id}`} surface={r.web || pct >= 0.5 ? 'quiz_pass' : 'quiz_fail'} topics={missed} replace style={{ marginTop: 24 }} />

      <Row gap={10} style={{ marginTop: 24 }}>
        <Button label="Retry" variant="outline" icon="rotate-ccw" style={{ flex: 1 }} onPress={() => router.replace(`/exercise/${set.id}`)} />
        <Button label="Back to route" icon="navigation" style={{ flex: 1.4 }} onPress={() => router.replace('/home')} />
      </Row>
    </Screen>
  );
}
