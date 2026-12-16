import { Feather } from '@expo/vector-icons';
import { router, useLocalSearchParams } from 'expo-router';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, FlatList, KeyboardAvoidingView, Platform, Pressable, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ApiError } from '@/api/client';
import { api, type MentorContext, type MentorConversation } from '@/api/endpoints';
import { IconButton, Row, Sheet, Txt } from '@/components/ui';
import { Rich } from '@/mentor/Rich';
import { useMentor } from '@/mentor/MentorProvider';
import { useApp } from '@/store/AppStore';
import { useContent } from '@/store/ContentStore';
import { brand, font } from '@/theme/tokens';

type Msg = { key: string; role: 'user' | 'assistant' | 'error'; text: string; retry?: string };

/** Chat with the AI coding mentor. Opened from the floating button, Ask AI on notes, or Ask a doubt in videos. */
export default function Mentor() {
  const params = useLocalSearchParams<MentorContext & { q?: string }>();
  const { colors: c } = useApp();
  const { courses, notes } = useContent();
  const { info, refresh } = useMentor();
  const insets = useSafeAreaInsets();
  const [context, setContext] = useState<MentorContext>(() => {
    const { q: _q, ...rest } = params;
    return Object.fromEntries(Object.entries(rest).filter(([, v]) => typeof v === 'string' && v)) as MentorContext;
  });
  const [msgs, setMsgs] = useState<Msg[]>([]);
  const [text, setText] = useState(params.q ?? '');
  const [convo, setConvo] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [left, setLeft] = useState<number | undefined>(info?.remaining_today);
  const [history, setHistory] = useState<MentorConversation[] | null>(null);
  const list = useRef<FlatList<Msg>>(null);
  const name = info?.name ?? 'Curio';
  const max = info?.max_chars ?? 2000;

  // "About" chip: what the mentor knows the learner is looking at.
  const about = context.note ? notes.find((n) => n.id === context.note)?.title : context.course ? courses.find((x) => x.id === context.course)?.title : undefined;

  const send = useCallback(
    async (q: string) => {
      const question = q.trim();
      if (!question || busy) return;
      setText('');
      setMsgs((m) => [...m.filter((x) => x.role !== 'error'), { key: `u${Date.now()}`, role: 'user', text: question }]);
      setBusy(true);
      try {
        const r = await api.mentorChat(question, convo, context);
        setConvo(r.conversation);
        setLeft(r.remaining_today);
        setMsgs((m) => [...m, { key: `a${r.message.id}`, role: 'assistant', text: r.message.text }]);
      } catch (e) {
        const status = e instanceof ApiError ? e.status : 0;
        setMsgs((m) => [...m, { key: `e${Date.now()}`, role: 'error', text: (e as Error).message, retry: status === 429 ? undefined : question }]);
        if (status === 429) setLeft(0);
      } finally {
        setBusy(false);
      }
    },
    [busy, convo, context],
  );

  useEffect(() => {
    if (msgs.length) setTimeout(() => list.current?.scrollToEnd({ animated: true }), 60);
  }, [msgs.length, busy]);

  const openHistory = async () => {
    setHistory([]);
    try {
      setHistory((await api.mentorConversations()).conversations);
    } catch {
      setHistory([]);
    }
  };
  const load = async (id: number) => {
    setHistory(null);
    const full = await api.mentorConversation(id);
    setConvo(full.id);
    setContext(full.context ?? {});
    setMsgs((full.messages ?? []).map((m) => ({ key: `${m.role[0]}${m.id}`, role: m.role, text: m.text })));
  };
  const newChat = () => {
    setConvo(null);
    setMsgs([]);
    refresh();
  };

  const empty = msgs.length === 0;
  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: c.bg }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <View style={{ paddingTop: insets.top + 8, paddingHorizontal: 16, paddingBottom: 10, borderBottomWidth: 1, borderBottomColor: c.lineSoft, gap: 8 }}>
        <Row gap={10}>
          <IconButton icon="chevron-down" label="Close" onPress={() => (router.canGoBack() ? router.back() : router.replace('/home'))} />
          <View style={{ width: 38, height: 38, borderRadius: 13, backgroundColor: brand.purple, alignItems: 'center', justifyContent: 'center' }}>
            <Feather name="message-circle" size={19} color="#FFFFFF" />
          </View>
          <View style={{ flex: 1 }}>
            <Txt variant="title">{name}</Txt>
            <Txt variant="caption" muted>AI coding mentor{left !== undefined ? ` · ${left} left today` : ''}</Txt>
          </View>
          <IconButton icon="clock" label="Earlier chats" onPress={openHistory} />
          <IconButton icon="edit" label="New chat" onPress={newChat} />
        </Row>
        {about ? (
          <Row gap={6} style={{ alignSelf: 'flex-start', paddingLeft: 10, paddingRight: 4, height: 30, borderRadius: 15, backgroundColor: c.sel }}>
            <Feather name="book-open" size={13} color={c.primaryText} />
            <Txt variant="caption" color={c.primaryText} numberOfLines={1} style={{ fontFamily: font.bold, maxWidth: 240 }}>About: {about}</Txt>
            <Pressable onPress={() => setContext({ screen: context.screen })} accessibilityRole="button" accessibilityLabel="Don't use this topic" hitSlop={8} style={{ padding: 4 }}>
              <Feather name="x" size={14} color={c.primaryText} />
            </Pressable>
          </Row>
        ) : null}
      </View>

      <FlatList
        ref={list}
        data={msgs}
        keyExtractor={(m) => m.key}
        contentContainerStyle={{ padding: 16, gap: 12, flexGrow: 1 }}
        keyboardShouldPersistTaps="handled"
        ListHeaderComponent={
          <View style={{ gap: 12, marginBottom: empty ? 0 : 4 }}>
            <Bubble role="assistant" text={info?.greeting ?? `Hi! I'm ${name}. Ask me about any lesson, error or idea.`} />
            {empty && info?.suggestions?.length ? (
              <View style={{ gap: 8, marginTop: 4 }}>
                <Txt variant="caption" muted>Try asking</Txt>
                {info.suggestions.map((s) => (
                  <Pressable key={s} onPress={() => send(s)} accessibilityRole="button" style={{ alignSelf: 'flex-start', paddingHorizontal: 14, paddingVertical: 10, borderRadius: 16, borderWidth: 1.5, borderColor: c.line, backgroundColor: c.surface }}>
                    <Txt variant="bodyStrong" style={{ fontSize: 14 }}>{s}</Txt>
                  </Pressable>
                ))}
              </View>
            ) : null}
          </View>
        }
        renderItem={({ item }) =>
          item.role === 'error' ? (
            <View style={{ alignSelf: 'flex-start', maxWidth: '88%', padding: 12, borderRadius: 16, backgroundColor: c.dangerSoft, gap: 6 }}>
              <Txt color={c.danger}>{item.text}</Txt>
              {item.retry ? (
                <Pressable onPress={() => send(item.retry!)} accessibilityRole="button">
                  <Txt variant="bodyStrong" color={c.danger}>Try again</Txt>
                </Pressable>
              ) : null}
            </View>
          ) : (
            <Bubble role={item.role} text={item.text} />
          )
        }
        ListFooterComponent={
          busy ? (
            <Row gap={8} style={{ marginTop: 12 }}>
              <ActivityIndicator size="small" color={brand.purple} />
              <Txt muted>{name} is thinking…</Txt>
            </Row>
          ) : undefined
        }
      />

      <View style={{ paddingHorizontal: 12, paddingTop: 10, paddingBottom: insets.bottom + 10, borderTopWidth: 1, borderTopColor: c.lineSoft, backgroundColor: c.navBg }}>
        <Row gap={8} style={{ alignItems: 'flex-end' }}>
          <TextInput
            value={text}
            onChangeText={(t) => setText(t.slice(0, max))}
            placeholder={left === 0 ? 'No questions left today' : 'Ask about code, errors or a lesson…'}
            placeholderTextColor={c.dim}
            editable={left !== 0}
            multiline
            accessibilityLabel={`Message ${name}`}
            style={{ flex: 1, minWidth: 0, maxHeight: 140, minHeight: 48, borderRadius: 22, borderWidth: 1.5, borderColor: text ? brand.purple : c.line, paddingHorizontal: 16, paddingTop: 13, paddingBottom: 13, color: c.text, fontFamily: font.regular, fontSize: 15, backgroundColor: c.surface }}
          />
          <Pressable
            onPress={() => send(text)}
            disabled={!text.trim() || busy}
            accessibilityRole="button"
            accessibilityLabel="Send"
            style={{ width: 48, height: 48, borderRadius: 24, backgroundColor: !text.trim() || busy ? c.lineSoft : brand.purple, alignItems: 'center', justifyContent: 'center' }}
          >
            <Feather name="send" size={19} color={!text.trim() || busy ? c.dim : '#FFFFFF'} />
          </Pressable>
        </Row>
        <Txt variant="caption" muted style={{ textAlign: 'center', marginTop: 6, fontSize: 11 }}>AI can make mistakes. Check important code by running it.</Txt>
      </View>

      <Sheet visible={history !== null} onClose={() => setHistory(null)} label="Earlier chats">
        <Txt variant="h3">Earlier chats</Txt>
        {history?.length ? (
          history.map((h) => (
            <Pressable key={h.id} onPress={() => load(h.id)} accessibilityRole="button" style={{ paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: c.lineSoft }}>
              <Txt variant="bodyStrong" numberOfLines={1}>{h.title}</Txt>
              <Txt variant="caption" muted>{new Date(h.updated).toLocaleDateString(undefined, { day: 'numeric', month: 'short' })}</Txt>
            </Pressable>
          ))
        ) : (
          <Txt muted>{history ? 'No earlier chats yet.' : ''}</Txt>
        )}
      </Sheet>
    </KeyboardAvoidingView>
  );
}

function Bubble({ role, text }: { role: 'user' | 'assistant'; text: string }) {
  const { colors: c } = useApp();
  const mine = role === 'user';
  return (
    <View
      style={{
        alignSelf: mine ? 'flex-end' : 'stretch',
        maxWidth: mine ? '85%' : '100%',
        padding: 12,
        borderRadius: 18,
        borderBottomRightRadius: mine ? 6 : 18,
        borderBottomLeftRadius: mine ? 18 : 6,
        backgroundColor: mine ? brand.purple : c.surface,
        borderWidth: mine ? 0 : 1,
        borderColor: c.lineSoft,
      }}
    >
      {mine ? <Txt color="#FFFFFF" selectable>{text}</Txt> : <Rich text={text} />}
    </View>
  );
}
