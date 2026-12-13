import { X } from 'lucide-react'
import type { SectionItem, ModuleRow } from '../api/client'
import { fromInput, toInput, type LessonChoice } from '../lib/lessonRules'
import { Field } from './ui'

export function LessonRules({ lesson, choices, onChange, disabled }: { lesson: SectionItem; choices: LessonChoice[]; onChange: (patch: Partial<SectionItem>) => void; disabled?: boolean }) {
  const others = choices.filter((c) => c.id !== lesson.id)
  return (
    <div className="rules-panel">
      <div className="grid-2">
        <Field label="Opens on" hint="Closed until this date and time. Leave empty to open now">
          <div className="row" style={{ gap: 6 }}>
            <input className="input grow" type="datetime-local" value={toInput(lesson.available_from)} disabled={disabled} onChange={(e) => onChange({ available_from: fromInput(e.target.value) })} aria-label="Activity opens on" />
            {lesson.available_from ? (
              <button type="button" className="icon-btn" onClick={() => onChange({ available_from: null })} aria-label="Clear the opening date">
                <X size={15} />
              </button>
            ) : null}
          </div>
        </Field>
        <Field label="Finish first" hint={others.length ? 'Learners must finish that activity before they can open this one' : 'Save the course first. Then activities you add can be picked here'}>
          <select
            className="select"
            value={lesson.required_item ?? ''}
            disabled={disabled || !others.length}
            onChange={(e) => onChange(e.target.value ? { required_item: Number(e.target.value) } : { required_item: null, required_min_score: null })}
            aria-label="Activity to finish first"
          >
            <option value="">Nothing</option>
            {others.map((c) => (
              <option key={c.id} value={c.id}>
                {c.label}
              </option>
            ))}
          </select>
        </Field>
      </div>
      {lesson.required_item ? (
        <Field label="Minimum score" hint="Percent they must reach on that quiz or game. Empty means finishing it is enough">
          <div className="row" style={{ gap: 6 }}>
            <input
              className="input"
              style={{ width: 96 }}
              type="number"
              min={0}
              max={100}
              inputMode="numeric"
              value={lesson.required_min_score ?? ''}
              disabled={disabled}
              onChange={(e) => onChange({ required_min_score: e.target.value === '' ? null : Math.max(0, Math.min(100, Number(e.target.value))) })}
              aria-label="Minimum score percent"
            />
            <span className="small muted">%</span>
          </div>
        </Field>
      ) : null}
    </div>
  )
}

export function SectionRules({ section, onChange, disabled }: { section: ModuleRow; onChange: (patch: Partial<ModuleRow>) => void; disabled?: boolean }) {
  return (
    <Field label="Section opens on" hint="Every activity in this section stays closed until then. Leave empty to open now">
      <div className="row" style={{ gap: 6 }}>
        <input className="input" style={{ maxWidth: 260 }} type="datetime-local" value={toInput(section.available_from)} disabled={disabled} onChange={(e) => onChange({ available_from: fromInput(e.target.value) })} aria-label="Section opens on" />
        {section.available_from ? (
          <button type="button" className="icon-btn" onClick={() => onChange({ available_from: null })} aria-label="Clear the opening date">
            <X size={15} />
          </button>
        ) : null}
      </div>
    </Field>
  )
}
