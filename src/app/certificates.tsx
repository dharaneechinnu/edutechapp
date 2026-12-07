import { Feather } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { router } from '@/lib/router';
import React from 'react';
import { ActivityIndicator, Pressable, View } from 'react-native';
import { hasApi, isAuthed } from '@/api/client';
import { BackHeader, Button, Card, Screen, Txt } from '@/components/ui';
import { NARROW } from '@/layout/useLayout';
import { StatusPill } from '@/certificates/Pill';
import { useCertificates } from '@/certificates/useCertificates';
import { useContent } from '@/store/ContentStore';
import { useApp } from '@/store/AppStore';
import { brand } from '@/theme/tokens';

/** Every certificate the learner has earned or is working towards. */
export default function Certificates() {
  const { colors: c } = useApp();
  const { courses } = useContent();
  const { list, error, reload } = useCertificates();
  const offer = courses.filter((x) => x.certificate && !list?.some((cert) => cert.course === x.id));

  return (
    <Screen maxWidth={NARROW}>
      <BackHeader title="Certificates" />
      {!hasApi || !isAuthed() ? (
        <Empty icon="award" title="Sign in to earn certificates" text="Finish a course while signed in and your certificate shows up here." />
      ) : error && !list ? (
        <Empty icon="wifi-off" title="Couldn't load your certificates" text="Check your connection.">
          <Button label="Try again" onPress={reload} style={{ alignSelf: 'stretch' }} />
        </Empty>
      ) : !list ? (
        <ActivityIndicator color={brand.primary} style={{ marginTop: 40 }} />
      ) : (
        <View style={{ gap: 12, marginTop: 8 }}>
          {list.length === 0 ? <Empty icon="award" title="No certificates yet" text="Finish a course below to earn your first one." /> : null}
          {list.map((cert) => (
            <Pressable key={cert.id} onPress={() => router.push(`/certificate/${cert.id}`)} accessibilityRole="button" accessibilityLabel={`${cert.course_title} certificate`}>
              <Card style={{ overflow: 'hidden' }}>
                {cert.image ? <Image source={{ uri: cert.image }} contentFit="cover" style={{ width: '100%', aspectRatio: 297 / 210 }} accessibilityIgnoresInvertColors /> : null}
                <View style={{ padding: 14, gap: 8 }}>
                  <StatusPill status={cert.status} />
                  <Txt variant="title">{cert.course_title}</Txt>
                  <Txt variant="caption" muted>
                    {cert.status === 'issued' && cert.issued_at
                      ? `Issued ${new Date(cert.issued_at).toLocaleDateString(undefined, { day: 'numeric', month: 'short', year: 'numeric' })} · ${cert.code}`
                      : cert.status === 'awaiting_project'
                        ? 'Course finished. Send your project to get the certificate.'
                        : cert.status === 'pending'
                          ? 'The team is checking it. This usually takes a few days.'
                          : cert.status === 'rejected'
                            ? 'The team asked for changes. Tap to see their note.'
                            : 'This certificate is no longer valid.'}
                  </Txt>
                </View>
              </Card>
            </Pressable>
          ))}

          {offer.length ? (
            <>
              <Txt variant="h3" style={{ marginTop: 14 }}>Courses with a certificate</Txt>
              {offer.map((course) => (
                <Pressable key={course.id} onPress={() => router.push(`/course/${course.id}`)} accessibilityRole="button" accessibilityLabel={course.title}>
                  <Card style={{ padding: 14, flexDirection: 'row', alignItems: 'center', gap: 12 }}>
                    <View style={{ width: 40, height: 40, borderRadius: 13, backgroundColor: c.warm, alignItems: 'center', justifyContent: 'center' }}>
                      <Feather name="award" size={19} color={c.orangeText} />
                    </View>
                    <View style={{ flex: 1, gap: 2 }}>
                      <Txt variant="title">{course.title}</Txt>
                      <Txt variant="caption" muted>
                        {course.done}/{course.lessons} lessons ·{' '}
                        {course.certificate?.mode === 'auto' ? 'Yours the moment you finish' : course.certificate?.requires_project ? 'Finish, then send a project' : 'Finish, then the team reviews'}
                      </Txt>
                    </View>
                    <Feather name="chevron-right" size={18} color={c.muted} />
                  </Card>
                </Pressable>
              ))}
            </>
          ) : null}
        </View>
      )}
    </Screen>
  );
}

function Empty({ icon, title, text, children }: { icon: React.ComponentProps<typeof Feather>['name']; title: string; text: string; children?: React.ReactNode }) {
  const { colors: c } = useApp();
  return (
    <Card style={{ padding: 24, alignItems: 'center', gap: 8, marginTop: 8 }}>
      <View style={{ width: 56, height: 56, borderRadius: 18, backgroundColor: c.warm, alignItems: 'center', justifyContent: 'center' }}>
        <Feather name={icon} size={26} color={c.orangeText} />
      </View>
      <Txt variant="h3" style={{ textAlign: 'center' }}>{title}</Txt>
      <Txt muted style={{ textAlign: 'center' }}>{text}</Txt>
      {children}
    </Card>
  );
}
