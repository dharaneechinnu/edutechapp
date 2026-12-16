import {
  Bell,
  BookOpen,
  Bot,
  Layers,
  Film,
  Flag,
  LayoutDashboard,
  Megaphone,
  Package,
  Route,
  Sparkles,
  Tags,
  MessageCircle,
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
      { to: '/courses', label: 'Courses', icon: BookOpen, area: 'content', desc: 'Courses and their sections, in every language.' },
      { to: '/sections', label: 'Sections', icon: Layers, area: 'content', desc: 'Sections group activities. One section can be used in many courses.' },
      { to: '/reels', label: 'Reels', icon: Film, area: 'content', desc: 'Short videos in the Reels feed.' },
      { to: '/activities', label: 'Activities', icon: Zap, area: 'content', desc: 'Videos, quizzes, notes and custom games. Make each once, use it in any section.' },
      { to: '/paths', label: 'Learning paths', icon: Route, area: 'content', desc: 'Routes through items from any course, assigned to cohorts.' },
      { to: '/suggestions', label: 'AI suggestions', icon: Sparkles, area: 'content', desc: 'What the AI assistant proposed, to accept, trim or reject. Needs the ai_suggestions flag.' },
      { to: '/taxonomy', label: 'Subjects & tags', icon: Tags, area: 'content', desc: 'The subjects, topics and tags editors pick from to say what each item is about.' },
      { to: '/bundles', label: 'Bundles', icon: Package, area: 'content', desc: 'Reusable activity templates (custom bundles). Upload once, use for any topic.' },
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
      { to: '/security', label: 'Login & security', icon: ShieldCheck, area: 'settings', desc: 'How learners sign in, OTP and SMS settings.' },
    ],
  },
]
export const ALL = NAV.flatMap((g) => g.items.map((i) => ({ ...i, group: g.group })))

export function matchRoute(pathname: string) {
  return ALL.find((i) => (i.to === '/' ? pathname === '/' : pathname === i.to || pathname.startsWith(`${i.to}/`)))
}
