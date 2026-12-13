import { FileText, ListChecks, Lock, Package, PlayCircle } from 'lucide-react'
import { Fragment, useState } from 'react'
import type { ActivityType, Options, SectionItem } from '../api/client'
import { ruleChips, type LessonChoice } from '../lib/lessonRules'
import { move } from '../lib/utils'
import { LessonRules } from './LessonRules'
import { RowTools } from './ui'

const TYPE_ICON = { video: PlayCircle, notes: FileText, quiz: ListChecks, custom: Package } as const
const TYPE_ONE: Record<ActivityType, string> = { video: 'Video', quiz: 'Quiz', notes: 'Notes', custom: 'Custom bundle' }
const TYPE_MANY: Record<ActivityType, string> = { video: 'Videos', quiz: 'Quizzes', notes: 'Notes', custom: 'Custom bundles' }

/**
 * A section's activities, in the order learners meet them: reorder, take out, add from the library,
 * and set each one's unlock rules (an opening date, or one to finish first).
 */
export function SectionItems({
  items,
  onChange,
  library,
  choices,
  readOnly,
}: {
  items: SectionItem[]
  onChange: (items: SectionItem[]) => void
  library: Options['activities']
  /** Saved activities that can be picked as "finish first". */
  choices: LessonChoice[]
  readOnly?: boolean
}) {
  const [open, setOpen] = useState<Set<string>>(new Set())
  const setItem = (i: number, patch: Partial<SectionItem>) => onChange(items.map((x, k) => (k === i ? { ...x, ...patch } : x)))
  const byKind = (Object.keys(TYPE_MANY) as ActivityType[]).map((t) => ({ type: t, rows: library.filter((a) => a.type === t) })).filter((g) => g.rows.length)
  const toggle = (key: string) => setOpen((f) => { const n = new Set(f); if (n.has(key)) n.delete(key); else n.add(key); return n })

  return (
    <div className="stack" style={{ gap: 8 }}>
      {items.length === 0 ? <div className="small muted">No activities yet. Add the first one below.</div> : null}
      {items.map((l, i) => {
        const Icon = TYPE_ICON[l.type ?? 'quiz']
        const key = l.id ? `a${l.id}` : `n${i}-${l.activity}`
        const chips = ruleChips(l, choices)
        return (
          <Fragment key={key}>
            <div className="list-row" style={{ flexWrap: 'wrap' }}>
              <span className="tree-n num" aria-hidden>{i + 1}</span>
              <Icon size={17} style={{ color: 'var(--muted)', flex: 'none' }} aria-hidden />
              <span className="grow truncate" style={{ minWidth: 160, fontWeight: 600 }}>{l.title || 'Untitled activity'}</span>
              <span className="small muted">{l.type ? TYPE_ONE[l.type] : ''}</span>
              {l.is_published === false ? <span className="pill draft" title="Learners can't open it until it is published on the Activities page">Draft</span> : null}
              {!readOnly ? (
                <>
                  <button
                    type="button"
                    className={`icon-btn${chips.length ? ' on' : ''}`}
                    aria-pressed={open.has(key)}
                    aria-label={`Rules for ${l.title || `activity ${i + 1}`}`}
                    title={chips.length ? chips.join(' · ') : 'Opening date or an activity to finish first'}
                    onClick={() => toggle(key)}
                  >
                    <Lock size={15} />
                  </button>
                  <RowTools
                    label="activity"
                    onUp={i ? () => onChange(move(items, i, -1)) : undefined}
                    onDown={i < items.length - 1 ? () => onChange(move(items, i, 1)) : undefined}
                    onDelete={() => onChange(items.filter((_, k) => k !== i).map((x) => (l.id && x.required_item === l.id ? { ...x, required_item: null, required_min_score: null } : x)))}
                  />
                </>
              ) : null}
            </div>
            {chips.length && !open.has(key) ? (
              <div className="row small muted" style={{ gap: 6, flexWrap: 'wrap', marginTop: -4 }}>
                {chips.map((t) => (
                  <span key={t} className="pill">{t}</span>
                ))}
              </div>
            ) : null}
            {!readOnly && open.has(key) ? <LessonRules lesson={l} choices={choices} onChange={(p) => setItem(i, p)} /> : null}
          </Fragment>
        )
      })}
      {!readOnly ? (
        <select
          className="select"
          style={{ maxWidth: 340 }}
          value=""
          aria-label="Add an activity"
          disabled={!library.length}
          title={library.length ? undefined : 'Make activities on the Activities page first'}
          onChange={(e) => {
            const a = library.find((x) => x.id === Number(e.target.value))
            if (a) onChange([...items, { activity: a.id, title: a.title, type: a.type, slug: a.slug, is_published: a.is_published }])
          }}
        >
          <option value="">+ Add an activity…</option>
          {byKind.map((g) => (
            <optgroup key={g.type} label={TYPE_MANY[g.type]}>
              {g.rows.map((a) => (
                <option key={a.id} value={a.id}>
                  {a.title}
                  {a.is_published ? '' : ' (draft)'}
                </option>
              ))}
            </optgroup>
          ))}
        </select>
      ) : null}
    </div>
  )
}
