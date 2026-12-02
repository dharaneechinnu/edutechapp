import type { CertificateStatus } from '@/api/endpoints';
import type { IconName } from '@/components/ui';

/** Plain words for each certificate state, for learners. */
export const STATUS: Record<CertificateStatus, { label: string; icon: IconName; tone: 'green' | 'blue' | 'orange' | 'red' | 'muted' }> = {
  issued: { label: 'Ready', icon: 'award', tone: 'green' },
  pending: { label: 'Being reviewed', icon: 'clock', tone: 'blue' },
  awaiting_project: { label: 'Submit your project', icon: 'upload', tone: 'orange' },
  rejected: { label: 'Needs changes', icon: 'edit-3', tone: 'red' },
  revoked: { label: 'Revoked', icon: 'slash', tone: 'muted' },
};
