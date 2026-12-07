import { ImagePlus, Megaphone, Plus } from 'lucide-react'
import { useState } from 'react'
import { api, type InAppMessage, type Language, type MessageText, type Options } from '../api/client'
import { MessagePreview } from '../components/MessagePreview'
import { Confirm, Drawer, DrawerCancel, Empty, Field, Seg, Spinner, StringList, Switch } from '../components/ui'
import { openRow } from '../lib/utils'
import { MESSAGE_COLORS, MESSAGE_ICONS } from '../config/messageLook'
import { useToast } from '../lib/toast'
import { useCan } from '../session/useSession'
import { useData } from '../hooks/useData'
import { useDirty } from '../hooks/useDirty'
import { PageTitle } from '../components/Layout'

const STYLES: { value: InAppMessage['style']; label: string; hint: string }[] = [
  { value: 'popup', label: 'Popup', hint: 'A card in the middle of the screen' },
  { value: 'banner', label: 'Banner', hint: 'A slim card at the top that hides by itself' },
  { value: 'page', label: 'Full page', hint: 'Covers the screen, like a “completed” page' },
]
const TRIGGERS: Record<InAppMessage['trigger'], string> = {
  app_open: 'When the app opens',
  screen: 'When a screen opens',
  lesson_done: 'After a lesson is finished',
  course_done: 'After a course is finished',
  practice_done: 'After a practice is finished',
  streak: 'When the streak reaches…',
}
const SCREENS: Record<string, string> = { home: 'Home', library: 'Library', reels: 'Reels', practice: 'Practise', settings: 'Settings', notifications: 'Notifications' }
const AUDIENCE: Record<InAppMessage['audience'], string> = { everyone: 'Everyone', learners: 'Signed-in learners', guests: 'Not signed in yet' }
const FREQUENCY: Record<InAppMessage['frequency'], string> = { once: 'Once per person', daily: 'At most once a day', always: 'Every time' }
const STATUS: Record<InAppMessage['status'], [string, string]> = { live: ['Live', 'live'], scheduled: ['Scheduled', 'blue'], ended: ['Ended', 'draft'], off: ['Off', 'draft'] }
const PLATFORMS = ['android', 'ios', 'web']
const PLATFORM_LABEL: Record<string, string> = { android: 'Android', ios: 'iOS', web: 'Web' }
const EN = 'en'
const APP_PAGES: [string, string][] = [['/home', 'Home'], ['/library', 'Library'], ['/reels', 'Reels'], ['/streak', 'Streak'], ['/notifications', 'Notifications'], ['/search', 'Search'], ['/settings', 'Settings']]
const TEXT_KEYS: (keyof MessageText)[] = ['title', 'body', 'button_label', 'dismiss_label']

const blank: Partial<InAppMessage> = {
  name: '', style: 'popup', trigger: 'app_open', trigger_value: '', title: '', body: '', button_label: '', button_link: '', dismiss_label: '',
  translations: {}, icon: 'star', image: null, color: 'blue', audience: 'everyone', platforms: [], min_app_version: '', testers: [],
  frequency: 'once', priority: 0, starts_at: null, ends_at: null, is_active: false,
}

/** "Popup · after a course is finished (C++)" */
function when(m: InAppMessage, courses: Options['courses'] = []) {
  const style = STYLES.find((s) => s.value === m.style)?.label
  let t = TRIGGERS[m.trigger].toLowerCase()
  if (m.trigger === 'screen') t = `when ${SCREENS[m.trigger_value] ?? m.trigger_value} opens`
  if (m.trigger === 'streak') t = `at a ${m.trigger_value}-day streak`
  if (m.trigger === 'course_done' && m.trigger_value) t += ` (${courses.find((c) => c.slug === m.trigger_value)?.title ?? m.trigger_value})`
  return `${style} · ${t}`
}

/** ISO from the API ↔ the value a datetime-local input wants (the editor's own time zone). */
const toLocal = (iso: string | null | undefined) => {
  if (!iso) return ''
  const d = new Date(iso)
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16)
}
const fromLocal = (v: string) => (v ? new Date(v).toISOString() : null)

export default function Messages() {
  const toast = useToast()
  const canWrite = useCan('content', true)
  const { data, error, reload, setData } = useData<InAppMessage[]>('/cms/messages/')
  const { data: opts } = useData<Options>('/cms/options/')
  const [editing, setEditing] = useState<Partial<InAppMessage> | null>(null)

  const toggle = async (m: InAppMessage, on: boolean) => {
    setData((d) => d?.map((x) => (x.id === m.id ? { ...x, is_active: on } : x)) ?? d)
    try {
      await api(`/cms/messages/${m.id}/`, { method: 'PATCH', body: { is_active: on } })
      toast(on ? `${m.name} is on` : `${m.name} is off`)
      reload()
    } catch (e) {
      toast((e as Error).message, 'err')
      reload()
    }
  }

  return (
    <>
      <div className="page-head">
        <PageTitle desc={<>Popups, banners and full pages inside the app. Changes reach phones the next time the app opens or refreshes, with no app update.</>}>In-app messages</PageTitle>
        {canWrite ? (
          <button className="btn" onClick={() => setEditing(blank)}>
            <Plus size={17} /> New message
          </button>
        ) : null}
      </div>
      <div className="card">
        {error ? <div className="error-box">{error}</div> : !data ? <Spinner /> : data.length === 0 ? (
          <Empty
            icon={<Megaphone size={30} />}
            title="No messages yet"
            action={canWrite ? <button className="btn sm" onClick={() => setEditing(blank)}><Plus size={15} /> New message</button> : undefined}
          />
        ) : (
          <div className="table-wrap">
            <table className="table">
              <thead>
                <tr>
                  <th>Message</th>
                  <th style={{ textAlign: 'right' }} className="hide-sm">Shown</th>
                  <th style={{ textAlign: 'right' }} className="hide-sm" title="Share of people who tapped the button">Tapped</th>
                  <th>Status</th>
                  {canWrite ? <th style={{ width: 70 }}>On</th> : null}
                </tr>
              </thead>
              <tbody>
                {data.map((m) => (
                  <tr key={m.id} {...openRow(() => setEditing(m))}>
                    <td>
                      <div style={{ fontWeight: 600 }}>{m.name}</div>
                      <div className="small muted">{when(m, opts?.courses)}</div>
                    </td>
                    <td className="num hide-sm" style={{ textAlign: 'right' }}>{m.stats.shown}</td>
                    <td className="num hide-sm" style={{ textAlign: 'right' }}>{m.stats.click_rate === null ? <span className="muted">—</span> : `${m.stats.click_rate}%`}</td>
                    <td>
                      <span className={`pill ${STATUS[m.status][1]}`}>{STATUS[m.status][0]}</span>
                      {m.testers.length && m.status !== 'live' ? <div className="small muted" style={{ marginTop: 2 }}>Testers see it</div> : null}
                    </td>
                    {canWrite ? (
                      <td onClick={(e) => e.stopPropagation()} onKeyDown={(e) => e.stopPropagation()}>
                        <Switch checked={m.is_active} onChange={(v) => toggle(m, v)} label={`${m.name} on`} />
                      </td>
                    ) : null}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
      {editing ? (
        <MessageForm
          readOnly={!canWrite}
          initial={editing}
          opts={opts}
          onClose={() => setEditing(null)}
          onSaved={() => {
            setEditing(null)
            reload()
          }}
        />
      ) : null}
    </>
  )
}

function MessageForm({ initial, opts, onClose, onSaved, readOnly }: { initial: Partial<InAppMessage>; opts: Options | null; onClose: () => void; onSaved: () => void; readOnly?: boolean }) {
  const courses = opts?.courses ?? []
  const toast = useToast()
  const isNew = !initial.id
  const [m, setM] = useState<Partial<InAppMessage>>(structuredClone(initial))
  const [file, setFile] = useState<File | null>(null)
  const [preview, setPreview] = useState<string | null>(initial.image ?? null)
  const [removeImage, setRemoveImage] = useState(false)
  const dirty = useDirty(m) || !!file || removeImage
  const [lang, setLang] = useState(EN)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState<string | null>(null)
  const [confirm, setConfirm] = useState(false)
  const { data: langs } = useData<Language[]>('/cms/languages/')
  const set = (p: Partial<InAppMessage>) => setM((x) => ({ ...x, ...p }))
  const other = lang !== EN
  const extraLangs = (langs ?? []).filter((l) => !l.default && l.is_active)

  /** English, or the other language with English filling any gap (what the app will show). */
  const english: MessageText = { title: m.title ?? '', body: m.body ?? '', button_label: m.button_label ?? '', dismiss_label: m.dismiss_label ?? '' }
  const tr = m.translations?.[lang] ?? {}
  const shown: MessageText = other ? (Object.fromEntries(TEXT_KEYS.map((k) => [k, tr[k] || english[k]])) as MessageText) : english
  const textValue = (k: keyof MessageText) => (other ? tr[k] ?? '' : english[k])
  const setText = (k: keyof MessageText, v: string) =>
    other ? set({ translations: { ...m.translations, [lang]: { ...tr, [k]: v } } }) : set({ [k]: v } as Partial<InAppMessage>)

  const needsValue = m.trigger === 'screen' || m.trigger === 'streak'
  const problems = [
    !m.name?.trim() && 'Name',
    !m.title?.trim() && 'English title',
    needsValue && !m.trigger_value && (m.trigger === 'screen' ? 'Which screen' : 'Streak days'),
    m.button_label?.trim() && !m.button_link?.trim() && 'Button link',
  ].filter(Boolean) as string[]

  const save = async () => {
    setBusy(true)
    setErr(null)
    const fields = {
      ...m,
      testers: (m.testers ?? []).filter((t) => t.trim()),
      trigger_value: m.trigger === 'screen' || m.trigger === 'streak' || m.trigger === 'course_done' ? m.trigger_value : '',
    }
    delete fields.image
    delete fields.stats
    delete fields.status
    let body: unknown = { ...fields, remove_image: removeImage }
    if (file) {
      const fd = new FormData()
      Object.entries(fields).forEach(([k, v]) => fd.append(k, v === null ? '' : typeof v === 'object' ? JSON.stringify(v) : String(v ?? '')))
      fd.append('image', file)
      body = fd
    }
    try {
      await api(isNew ? '/cms/messages/' : `/cms/messages/${m.id}/`, { method: isNew ? 'POST' : 'PATCH', body })
      toast(isNew ? 'Message added' : 'Message saved')
      onSaved()
    } catch (e) {
      setErr((e as Error).message)
    } finally {
      setBusy(false)
    }
  }

  const canSave = !busy && problems.length === 0
  const stats = m.stats
  return (
    <Drawer
      readOnly={readOnly}
      dirty={dirty}
      onSave={canSave ? save : undefined}
      title={isNew ? 'New message' : m.name}
      onClose={onClose}
      footer={
        <>
          {!isNew ? (
            <button className="btn outline" style={{ marginRight: 'auto', color: 'var(--danger)' }} onClick={() => setConfirm(true)}>
              Delete
            </button>
          ) : null}
          <DrawerCancel />
          <button className="btn" onClick={save} disabled={!canSave} title={problems.length ? `Still needed: ${problems.join(', ')}` : undefined}>
            {busy ? 'Saving…' : 'Save'}
          </button>
        </>
      }
    >
      <div className="msg-editor">
        <div className="stack" style={{ gap: 16 }}>
          {!isNew && stats ? (
            <div className="grid grid-3">
              {[
                ['Shown', stats.shown],
                ['People', stats.people],
                ['Tapped', stats.click_rate === null ? '—' : `${stats.click_rate}%`],
              ].map(([k, v]) => (
                <div key={k} className="box" style={{ gap: 2 }}>
                  <div className="stat-label">{k}</div>
                  <div className="stat-value num">{v}</div>
                </div>
              ))}
            </div>
          ) : null}

          <div className="row" style={{ justifyContent: 'space-between' }}>
            <div>
              <div style={{ fontWeight: 600 }}>On</div>
              <div className="small muted">{m.is_active ? 'Learners who match get it' : (m.testers ?? []).some((t) => t.trim()) ? 'Only testers see it' : 'Nobody sees it yet'}</div>
            </div>
            <Switch checked={!!m.is_active} onChange={(v) => set({ is_active: v })} label="Message on" />
          </div>
          <Field label="Name" hint="Only staff see this">
            <input className="input" value={m.name} placeholder="e.g. Diwali offer, 7-day streak" onChange={(e) => set({ name: e.target.value })} />
          </Field>

          <h3 className="section-title">Style</h3>
          <div className="choice-row" role="radiogroup" aria-label="Style">
            {STYLES.map((s) => (
              <button key={s.value} type="button" role="radio" aria-checked={m.style === s.value} className="choice" onClick={() => set({ style: s.value })}>
                <b>{s.label}</b>
                <span>{s.hint}</span>
              </button>
            ))}
          </div>

          <h3 className="section-title">When</h3>
          <div className="grid grid-2">
            <Field label="Show it">
              <select className="select" value={m.trigger} onChange={(e) => set({ trigger: e.target.value as InAppMessage['trigger'], trigger_value: '' })}>
                {Object.entries(TRIGGERS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
              </select>
            </Field>
            {m.trigger === 'screen' ? (
              <Field label="Screen">
                <select className="select" value={m.trigger_value} onChange={(e) => set({ trigger_value: e.target.value })}>
                  <option value="">Pick a screen</option>
                  {Object.entries(SCREENS).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
                </select>
              </Field>
            ) : m.trigger === 'course_done' ? (
              <Field label="Course">
                <select className="select" value={m.trigger_value} onChange={(e) => set({ trigger_value: e.target.value })}>
                  <option value="">Any course</option>
                  {courses.map((c) => <option key={c.slug} value={c.slug}>{c.title}</option>)}
                </select>
              </Field>
            ) : m.trigger === 'streak' ? (
              <Field label="Days in a row">
                <input className="input" inputMode="numeric" value={m.trigger_value} placeholder="7" onChange={(e) => set({ trigger_value: e.target.value.replace(/\D/g, '').slice(0, 4) })} />
              </Field>
            ) : null}
          </div>

          <h3 className="section-title">Text</h3>
          {extraLangs.length ? (
          <div className="row" style={{ flexWrap: 'wrap', justifyContent: 'space-between' }}>
            <Seg
              value={lang}
              onChange={setLang}
              options={[
                { value: EN, label: 'English' },
                ...extraLangs.map((l) => ({ value: l.code, label: l.native_name })),
              ]}
            />
            <span className="small muted">{other ? 'Optional · empty fields show English' : 'Required'}</span>
          </div>
          ) : null}
          <Field label="Title">
            <input className="input" maxLength={80} value={textValue('title')} placeholder={other ? english.title : 'You finished the course!'} onChange={(e) => setText('title', e.target.value)} />
          </Field>
          <Field label="Message" hint={`${textValue('body').length}/400`}>
            <textarea className="textarea" maxLength={400} rows={3} value={textValue('body')} placeholder={other ? english.body : 'Keep the streak going with a 5-minute practice.'} onChange={(e) => setText('body', e.target.value)} />
          </Field>
          <div className="grid grid-2">
            <Field label="Button" hint="Empty = no button">
              <input className="input" maxLength={30} value={textValue('button_label')} placeholder={other ? english.button_label : 'Start practice'} onChange={(e) => setText('button_label', e.target.value)} />
            </Field>
            <Field label="Close button" hint="Empty = “Close” or “Not now”">
              <input className="input" maxLength={30} value={textValue('dismiss_label')} placeholder={other ? english.dismiss_label : 'Not now'} onChange={(e) => setText('dismiss_label', e.target.value)} />
            </Field>
          </div>
          {!other ? (
            <Field label="Button goes to" hint="Pick an app page from the list, or paste a web link starting with https://">
              <input className="input mono" list="app-pages" value={m.button_link} placeholder="/reels" onChange={(e) => set({ button_link: e.target.value.trim() })} />
              <datalist id="app-pages">
                {APP_PAGES.map(([path, label]) => <option key={path} value={path}>{label}</option>)}
                {courses.map((c) => <option key={c.slug} value={`/course/${c.slug}`}>Course: {c.title}</option>)}
                {(opts?.exercises ?? []).map((x) => <option key={x.slug} value={`/exercise/${x.slug}`}>Practice: {x.title}</option>)}
                {(opts?.notes ?? []).map((x) => <option key={x.slug} value={`/note/${x.slug}`}>Note: {x.title}</option>)}
              </datalist>
            </Field>
          ) : null}

          <h3 className="section-title">Look</h3>
          <div className="field">
            <span>Colour</span>
            <div className="row" role="radiogroup" aria-label="Colour">
              {Object.entries(MESSAGE_COLORS).map(([k, c]) => (
                <button key={k} type="button" role="radio" aria-checked={m.color === k} aria-label={c.label} title={c.label} className="color-swatch" style={{ background: c.main }} onClick={() => set({ color: k as InAppMessage['color'] })} />
              ))}
            </div>
          </div>
          <div className="field">
            <span>Icon</span>
            <div className="row" style={{ flexWrap: 'wrap', gap: 6 }} role="radiogroup" aria-label="Icon">
              {Object.entries(MESSAGE_ICONS).map(([k, { label, Icon }]) => (
                <button key={k} type="button" role="radio" aria-checked={m.icon === k} aria-label={label} title={label} className="icon-choice" onClick={() => set({ icon: k })}>
                  {Icon ? <Icon size={18} /> : <span className="small">None</span>}
                </button>
              ))}
            </div>
          </div>
          <div className="row" style={{ alignItems: 'center' }}>
            <label className="thumb" style={{ width: 96, height: 64, borderRadius: 12, cursor: 'pointer', overflow: 'hidden' }} title="Upload a picture">
              {preview ? <img src={preview} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover' }} /> : <ImagePlus size={20} />}
              <input
                type="file"
                accept="image/png,image/jpeg,image/webp"
                hidden
                onChange={(e) => {
                  const f = e.target.files?.[0]
                  if (!f) return
                  setFile(f)
                  setRemoveImage(false)
                  setPreview(URL.createObjectURL(f))
                }}
              />
            </label>
            <div className="grow small muted">Picture (optional). It replaces the icon. A wide image works best.</div>
            {preview ? (
              <button type="button" className="btn ghost sm" style={{ color: 'var(--danger)' }} onClick={() => (setFile(null), setPreview(null), setRemoveImage(!!initial.image))}>
                Remove
              </button>
            ) : null}
          </div>

          <h3 className="section-title">Who and how often</h3>
          <div className="grid grid-2">
            <Field label="Who">
              <select className="select" value={m.audience} onChange={(e) => set({ audience: e.target.value as InAppMessage['audience'] })}>
                {Object.entries(AUDIENCE).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
              </select>
            </Field>
            <Field label="How often">
              <select className="select" value={m.frequency} onChange={(e) => set({ frequency: e.target.value as InAppMessage['frequency'] })}>
                {Object.entries(FREQUENCY).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
              </select>
            </Field>
            <Field label="Start" hint="Empty = now">
              <input className="input" type="datetime-local" value={toLocal(m.starts_at)} onChange={(e) => set({ starts_at: fromLocal(e.target.value) })} />
            </Field>
            <Field label="End" hint="Empty = no end">
              <input className="input" type="datetime-local" value={toLocal(m.ends_at)} onChange={(e) => set({ ends_at: fromLocal(e.target.value) })} />
            </Field>
          </div>
          <details className="more">
            <summary>More options</summary>
            <div className="stack" style={{ gap: 14, marginTop: 12 }}>
              <div className="grid grid-2">
                <Field label="Priority" hint="Higher shows first if two match at once">
                  <input className="input" type="number" min={0} max={100} value={m.priority ?? 0} onChange={(e) => set({ priority: Math.max(0, Math.min(100, Number(e.target.value) || 0)) })} />
                </Field>
                <Field label="Minimum app version" hint="Empty = any">
                  <input className="input" value={m.min_app_version} placeholder="1.2.0" onChange={(e) => set({ min_app_version: e.target.value })} />
                </Field>
              </div>
              <div className="field">
                <span>Phones</span>
                <div className="row" style={{ flexWrap: 'wrap' }}>
                  {PLATFORMS.map((p) => {
                    const on = !m.platforms?.length || m.platforms.includes(p)
                    return (
                      <label key={p} className="row" style={{ gap: 6, fontWeight: 600 }}>
                        <input
                          type="checkbox"
                          checked={on}
                          onChange={() => {
                            const cur = m.platforms?.length ? m.platforms : PLATFORMS
                            const next = on ? cur.filter((x) => x !== p) : [...cur, p]
                            set({ platforms: next.length === PLATFORMS.length ? [] : next })
                          }}
                        />
                        {PLATFORM_LABEL[p]}
                      </label>
                    )
                  })}
                </div>
              </div>
              <Field label="Testers" hint="Their phones get it even while it's off, every time it triggers. Use this to check it first.">
                <StringList value={m.testers ?? []} onChange={(v) => set({ testers: v })} placeholder="98765 43210" addLabel="Add tester" />
              </Field>
            </div>
          </details>
          {err ? <div className="error-box">{err}</div> : null}
          {problems.length && !readOnly ? <div className="small muted">Still needed: {problems.join(', ')}</div> : null}
        </div>

        <div className="msg-preview">
          <h3 className="section-title" style={{ marginBottom: 10 }}>Preview{other ? ` · ${langs?.find((l) => l.code === lang)?.native_name ?? lang}` : ''}</h3>
          <MessagePreview m={m} text={shown} image={preview} />
        </div>
      </div>
      {confirm ? (
        <Confirm
          title="Delete this message?"
          text="Phones stop showing it on their next refresh. Its stats are deleted too."
          onNo={() => setConfirm(false)}
          onYes={async () => {
            await api(`/cms/messages/${m.id}/`, { method: 'DELETE' })
            toast('Message deleted')
            onSaved()
          }}
        />
      ) : null}
    </Drawer>
  )
}
