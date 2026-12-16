import { Feather } from '@expo/vector-icons';
import { useLocalSearchParams } from 'expo-router';
import React, { useCallback, useEffect, useState } from 'react';
import { RefreshControl, View } from 'react-native';
import { hasApi, isAuthed } from '@/api/client';
import { api, type GameBoard } from '@/api/endpoints';
import { BackHeader, Button, Card, Screen, Txt } from '@/components/ui';
import { formatScore, PERCENT_SCORING } from '@/data/content';
import { router } from '@/lib/router';
import { useApp } from '@/store/AppStore';
import { useContent } from '@/store/ContentStore';
import { brand, font } from '@/theme/tokens';

type Load = { state: 'loading' } | { state: 'ready'; board: GameBoard } | { state: 'error' } | { state: 'signed-out' } | { state: 'none' };
type Remote = { board: GameBoard } | 'error' | null;

/** With no server (sample mode): a small made-up board, so the screen can be tried without an account. */
function sampleBoard(id: string, title: string, mine?: number): GameBoard {
  const scoring = { type: 'points' as const, max: 5000, label: 'points', better: 'higher' as const, leaderboard: true };
  const others = [{ name: 'Meena R.', score: 4200 }, { name: 'Arjun', score: 3100 }, { name: 'Kavya S.', score: 1800 }];
  const rows = [...others.map((o) => ({ ...o, me: false })), ...(mine !== undefined ? [{ name: 'You', score: mine, me: true }] : [])].sort((a, b) => b.score - a.score);
  const top = rows.map((r, i) => ({ ...r, rank: i + 1 }));
  const me = top.find((r) => r.me);
  return { game: { id, title }, scoring, top, me: me ? { score: me.score, plays: 1, hidden: false, rank: me.rank, players: top.length } : null, players: top.length };
}

/**
 * A game's leaderboard: best scores, first name and initial only. The student's own row is highlighted, and they
 * see their rank even when they've hidden themselves (Privacy › Show me on leaderboards).
 */
export default function Leaderboard() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { colors: c, state } = useApp();
  const { exerciseById, flag } = useContent();
  const set = exerciseById(id);
  // With no server there is nothing to rank, so any game shows the sample board (for trying the screen).
  const on = !hasApi || (!!set.custom?.leaderboard && flag('game_leaderboards', true));
  const live = on && hasApi && isAuthed();
  // Only the server's answer is state; the other cases follow from flags and sign-in.
  const [remote, setRemote] = useState<Remote>(null);
  const [refreshing, setRefreshing] = useState(false);

  const fetchBoard = useCallback(
    () => api.leaderboard(set.id).then((board) => setRemote({ board })).catch(() => setRemote('error')),
    [set.id],
  );

  useEffect(() => {
    if (live) fetchBoard();
  }, [live, fetchBoard]);

  const refresh = async () => {
    setRefreshing(true);
    await fetchBoard();
    setRefreshing(false);
  };

  const load: Load = !on
    ? { state: 'none' }
    : !hasApi
      ? { state: 'ready', board: sampleBoard(set.id, set.title, state.gameBest[set.id]) }
      : !isAuthed()
        ? { state: 'signed-out' }
        : remote === null
          ? { state: 'loading' }
          : remote === 'error'
            ? { state: 'error' }
            : { state: 'ready', board: remote.board };

  const board = load.state === 'ready' ? load.board : null;
  const sc = board?.scoring ?? set.custom?.scoring ?? PERCENT_SCORING;
  const rule = sc.type === 'points' ? `${sc.better === 'lower' ? 'Fewest' : 'Most'} ${sc.label} wins` : 'Highest score wins';

  return (
    <Screen refreshControl={hasApi && on ? <RefreshControl refreshing={refreshing} onRefresh={refresh} tintColor={brand.primary} colors={[brand.primary]} /> : undefined}>
      <BackHeader title="Leaderboard" />
      <Txt variant="h2" style={{ marginTop: 8 }} accessibilityRole="header">{set.title}</Txt>
      <Txt variant="caption" muted style={{ marginTop: 2 }}>{rule} · best score per player{board ? ` · ${board.players} ${board.players === 1 ? 'player' : 'players'}` : ''}</Txt>

      {load.state === 'loading' ? (
        <View style={{ marginTop: 18, gap: 10 }} accessibilityLabel="Loading the leaderboard">
          {[0, 1, 2, 3].map((i) => <View key={i} style={{ height: 56, borderRadius: 14, backgroundColor: c.surface2, opacity: 1 - i * 0.18 }} />)}
        </View>
      ) : load.state === 'none' ? (
        <Note icon="bar-chart-2" text="This game has no leaderboard." />
      ) : load.state === 'signed-out' ? (
        <Note icon="log-in" text="Sign in to see the leaderboard and keep your best score." />
      ) : load.state === 'error' ? (
        <View style={{ marginTop: 18, gap: 12 }}>
          <Note icon="wifi-off" text="Couldn't load the leaderboard. Check your connection and try again." />
          <Button label="Try again" variant="outline" icon="rotate-ccw" onPress={refresh} />
        </View>
      ) : board ? (
        <>
          {board.me ? (
            <Card style={{ marginTop: 18, padding: 14, flexDirection: 'row', alignItems: 'center', gap: 12, borderWidth: 1.5, borderColor: brand.primary }}>
              <Txt variant="h3" style={{ fontFamily: font.display, minWidth: 40 }}>#{board.me.rank}</Txt>
              <View style={{ flex: 1 }}>
                <Txt variant="title">Your best: {formatScore(board.me.score, sc)}</Txt>
                <Txt variant="caption" muted>
                  {board.me.hidden ? 'Only you can see this: you are hidden from the leaderboard.' : `${board.me.plays} ${board.me.plays === 1 ? 'play' : 'plays'}`}
                </Txt>
              </View>
            </Card>
          ) : (
            <Card style={{ marginTop: 18, padding: 14, gap: 10 }}>
              <Txt variant="body">Finish a game to get on the leaderboard.</Txt>
              <Button label="Play now" icon="play" onPress={() => router.push(`/exercise/${set.id}`)} />
            </Card>
          )}

          {board.top.length ? (
            <Card style={{ marginTop: 14, overflow: 'hidden' }}>
              {board.top.map((r, i) => (
                <View
                  key={`${r.rank}-${i}`}
                  accessibilityLabel={`Rank ${r.rank}, ${r.me ? 'you' : r.name}, ${formatScore(r.score, sc)}`}
                  style={{ minHeight: 56, paddingHorizontal: 14, flexDirection: 'row', alignItems: 'center', gap: 12, borderTopWidth: i ? 1 : 0, borderTopColor: c.lineSoft, backgroundColor: r.me ? c.greenSoft : 'transparent' }}
                >
                  <View style={{ width: 32, alignItems: 'center' }}>
                    {r.rank <= 3 ? <Feather name="award" size={20} color={r.rank === 1 ? brand.orange : c.muted} /> : <Txt variant="title" muted>{r.rank}</Txt>}
                  </View>
                  <Txt variant="title" style={{ flex: 1 }} numberOfLines={1}>{r.me && r.name !== 'You' ? `${r.name} (you)` : r.name}</Txt>
                  <Txt variant="title" style={{ fontFamily: font.bold }}>{formatScore(r.score, sc)}</Txt>
                </View>
              ))}
            </Card>
          ) : (
            <Note icon="award" text="No scores yet. Be the first!" />
          )}

          <Txt variant="caption" muted style={{ marginTop: 14 }}>
            Only first names show. You can hide yourself in Settings › Privacy.
          </Txt>
        </>
      ) : null}
    </Screen>
  );
}

function Note({ icon, text }: { icon: React.ComponentProps<typeof Feather>['name']; text: string }) {
  const { colors: c } = useApp();
  return (
    <View style={{ marginTop: 24, alignItems: 'center', gap: 10, paddingHorizontal: 12 }}>
      <Feather name={icon} size={28} color={c.muted} />
      <Txt variant="body" muted style={{ textAlign: 'center' }}>{text}</Txt>
    </View>
  );
}
