import type { LessonRow, ModuleRow } from '../api/client'

/** A saved date comes back as 2026-12-14T09:00:00+05:30; the date box wants 2026-12-14T09:00. */
export const toInput = (iso?: string | null) => (iso ? iso.slice(0, 16) : '')
export const fromInput = (v: string) => v || null
const shortDate = (iso: string) => new Date(iso).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })

export type LessonChoice = { id: number; label: string }

/** Every saved lesson in the course (a lesson added a moment ago has no id yet), so one can be picked as "finish first". */
export function lessonChoices(modules: ModuleRow[]): LessonChoice[] {
  return modules.flatMap((m, mi) => m.lessons.filter((l) => l.id).map((l) => ({ id: l.id as number, label: `Section ${mi + 1}: ${l.title || 'Untitled'}` })))
}

/** Take a deleted lesson out of every rule that mentioned it, so the editor never saves a pointer to nothing. */
export function dropReferences(modules: ModuleRow[], ids: number[]): ModuleRow[] {
  if (!ids.length) return modules
  return modules.map((m) => ({
    ...m,
    lessons: m.lessons.map((l) => (l.required_lesson && ids.includes(l.required_lesson) ? { ...l, required_lesson: null, required_min_score: null } : l)),
  }))
}

/** The rules a lesson has, as short chips for the row, so staff see them without opening the panel. */
export function ruleChips(l: LessonRow, choices: LessonChoice[]): string[] {
  const chips: string[] = []
  if (l.available_from) chips.push(`Opens ${shortDate(l.available_from)}`)
  if (l.required_lesson) {
    const name = choices.find((c) => c.id === l.required_lesson)?.label.replace(/^Section \d+: /, '') ?? 'another lesson'
    chips.push(l.required_min_score ? `After “${name}” with ${l.required_min_score}%+` : `After “${name}”`)
  }
  return chips
}
