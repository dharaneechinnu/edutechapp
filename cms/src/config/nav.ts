import {
  Award,
  Bell,
  BookOpen,
  Bot,
  FileText,
  Film,
  Flag,
  Languages,
  LayoutDashboard,
  Megaphone,
  MessageCircle,
  PlayCircle,
  ShieldCheck,
  UserCog,
  Users,
  UsersRound,
  Zap,
} from 'lucide-react'
import type { Area } from '../session/useSession'

export type NavItem = { to: string; label: string; icon: typeof LayoutDashboard; area: Area; desc: string }
export const NAV: { group: string; items: NavItem[] }[] = [
  {
    group: 'Overview',
    items: [{ to: '/', label: 'Dashboard', icon: LayoutDashboard, area: 'dashboard', desc: 'Learners, engagement and content at a glance.' }],
  },
  {
    group: 'Content',
    items: [
      { to: '/courses', label: 'Courses', icon: BookOpen, area: 'content', desc: 'Courses, their modules and lessons, in every language.' },
      { to: '/reels', label: 'Reels', icon: Film, area: 'content', desc: 'Short videos in the Reels feed.' },
      { to: '/activities', label: 'Activities', icon: Zap, area: 'content', desc: 'Quizzes, code exercises, flashcards and interactive lessons.' },
      { to: '/certificates', label: 'Certificates', icon: Award, area: 'content', desc: 'Certificate designs and the certificates learners have earned.' },
      { to: '/videos', label: 'Videos', icon: PlayCircle, area: 'content', desc: 'Every lesson video across all courses.' },
      { to: '/notes', label: 'Notes', icon: FileText, area: 'content', desc: 'Lesson notes and cheat sheets.' },
    ],
  },
  {
    group: 'People',
    items: [
      { to: '/learners', label: 'Learners', icon: Users, area: 'learners', desc: 'Everyone who has signed up, with their progress.' },
      { to: '/cohorts', label: 'Cohorts', icon: UsersRound, area: 'content', desc: 'Batches with their own schedule, sessions and join codes.' },
      { to: '/comments', label: 'Comments', icon: MessageCircle, area: 'comments', desc: 'Review and moderate learner comments.' },
    ],
  },
  {
    group: 'Engagement',
    items: [
      { to: '/notifications', label: 'Notifications', icon: Bell, area: 'content', desc: 'Notifications shown in the app’s inbox.' },
      { to: '/messages', label: 'In-app messages', icon: Megaphone, area: 'content', desc: 'Popups, banners and full-page messages, with targeting.' },
      { to: '/ai-mentor', label: 'AI mentor', icon: Bot, area: 'content', desc: 'The mentor’s persona, AI providers and usage.' },
    ],
  },
  {
    group: 'Settings',
    items: [
      { to: '/team', label: 'Team', icon: UserCog, area: 'team', desc: 'Staff accounts and what each role can do.' },
      { to: '/flags', label: 'Feature flags', icon: Flag, area: 'settings', desc: 'Turn app features on or off without a release.' },
      { to: '/languages', label: 'Languages', icon: Languages, area: 'settings', desc: 'Languages learners can pick, and translation progress.' },
      { to: '/security', label: 'Login & security', icon: ShieldCheck, area: 'settings', desc: 'How learners sign in, OTP and SMS settings.' },
    ],
  },
]
export const ALL = NAV.flatMap((g) => g.items.map((i) => ({ ...i, group: g.group })))

export function matchRoute(pathname: string) {
  return ALL.find((i) => (i.to === '/' ? pathname === '/' : pathname === i.to || pathname.startsWith(`${i.to}/`)))
}
