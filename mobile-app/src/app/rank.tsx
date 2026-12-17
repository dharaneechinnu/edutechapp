import { Feather } from '@expo/vector-icons';
import React from 'react';
import { View } from 'react-native';
import { BackHeader, Button, Card, Screen, Txt } from '@/components/ui';
import { RANK_BADGES } from '@/data/content';
import { router } from '@/lib/router';
import { useApp } from '@/store/AppStore';
import { font } from '@/theme/tokens';

/**
 * My rank: where the student stands by total score across all games, how far the next badge is, and the five rank
 * badges. Badges are kept for good once earned, even if the place later drops. The words stay encouraging.
 */
export default function MyRank() {
  const { colors: c, state } = useApp();
  const g = state.gameRank;
  const earned = g?.badges ?? [];
  const next = g ? RANK_BADGES.find((b) => !earned.includes(b.key) && g.rank > b.at) : undefined; // the nearest one still ahead

  return (
    <Screen>
      <BackHeader title="My rank" />

      {!g ? (
        <Card style={{ marginTop: 12, padding: 16, gap: 12, alignItems: 'center' }}>
          <Feather name="flag" size={30} color={c.muted} />
          <Txt variant="title" style={{ textAlign: 'center' }}>Your climb starts with your first game</Txt>
          <Txt variant="body" muted style={{ textAlign: 'center' }}>Every game you finish adds to your total. Climb the mountain, earn badges and reach the top.</Txt>
          <Button label="Play a game" icon="play" onPress={() => router.navigate('/games')} />
        </Card>
      ) : (
        <Card style={{ marginTop: 12, padding: 16, gap: 4 }}>
          <Txt variant="caption" muted>Your place across all games</Txt>
          <Txt variant="h1" style={{ fontFamily: font.display }} accessibilityLabel={`Rank ${g.rank} of ${g.players} players`}>#{g.rank} <Txt variant="body" muted>of {g.players}</Txt></Txt>
          <Txt variant="caption" muted>{g.points} points from {g.games} {g.games === 1 ? 'game' : 'games'}</Txt>
          {g.rank === 1 ? (
            <Txt variant="body" style={{ marginTop: 8 }}>You are at the top of the mountain. Keep your lead!</Txt>
          ) : next ? (
            <Txt variant="body" style={{ marginTop: 8 }}>{g.rank - next.at} {g.rank - next.at === 1 ? 'place' : 'places'} to your {next.label} badge. Keep climbing!</Txt>
          ) : null}
        </Card>
      )}

      <Txt variant="title" style={{ marginTop: 22 }} accessibilityRole="header">Badges</Txt>
      <Card style={{ marginTop: 10, overflow: 'hidden' }}>
        {RANK_BADGES.map((b, i) => {
          const got = earned.includes(b.key);
          return (
            <View
              key={b.key}
              accessibilityLabel={`${b.label} badge, ${got ? 'earned' : `reach place ${b.at}`}`}
              style={{ minHeight: 68, paddingHorizontal: 14, flexDirection: 'row', alignItems: 'center', gap: 12, borderTopWidth: i ? 1 : 0, borderTopColor: c.lineSoft }}
            >
              <View style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: got ? b.color : c.surface2, alignItems: 'center', justifyContent: 'center' }}>
                <Feather name={got ? b.icon : 'lock'} size={20} color={got ? '#FFFFFF' : c.muted} />
              </View>
              <View style={{ flex: 1, gap: 2 }}>
                <Txt variant="title" color={got ? c.text : c.muted}>{b.label}</Txt>
                <Txt variant="caption" muted>{got ? 'Earned' : b.at === 1 ? 'Reach #1' : `Reach place ${b.at} or better`}</Txt>
              </View>
              {got ? <Feather name="check-circle" size={20} color={c.greenText} /> : null}
            </View>
          );
        })}
      </Card>
      <Txt variant="caption" muted style={{ marginTop: 12 }}>
        Your place compares everyone’s best scores across all games. Badges you earn are yours to keep, even if your place changes later.
      </Txt>
    </Screen>
  );
}
