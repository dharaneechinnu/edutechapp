import type { ContentLink, GameScoring, ItemMeta, LearningPath, WeakTopic, Course, ExerciseSet, Note, Notif, Reel, Video } from '@/data/content';
import { request } from './client';

export type Profile = {
  id: number;
  phone: string;
  name: string;
  stage: string;
  interests: string[];
  daily_min: number;
  reminder: string;
  language: string;
  xp: number;
  streak: number;
  /** Show my first name on game leaderboards (servers before game leaderboards don't send it). */
  on_leaderboards?: boolean;
};

/** My place by total score across all games, against everyone who shows (the top bar chip). */
export type GameRank = { rank: number; players: number; points: number; games: number; badges?: string[]; new_badges?: string[] };

/** What the server says after a finished game: my best, where it ranks, and my new overall place. */
export type GameResult = { score: number; best: number; previous: number | null; new_best: boolean; rank: number; players: number; overall?: GameRank | null };

export type GameBoard = {
  game: { id: string; title: string };
  scoring: GameScoring;
  top: { rank: number; name: string; score: number; me: boolean }[];
  me: { score: number; plays: number; hidden: boolean; rank: number; players: number } | null;
  players: number;
};

export type Bootstrap = {
  courses: Course[];
  videos: Video[];
  notes: Note[];
  reels: Reel[];
  exercises: ExerciseSet[];
  notifications: Notif[];
  me: (Profile & { saved: string[]; liked: string[]; notesRead: string[]; paths?: LearningPath[]; weakTopics?: WeakTopic[]; gameScores?: Record<string, number>; gameRank?: GameRank | null }) | null;
  lang: string;
  languages: AppLanguage[];
  flags: Record<string, boolean>;
  /** In-app popups, banners and full pages set up in the CMS. */
  messages?: InAppMessage[];
  /** Connections for next-step suggestions (servers before connected learning don't send it). */
  links?: ContentLink[];
  /** What each item is about (subject, topic, tags…), keyed "kind:id". */
  meta?: Record<string, ItemMeta>;
};

export type MessageTrigger = 'app_open' | 'screen' | 'lesson_done' | 'course_done' | 'practice_done' | 'streak';
export type InAppMessage = {
  id: string;
  style: 'popup' | 'banner' | 'page';
  trigger: MessageTrigger;
  trigger_value: string;
  title: string;
  body: string;
  button_label: string;
  button_link: string;
  dismiss_label: string;
  icon: string;
  image: string | null;
  color: 'blue' | 'green' | 'orange' | 'purple';
  frequency: 'once' | 'daily' | 'always';
  priority: number;
  /** Shown only because this phone number is a tester (the message is off or scheduled). */
  test: boolean;
};

export type CertificateStatus = 'awaiting_project' | 'pending' | 'issued' | 'rejected' | 'revoked';
export type MyCertificate = {
  id: number;
  course: string;
  course_title: string;
  status: CertificateStatus;
  /** Only once issued. */
  code: string | null;
  image: string | null;
  pdf: string | null;
  verify_url: string | null;
  issued_at: string | null;
  project_brief: string;
  project_url: string;
  project_note: string;
  /** Why it was sent back or revoked. */
  review_note: string;
  completed_at: string;
};

export type MentorInfo = { enabled: boolean; name: string; greeting: string; suggestions: string[]; screens: string[]; max_chars: number; remaining_today?: number };
export type MentorContext = { screen?: string; course?: string; lesson?: string; note?: string; video?: string; exercise?: string };
export type MentorChatMessage = { id: number; role: 'user' | 'assistant'; text: string; created: string };
export type MentorConversation = { id: number; title: string; context: MentorContext; updated: string; messages?: MentorChatMessage[] };

export type CohortSessionItem = { id: number; title: string; description: string; starts_at: string; duration_minutes: number; live: boolean; past: boolean; meeting_url: string | null; recording_url: string | null };
export type CohortSummary = {
  id: number;
  name: string;
  course: string;
  course_title: string;
  starts_on: string;
  ends_on: string;
  phase: 'upcoming' | 'running' | 'finished';
  week: number | null;
  members: number;
  progress: { done: number; total: number; percent: number };
  next_session: CohortSessionItem | null;
};
export type CohortDetail = CohortSummary & {
  description: string;
  mentor_name: string;
  community_url: string | null;
  sessions: CohortSessionItem[];
  posts: { id: number; text: string; pinned: boolean; created: string }[];
  leaderboard: { rank: number; name: string; done: number; total: number; percent: number; streak: number; me: boolean }[];
  my_rank: number | null;
};

export type AppLanguage = { code: string; name: string; native_name: string; default?: boolean };

export type CommentItem = { id: number; text: string; name: string; mine: boolean; time: string };
type XpResult = { xp_earned: number; xp: number; streak: number };

export const api = {
  requestOtp: (phone: string) =>
    request<{ sent: boolean; length: number; resend_in: number; debug_code?: string }>('/auth/otp/request/', { method: 'POST', body: { phone }, auth: false }),
  verifyOtp: (phone: string, code: string) =>
    request<{ access: string; refresh: string; is_new: boolean; user: Profile }>('/auth/otp/verify/', { method: 'POST', body: { phone, code }, auth: false }),

  /** Feature flags alone: small, asked first on every launch and app open. */
  flags: () => request<{ flags: Record<string, boolean> }>('/flags/'),
  bootstrap: (lang: string) => request<Bootstrap>(`/bootstrap/?lang=${encodeURIComponent(lang)}`),
  logout: (refresh: string) => request<void>('/auth/logout/', { method: 'POST', body: { refresh } }),
  updateMe: (patch: Partial<Pick<Profile, 'name' | 'stage' | 'interests' | 'daily_min' | 'reminder' | 'language' | 'on_leaderboards'>>) =>
    request<Profile>('/me/', { method: 'PATCH', body: patch }),
  deleteMe: () => request<void>('/me/', { method: 'DELETE' }),

  like: (reel: string, liked: boolean) => request<{ liked: boolean; likes: number }>(`/reels/${reel}/like/`, { method: 'POST', body: { liked } }),
  share: (reel: string) => request<{ shares: number }>(`/reels/${reel}/share/`, { method: 'POST' }),
  /** One watch of a reel, sent when the learner leaves it (see reels/useWatchTracker). */
  reelView: (reel: string, body: { watched_ms: number; duration_ms: number; completed: boolean }) =>
    request<void>(`/reels/${reel}/view/`, { method: 'POST', body }),
  quiz: (reel: string, answer: number) => request<XpResult & { correct: boolean }>(`/reels/${reel}/quiz/`, { method: 'POST', body: { answer } }),
  comments: (reel: string) => request<{ count: number; results: CommentItem[] }>(`/reels/${reel}/comments/`),
  addComment: (reel: string, text: string) => request<CommentItem>(`/reels/${reel}/comments/`, { method: 'POST', body: { text } }),
  deleteComment: (id: number) => request<void>(`/comments/${id}/`, { method: 'DELETE' }),

  setSaved: (key: string, saved: boolean) => request<{ saved: boolean }>('/saved/', { method: 'POST', body: { key, saved } }),
  noteRead: (note: string) => request<XpResult>(`/notes/${note}/read/`, { method: 'POST' }),
  videoProgress: (video: string, percent: number) => request<XpResult & { percent: number }>(`/videos/${video}/progress/`, { method: 'POST', body: { percent } }),
  /** The server grades the answers; the app's own score is only for showing the result. */
  attempt: (set: string, answers: number[], seconds: number) =>
    request<XpResult & { score: number; total: number }>(`/exercises/${set}/attempts/`, { method: 'POST', body: { answers, seconds } }),
  /** Interactive activities report their own score; the server gives XP for finishing, once. */
  /** `points`: a points game's own score; `status`: only a finished play can set a best score. */
  attemptWeb: (set: string, score: number, total: number, seconds: number, extra: { points?: number; status?: 'completed' | 'expired' | 'abandoned' } = {}) =>
    request<XpResult & { score: number; total: number; game?: GameResult }>(`/exercises/${set}/attempts/`, { method: 'POST', body: { score, total, seconds, ...extra } }),
  leaderboard: (game: string) => request<GameBoard>(`/games/${encodeURIComponent(game)}/leaderboard/`),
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
  messages: () => request<{ messages: InAppMessage[] }>('/messages/'),
  messageEvent: (id: string, kind: 'shown' | 'clicked' | 'dismissed') => request<{ ok: boolean }>(`/messages/${id}/events/`, { method: 'POST', body: { kind } }),
  /** Next-step suggestions: opened / completed taps, and how often each was shown (a count). */
  recEvents: (body: { events?: { link: string; surface: string; event: 'opened' | 'completed' }[]; shown?: { link: string; surface: string; n: number }[] }) =>
    request<{ saved: number }>('/recs/events/', { method: 'POST', body }),
  readNotifications: (body: { ids: string[] } | { all: true }) => request<{ ok: boolean }>('/notifications/read/', { method: 'POST', body }),
};
