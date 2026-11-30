export const brand = {
  primary: '#2F5BEA',
  purple: '#7A5AF8',
  orange: '#DC6803',
  orangeBright: '#F79009',
  green: '#12B76A',
  red: '#E31B54',
  white: '#FFFFFF',
  ink: '#0B1220',
} as const;

export type Palette = {
  bg: string;
  surface: string;
  surface2: string;
  sel: string;
  lineSoft: string;
  line: string;
  text: string;
  text2: string;
  muted: string;
  dim: string;
  primaryText: string;
  purpleText: string;
  orangeText: string;
  purpleSoft: string;
  warm: string;
  warmLine: string;
  warmText: string;
  greenSoft: string;
  greenText: string;
  danger: string;
  dangerSoft: string;
  navBg: string;
  overlay: string;
};

export const light: Palette = {
  bg: '#F5F7FA',
  surface: '#FFFFFF',
  surface2: '#EEF1F6',
  sel: '#EEF3FF',
  lineSoft: '#E4E7EC',
  line: '#D0D5DD',
  text: '#101828',
  text2: '#344054',
  muted: '#475467',
  dim: '#5E6878',
  primaryText: '#2F5BEA',
  purpleText: '#6941C6',
  orangeText: '#B54708',
  purpleSoft: '#F4F3FF',
  warm: '#FFF6ED',
  warmLine: '#FEDDB8',
  warmText: '#93370D',
  greenSoft: '#DCFAE6',
  greenText: '#067647',
  danger: '#C2341E',
  dangerSoft: '#FDE4E0',
  navBg: 'rgba(255,255,255,0.97)',
  overlay: 'rgba(5,8,18,0.5)',
};

export const dark: Palette = {
  bg: '#0B1220',
  surface: '#141C2F',
  surface2: '#1A2338',
  sel: '#17244A',
  lineSoft: '#222C44',
  line: '#2E3A57',
  text: '#F2F4F7',
  text2: '#D0D5DD',
  muted: '#98A2B3',
  dim: '#85909F',
  primaryText: '#8AA4FF',
  purpleText: '#B9A6FF',
  orangeText: '#FDB022',
  purpleSoft: '#221D45',
  warm: '#2A1F12',
  warmLine: '#4A3517',
  warmText: '#F5C98B',
  greenSoft: '#0E2A20',
  greenText: '#47CD89',
  danger: '#FF8A7A',
  dangerSoft: '#3A1A18',
  navBg: 'rgba(11,18,32,0.97)',
  overlay: 'rgba(0,0,0,0.6)',
};

export const font = {
  regular: 'Inter_400Regular',
  medium: 'Inter_500Medium',
  semibold: 'Inter_600SemiBold',
  bold: 'Inter_700Bold',
  display: 'SpaceGrotesk_700Bold',
  displayMedium: 'SpaceGrotesk_600SemiBold',
};

export const radius = { sm: 10, md: 14, lg: 20, xl: 24, pill: 999 };
