// Curiomate "route board" world: route green shell, board black with LED amber (board only),
// fare-ticket colours per track. Every fill that carries white text is AA (4.5:1) or better.
/** The streak flame (home top bar): red edge, orange body, yellow core, like a real campfire. Same in light and dark. */
export const fire = { edge: '#E2401C', body: '#FF8A1F', core: '#FFD23F', spark: '#FFF6D6' };

/** The runner on the route line (home): a person's colours, the same in light and dark. */
export const figure = { skin: '#C68B59', hair: '#2B1B12', shirt: '#0A6B4B', shorts: '#26405E', shoe: '#FFB020', sole: '#F4F1E8' };

export const brand = {
  /** Route green: primary actions, done stops, the top bar. White on it is 6.4:1. */
  primary: '#0A6B4B',
  route: '#0A6B4B',
  /** The LED board and its lettering. Amber is only ever drawn on board black. */
  board: '#121416',
  boardLine: '#30353A',
  led: '#FFB020',
  ledDim: '#FFCF73',
  purple: '#5B3CC4',
  /** Deep orange fill (white text 4.9:1). */
  orange: '#A84A06',
  /** Streak flame and LED accents only, never under text. */
  orangeBright: '#FFB020',
  /** Success fill, same family as the route (white text 6.4:1). */
  green: '#0A6B4B',
  red: '#C8322A',
  white: '#FFFFFF',
  ink: '#14171A',
  /** Light page ground behind framed screens (sign-in frame, sidebar sheets). */
  paper: '#F4F6F5',
} as const;

/** Fare-ticket colours, one per track. `on` is the text drawn on `fill` (AA or better). */
export const tickets = {
  pink: { fill: '#B8215A', on: '#FFFFFF', soft: '#FCE4EE', text: '#7A0F3A' },
  blue: { fill: '#1F5FC2', on: '#FFFFFF', soft: '#E2ECFB', text: '#123D80' },
  yellow: { fill: '#F2C230', on: '#2A2000', soft: '#FFF3C8', text: '#5C4600' },
  lilac: { fill: '#5B3CC4', on: '#FFFFFF', soft: '#EEE8FC', text: '#3D2490' },
  orange: { fill: '#A84A06', on: '#FFFFFF', soft: '#FDE9DA', text: '#6E3003' },
} as const;
export type Ticket = (typeof tickets)[keyof typeof tickets];

// Each track keeps its own ticket, like a fare stage; unknown tracks fall back by hash.
const TRACK_TICKET: Record<string, keyof typeof tickets> = {
  'c++': 'blue', dsa: 'blue', java: 'blue',
  python: 'pink', 'data science': 'pink', 'machine learning': 'pink',
  'data analysis': 'yellow', sql: 'yellow',
  'full stack': 'lilac', react: 'lilac', 'git & github': 'lilac',
  'ai engineering': 'orange',
};

export function ticketFor(tag: string): Ticket {
  const named = TRACK_TICKET[tag.trim().toLowerCase()];
  if (named) return tickets[named];
  const all = Object.values(tickets);
  let h = 0;
  for (let i = 0; i < tag.length; i++) h = (h * 31 + tag.charCodeAt(i)) >>> 0;
  return all[h % all.length];
}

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
  /** Background for destructive buttons; white text on it is AA in both themes. */
  dangerFill: string;
  dangerSoft: string;
  navBg: string;
  overlay: string;
  /** Upcoming (dashed) stops on the route. */
  stopUp: string;
};

export const light: Palette = {
  bg: '#FFFFFF',
  surface: '#FFFFFF',
  surface2: '#F1F5F3',
  sel: '#E3F1EB',
  lineSoft: '#E2E8E5',
  line: '#C9D3CE',
  text: '#14171A',
  text2: '#323B38',
  muted: '#4D5955',
  dim: '#5F6B67',
  primaryText: '#0A6B4B',
  purpleText: '#5B3CC4',
  orangeText: '#8F3F05',
  purpleSoft: '#EEE8FC',
  warm: '#FFF4DE',
  warmLine: '#F2D08A',
  warmText: '#6E4300',
  greenSoft: '#E3F1EB',
  greenText: '#0A6B4B',
  danger: '#B42D22',
  dangerFill: '#C8322A',
  dangerSoft: '#FBE6E3',
  navBg: 'rgba(255,255,255,0.98)',
  overlay: 'rgba(10,14,12,0.5)',
  stopUp: '#7A8C85',
};

export const dark: Palette = {
  bg: '#0F1214',
  surface: '#171B1D',
  surface2: '#1E2427',
  sel: '#11301F',
  lineSoft: '#242B2E',
  line: '#343E42',
  text: '#EEF1EE',
  text2: '#CFD6D3',
  muted: '#A3AEAA',
  dim: '#8D9894',
  primaryText: '#5FD1A4',
  purpleText: '#B9A6FF',
  orangeText: '#F2A779',
  purpleSoft: '#221D3A',
  warm: '#2A2110',
  warmLine: '#4A3A17',
  warmText: '#F5C98B',
  greenSoft: '#0F2A20',
  greenText: '#5FD1A4',
  danger: '#FF9A8C',
  dangerFill: '#C8322A',
  dangerSoft: '#3A1A18',
  navBg: 'rgba(15,18,20,0.98)',
  overlay: 'rgba(0,0,0,0.6)',
  stopUp: '#6B7873',
};

/** Mukta Malar covers Tamil and Latin in one family; Doto is only for LED numerals on the board. */
export const font = {
  regular: 'MuktaMalar_400Regular',
  medium: 'MuktaMalar_500Medium',
  semibold: 'MuktaMalar_600SemiBold',
  bold: 'MuktaMalar_700Bold',
  display: 'MuktaMalar_800ExtraBold',
  displayMedium: 'MuktaMalar_700Bold',
  led: 'Doto_900Black',
  mono: 'monospace',
  /** Labels and buttons (shared name with the layout screens). */
  label: 'MuktaMalar_600SemiBold',
  /** Codes, OTP digits and inline code. */
  code: 'monospace',
};

export const radius = { sm: 8, md: 12, lg: 14, xl: 16, pill: 999 };

/** Short route code for a track, as painted on the board: "C++", "Data Science" -> "DS". */
export function routeCode(tag: string) {
  const t = tag.trim();
  if (t.length <= 3) return t.toUpperCase();
  const words = t.split(/[\s&/-]+/).filter(Boolean);
  return (words.length > 1 ? words.map((w) => w[0]).join('').slice(0, 3) : t.slice(0, 2)).toUpperCase();
}
