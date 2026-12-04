/**
 * Curiomate design language: "a field notebook for people learning to code".
 * Warm paper and ink, one vermilion signal colour, pine for the AI mentor, ochre for notes.
 * Instrument Serif for headlines, IBM Plex Sans for reading, IBM Plex Mono for labels, numbers and code.
 * Hairline rules instead of drop shadows; small corner radii.
 */
export const brand = {
  /** Signal vermilion: progress, active states, the Practise button. */
  primary: '#E4572E',
  /** Pine: the AI mentor and interactive activities. */
  purple: '#24614F',
  /** Ochre: notes and documents. */
  orange: '#B7791F',
  orangeBright: '#E3A32B',
  green: '#3F8F5A',
  red: '#C2362B',
  white: '#FFFFFF',
  ink: '#17160F',
  paper: '#F2EFE6',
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
  bg: '#F2EFE6',
  surface: '#FAF8F2',
  surface2: '#EAE6DA',
  sel: '#F8E3D9',
  lineSoft: '#E0DBCD',
  line: '#C9C2B1',
  text: '#17160F',
  text2: '#3B382E',
  muted: '#5F5A4D',
  dim: '#7A7466',
  primaryText: '#B23C18',
  purpleText: '#1F5A4A',
  orangeText: '#8A5708',
  purpleSoft: '#DDE9E2',
  warm: '#F5EAD2',
  warmLine: '#E6D2A6',
  warmText: '#6B4407',
  greenSoft: '#DCEADB',
  greenText: '#2B6A3F',
  danger: '#B3261E',
  dangerSoft: '#F5DCD5',
  navBg: 'rgba(250,248,242,0.97)',
  overlay: 'rgba(23,22,15,0.45)',
};

export const dark: Palette = {
  bg: '#13120E',
  surface: '#1C1B16',
  surface2: '#26241D',
  sel: '#3A231A',
  lineSoft: '#2C2A22',
  line: '#3F3C31',
  text: '#F1ECDF',
  text2: '#D9D3C3',
  muted: '#A8A291',
  dim: '#8F8978',
  primaryText: '#FF8A5C',
  purpleText: '#80C9B0',
  orangeText: '#EBB54D',
  purpleSoft: '#1B2B25',
  warm: '#2A2215',
  warmLine: '#4A3A1C',
  warmText: '#EFC77A',
  greenSoft: '#18281C',
  greenText: '#86CF99',
  danger: '#FF8A7A',
  dangerSoft: '#3A1A16',
  navBg: 'rgba(19,18,14,0.97)',
  overlay: 'rgba(0,0,0,0.62)',
};

/**
 * One family, chosen for a reason: Atkinson Hyperlegible Next (Braille Institute) keeps easily confused
 * characters distinct (0/O, 1/l/I, rn/m), which matters to people learning to read and write code,
 * often on small, low-cost phones. Headlines use its ExtraBold; there is no second display face.
 * Its mono sibling is used only for real code, never as decoration.
 */
export const font = {
  regular: 'AtkinsonHyperlegibleNext_400Regular',
  medium: 'AtkinsonHyperlegibleNext_500Medium',
  semibold: 'AtkinsonHyperlegibleNext_600SemiBold',
  bold: 'AtkinsonHyperlegibleNext_700Bold',
  /** Headlines and big numbers. */
  display: 'AtkinsonHyperlegibleNext_800ExtraBold',
  /** Short labels, counts and metadata. */
  label: 'AtkinsonHyperlegibleNext_600SemiBold',
  /** Code only: snippets, editors, exercises. */
  code: 'AtkinsonHyperlegibleMono_400Regular',
  codeBold: 'AtkinsonHyperlegibleMono_600SemiBold',
};

export const radius = { sm: 6, md: 10, lg: 12, xl: 14, pill: 999 };
