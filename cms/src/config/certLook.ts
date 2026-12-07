import type { CertField, CertStatus } from '../api/client'

export const CERT_FIELDS: Record<CertField['key'], string> = {
  name: 'Learner name',
  course: 'Course title',
  date: 'Date issued',
  code: 'Certificate ID',
  hours: 'Course length',
  verify: 'Verify link',
}

export const SAMPLE_TEXT: Record<CertField['key'], string> = {
  name: 'Priya Raman',
  course: 'C++ & DSA Foundations',
  date: '2 December 2026',
  code: 'CM-7K3D-9QX2',
  hours: '3h 20m',
  verify: 'curiomate.app/c/CM-7K3D-9QX2',
}

export const CERT_STATUS: Record<CertStatus, [string, string]> = {
  awaiting_project: ['Waiting for project', 'orange'],
  pending: ['Waiting for review', 'blue'],
  issued: ['Issued', 'live'],
  rejected: ['Sent back', 'red'],
  revoked: ['Revoked', 'draft'],
}
