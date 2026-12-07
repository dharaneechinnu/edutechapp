import { Feather } from '@expo/vector-icons';
import { router } from '@/lib/router';
import React from 'react';
import { Pressable, View } from 'react-native';
import { Card, Txt } from '@/components/ui';
import type { Course } from '@/data/content';
import { useApp } from '@/store/AppStore';
import { StatusPill } from './Pill';
import { useCertificates } from './useCertificates';

/** On a course: what certificate it gives, how it's released, and where the learner is. */
export function CourseCertificateCard({ course }: { course: Course }) {
  const { colors: c } = useApp();
  const { list } = useCertificates();
  const rule = course.certificate;
  if (!rule) return null;
  const mine = list?.find((x) => x.course === course.id);
  const how =
    rule.mode === 'auto'
      ? 'Finish every lesson and it’s yours straight away.'
      : rule.requires_project
        ? 'Finish every lesson, then send a project. The team reviews it and releases your certificate.'
        : 'Finish every lesson. The team reviews and releases your certificate.';
  return (
    <Pressable onPress={() => router.push(mine ? `/certificate/${mine.id}` : '/certificates')} accessibilityRole="button" accessibilityLabel="Course certificate">
      <Card style={{ padding: 16, flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <View style={{ width: 44, height: 44, borderRadius: 14, backgroundColor: c.warm, alignItems: 'center', justifyContent: 'center' }}>
          <Feather name="award" size={22} color={c.orangeText} />
        </View>
        <View style={{ flex: 1, gap: 4 }}>
          <Txt variant="title">{mine ? 'Your certificate' : 'Earn a certificate'}</Txt>
          {mine ? <StatusPill status={mine.status} /> : <Txt variant="caption" muted>{how}</Txt>}
        </View>
        <Feather name="chevron-right" size={18} color={c.muted} />
      </Card>
    </Pressable>
  );
}
