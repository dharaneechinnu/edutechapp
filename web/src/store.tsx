import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import { api, hasSession, refreshToken, session, setRequestLanguage, setTokens, type Bootstrap, type Course, type Lesson, type Profile, type XpResult } from './api'

type Status = 'loading' | 'signedOut' | 'ready' | 'error'
export type Theme = 'light' | 'dark' | 'system'

type Learner = { name: string; phone: string; xp: number; streak: number; stage: string; dailyMin: number; language: string }

type Store = {
  status: Status
  error: string
  data: Bootstrap
  me: Learner
  saved: Set<string>
  liked: Set<string>
  notesRead: Set<string>
  notifRead: Set<string>
  theme: Theme
  setTheme: (t: Theme) => void
  toast: (text: string) => void
  toastText: string | null
  reload: () => Promise<void>
  signedIn: (tokens: { access: string; refresh: string }, user: Profile) => Promise<void>
  logOut: () => Promise<void>
  deleteAccount: () => Promise<boolean>
  toggleSave: (key: string) => void
  toggleLike: (reelId: string) => void
  share: (reelId: string) => void
  answerQuiz: (reelId: string, answer: number) => Promise<boolean | null>
  markNoteRead: (noteId: string) => void
  videoProgress: (videoId: string, percent: number) => void
  finishPractice: (setId: string, answers: number[], seconds: number) => Promise<{ score: number; total: number; xp_earned: number } | null>
  finishWebActivity: (setId: string, score: number, total: number, seconds: number) => void
  lessonDone: (lessonId: number | undefined) => void
  readNotification: (id: string) => void
  readAllNotifications: () => void
  saveProfile: (patch: { name?: string; daily_min?: number; stage?: string }) => Promise<void>
}

const empty: Bootstrap = { courses: [], videos: [], notes: [], reels: [], exercises: [], notifications: [], me: null, lang: 'en', languages: [], flags: {} }
const blankMe: Learner = { name: '', phone: '', xp: 0, streak: 0, stage: '', dailyMin: 10, language: 'en' }

const Ctx = createContext<Store | null>(null)

export function useStore() {
  const s = useContext(Ctx)
  if (!s) throw new Error('useStore outside StoreProvider')
  return s
}

const THEME_KEY = 'curiomate.web.theme'

function applyTheme(t: Theme) {
  const dark = t === 'dark' || (t === 'system' && window.matchMedia('(prefers-color-scheme: dark)').matches)
  document.documentElement.dataset.theme = dark ? 'dark' : 'light'
}

export function StoreProvider({ children }: { children: ReactNode }) {
  const [status, setStatus] = useState<Status>(hasSession() ? 'loading' : 'signedOut')
  const [error, setError] = useState('')
  const [data, setData] = useState<Bootstrap>(empty)
  const [me, setMe] = useState<Learner>(blankMe)
  const [saved, setSaved] = useState<Set<string>>(new Set())
  const [liked, setLiked] = useState<Set<string>>(new Set())
  const [notesRead, setNotesRead] = useState<Set<string>>(new Set())
  const [notifRead, setNotifRead] = useState<Set<string>>(new Set())
  const [theme, setThemeState] = useState<Theme>(() => (localStorage.getItem(THEME_KEY) as Theme) || 'system')
  const [toastText, setToastText] = useState<string | null>(null)
  const toastTimer = useRef<number | undefined>(undefined)

  useEffect(() => {
    applyTheme(theme)
    if (theme !== 'system') return
    const mq = window.matchMedia('(prefers-color-scheme: dark)')
    const on = () => applyTheme('system')
    mq.addEventListener('change', on)
    return () => mq.removeEventListener('change', on)
  }, [theme])

  const setTheme = useCallback((t: Theme) => {
    localStorage.setItem(THEME_KEY, t)
    setThemeState(t)
  }, [])

  const toast = useCallback((text: string) => {
    setToastText(text)
    window.clearTimeout(toastTimer.current)
    toastTimer.current = window.setTimeout(() => setToastText(null), 3200)
  }, [])

  const clear = useCallback(() => {
    setData(empty)
    setMe(blankMe)
    setSaved(new Set())
    setLiked(new Set())
    setNotesRead(new Set())
    setNotifRead(new Set())
  }, [])

  const reload = useCallback(async () => {
    if (!hasSession()) {
      setStatus('signedOut')
      return
    }
    try {
      const b = await api.bootstrap(me.language || 'en')
      setData(b)
      setRequestLanguage(b.lang)
      if (b.me) {
        setMe({ name: b.me.name, phone: b.me.phone, xp: b.me.xp, streak: b.me.streak, stage: b.me.stage, dailyMin: b.me.daily_min, language: b.me.language })
        setSaved(new Set(b.me.saved))
        setLiked(new Set(b.me.liked))
        setNotesRead(new Set(b.me.notesRead))
      }
      setNotifRead(new Set(b.notifications.filter((n) => n.read).map((n) => n.id)))
      setStatus('ready')
    } catch (e) {
      if (!hasSession()) {
        setStatus('signedOut')
        return
      }
      setError((e as Error).message)
      setStatus('error')
    }
  }, [me.language])

  // First load, and sign out when the server ends the session.
  useEffect(() => {
    session.onExpired = () => {
      clear()
      setStatus('signedOut')
    }
    if (hasSession()) void reload()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  const signedIn = useCallback(
    async (tokens: { access: string; refresh: string }, user: Profile) => {
      setTokens(tokens)
      setMe((m) => ({ ...m, name: user.name, phone: user.phone, xp: user.xp, streak: user.streak, language: user.language || 'en' }))
      setStatus('loading')
      await reload()
    },
    [reload],
  )

  const logOut = useCallback(async () => {
    const r = refreshToken()
    if (r) await api.logout(r).catch(() => {})
    setTokens(null)
    clear()
    setStatus('signedOut')
  }, [clear])

  const deleteAccount = useCallback(async () => {
    try {
      await api.deleteMe()
    } catch (e) {
      toast((e as Error).message)
      return false
    }
    setTokens(null)
    clear()
    setStatus('signedOut')
    return true
  }, [clear, toast])

  const setXp = useCallback((r: Pick<XpResult, 'xp'> & { streak?: number }) => setMe((m) => ({ ...m, xp: r.xp, streak: r.streak ?? m.streak })), [])
  const quiet = useCallback(<T,>(p: Promise<T>, ok?: (v: T) => void) => {
    p.then((v) => ok?.(v)).catch((e: Error) => toast(e.message))
  }, [toast])

  const flip = (set: Set<string>, key: string) => {
    const next = new Set(set)
    const on = !next.has(key)
    if (on) next.add(key)
    else next.delete(key)
    return { next, on }
  }

  const patchReel = useCallback((id: string, patch: Partial<Bootstrap['reels'][number]>) => {
    setData((d) => ({ ...d, reels: d.reels.map((r) => (r.id === id ? { ...r, ...patch } : r)) }))
  }, [])

  const value = useMemo<Store>(() => {
    const courseById = (id: string): Course | undefined => data.courses.find((c) => c.id === id)
    return {
      status,
      error,
      data,
      me,
      saved,
      liked,
      notesRead,
      notifRead,
      theme,
      setTheme,
      toast,
      toastText,
      reload,
      signedIn,
      logOut,
      deleteAccount,
      toggleSave(key) {
        const { next, on } = flip(saved, key)
        setSaved(next)
        toast(on ? 'Saved to My List' : 'Removed from My List')
        quiet(api.setSaved(key, on))
      },
      toggleLike(reelId) {
        const { next, on } = flip(liked, reelId)
        setLiked(next)
        const reel = data.reels.find((r) => r.id === reelId)
        if (reel?.likes !== undefined) patchReel(reelId, { likes: Math.max(0, reel.likes + (on ? 1 : -1)) })
        quiet(api.like(reelId, on), (r) => patchReel(reelId, { likes: r.likes }))
      },
      share(reelId) {
        const url = `${location.origin}/reels?r=${reelId}`
        void navigator.clipboard?.writeText(url).then(() => toast('Link copied'))
        quiet(api.share(reelId), (r) => patchReel(reelId, { shares: r.shares }))
      },
      async answerQuiz(reelId, answer) {
        try {
          const r = await api.quiz(reelId, answer)
          setXp(r)
          return r.correct
        } catch (e) {
          toast((e as Error).message)
          return null
        }
      },
      markNoteRead(noteId) {
        if (notesRead.has(noteId)) return
        setNotesRead(new Set(notesRead).add(noteId))
        quiet(api.noteRead(noteId), (r) => {
          setXp(r)
          if (r.xp_earned) toast(`+${r.xp_earned} XP`)
        })
      },
      videoProgress(videoId, percent) {
        quiet(api.videoProgress(videoId, Math.round(percent)), (r) => {
          setXp(r)
          setData((d) => ({ ...d, videos: d.videos.map((v) => (v.id === videoId ? { ...v, progress: Math.max(v.progress, r.percent) } : v)) }))
        })
      },
      async finishPractice(setId, answers, seconds) {
        try {
          const r = await api.attempt(setId, answers, seconds)
          setXp(r)
          return r
        } catch (e) {
          toast((e as Error).message)
          return null
        }
      },
      finishWebActivity(setId, score, total, seconds) {
        quiet(api.attemptWeb(setId, score, total, seconds), setXp)
      },
      lessonDone(lessonId) {
        if (!lessonId || lessonId <= 0) return
        quiet(api.lessonDone(lessonId), (r) => {
          setXp(r)
          // Mark the lesson done here so the course page updates without a reload.
          setData((d) => ({
            ...d,
            courses: d.courses.map((c) => (c.id !== r.course ? c : markDone(c, lessonId))),
          }))
          if (r.course_done) {
            const rule = courseById(r.course)?.certificate
            toast(
              !rule
                ? 'Course finished!'
                : rule.mode === 'auto'
                  ? 'Course finished! Your certificate is ready in Certificates'
                  : rule.requires_project
                    ? 'Course finished! Send your project to get the certificate'
                    : 'Course finished! Your certificate is being reviewed',
            )
          }
        })
      },
      readNotification(id) {
        if (notifRead.has(id)) return
        setNotifRead(new Set(notifRead).add(id))
        quiet(api.readNotifications({ ids: [id] }))
      },
      readAllNotifications() {
        setNotifRead(new Set(data.notifications.map((n) => n.id)))
        quiet(api.readNotifications({ all: true }))
      },
      async saveProfile(patch) {
        try {
          const p = await api.updateMe(patch)
          setMe((m) => ({ ...m, name: p.name, stage: p.stage, dailyMin: p.daily_min }))
          toast('Saved')
        } catch (e) {
          toast((e as Error).message)
        }
      },
    }
  }, [status, error, data, me, saved, liked, notesRead, notifRead, theme, setTheme, toast, toastText, reload, signedIn, logOut, deleteAccount, quiet, patchReel, setXp])

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>
}

/** Marks one lesson done and moves "current" to the next open lesson. */
function markDone(c: Course, lessonId: number): Course {
  const target = allLessons(c).find((l) => l.id === lessonId)
  if (!target || target.state === 'done') return c
  const states = allLessons(c).map((l) => (l === target ? 'done' : l.state))
  if (!states.includes('current')) {
    const i = states.findIndex((s) => s !== 'done')
    if (i >= 0) states[i] = 'current'
  }
  let i = 0
  const modules = c.modules.map((m) => ({ ...m, lessons: m.lessons.map((l): Lesson => ({ ...l, state: states[i++] })) }))
  return { ...c, modules, done: states.filter((s) => s === 'done').length }
}

// ---------- helpers used by pages ----------
export const allLessons = (c: Course) => c.modules.flatMap((m) => m.lessons)
export const nextLesson = (c: Course) => allLessons(c).find((l) => l.state === 'current') ?? allLessons(c).find((l) => l.state !== 'done')
export const coursePercent = (c: Course) => (c.lessons ? Math.round((c.done / c.lessons) * 100) : 0)

const LEGACY_EXERCISE: Record<string, string> = { cpp: 'cpp', ds: 'py', da: 'sql' }

/** Where a lesson opens: its CMS link first, then the course's first matching item. */
export function lessonPath(course: Course, l: Lesson, all: Pick<Bootstrap, 'notes' | 'exercises' | 'videos'>): string | null {
  const q = l.id ? `?lesson=${l.id}` : ''
  if (l.type === 'video') {
    const video = l.video ?? all.videos.find((v) => v.course === course.id)?.id
    return video ? `/watch/${video}${q}` : null
  }
  if (l.type === 'doc') {
    const note = l.note ?? course.noteIds[0] ?? all.notes[0]?.id
    return note ? `/notes/${note}${q}` : null
  }
  const ex = l.exercise ?? LEGACY_EXERCISE[course.id] ?? all.exercises[0]?.id
  return ex ? `/practice/${ex}${q}` : null
}

export const lessonVerb = { video: 'Watch', doc: 'Read', activity: 'Practise' } as const
