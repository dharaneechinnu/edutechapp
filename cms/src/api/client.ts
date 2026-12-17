// Small fetch wrapper for the Curiomate API (staff endpoints live under /api/cms/).

const BASE = (import.meta.env.VITE_API_URL ?? '').replace(/\/$/, '')
const KEY = 'curiomate.cms.auth'

type Tokens = { access: string; refresh: string; user: { name: string; email: string; role?: string; role_label?: string } }

export const auth = {
  get(): Tokens | null {
    try {
      const raw = localStorage.getItem(KEY)
      return raw ? (JSON.parse(raw) as Tokens) : null
    } catch {
      return null
    }
  },
  set(t: Tokens | null) {
    try {
      if (t) localStorage.setItem(KEY, JSON.stringify(t))
      else localStorage.removeItem(KEY)
    } catch {
      /* storage blocked: session stays in memory only */
    }
  },
}

export class ApiError extends Error {
  status: number
  data: unknown
  constructor(status: number, data: unknown) {
    const body = data as { error_id?: string; code?: string } | null
    // The server's schema guard says exactly what to do (run the migrations), so show that instead of the generic 503 line.
    super(body?.code === 'migrations_pending' ? errorText(data) : friendly(status, errorText(data), body?.error_id))
    this.status = status
    this.data = data
  }
}

/** What went wrong and what to do about it, for the error box. */
function friendly(status: number, text: string, ref?: string): string {
  if (status >= 500) return `The server hit an error (${status}${ref ? `, reference ${ref}` : ''}). Try again in a moment; if it keeps happening, ${ref ? `give the reference to the team: it finds the exact error in the backend log` : 'check the backend log'}.`
  if (status === 409 && text) return text
  if (text) return text
  if (status === 401) return 'Your session ended. Sign in again.'
  if (status === 403) return 'Your role cannot do this. Ask a Super admin if you need it.'
  if (status === 404) return 'This item no longer exists. It may have been deleted; refresh the list.'
  if (status === 429) return 'Too many tries. Wait a minute, then try again.'
  return `The request did not work (${status}). Check the form and try again.`
}

/** Turn DRF error bodies into one short readable line. */
function errorText(data: unknown): string {
  if (!data) return ''
  // A Django debug page or proxy error is HTML, not a message for staff.
  if (typeof data === 'string') return data.trimStart().startsWith('<') ? '' : data
  if (Array.isArray(data)) return data.map(errorText).filter(Boolean).join(' ')
  if (typeof data === 'object') {
    const d = data as Record<string, unknown>
    if (typeof d.detail === 'string') return d.detail
    return Object.entries(d)
      .map(([k, v]) => `${k === 'non_field_errors' ? '' : k.replace(/_/g, ' ') + ': '}${errorText(v)}`)
      .join(' · ')
  }
  return String(data)
}

let refreshing: Promise<boolean> | null = null

async function refresh(): Promise<boolean> {
  const t = auth.get()
  if (!t) return false
  refreshing ??= fetch(`${BASE}/api/auth/refresh/`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ refresh: t.refresh }),
  })
    .then(async (r) => {
      if (!r.ok) return false
      const d = await r.json()
      auth.set({ ...t, access: d.access, refresh: d.refresh ?? t.refresh })
      return true
    })
    .catch(() => false)
    .finally(() => setTimeout(() => (refreshing = null)))
  return refreshing
}

export const onSignedOut = { current: () => {} }

export async function api<T = unknown>(path: string, opts: { method?: string; body?: unknown; retry?: boolean } = {}): Promise<T> {
  const { method = 'GET', body, retry = true } = opts
  const t = auth.get()
  const isForm = body instanceof FormData
  const res = await fetch(`${BASE}/api${path}`, {
    method,
    headers: {
      ...(t ? { Authorization: `Bearer ${t.access}` } : {}),
      ...(body && !isForm ? { 'Content-Type': 'application/json' } : {}),
    },
    body: body === undefined ? undefined : isForm ? body : JSON.stringify(body),
  })
  if (res.status === 401 && retry && t) {
    if (await refresh()) return api<T>(path, { ...opts, retry: false })
    auth.set(null)
    onSignedOut.current()
  }
  // A save or delete anywhere in the CMS: views that summarise content (the quality report) reload. The form coach only reads.
  const changed = method !== 'GET' && path.startsWith('/cms/') && !path.startsWith('/cms/auth/') && !path.startsWith('/cms/coach/')
  if (res.status === 204) {
    if (changed) window.dispatchEvent(new Event(CONTENT_CHANGED))
    return undefined as T
  }
  const data = await res.json().catch(() => null)
  if (!res.ok) throw new ApiError(res.status, data)
  if (changed) window.dispatchEvent(new Event(CONTENT_CHANGED))
  return data as T
}

/** Fired on window after any successful CMS save or delete. */
export const CONTENT_CHANGED = 'cms:content-changed'

/** `username` is the staff name or the part of the email before the @; a full email also works. */
export async function login(username: string, password: string) {
  const d = await api<Tokens>('/cms/auth/login/', { method: 'POST', body: { username, password }, retry: false })
  auth.set(d)
  return d
}

// ---------- types ----------

export type Stats = { activities: number; reels: number; likes: number; shares: number; comments: number; learners: number }

/** Other-language text: { ta: { title: '…' } }. English stays in the main fields. */
export type Tr<T> = Record<string, Partial<T>>

export type ActivityType = 'video' | 'notes' | 'quiz' | 'custom'

/** One activity placed in a section, with its unlock rules. Title, type and live state come from the activity. */
export type SectionItem = {
  id?: number
  uid?: string
  /** The activity's id. */
  activity: number
  title?: string
  type?: ActivityType
  slug?: string
  is_published?: boolean
  /** Closed until this date and time. */
  available_from?: string | null
  /** Id of another placement in the same course to finish first, and the percent to reach on it. */
  required_item?: number | null
  required_min_score?: number | null
}
/** A section. One section can sit in several courses; `courses` says which. */
export type ModuleRow = {
  id?: number
  uid?: string
  title: string
  available_from?: string | null
  items: SectionItem[]
  translations?: Tr<{ title: string }>
  courses?: { id: number; slug: string; title: string }[]
}

/** A section on the Sections page. */
export type SectionRow = ModuleRow & { id: number; uid: string; item_count: number; updated: string; created_by_name: string | null; updated_by_name: string | null }

export type Course = {
  id: number
  /** Permanent id, used in CMS addresses (/courses/<uid>/edit). */
  uid: string
  slug: string
  title: string
  tag: string
  level: string
  hours: string
  cover: string | null
  outcomes: string[]
  ideas: string[]
  code_file: string
  code_lines: string[]
  /** in_order: each lesson opens after the one before it. open: every lesson is open unless a rule says otherwise. */
  unlock_mode?: 'in_order' | 'open'
  is_published: boolean
  order: number
  modules: ModuleRow[]
  stats: Stats
  updated: string
  translations?: Tr<{ title: string; tag: string; outcomes: string[]; ideas: string[] }>
  languages?: Record<string, { done: number; total: number }>
}

export type Reel = {
  id: number
  uid: string
  slug: string
  course: string
  course_title: string
  cover: string | null
  topic: string
  title: string
  description: string
  duration: string
  video_url: string
  quiz_question: string
  quiz_options: string[]
  quiz_answer: number
  quiz_why: string
  is_published: boolean
  created: string
  stats: { likes: number; shares: number; comments: number; saves: number; answers: number; correct: number; views: number; completed: number }
}

export type Question = { kind: 'mcq' | 'fill' | 'tf'; prompt: string; code: string[]; before: string; after: string; options: string[]; answer: number; why: string; /** A topic id from Subjects & tags, for suggestions after a miss. */ topic?: number | null }

export type NoteSection = { heading: string; text?: string; highlight?: string; code?: string[] }
export type VideoPart = { duration: string; video_url: string }
export type NotePart = { kind: string; read_time: string; tint: string; sections: NoteSection[]; takeaway: string; ai: string[] }

/** Any activity: a video, notes, a quiz or a custom bundle game. Made once, placed in any section. */
export type Activity = {
  id: number
  uid: string
  slug: string
  title: string
  type: ActivityType
  meta: string
  xp: number
  course: string | null
  course_title?: string | null
  is_published: boolean
  order: number
  /** Videos only. */
  video: VideoPart | null
  /** Notes only. */
  note: NotePart | null
  /** Quizzes only. */
  questions: Question[]
  /** Custom bundle activities only: the catalog bundle it runs, plus its own text and payload. */
  custom?: CustomData | null
  stats: { attempts: number; learners: number; avg_score: number | null; views: number; completed: number; reads: number }
  /** How many sections use it. */
  sections: number
  /** When it was last saved; sent back so a stale copy can't overwrite someone else's save. */
  updated?: string
  translations?: Tr<{ title: string; video_url: string }>
}

/** {language: {key: value}} */
export type LangText = Record<string, Record<string, string>>

/** `game`: also listed in the app's Games tab (it stays a normal activity in its course). */
/** `leaderboard`: a ranked list of best scores in the app, when the bundle's scoring allows one. */
export type CustomData = { bundle: number | null; text: LangText; payload: Record<string, unknown>; game?: boolean; leaderboard?: boolean; bundle_info?: CustomBundle }
/** How a bundle scores, from its manifest (backend/bundles/scoring.py). */
export type BundleScoring = { type: 'percent' | 'points'; max: number; label: string; better: 'higher' | 'lower'; leaderboard: boolean }

export type BundleManifest = {
  id: string
  version: string
  name: string
  description?: string
  entry?: string
  minPlayerVersion?: string
  tags?: string[]
  bundleTranslationKeys?: string[]
  activityTranslationKeys?: string[]
  payloadSchema?: { type?: string; properties?: Record<string, { title?: string; description?: string; type?: string }>; required?: string[] }
  sampleData?: { payload?: Record<string, unknown>; text?: LangText }
}

/** A reusable activity template in the bundle catalog (manifest.json + web files). */
export type CustomBundle = {
  id: number
  uid: string
  name: string
  description: string
  manifest_id: string
  version: string
  tags: string[]
  scoring?: BundleScoring
  url: string
  files: number
  size: number
  activity_count: number
  updated: string
  updated_by_name: string | null
  manifest?: BundleManifest
  text?: LangText
  paths?: string[]
  linked_activities?: { id: number; title: string }[]
}

export type CheckItem = { code: string; message: string }
export type BundleCheck = { valid: boolean; errors: CheckItem[]; warnings: CheckItem[]; info: CheckItem[]; manifest: BundleManifest | null; existing?: { id: number; name: string; version: string } | null }


/** Download a file the API sends (e.g. a bundle .zip) with the signed-in token. */
export async function apiDownload(path: string, filename: string) {
  const t = auth.get()
  const res = await fetch(`${BASE}/api${path}`, { headers: t ? { Authorization: `Bearer ${t.access}` } : {} })
  if (!res.ok) throw new Error('Download failed')
  const url = URL.createObjectURL(await res.blob())
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 2000)
}

export const API_BASE = BASE

export type Comment = { id: number; text: string; is_hidden: boolean; created: string; user_name: string; user_phone: string; reel_slug: string; reel_title: string }

export type Learner = {
  id: number
  phone: string
  name: string
  stage: string
  interests: string[]
  xp: number
  streak: number
  last_active: string | null
  date_joined: string
  is_active: boolean
  is_demo: boolean
  likes: number
  comments: number
  attempts: number
}

export type Notice = { id: number; uid: string; title: string; sub: string; icon: string; link: string; is_published: boolean; created: string; reads: number }

export type Page<T> = { count: number; next: string | null; previous: string | null; results: T[] }

export type Dashboard = {
  days: string[]
  totals: Record<'learners' | 'active_today' | 'courses' | 'reels' | 'activities' | 'likes' | 'shares' | 'comments' | 'attempts', number>
  series: Record<'likes' | 'shares' | 'comments' | 'signups', number[]>
  top_reels: { id: number; slug: string; title: string; course: string; likes: number; shares: number; comments: number }[]
  top_courses: { id: number; slug: string; title: string; learners: number }[]
  recent_comments: Comment[]
}

export type Options = {
  courses: { id: number; slug: string; title: string }[]
  activities: { id: number; slug: string; title: string; type: ActivityType; is_published: boolean; course__slug: string | null }[]
}

export type Language = { id: number; code: string; name: string; native_name: string; is_active: boolean; order: number; default: boolean }

export type Flag = {
  id: number
  key: string
  name: string
  description: string
  enabled: boolean
  audience: 'everyone' | 'learners' | 'staff'
  rollout: number
  platforms: string[]
  min_app_version: string
  testers: string[]
  updated: string
}

export type SmsInfo = { provider: string; updated: string | null; options: { key: string; label: string; ready: boolean }[] }
export type AuthEvent = { id: number; kind: string; label: string; who: string; ip: string | null; user_agent: string; detail: string; created: string }

export type Role = 'super_admin' | 'admin' | 'content_admin' | 'content_viewer'
export const ROLE_LABEL: Record<Role, string> = { super_admin: 'Super admin', admin: 'Admin', content_admin: 'Content admin', content_viewer: 'Content viewer' }

export type Me = {
  id: number
  name: string
  email: string
  role: Role
  role_label: string
  must_change_password: boolean
  areas: Record<string, { read: boolean; write: boolean }>
  access: Record<string, AccessLevel>
  can_create: Role[]
}

/** Per-area access on the Team page. */
export type AccessLevel = 'none' | 'view' | 'admin'
export type AccessOptions = {
  areas: { key: string; label: string; desc: string; max: AccessLevel }[]
  levels: AccessLevel[]
  defaults: Record<Role, Record<string, AccessLevel>>
  fixed_roles: Role[]
}

export type StaffMember = {
  id: number
  name: string
  email: string
  role: Role
  role_label: string
  is_active: boolean
  must_change_password: boolean
  last_login: string | null
  date_joined: string
  created_by_name: string | null
  can_manage: boolean
  access: Record<string, AccessLevel>
  /** Access differs from the role's defaults. */
  custom_access: boolean
}

export type MessageText = { title: string; body: string; button_label: string; dismiss_label: string }

export type InAppMessage = MessageText & {
  id: number
  uid: string
  name: string
  style: 'popup' | 'banner' | 'page'
  trigger: 'app_open' | 'screen' | 'lesson_done' | 'course_done' | 'practice_done' | 'streak'
  trigger_value: string
  button_link: string
  translations: Record<string, Partial<MessageText>>
  icon: string
  image: string | null
  color: 'blue' | 'green' | 'orange' | 'purple'
  audience: 'everyone' | 'learners' | 'guests'
  platforms: string[]
  min_app_version: string
  testers: string[]
  frequency: 'once' | 'daily' | 'always'
  priority: number
  starts_at: string | null
  ends_at: string | null
  is_active: boolean
  status: 'live' | 'scheduled' | 'ended' | 'off'
  stats: { shown: number; clicked: number; dismissed: number; people: number; click_rate: number | null }
  updated: string
}


// ---------- AI ----------

export type AIKind = 'anthropic' | 'openai' | 'deepseek' | 'xai' | 'gemini' | 'mistral' | 'groq' | 'openrouter' | 'custom'
export type AIProvider = {
  id: number
  name: string
  kind: AIKind
  model: string
  base_url: string
  endpoint: string
  has_key: boolean
  key_hint: string
  is_enabled: boolean
  priority: number
  max_output_tokens: number
  timeout_seconds: number
  effort: '' | 'low' | 'medium' | 'high'
  last_test_ok: boolean | null
  last_test_at: string | null
  last_test_message: string
  updated: string
}
export type MentorConfig = {
  is_enabled: boolean
  name: string
  instructions: string
  greeting: string
  suggestions: string[]
  daily_limit: number
  max_message_chars: number
  history_turns: number
  screens: string[]
  all_screens: string[]
  updated: string
}
export type AIUsage = { providers: { provider: string; calls: number; failed: number; input_tokens: number; output_tokens: number; avg_ms: number | null }[]; mentor_today: number; learners_today: number }

// ---------- cohorts ----------

export type CohortSession = { id: number; title: string; description: string; starts_at: string; duration_minutes: number; meeting_url: string; recording_url: string }
export type CohortPost = { id: number; text: string; pinned: boolean; created: string }
export type Cohort = {
  id: number
  uid: string
  name: string
  course: string
  course_title: string
  description: string
  starts_on: string
  ends_on: string
  capacity: number
  join_mode: 'code' | 'closed'
  join_code: string
  mentor_name: string
  community_url: string
  is_active: boolean
  phase: 'upcoming' | 'running' | 'finished'
  week: number | null
  member_count: number
  sessions: CohortSession[]
  posts: CohortPost[]
  updated: string
}
export type CohortMemberRow = { user_id: number; rank: number; name: string; full_name: string; phone: string; done: number; total: number; percent: number; streak: number }

/** GET /cms/reels/analytics/ */
export type ReelAnalytics = {
  days: string[]
  totals: { reels: number; live: number; views: number; likes: number; saves: number; shares: number; comments: number }
  period: { views: number; viewers: number; avg_watch_ms: number; completion: number | null }
  series: { views: number[]; likes: number[]; shares: number[]; comments: number[] }
  top: { id: number; slug: string; title: string; course: string; views: number; likes: number; comments: number; completion: number | null }[]
  activity: { kind: 'like' | 'comment' | 'share'; reel: string; who: string; at: string; text?: string }[]
}

/** One thing a course, section, activity or reel still needs (backend cms/quality.py). */
export type QualityKind = 'course' | 'section' | 'activity' | 'reel'
export type QualityIssue = {
  kind: QualityKind
  id: number
  uid: string
  title: string
  is_published: boolean
  check: string
  severity: 'must' | 'should'
  message: string
}
export type QualityReport = { summary: Record<QualityKind, { must: number; should: number }>; items: QualityIssue[] }

// ---------- connected learning (backend learning/) ----------

export type LinkKind = 'course' | 'activity' | 'reel' | 'path'
export type LinkRelation = 'next' | 'related' | 'practice' | 'prerequisite' | 'alternative' | 'advanced'
export type LinkSurface = 'reel' | 'lesson' | 'quiz_fail' | 'quiz_pass' | 'course_done'
/** One end of a link, described by the server. `missing` when the item was deleted elsewhere. */
export type LinkEnd = { kind: LinkKind; uid: string; id?: string; type?: string | null; title?: string; published?: boolean; route?: string; missing?: boolean }
export type ContentLinkRow = { id: number; uid: string; source: LinkEnd; target: LinkEnd; relation: LinkRelation; order: number; note: string; origin: 'staff' | 'ai' }

export type TopicNode = { id: number; uid: string; name: string; slug: string; order: number; subject: number; parent: number | null; children?: TopicNode[] }
export type SubjectNode = { id: number; uid: string; name: string; slug: string; order: number; topics: TopicNode[] }
export type TagRow = { id: number; name: string; used: number }
export type Taxonomy = { subjects: SubjectNode[]; tags: TagRow[] }
export type Difficulty = '' | 'intro' | 'core' | 'stretch'
export type ContentMetaRow = {
  kind: string; uid: string; description: string; subject: number | null; topic: number | null; subtopic: number | null
  tags: string[]; objectives: string[]; difficulty: Difficulty; audience: 'any' | 'school' | 'college'
  class_from: number | null; class_to: number | null; minutes: number | null
  origin: Record<string, 'ai' | 'staff'>; reviewed: boolean; translations: { language: string; description: string; objectives: string[] }[]; saved: boolean
}

export type PathStepRow = { id?: number; item: LinkEnd; required: boolean; requires: number | null; min_score: number | null }
export type PathAssignmentRow = { id: number; cohort: { id: number; name: string } | null; user: { id: number; name: string } | null }
export type LearningPathRow = {
  id: number; uid: string; slug: string; title: string; description: string; completion: 'all_required' | 'percent'; completion_percent: number
  is_published: boolean; updated: string; steps_count: number | null; assigned_count: number | null
  steps?: PathStepRow[]; assignments?: PathAssignmentRow[]; translations?: { language: string; title: string; description: string }[]; problems?: string[]
}

export type SuggestionKind = 'metadata' | 'links' | 'path' | 'duplicate' | 'notify'
export type SuggestionRow = {
  id: number; kind: SuggestionKind; target: LinkEnd | null; status: 'pending' | 'accepted' | 'edited' | 'rejected' | 'failed'
  payload: Record<string, unknown>; edited_payload: Record<string, unknown> | null; result: Record<string, unknown>
  source: 'cms' | 'mcp'; provider: string; error: string; requested_by: string; decided_by: string; created: string; decided_at: string | null
}

export type InsightLink = { id: number; source: LinkEnd; target: LinkEnd; relation: LinkRelation; shown: number; opened: number; completed: number; ctr: number | null }
export type ConnectedInsights = {
  days: number
  /** A cohort is chosen: "shown" still counts every learner, so there is no open rate. */
  shown_all: boolean
  totals: { shown: number; opened: number; completed: number; ctr: number | null; conversion: number | null }
  surfaces: { surface: LinkSurface; shown: number; opened: number; completed: number }[]
  links: InsightLink[]
  low: InsightLink[]
  paths: { id: number; title: string; learners: number; started: number; completed: number; sampled: boolean }[]
  topics: { topic: string; misses: number; learners: number }[]
}

export type CoachGroup = 'must' | 'should' | 'noise' | 'connect'
export type CoachFinding = { check: string; group: CoachGroup; field: string; message: string }
/** Advice on a form before it is saved. `enabled` false = the `form_coach` flag is off. */
export type CoachResult = ({ enabled: true; score: number } & Record<CoachGroup, CoachFinding[]>) | { enabled: false }
export type CoachForm = 'course' | 'section' | 'video' | 'notes' | 'quiz' | 'game' | 'reel' | 'notification'

/** A suggestion for the content team: something worth doing next. `to` is the CMS page that helps. */
export type Nudge = { key: string; message: string; count: number; to: string }
/** `enabled` false = the `form_coach` flag is off. */
export type NudgesResult = { enabled: false } | { enabled: true; nudges: Nudge[] }
