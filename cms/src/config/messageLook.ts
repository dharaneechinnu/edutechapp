import { Award, Bell, BookOpen, Gift, Heart, Star, TrendingUp, Zap, type LucideIcon } from 'lucide-react'
import type { InAppMessage } from '../api/client'

/** Same icon names the app uses (Feather), drawn with the matching Lucide icon. */
export const MESSAGE_ICONS: Record<string, { label: string; Icon: LucideIcon | null }> = {
  none: { label: 'None', Icon: null },
  award: { label: 'Trophy', Icon: Award },
  star: { label: 'Star', Icon: Star },
  zap: { label: 'Flash', Icon: Zap },
  gift: { label: 'Gift', Icon: Gift },
  bell: { label: 'Bell', Icon: Bell },
  'book-open': { label: 'Book', Icon: BookOpen },
  heart: { label: 'Heart', Icon: Heart },
  'trending-up': { label: 'Growth', Icon: TrendingUp },
}

/** The app's brand colours for each choice (light theme). */
export const MESSAGE_COLORS: Record<InAppMessage['color'], { main: string; soft: string; label: string }> = {
  blue: { main: '#2F5BEA', soft: '#EEF3FF', label: 'Blue' },
  green: { main: '#12B76A', soft: '#ECFDF3', label: 'Green' },
  orange: { main: '#F79009', soft: '#FFF6E7', label: 'Orange' },
  purple: { main: '#7A5AF8', soft: '#F4F3FF', label: 'Purple' },
}
