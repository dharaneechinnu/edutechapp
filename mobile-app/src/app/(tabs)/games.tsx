import { Feather } from '@expo/vector-icons';
import { Redirect } from 'expo-router';
import { router } from '@/lib/router';
import React, { useState } from 'react';
import { View } from 'react-native';
import { ChipRow, IconButton, onBarBg, TopBar, Txt } from '@/components/ui';
import { EmptyNote, ListRow, TabList } from '@/components/lists';
import { useContent } from '@/store/ContentStore';
import { useApp } from '@/store/AppStore';
import { brand, font, radius } from '@/theme/tokens';

/**
 * Games: custom bundle activities that staff marked "Show in Games" in the CMS. Each one is still a normal
 * activity: it can sit in its course's sections. XP is given once; playing it here doesn't mark the lesson done.
 * On by default; staff can hide it with the `games` flag.
 */
export default function Games() {
  const { colors: c } = useApp();
  const { exercises, courses, flag } = useContent();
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

  return (
    <View style={{ flex: 1, backgroundColor: c.bg }}>
      <TopBar title="Games">
        <IconButton icon="search" label="Search" color="#FFFFFF" bg={onBarBg} onPress={() => router.push('/search')} />
      </TopBar>
      <TabList
        data={list}
        keyOf={(g) => g.id}
        header={options.length > 2 ? <View style={{ marginTop: 16, marginBottom: 8 }}><ChipRow options={options} value={filter} onChange={setFilter} /></View> : <View style={{ height: 8 }} />}
        empty={<EmptyNote text={games.length ? 'No games for this course yet' : 'No games yet. Games your teachers add show up here.'} icon="target" />}
        renderItem={({ item: g }) => {
          const course = courseOf(g.course);
          const done = g.status === 'Done';
          const sub = [course?.title, g.meta, `${g.xp} XP`].filter(Boolean).join(' · ');
          return (
            <ListRow onPress={() => router.push(`/exercise/${g.id}`)} label={`${g.title}${course ? `, from ${course.title}` : ''}${done ? ', played' : ''}`}>
              <View style={{ width: 48, height: 48, borderRadius: radius.md, backgroundColor: done ? c.surface2 : brand.route, alignItems: 'center', justifyContent: 'center' }}>
                <Feather name={done ? 'check' : 'play'} size={20} color={done ? c.text : '#FFFFFF'} />
              </View>
              <View style={{ flex: 1, gap: 2 }}>
                <Txt variant="title" numberOfLines={2}>{g.title}</Txt>
                <Txt variant="caption" muted numberOfLines={1}>{sub}</Txt>
              </View>
              {done ? <Txt variant="caption" color={c.primaryText} style={{ fontFamily: font.bold }}>Play again</Txt> : <Feather name="chevron-right" size={18} color={c.muted} />}
            </ListRow>
          );
        }}
      />
    </View>
  );
}
