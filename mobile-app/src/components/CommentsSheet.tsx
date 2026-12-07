import { Feather } from '@expo/vector-icons';
import React, { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, FlatList, KeyboardAvoidingView, Platform, Pressable, TextInput, View } from 'react-native';
import { isAuthed } from '@/api/client';
import { api, type CommentItem } from '@/api/endpoints';
import { useApp } from '@/store/AppStore';
import { brand, font } from '@/theme/tokens';
import { Sheet, Txt } from './ui';

// Without a server, comments live on this phone for the session.
const localComments = new Map<string, CommentItem[]>();
let localId = -1;

export function CommentsSheet({ reelId, visible, onClose, onCount }: { reelId: string; visible: boolean; onClose: () => void; onCount: (n: number) => void }) {
  const { colors: c, state, toast } = useApp();
  const online = isAuthed();
  const [items, setItems] = useState<CommentItem[] | null>(null);
  const [failed, setFailed] = useState(false);
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);
  // State updates land a render late; the ref stops a fast double tap from posting twice.
  const busy = useRef(false);
  const removing = useRef(new Set<number>());

  useEffect(() => {
    if (!visible) return;
    let alive = true;
    if (!online) {
      Promise.resolve(localComments.get(reelId) ?? []).then((l) => alive && setItems(l));
      return;
    }
    api
      .comments(reelId)
      .then((r) => {
        if (!alive) return;
        setItems(r.results);
        setFailed(false);
        onCount(r.count);
      })
      .catch(() => alive && setFailed(true));
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible, reelId, online]);

  const send = async () => {
    const body = text.trim();
    if (!body || busy.current) return;
    busy.current = true;
    setSending(true);
    try {
      const item: CommentItem = online
        ? await api.addComment(reelId, body)
        : { id: localId--, text: body, name: state.name || 'You', mine: true, time: 'now' };
      const next = [item, ...(items ?? [])];
      if (!online) localComments.set(reelId, next);
      setItems(next);
      onCount(next.length);
      setText('');
    } catch (e) {
      toast((e as Error).message);
    } finally {
      busy.current = false;
      setSending(false);
    }
  };

  const remove = async (item: CommentItem) => {
    if (removing.current.has(item.id)) return;
    removing.current.add(item.id);
    const next = (items ?? []).filter((x) => x.id !== item.id);
    setItems(next);
    onCount(next.length);
    if (!online) localComments.set(reelId, next);
    else api.deleteComment(item.id).catch(() => toast('Could not delete. Try again.'));
  };

  return (
    <Sheet visible={visible} onClose={onClose} label="Comments">
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ gap: 12 }}>
        <Txt variant="h3">Comments{items ? ` · ${items.length}` : ''}</Txt>
        <View style={{ height: 300 }}>
          {failed ? (
            <Txt muted style={{ textAlign: 'center', marginTop: 40 }}>Can’t load comments. Check your connection.</Txt>
          ) : !items ? (
            <ActivityIndicator color={brand.primary} style={{ marginTop: 40 }} />
          ) : (
            <FlatList
              data={items}
              keyExtractor={(i) => String(i.id)}
              ListEmptyComponent={
                <View style={{ alignItems: 'center', gap: 8, marginTop: 50 }}>
                  <Feather name="message-circle" size={28} color={c.muted} />
                  <Txt muted>Be the first to comment</Txt>
                </View>
              }
              ItemSeparatorComponent={() => <View style={{ height: 14 }} />}
              renderItem={({ item }) => (
                <View style={{ flexDirection: 'row', gap: 10 }}>
                  <View style={{ width: 34, height: 34, borderRadius: 17, backgroundColor: c.sel, alignItems: 'center', justifyContent: 'center' }}>
                    <Txt variant="caption" color={c.primaryText} style={{ fontFamily: font.bold }}>{item.name.slice(0, 1).toUpperCase()}</Txt>
                  </View>
                  <View style={{ flex: 1, gap: 2 }}>
                    <Txt variant="caption" muted>
                      <Txt variant="caption" style={{ fontFamily: font.bold }}>{item.mine ? 'You' : item.name}</Txt> · {item.time}
                    </Txt>
                    <Txt style={{ fontSize: 14.5, lineHeight: 20 }}>{item.text}</Txt>
                  </View>
                  {item.mine ? (
                    <Pressable onPress={() => remove(item)} hitSlop={8} accessibilityRole="button" accessibilityLabel="Delete my comment" style={{ padding: 4 }}>
                      <Feather name="trash-2" size={16} color={c.muted} />
                    </Pressable>
                  ) : null}
                </View>
              )}
            />
          )}
        </View>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <TextInput
            value={text}
            onChangeText={(t) => setText(t.slice(0, 500))}
            placeholder="Add a comment"
            placeholderTextColor={c.dim}
            accessibilityLabel="Comment"
            returnKeyType="send"
            onSubmitEditing={send}
            style={{ flex: 1, minWidth: 0, height: 48, borderRadius: 24, borderWidth: 1.5, borderColor: text ? brand.primary : c.line, paddingHorizontal: 16, color: c.text, fontFamily: font.regular, fontSize: 15 }}
          />
          <Pressable
            onPress={send}
            disabled={!text.trim() || sending}
            accessibilityRole="button"
            accessibilityLabel="Send comment"
            style={{ width: 48, height: 48, borderRadius: 24, backgroundColor: text.trim() ? brand.primary : c.surface2, alignItems: 'center', justifyContent: 'center' }}
          >
            {sending ? <ActivityIndicator color="#FFFFFF" /> : <Feather name="send" size={19} color={text.trim() ? '#FFFFFF' : c.muted} />}
          </Pressable>
        </View>
      </KeyboardAvoidingView>
    </Sheet>
  );
}
