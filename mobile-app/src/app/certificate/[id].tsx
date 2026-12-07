import { Feather } from '@expo/vector-icons';
import { Image } from 'expo-image';
import * as Linking from 'expo-linking';
import { useLocalSearchParams } from 'expo-router';
import React, { useState } from 'react';
import { ActivityIndicator, KeyboardAvoidingView, Platform, Share, TextInput, View } from 'react-native';
import { api } from '@/api/endpoints';
import { BackHeader, Button, Card, Row, Screen, Txt } from '@/components/ui';
import { NARROW } from '@/layout/useLayout';
import { StatusPill } from '@/certificates/Pill';
import { useCertificates } from '@/certificates/useCertificates';
import { useApp } from '@/store/AppStore';
import { brand, font } from '@/theme/tokens';

/** One certificate: view, share and download it, or send the project the team asked for. */
export default function CertificateScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { colors: c, toast } = useApp();
  const { list, setList } = useCertificates();
  const cert = list?.find((x) => String(x.id) === id);
  const [url, setUrl] = useState('');
  const [note, setNote] = useState('');
  const [sending, setSending] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  if (!list) return <Screen maxWidth={NARROW}><BackHeader title="Certificate" /><ActivityIndicator color={brand.primary} style={{ marginTop: 40 }} /></Screen>;
  if (!cert) return <Screen maxWidth={NARROW}><BackHeader title="Certificate" /><Txt muted>This certificate isn’t available.</Txt></Screen>;

  const share = () =>
    Share.share({
      title: `${cert.course_title} certificate`,
      message: `I completed ${cert.course_title} on Curiomate. Verify my certificate: ${cert.verify_url}`,
      url: cert.verify_url ?? undefined,
    }).catch(() => {});

  const send = async () => {
    const link = url.trim();
    if (!/^https?:\/\/\S+\.\S+/.test(link)) return setErr('Paste a full link, e.g. https://github.com/you/project');
    setSending(true);
    setErr(null);
    try {
      const updated = await api.submitProject(cert.id, link, note.trim());
      setList((l) => l?.map((x) => (x.id === updated.id ? updated : x)) ?? l);
      setUrl('');
      setNote('');
      toast('Project sent. The team will review it.');
    } catch (e) {
      setErr((e as Error).message);
    } finally {
      setSending(false);
    }
  };

  const canSend = cert.status === 'awaiting_project' || cert.status === 'rejected';
  const input = { borderRadius: 14, borderWidth: 1.5, borderColor: c.line, paddingHorizontal: 14, paddingVertical: 12, color: c.text, fontFamily: font.regular, fontSize: 15, backgroundColor: c.surface };

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: c.bg }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <Screen maxWidth={NARROW}>
        <BackHeader title="Certificate" />
        <View style={{ gap: 14, marginTop: 6 }}>
          <StatusPill status={cert.status} />
          <Txt variant="h1" style={{ fontSize: 26, lineHeight: 31 }}>{cert.course_title}</Txt>

          {cert.status === 'issued' && cert.image ? (
            <>
              <Image source={{ uri: cert.image }} contentFit="contain" style={{ width: '100%', aspectRatio: 297 / 210, borderRadius: 14, backgroundColor: c.surface }} accessibilityLabel={`Certificate for ${cert.course_title}`} />
              <Card style={{ padding: 14, gap: 6 }}>
                <Row style={{ justifyContent: 'space-between' }}>
                  <Txt variant="caption" muted>Certificate ID</Txt>
                  <Txt variant="bodyStrong" selectable>{cert.code}</Txt>
                </Row>
                {cert.issued_at ? (
                  <Row style={{ justifyContent: 'space-between' }}>
                    <Txt variant="caption" muted>Issued</Txt>
                    <Txt variant="bodyStrong">{new Date(cert.issued_at).toLocaleDateString(undefined, { day: 'numeric', month: 'long', year: 'numeric' })}</Txt>
                  </Row>
                ) : null}
                <Txt variant="caption" muted>Anyone can check it is real at its verify link. Add it to LinkedIn or your CV.</Txt>
              </Card>
              <Button label="Share" icon="share-2" onPress={share} />
              <Row gap={10}>
                <Button label="PDF" icon="download" variant="outline" style={{ flex: 1 }} onPress={() => cert.pdf && Linking.openURL(cert.pdf)} />
                <Button label="Verify page" icon="external-link" variant="outline" style={{ flex: 1 }} onPress={() => cert.verify_url && Linking.openURL(cert.verify_url)} />
              </Row>
            </>
          ) : null}

          {cert.status === 'pending' ? (
            <Card style={{ padding: 16, gap: 8 }}>
              <Row gap={8}><Feather name="clock" size={18} color={c.primaryText} /><Txt variant="title">The team is reviewing it</Txt></Row>
              <Txt muted>You’ll get your certificate here once they release it.</Txt>
              {cert.project_url ? <Txt variant="caption" muted selectable>Your project: {cert.project_url}</Txt> : null}
            </Card>
          ) : null}

          {cert.status === 'revoked' ? (
            <Card style={{ padding: 16, gap: 6 }}>
              <Txt variant="title">This certificate was revoked</Txt>
              {cert.review_note ? <Txt muted>{cert.review_note}</Txt> : null}
            </Card>
          ) : null}

          {canSend ? (
            <>
              {cert.status === 'rejected' && cert.review_note ? (
                <Card style={{ padding: 16, gap: 6, borderWidth: 1.5, borderColor: c.danger }}>
                  <Row gap={8}><Feather name="message-square" size={17} color={c.danger} /><Txt variant="title" color={c.danger}>The team asked for changes</Txt></Row>
                  <Txt>{cert.review_note}</Txt>
                </Card>
              ) : null}
              <Card style={{ padding: 16, gap: 10 }}>
                <Txt variant="h3">Your project</Txt>
                {cert.project_brief ? <Txt muted>{cert.project_brief}</Txt> : null}
                <TextInput value={url} onChangeText={setUrl} placeholder={cert.project_url || 'https://github.com/you/project'} placeholderTextColor={c.dim} autoCapitalize="none" autoCorrect={false} keyboardType="url" accessibilityLabel="Project link" style={input} />
                <TextInput value={note} onChangeText={(t) => setNote(t.slice(0, 1000))} placeholder="Note for the team (live link, how to run it…)" placeholderTextColor={c.dim} multiline accessibilityLabel="Note for the team" style={[input, { minHeight: 90, textAlignVertical: 'top' }]} />
                {err ? <Txt color={c.danger}>{err}</Txt> : null}
                <Button label={cert.status === 'rejected' ? 'Send again' : 'Send for review'} icon="send" onPress={send} loading={sending} disabled={!url.trim()} />
              </Card>
            </>
          ) : null}
        </View>
      </Screen>
    </KeyboardAvoidingView>
  );
}
