import type { SectionItem, ModuleRow } from '../api/client'

/** A saved date comes back as 2026-12-14T09:00:00+05:30; the date box wants 2026-12-14T09:00. */
export const toInput = (iso?: string | null) => (iso ? iso.slice(0, 16) : '')
export const fromInput = (v: string) => v || null
const shortDate = (iso: string) => new Date(iso).toLocaleString('en-IN', { day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' })

export type LessonChoice = { id: number; label: string }

/** Every saved activity in the course (one added a moment ago has no id yet), so one can be picked as "finish first". */
export function lessonChoices(modules: ModuleRow[]): LessonChoice[] {
  return modules.flatMap((m, mi) => m.items.filter((l) => l.id).map((l) => ({ id: l.id as number, label: `Section ${mi + 1}: ${l.title || 'Untitled'}` })))
}

/** Take a removed activity out of every rule that mentioned it, so the editor never saves a pointer to nothing. */
export function dropReferences(modules: ModuleRow[], ids: number[]): ModuleRow[] {
  if (!ids.length) return modules
  return modules.map((m) => ({
    ...m,
    items: m.items.map((l) => (l.required_item && ids.includes(l.required_item) ? { ...l, required_item: null, required_min_score: null } : l)),
  }))
}

/** The rules an activity has, as short chips for the row, so staff see them without opening the panel. */
export function ruleChips(l: SectionItem, choices: LessonChoice[]): string[] {
  const chips: string[] = []
  if (l.available_from) chips.push(`Opens ${shortDate(l.available_from)}`)
  if (l.required_item) {
    const name = choices.find((c) => c.id === l.required_item)?.label.replace(/^Section \d+: /, '') ?? 'another activity'
    chips.push(l.required_min_score ? `After “${name}” with ${l.required_min_score}%+` : `After “${name}”`)
  }
  return chips
}
