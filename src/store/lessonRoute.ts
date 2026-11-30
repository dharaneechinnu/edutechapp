import type { Href } from 'expo-router';
import type { Course, ExerciseSet, Lesson, Note } from '@/data/content';

// Sample-data courses that predate CMS links.
const LEGACY_EXERCISE: Record<string, string> = { cpp: 'cpp', ds: 'py', da: 'sql' };

/** Where a lesson opens: its CMS link first, then the course's first matching item. */
export function lessonHref(course: Course, l: Lesson, all: { notes: Note[]; exercises: ExerciseSet[] }): Href | null {
  const lesson = l.id ? { lesson: String(l.id) } : {};
  if (l.type === 'video') {
    return { pathname: '/player/[id]', params: { id: course.id, ...(l.video ? { video: l.video } : {}), ...lesson } };
  }
  if (l.type === 'doc') {
    const note = l.note ?? course.noteIds[0] ?? all.notes[0]?.id;
    return note ? { pathname: '/note/[id]', params: { id: note, ...lesson } } : null;
  }
  const ex = l.exercise ?? LEGACY_EXERCISE[course.id] ?? all.exercises[0]?.id;
  return ex ? { pathname: '/exercise/[id]', params: { id: ex, ...lesson } } : null;
}

export const lessonVerb = { video: 'Watch', doc: 'Read', activity: 'Practise' } as const;
