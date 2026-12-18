import { Feather } from '@expo/vector-icons';
import { Redirect } from 'expo-router';
import { router } from '@/lib/router';
import React, { useState } from 'react';
import { View } from 'react-native';
import { Button, ChipRow, FadeIn, IconButton, LedBoard, onBarBg, TopBar, Txt } from '@/components/ui';
import { EmptyNote, ListRow, TabList } from '@/components/lists';
import { formatScore, PERCENT_SCORING, type ExerciseSet } from '@/data/content';
import { useContent } from '@/store/ContentStore';
import { useApp } from '@/store/AppStore';
import { brand, font, radius, routeCode, ticketFor } from '@/theme/tokens';

/**
 * Games: custom bundle activities that staff marked "Show in Games" in the CMS. Each one is still a normal
 * activity: it can sit in its course's sections. XP is given once; playing it here doesn't mark the lesson done.
 * On by default; staff can hide it with the `games` flag. Each row shows the student's best score, and a
 * leaderboard button when the game has one (`game_leaderboards` flag).
 *
 * The first game not yet played sits on top as "Play next" (the same board as Home and Courses), so there is always
 * one obvious thing to do. Rows wear their course's ticket colour; a played game shows its best score in LED digits.
 */
type Row_ = { kind: 'head'; id: string; title: string } | { kind: 'game'; id: string; game: ExerciseSet };

export default function Games() {
  const { colors: c, state } = useApp();
  const { exercises, courses, flag } = useContent();
  const boards = flag('game_leaderboards', true);
  const practice = exercises.find((e) => e.type !== 'custom' && e.status !== 'Done');
  const [filter, setFilter] = useState('All');

  if (!flag('games', true)) return <Redirect href="/home" />;

  const games = exercises.filter((e) => e.type === 'custom' && e.custom?.game);
  const courseOf = (id?: string | null) => (id ? courses.find((x) => x.id === id) : undefined);
  // Filter by the course a game belongs to, so a class can find the games for what it is studying.
  const names = Array.from(new Set(games.map((g) => courseOf(g.course)?.title ?? 'Other')));
  const options = ['All', ...names];
  const list = games
    .filter((g) => filter === 'All' || (courseOf(g.course)?.title ?? 'Other') === filter)
    // New games first, then the ones already played.
    .sort((a, b) => Number(a.status === 'Done') - Number(b.status === 'Done'));

  // "Play next" is the first new game; it is not repeated in the list under it.
  const next = list.find((g) => g.status !== 'Done');
  const rest = list.filter((g) => g !== next);
  const fresh = rest.filter((g) => g.status !== 'Done');
  const played = rest.filter((g) => g.status === 'Done');
  const rows: Row_[] = [
    ...(fresh.length ? [{ kind: 'head' as const, id: 'h-new', title: 'More to play' }, ...fresh.map((game) => ({ kind: 'game' as const, id: game.id, game }))] : []),
    ...(played.length ? [{ kind: 'head' as const, id: 'h-played', title: `Played · ${played.length}` }, ...played.map((game) => ({ kind: 'game' as const, id: game.id, game }))] : []),
  ];

  const hero = next ? (
    <FadeIn>
      <View style={{ marginTop: 16, borderRadius: radius.lg, overflow: 'hidden' }}>
        <LedBoard
          code={routeCode(courseOf(next.course)?.tag ?? 'Game')}
          title={next.title}
          meta={[courseOf(next.course)?.title, next.meta, `${next.xp} XP`].filter(Boolean).join(' · ')}
          label="Play next"
          style={{ borderTopWidth: 0, borderBottomWidth: 0 }}
        />
        <View style={{ backgroundColor: brand.board, paddingHorizontal: 16, paddingBottom: 16 }}>
          <Button label="Play" icon="play" onPress={() => router.push(`/exercise/${next.id}`)} />
        </View>
      </View>
    </FadeIn>
  ) : null;

  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <TopBar title="Games" rank>
        <IconButton icon="search" label="Search" color="#FFFFFF" bg={onBarBg} onPress={() => router.push('/search')} />
      </TopBar>
      <TabList
        data={rows}
        keyOf={(r) => r.id}
        header={
          <>
            {hero}
            {options.length > 2 ? <View style={{ marginTop: 16, marginBottom: 4 }}><ChipRow options={options} value={filter} onChange={setFilter} /></View> : <View style={{ height: 8 }} />}
          </>
        }
        empty={
          next ? null : games.length ? (
            <EmptyNote text="No games for this course yet" icon="target" />
          ) : (
            <View style={{ alignItems: 'center', gap: 12, paddingVertical: 48, paddingHorizontal: 12 }}>
              <View style={{ width: 64, height: 64, borderRadius: 32, borderWidth: 1.5, borderColor: c.line, alignItems: 'center', justifyContent: 'center' }}>
                <Feather name="target" size={28} color={c.muted} />
              </View>
              <Txt variant="h3" style={{ textAlign: 'center' }}>No games yet</Txt>
              <Txt muted style={{ textAlign: 'center' }}>Games your teachers add show up here. Until then, a short practice set is a good use of five minutes.</Txt>
              <Button label="Practise instead" icon="zap" variant="outline" onPress={() => (practice ? router.push(`/exercise/${practice.id}`) : router.navigate('/courses'))} style={{ alignSelf: 'stretch', marginTop: 4 }} />
            </View>
          )
        }
        renderItem={({ item, index }) => {
          if (item.kind === 'head') return <Txt variant="h3" style={{ marginTop: 18, marginBottom: 2 }} accessibilityRole="header">{item.title}</Txt>;
          const g = item.game;
          const course = courseOf(g.course);
          const t = ticketFor(course?.tag ?? 'Game');
          const done = g.status === 'Done';
          const best = state.gameBest[g.id];
          const scoring = g.custom?.scoring ?? PERCENT_SCORING;
          const bestText = best !== undefined ? formatScore(best, scoring) : null;
          // The LED chip shows the number; the unit sits small under it so the title keeps its width.
          const bestNum = best !== undefined ? best.toLocaleString('en-IN') : '';
          const bestUnit = scoring.type === 'percent' ? '%' : scoring.label;
          const sub = [course?.title, done ? null : g.meta, done ? null : `${g.xp} XP`].filter(Boolean).join(' · ');
          const board = boards && !!g.custom?.leaderboard;
          return (
            <FadeIn delay={Math.min(index, 8) * 40}>
              <ListRow
                onPress={() => router.push(`/exercise/${g.id}`)}
                label={`${g.title}${course ? `, from ${course.title}` : ''}${bestText ? `, best ${bestText}` : done ? ', played' : ', new'}`}
                right={board ? <IconButton icon="bar-chart-2" label={`Leaderboard for ${g.title}`} onPress={() => router.push(`/leaderboard/${g.id}`)} /> : undefined}
              >
                <View style={{ minWidth: 48, height: 48, paddingHorizontal: 6, borderRadius: radius.md, backgroundColor: t.fill, alignItems: 'center', justifyContent: 'center' }}>
                  <Txt variant="caption" color={t.on} style={{ fontFamily: font.bold, fontSize: 14 }}>{routeCode(course?.tag ?? 'Game')}</Txt>
                </View>
                <View style={{ flex: 1, gap: 2 }}>
                  <Txt variant="title" numberOfLines={2}>{g.title}</Txt>
                  <Txt variant="caption" muted numberOfLines={1}>{sub || (done ? 'Played' : 'New')}</Txt>
                </View>
                {bestText ? (
                  // The best score as LED digits on a small board, the one place amber appears in this list.
                  <View accessible={false} style={{ minWidth: 56, paddingHorizontal: 8, paddingVertical: 3, borderRadius: 6, backgroundColor: brand.board, alignItems: 'center' }}>
                    <Txt variant="caption" color={brand.led} style={{ fontFamily: font.led, fontSize: 16, lineHeight: 22 }} numberOfLines={1}>{bestNum}</Txt>
                    <Txt variant="caption" color="#A8B0B7" style={{ fontSize: 11, lineHeight: 14 }} numberOfLines={1}>{bestUnit}</Txt>
                  </View>
                ) : done ? (
                  <Txt variant="caption" color={c.primaryText} style={{ fontFamily: font.bold }}>Play again</Txt>
                ) : (
                  <Feather name="chevron-right" size={18} color={c.muted} />
                )}
              </ListRow>
            </FadeIn>
          );
        }}
      />
    </View>
  );
}
