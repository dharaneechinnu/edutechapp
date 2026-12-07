import { ArrowDown, ArrowUp, BookOpen, GripVertical } from 'lucide-react'
import { useState } from 'react'
import { api, type Course } from '../api/client'
import { useToast } from '../lib/toast'
import { move } from '../lib/utils'
import { Drawer, DrawerCancel, Status } from './ui'

/**
 * The order courses appear in the app.
 * Drag a row, or use the arrow buttons (keyboard and screen readers).
 */
export function CourseReorder({ courses, onClose, onSaved }: { courses: Course[]; onClose: () => void; onSaved: () => void }) {
  const start = [...courses].sort((a, b) => a.order - b.order || a.id - b.id)
  const [list, setList] = useState(start)
  const [dragging, setDragging] = useState<number | null>(null)
  const [over, setOver] = useState<number | null>(null)
  const [busy, setBusy] = useState(false)
  const toast = useToast()
  const dirty = list.some((c, i) => c.id !== start[i].id)

  const save = async () => {
    setBusy(true)
    try {
      await api('/cms/courses/reorder/', { method: 'POST', body: { slugs: list.map((c) => c.slug) } })
      toast('Course order saved')
      onSaved()
    } catch (e) {
      toast(e instanceof Error ? e.message : 'Could not save the order')
    } finally {
      setBusy(false)
    }
  }

  const drop = (to: number) => {
    if (dragging !== null && dragging !== to) {
      const next = [...list]
      const [item] = next.splice(dragging, 1)
      next.splice(to, 0, item)
      setList(next)
    }
    setDragging(null)
    setOver(null)
  }

  return (
    <Drawer
      title="Course order"
      onClose={onClose}
      dirty={dirty}
      onSave={dirty && !busy ? save : undefined}
      footer={
        <>
          <DrawerCancel />
          <button className="btn" onClick={save} disabled={!dirty || busy}>
            {busy ? 'Saving…' : 'Save order'}
          </button>
        </>
      }
    >
      <p className="muted" style={{ margin: 0 }}>
        Learners see courses in this order on Home and in the Library. Drag a row, or use the arrows.
      </p>
      <ol className="reorder" aria-label="Courses in app order">
        {list.map((c, i) => (
          <li
            key={c.id}
            draggable
            onDragStart={(e) => {
              setDragging(i)
              e.dataTransfer.effectAllowed = 'move'
            }}
            onDragOver={(e) => {
              e.preventDefault()
              setOver(i)
            }}
            onDragLeave={() => setOver((o) => (o === i ? null : o))}
            onDrop={(e) => {
              e.preventDefault()
              drop(i)
            }}
            onDragEnd={() => {
              setDragging(null)
              setOver(null)
            }}
            className={`${dragging === i ? 'dragging' : ''} ${over === i && dragging !== i ? 'drop-here' : ''}`}
          >
            <GripVertical size={16} className="grip" aria-hidden />
            <span className="num muted reorder-n">{i + 1}</span>
            {c.cover ? <img src={c.cover} alt="" /> : <span className="thumb"><BookOpen size={14} /></span>}
            <span className="grow" style={{ minWidth: 0 }}>
              <span className="truncate" style={{ display: 'block', fontWeight: 600 }}>
                {c.title}
              </span>
              <span className="small muted">{c.tag}</span>
            </span>
            <Status live={c.is_published} />
            <button type="button" className="icon-btn" disabled={i === 0} onClick={() => setList(move(list, i, -1))} aria-label={`Move ${c.title} up`}>
              <ArrowUp size={15} />
            </button>
            <button type="button" className="icon-btn" disabled={i === list.length - 1} onClick={() => setList(move(list, i, 1))} aria-label={`Move ${c.title} down`}>
              <ArrowDown size={15} />
            </button>
          </li>
        ))}
      </ol>
    </Drawer>
  )
}
