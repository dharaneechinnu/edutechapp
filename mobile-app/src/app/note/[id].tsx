import { Feather } from '@expo/vector-icons';
import { NextSteps } from '@/components/NextSteps';
import { useLocalSearchParams } from 'expo-router';
import { router } from '@/lib/router';
import React, { useState } from 'react';
import { Animated, Pressable, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { BackHeader, Button, IconButton, Row, Sheet, Txt } from '@/components/ui';
import { useActions } from '@/store/actions';
import { useMentor } from '@/mentor/MentorProvider';
import { useContent } from '@/store/ContentStore';
import { useApp } from '@/store/AppStore';
import { brand, font } from '@/theme/tokens';

const SIZES = [15, 17, 19];

export default function NoteReader() {
  const mentor = useMentor();
  const { id, lesson } = useLocalSearchParams<{ id: string; lesson?: string }>();
  const { noteById, flag } = useContent();
  const note = noteById(id ?? 'd1');
  const { colors: c, isDark, state, toast } = useApp();
  const learn = useActions();
  const insets = useSafeAreaInsets();
  const [size, setSize] = useState(0);
  const [marker, setMarker] = useState(true);
  const [aiOpen, setAiOpen] = useState(false);
  const [aiMode, setAiMode] = useState<0 | 1>(0);
  const scrollY = useState(() => new Animated.Value(0))[0];
  const [contentH, setContentH] = useState(1);
  const [viewH, setViewH] = useState(1);
  const saved = !!state.saved[`n:${note.id}`];
  const read = !!state.notesRead[note.id];
  const fs = SIZES[size];
  const max = Math.max(1, contentH - viewH);
  const hl = isDark ? 'rgba(253,176,34,0.22)' : '#FEF0C7';

  return (
    <View style={{ flex: 1, backgroundColor: c.bg, paddingTop: insets.top + 8 }}>
      <View style={{ paddingHorizontal: 20 }}>
        <BackHeader
          right={
            <Row gap={8}>
              <IconButton icon="type" label={`Text size ${size + 1} of 3`} onPress={() => setSize((s) => (s + 1) % SIZES.length)} />
              <IconButton icon="edit-3" label={marker ? 'Hide highlights' : 'Show highlights'} bg={marker ? c.warm : undefined} color={marker ? c.orangeText : undefined} onPress={() => setMarker((m) => !m)} />
              <IconButton icon="bookmark" label={saved ? 'Remove from My List' : 'Save note'} bg={saved ? brand.primary : undefined} color={saved ? '#FFFFFF' : undefined} onPress={() => learn.toggleSave(`n:${note.id}`)} />
            </Row>
          }
        />
      </View>
      <View style={{ height: 3, backgroundColor: c.lineSoft }}>
        <Animated.View style={{ height: 3, backgroundColor: brand.primary, width: scrollY.interpolate({ inputRange: [0, max], outputRange: ['0%', '100%'], extrapolate: 'clamp' }) }} />
      </View>

      <Animated.ScrollView
        onLayout={(e) => setViewH(e.nativeEvent.layout.height)}
        onContentSizeChange={(_, h) => setContentH(h)}
        onScroll={Animated.event([{ nativeEvent: { contentOffset: { y: scrollY } } }], { useNativeDriver: false })}
        scrollEventThrottle={16}
        contentContainerStyle={{ padding: 22, paddingBottom: insets.bottom + 120 }}
        showsVerticalScrollIndicator={false}
      >
        <Txt variant="caption" muted>{note.kind} · {note.meta}</Txt>
        <Txt variant="h1" style={{ marginTop: 8 }}>{note.title}</Txt>
        <Txt variant="small" muted style={{ marginTop: 6 }}>{note.read} read{read ? ' · Read' : ''}</Txt>

        {note.sections.map((s) => (
          <View key={s.heading} style={{ marginTop: 26, gap: 10 }}>
            <Txt variant="h3">{s.heading}</Txt>
            {s.text ? <Txt style={{ fontSize: fs, lineHeight: fs * 1.55 }}>{s.text}</Txt> : null}
            {s.highlight ? (
              <View style={{ alignSelf: 'flex-start', borderRadius: 6, backgroundColor: marker ? hl : 'transparent', paddingHorizontal: marker ? 6 : 0 }}>
                <Txt style={{ fontSize: fs, lineHeight: fs * 1.55, fontFamily: font.semibold }}>{s.highlight}</Txt>
              </View>
            ) : null}
            {s.code ? (
              <View style={{ borderRadius: 12, backgroundColor: '#17160F', padding: 14, gap: 3 }}>
                {s.code.map((l, i) => (
                  <Txt key={i} style={{ color: '#E9E4D6', fontFamily: font.code, fontSize: fs - 1.5 }}>{l}</Txt>
                ))}
              </View>
            ) : null}
          </View>
        ))}

        <View style={{ marginTop: 28, borderRadius: 14, backgroundColor: c.sel, padding: 18, gap: 6, borderWidth: 1, borderColor: c.line }}>
          <Txt variant="title" color={c.primaryText}>Takeaway</Txt>
          <Txt variant="bodyStrong" style={{ fontSize: fs, lineHeight: fs * 1.5 }}>{note.takeaway}</Txt>
        </View>

        {flag('ask_ai') || mentor.available ? (
        <Pressable onPress={() => (mentor.available ? mentor.open({ screen: 'note', note: note.id }) : setAiOpen(true))} accessibilityRole="button" style={{ marginTop: 14, minHeight: 60, borderRadius: 18, backgroundColor: c.purpleSoft, paddingHorizontal: 16, flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <Feather name="cpu" size={20} color={c.purpleText} />
          <Txt variant="title" color={c.purpleText} style={{ flex: 1 }}>{mentor.available ? `Still confused? Ask ${mentor.info?.name ?? 'your mentor'}` : 'Still confused? Ask AI'}</Txt>
          <Feather name="chevron-right" size={18} color={c.purpleText} />
        </Pressable>
        ) : null}
        <NextSteps source={`activity:${note.id}`} surface="lesson" style={{ marginTop: 24 }} />
      </Animated.ScrollView>

      <View style={{ position: 'absolute', left: 0, right: 0, bottom: 0, paddingHorizontal: 16, paddingTop: 12, paddingBottom: insets.bottom + 14, backgroundColor: c.navBg, borderTopWidth: 1, borderTopColor: c.lineSoft }}>
        <Button
          label={read ? 'Marked as read' : 'Mark as read'}
          icon={read ? 'check-circle' : 'check'}
          variant={read ? 'outline' : 'primary'}
          onPress={() => {
            if (read) return router.back();
            learn.markNoteRead(note.id);
            learn.lessonDone(lesson);
            toast('Nice! +10 XP');
          }}
        />
      </View>

      <Sheet visible={aiOpen} onClose={() => setAiOpen(false)} label="Ask AI">
        <Row gap={8}>
          <Feather name="cpu" size={18} color={c.purpleText} />
          <Txt variant="h3">Curio AI</Txt>
        </Row>
        <Row gap={8}>
          {(['Explain simply', 'Show an example'] as const).map((l, i) => {
            const on = aiMode === i;
            return (
              <Pressable key={l} onPress={() => setAiMode(i as 0 | 1)} accessibilityRole="tab" accessibilityState={{ selected: on }} style={{ height: 38, paddingHorizontal: 14, borderRadius: 19, backgroundColor: on ? c.text : c.surface2, justifyContent: 'center' }}>
                <Txt variant="caption" color={on ? c.bg : c.text} style={{ fontFamily: font.bold, fontSize: 13 }}>{l}</Txt>
              </Pressable>
            );
          })}
        </Row>
        <View style={{ borderRadius: 16, backgroundColor: c.purpleSoft, padding: 16 }}>
          <Txt style={{ fontSize: 16, lineHeight: 24 }}>{note.ai[aiMode]}</Txt>
        </View>
        <Button label="Got it" onPress={() => setAiOpen(false)} />
      </Sheet>
    </View>
  );
}
