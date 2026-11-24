// The Uni Life brand kit, V3 "Darkroom & Paper" (9 Nov 2026): everything sits
// on paper, faded print inks, one colour per screen. Full-bleed means an
// invitation; a Polaroid means something kept.
//   Fraunces             the book's voice: titles and prompts
//   Bricolage Grotesque  the app talking: buttons, labels, body
//   Caveat               the student, one line per screen
//   Courier Prime        stamps, dates, tickets

export const C = {
  paper: '#F3EDE1',
  sheet: '#FBF8F2',
  ink: '#1F1B18',
  muted: '#76695C',
  dim: '#B5A996',
  dot: '#DDD3C2',
  line: '#E2D8C6',
  grey: '#E7DFD1',
  graphite: '#76695C',
  blue: '#3346C9',
  pink: '#E8577F',
  yellow: '#F4C94A',
  mint: '#43A781',
  tangerine: '#EC7634',
  grape: '#7D60D3',
  gold: '#C8A45A',
  tape: 'rgba(236,218,163,0.82)',
  // Old print: dates and stamps, the film date imprint, airmail stripes, ruled lines.
  sepia: '#9C6B3C',
  imprint: '#F2862E',
  airmail: '#CF4A3F',
  ruleBlue: '#C9D3E6',
  margin: '#E0897C',
} as const;

export type InkName = 'blue' | 'pink' | 'yellow' | 'mint' | 'tangerine' | 'grape' | 'grey' | 'gold';

export const INK: Record<InkName, { bg: string; fg: string; label: string }> = {
  blue: { bg: C.blue, fg: C.sheet, label: 'Biro blue' },
  pink: { bg: C.pink, fg: C.ink, label: 'Bubblegum' },
  yellow: { bg: C.yellow, fg: C.ink, label: 'Highlighter' },
  mint: { bg: C.mint, fg: C.ink, label: 'Mint' },
  tangerine: { bg: C.tangerine, fg: C.ink, label: 'Tangerine' },
  grape: { bg: C.grape, fg: C.sheet, label: 'Ditto purple' },
  grey: { bg: C.grey, fg: C.graphite, label: 'Grey ink' },
  gold: { bg: '#E3C27A', fg: C.ink, label: 'Gold' },
};

export const F = {
  regular: 'BricolageGrotesque_500Medium',
  medium: 'BricolageGrotesque_500Medium',
  semi: 'BricolageGrotesque_600SemiBold',
  bold: 'BricolageGrotesque_700Bold',
  black: 'BricolageGrotesque_800ExtraBold',
  hand: 'Caveat_700Bold',
  book: 'Fraunces_600SemiBold',
  bookBold: 'Fraunces_700Bold',
  stamp: 'CourierPrime_700Bold',
  // Scene faces, never for app chrome: fashion's magazine serif and gaming's pixel font.
  serif: 'PlayfairDisplay_900Black',
  serifItalic: 'PlayfairDisplay_900Black_Italic',
  serifLight: 'PlayfairDisplay_400Regular_Italic',
  pixel: 'PressStart2P_400Regular',
  // Monospace left the kit in V2. The keys stay so old call sites still
  // compile; they now render as small bold labels.
  mono: 'BricolageGrotesque_700Bold',
  monoBold: 'BricolageGrotesque_700Bold',
} as const;

// Radii and the type scale, so screens stop inventing their own.
export const R = { tile: 18, card: 24, pill: 999 } as const;
export const T = {
  display: { fontFamily: F.book, fontSize: 52, lineHeight: 52, letterSpacing: -1.5 },
  title: { fontFamily: F.book, fontSize: 34, lineHeight: 37, letterSpacing: -0.8 },
  section: { fontFamily: F.black, fontSize: 20, lineHeight: 24, letterSpacing: -0.4 },
  body: { fontFamily: F.medium, fontSize: 16, lineHeight: 22 },
  secondary: { fontFamily: F.medium, fontSize: 14, lineHeight: 19 },
  label: { fontFamily: F.bold, fontSize: 12, lineHeight: 16, letterSpacing: 1.5, textTransform: 'uppercase' as const },
  stamp: { fontFamily: F.stamp, fontSize: 13, lineHeight: 16, letterSpacing: 2, textTransform: 'uppercase' as const },
} as const;

// One soft shadow, for the Polaroid only.
export const SOFT = { shadowColor: C.ink, shadowOffset: { width: 0, height: 12 }, shadowOpacity: 0.14, shadowRadius: 24, elevation: 6 } as const;

export const AVATAR_COLORS = [C.pink, C.mint, C.yellow, C.tangerine, C.grape, '#7FD6FF'];
export const avatarColor = (id: string): string => {
  let h = 0;
  for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) | 0;
  return AVATAR_COLORS[Math.abs(h) % AVATAR_COLORS.length];
};

// One bright ink a day: the only colour on the home screen.
const DAILY: InkName[] = ['blue', 'pink', 'yellow', 'mint', 'tangerine', 'grape'];
export const inkOfDay = (d: Date = new Date()): InkName => {
  const start = new Date(d.getFullYear(), 0, 0);
  const day = Math.floor((d.getTime() - start.getTime()) / 86_400_000);
  return DAILY[day % DAILY.length];
};
