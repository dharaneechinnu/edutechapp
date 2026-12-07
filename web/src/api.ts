// The Django API, as the learner app uses it. Same endpoints as the mobile app (src/api/endpoints.ts).

/** Empty = same origin (the Vite proxy in development, or a reverse proxy in production). */
const API_URL = (import.meta.env.VITE_API_URL ?? '').trim().replace(/\/$/, '')

// ---------- content types (shapes the API sends) ----------
export type LessonType = 'video' | 'doc' | 'activity'
export type Lesson = {
  id?: number
  title: string
  type: LessonType
  meta: string
  state: 'done' | 'current' | 'locked'
  video?: string | null
  note?: string | null
  exercise?: string | null
}
export type Module = { title: string; lessons: Lesson[] }
export type Course = {
  id: string
  cover?: string | null
  title: string
  tag: string
  lessons: number
  hours: string
  level: string
  done: number
  mix: [number, number, number]
  modules: Module[]
  certificate?: { mode: 'auto' | 'manual'; requires_project: boolean; project_brief: string } | null
  outcomes: string[]
  noteIds: string[]
  ideas: string[]
  code: { file: string; lines: string[] }
}
export type Video = { id: string; title: string; course: string; duration: string; progress: number; url?: string }
export type NoteSection = { heading: string; text?: string; highlight?: string; code?: string[] }
export type Note = {
  course?: string | null
  id: string
  title: string
  kind: string
  meta: string
  read: string
  tint: 'orange' | 'blue' | 'purple'
  sections: NoteSection[]
  takeaway: string
  ai: [string, string]
}
export type Reel = {
  id: string
  course: string
  topic: string
  duration: string
  title: string
  description: string
  quiz: { q: string; options: string[]; answer: number; why: string } | null
  url?: string
  likes?: number
  shares?: number
  comments?: number
  liked?: boolean
}
export type Question =
  | { kind: 'mcq'; q: string; code?: string[]; options: string[]; answer: number; why: string }
  | { kind: 'fill'; q: string; before: string; after: string; options: string[]; answer: number; why: string }
  | { kind: 'tf'; q: string; options: string[]; answer: number; why: string }
export type ExerciseSet = {
  id: string
  title: string
  type: 'quiz' | 'code' | 'cards' | 'web'
  meta: string
  xp: number
  status: string
  questions: Question[]
  bundle_url?: string | null
}
export type Notif = {
  id: string
  group: 'Today' | 'Earlier'
  icon: 'code' | 'flame' | 'reel' | 'play' | 'badge'
  title: string
  sub: string
  time: string
  to: string
  read?: boolean
}

export type Profile = {
  id: number
  phone: string
  name: string
  stage: string
  interests: string[]
  daily_min: number
  reminder: string
  language: string
  xp: number
  streak: number
}
export type Me = Profile & { saved: string[]; liked: string[]; notesRead: string[] }
export type AppLanguage = { code: string; name: string; native_name: string; default?: boolean }

export type Bootstrap = {
  courses: Course[]
  videos: Video[]
  notes: Note[]
  reels: Reel[]
  exercises: ExerciseSet[]
  notifications: Notif[]
  me: Me | null
  lang: string
  languages: AppLanguage[]
  flags: Record<string, boolean>
}

export type CertificateStatus = 'awaiting_project' | 'pending' | 'issued' | 'rejected' | 'revoked'
export type MyCertificate = {
  id: number
  course: string
  course_title: string
  status: CertificateStatus
  code: string | null
  image: string | null
  pdf: string | null
  verify_url: string | null
  issued_at: string | null
  project_brief: string
  project_url: string
  project_note: string
  review_note: string
  completed_at: string
}

export type MentorInfo = { enabled: boolean; name: string; greeting: string; suggestions: string[]; screens: string[]; max_chars: number; remaining_today?: number }
export type MentorContext = { screen?: string; course?: string; lesson?: string; note?: string; video?: string; exercise?: string }
export type MentorChatMessage = { id: number; role: 'user' | 'assistant'; text: string; created: string }
export type MentorConversation = { id: number; title: string; context: MentorContext; updated: string; messages?: MentorChatMessage[] }

export type CohortSessionItem = { id: number; title: string; description: string; starts_at: string; duration_minutes: number; live: boolean; past: boolean; meeting_url: string | null; recording_url: string | null }
export type CohortSummary = {
  id: number
  name: string
  course: string
  course_title: string
  starts_on: string
  ends_on: string
  phase: 'upcoming' | 'running' | 'finished'
  week: number | null
  members: number
  progress: { done: number; total: number; percent: number }
  next_session: CohortSessionItem | null
}
export type CohortDetail = CohortSummary & {
  description: string
  mentor_name: string
  community_url: string | null
  sessions: CohortSessionItem[]
  posts: { id: number; text: string; pinned: boolean; created: string }[]
  leaderboard: { rank: number; name: string; done: number; total: number; percent: number; streak: number; me: boolean }[]
  my_rank: number | null
}
export type CommentItem = { id: number; text: string; name: string; mine: boolean; time: string }
export type XpResult = { xp_earned: number; xp: number; streak: number }

// ---------- session ----------
type Tokens = { access: string; refresh: string }
const TOKEN_KEY = 'curiomate.web.tokens'
const DEVICE_KEY = 'curiomate.web.device'

let tokens: Tokens | null = (() => {
  try {
    const raw = localStorage.getItem(TOKEN_KEY)
    return raw ? (JSON.parse(raw) as Tokens) : null
  } catch {
    return null
  }
})()

export function setTokens(t: Tokens | null) {
  tokens = t
  if (t) localStorage.setItem(TOKEN_KEY, JSON.stringify(t))
  else localStorage.removeItem(TOKEN_KEY)
}
export const hasSession = () => !!tokens
export const refreshToken = () => tokens?.refresh ?? null
/** Called when the server ends the session (refresh refused); the app signs out. */
export const session = { onExpired: () => {} }

const deviceId = (() => {
  let id = localStorage.getItem(DEVICE_KEY)
  if (!id) {
    id = `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 10)}`
    localStorage.setItem(DEVICE_KEY, id)
  }
  return id
})()

let language = 'en'
export const setRequestLanguage = (code: string) => {
  language = code || 'en'
}

export class ApiError extends Error {
  status: number
  constructor(status: number, message: string) {
    super(message)
    this.status = status
  }
}

function messageOf(data: unknown, status: number): string {
  if (data && typeof data === 'object') {
    const d = data as Record<string, unknown>
    if (typeof d.detail === 'string') return d.detail
    const first = Object.values(d)[0]
    if (Array.isArray(first) && typeof first[0] === 'string') return first[0]
  }
  return status >= 500 ? 'Server problem. Try again soon.' : 'Something went wrong.'
}

let refreshing: Promise<boolean> | null = null
function refreshTokens(): Promise<boolean> {
  if (!tokens) return Promise.resolve(false)
  const current = tokens
  refreshing ??= fetch(`${API_URL}/api/auth/refresh/`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ refresh: current.refresh }),
  })
    .then(async (r) => {
      if (!r.ok) return false
      const d = await r.json()
      setTokens({ access: d.access, refresh: d.refresh ?? current.refresh })
      return true
    })
    .catch(() => false)
    .finally(() => setTimeout(() => (refreshing = null), 0))
  return refreshing
}

type Opts = { method?: string; body?: unknown; auth?: boolean; retry?: boolean }

export async function request<T>(path: string, opts: Opts = {}): Promise<T> {
  const { method = 'GET', body, auth = true, retry = true } = opts
  const controller = new AbortController()
  const timer = setTimeout(() => controller.abort(), 20000)
  let res: Response
  try {
    res = await fetch(`${API_URL}/api${path}`, {
      method,
      signal: controller.signal,
      headers: {
        Accept: 'application/json',
        'Accept-Language': language,
        'X-App-Platform': 'web',
        'X-App-Version': '1.0.0',
        'X-Device-Id': deviceId,
        ...(body !== undefined ? { 'Content-Type': 'application/json' } : {}),
        ...(auth && tokens ? { Authorization: `Bearer ${tokens.access}` } : {}),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
    })
  } catch {
    throw new ApiError(0, 'Can’t reach Curiomate. Check your connection.')
  } finally {
    clearTimeout(timer)
  }
  if (res.status === 401 && auth && tokens && retry) {
    if (await refreshTokens()) return request<T>(path, { ...opts, retry: false })
    setTokens(null)
    session.onExpired()
  }
  if (res.status === 204) return undefined as T
  const data = await res.json().catch(() => null)
  if (!res.ok) throw new ApiError(res.status, messageOf(data, res.status))
  return data as T
}

// ---------- endpoints ----------
export const api = {
  requestOtp: (phone: string) =>
    request<{ sent: boolean; length: number; resend_in: number; debug_code?: string }>('/auth/otp/request/', { method: 'POST', body: { phone }, auth: false }),
  verifyOtp: (phone: string, code: string) =>
    request<{ access: string; refresh: string; is_new: boolean; user: Profile }>('/auth/otp/verify/', { method: 'POST', body: { phone, code }, auth: false }),
  logout: (refresh: string) => request<void>('/auth/logout/', { method: 'POST', body: { refresh } }),

  bootstrap: (lang: string) => request<Bootstrap>(`/bootstrap/?lang=${encodeURIComponent(lang)}`),
  updateMe: (patch: Partial<Pick<Profile, 'name' | 'stage' | 'interests' | 'daily_min' | 'reminder' | 'language'>>) =>
    request<Profile>('/me/', { method: 'PATCH', body: patch }),
  deleteMe: () => request<void>('/me/', { method: 'DELETE' }),

  like: (reel: string, liked: boolean) => request<{ liked: boolean; likes: number }>(`/reels/${reel}/like/`, { method: 'POST', body: { liked } }),
  share: (reel: string) => request<{ shares: number }>(`/reels/${reel}/share/`, { method: 'POST' }),
  quiz: (reel: string, answer: number) => request<XpResult & { correct: boolean }>(`/reels/${reel}/quiz/`, { method: 'POST', body: { answer } }),
  comments: (reel: string) => request<{ count: number; results: CommentItem[] }>(`/reels/${reel}/comments/`),
  addComment: (reel: string, text: string) => request<CommentItem>(`/reels/${reel}/comments/`, { method: 'POST', body: { text } }),
  deleteComment: (id: number) => request<void>(`/comments/${id}/`, { method: 'DELETE' }),

  setSaved: (key: string, saved: boolean) => request<{ saved: boolean }>('/saved/', { method: 'POST', body: { key, saved } }),
  noteRead: (note: string) => request<XpResult>(`/notes/${note}/read/`, { method: 'POST' }),
  videoProgress: (video: string, percent: number) => request<XpResult & { percent: number }>(`/videos/${video}/progress/`, { method: 'POST', body: { percent } }),
  attempt: (set: string, answers: number[], seconds: number) =>
    request<XpResult & { score: number; total: number }>(`/exercises/${set}/attempts/`, { method: 'POST', body: { answers, seconds } }),
  attemptWeb: (set: string, score: number, total: number, seconds: number) =>
    request<XpResult & { score: number; total: number }>(`/exercises/${set}/attempts/`, { method: 'POST', body: { score, total, seconds } }),
  lessonDone: (lesson: number) => request<XpResult & { course: string; course_done: boolean }>(`/lessons/${lesson}/done/`, { method: 'POST' }),

  certificates: () => request<{ certificates: MyCertificate[] }>('/certificates/'),
  submitProject: (id: number, url: string, note: string) => request<MyCertificate>(`/certificates/${id}/project/`, { method: 'POST', body: { url, note } }),

  cohorts: () => request<{ cohorts: CohortSummary[] }>('/cohorts/'),
  joinCohort: (code: string) => request<CohortSummary>('/cohorts/join/', { method: 'POST', body: { code } }),
  cohort: (id: number) => request<CohortDetail>(`/cohorts/${id}/`),
  leaveCohort: (id: number) => request<void>(`/cohorts/${id}/leave/`, { method: 'POST' }),

  mentor: () => request<MentorInfo>('/mentor/'),
  mentorChat: (message: string, conversation: number | null, context: MentorContext) =>
    request<{ conversation: number; message: MentorChatMessage; remaining_today: number }>('/mentor/chat/', { method: 'POST', body: { message, conversation, context } }),
  mentorConversations: () => request<{ conversations: MentorConversation[] }>('/mentor/conversations/'),
  mentorConversation: (id: number) => request<MentorConversation>(`/mentor/conversations/${id}/`),
  deleteMentorConversation: (id: number) => request<void>(`/mentor/conversations/${id}/`, { method: 'DELETE' }),

  readNotifications: (body: { ids: string[] } | { all: true }) => request<{ ok: boolean }>('/notifications/read/', { method: 'POST', body }),
}
