import type { InkName } from '@/lib/theme';

// Everything the app suggests. Suggestions only: the app never stamps
// anything on a student's behalf.

export const PROMPTS = [
  'Best thing I ate',
  'Who made me laugh',
  'Overheard on campus',
  'Main character moment',
  'Highs and lows',
  'Rate today out of 10',
  'Something I noticed for the first time',
  'A small win',
  'What I want to remember about today',
  'Someone I want to thank',
  'The view right now',
  'Free page',
];

export const MOODS = [
  { id: 'buzzing', label: 'buzzing', emoji: '⚡', color: '#FF4F8B' },
  { id: 'happy', label: 'happy', emoji: '😄', color: '#FFD83D' },
  { id: 'chill', label: 'chill', emoji: '😌', color: '#2EC99A' },
  { id: 'tired', label: 'tired', emoji: '😴', color: '#9B6BFF' },
  { id: 'meh', label: 'meh', emoji: '😐', color: '#BDBAC8' },
  { id: 'rough', label: 'rough', emoji: '🌧️', color: '#6F6B78' },
] as const;
export type Mood = (typeof MOODS)[number]['id'];
export const moodEmoji = (m: string | null | undefined) => MOODS.find((x) => x.id === m)?.emoji ?? '·';

// The picture on each prompt card.
export const PROMPT_EMOJI: Record<string, string> = {
  'Best thing I ate': '🍜', 'Who made me laugh': '😂', 'Overheard on campus': '👂', 'Main character moment': '🎬',
  'Highs and lows': '🎢', 'Rate today out of 10': '🔟', 'Something I noticed for the first time': '👀', 'A small win': '🏅',
  'What I want to remember about today': '📌', 'Someone I want to thank': '🙏', 'The view right now': '🪟', 'Free page': '✏️',
};

export const moodColor = (m: string | null | undefined) => MOODS.find((x) => x.id === m)?.color ?? '#E4E1D8';

export type FirstCategory = 'uni' | 'people' | 'brave' | 'career' | 'rough' | 'home';

export interface CatalogFirst {
  key: string;
  title: string;
  category: FirstCategory;
  ink: InkName;
  /** Ask which friend it was with. */
  withFriend?: boolean;
  /** Private by default (crushes and the like). */
  locked?: boolean;
  /** The picture that stands for it. */
  emoji: string;
}

export const FIRSTS: CatalogFirst[] = [
  { key: 'first-lecture', title: 'First lecture', emoji: '🎓', category: 'uni', ink: 'mint' },
  { key: 'clubs-day', title: 'Clubs day', emoji: '🎪', category: 'uni', ink: 'blue' },
  { key: 'first-night-out', title: 'First night out', emoji: '🪩', category: 'uni', ink: 'grape' },
  { key: 'all-nighter', title: 'First all-nighter', emoji: '🌙', category: 'uni', ink: 'blue' },
  { key: 'first-exam', title: 'First exam survived', emoji: '📝', category: 'uni', ink: 'tangerine' },
  { key: 'first-a', title: 'First top grade', emoji: '🏆', category: 'uni', ink: 'gold' },
  { key: 'joined-club', title: 'Joined a club', emoji: '🎯', category: 'uni', ink: 'pink' },
  { key: 'other-campus', title: 'Visited another campus', emoji: '🚆', category: 'uni', ink: 'mint' },

  { key: 'first-hello', title: 'First hello on the floor', emoji: '👋', category: 'people', ink: 'mint', withFriend: true },
  { key: 'first-seat', title: 'Who I sat next to on day one', emoji: '🪑', category: 'people', ink: 'yellow', withFriend: true },
  { key: 'first-friend', title: 'First friend', emoji: '🫶', category: 'people', ink: 'gold', withFriend: true },
  { key: 'flat-dinner', title: 'First flat dinner', emoji: '🍝', category: 'people', ink: 'blue' },
  { key: 'group-photo', title: 'First group photo', emoji: '📸', category: 'people', ink: 'mint' },
  { key: 'first-crush', title: 'First crush', emoji: '💘', category: 'people', ink: 'pink', locked: true },
  { key: 'first-date', title: 'First date', emoji: '🌹', category: 'people', ink: 'pink', locked: true },
  { key: 'first-relationship', title: 'First relationship', emoji: '💞', category: 'people', ink: 'pink', locked: true },

  { key: 'asked-lecture', title: 'Asked a question in a big lecture', emoji: '🙋', category: 'brave', ink: 'blue' },
  { key: 'office-hours', title: 'Went to office hours', emoji: '🚪', category: 'brave', ink: 'blue' },
  { key: 'went-alone', title: 'Went to an event alone', emoji: '🎟️', category: 'brave', ink: 'blue' },
  { key: 'spoke-seminar', title: 'Spoke up in a seminar', emoji: '🗣️', category: 'brave', ink: 'blue' },
  { key: 'applied-anyway', title: 'Applied anyway', emoji: '📨', category: 'brave', ink: 'blue' },

  { key: 'first-cv', title: 'First CV', emoji: '📄', category: 'career', ink: 'tangerine' },
  { key: 'first-interview', title: 'First interview', emoji: '👔', category: 'career', ink: 'tangerine' },
  { key: 'first-rejection', title: 'First rejection (still counts)', emoji: '🧱', category: 'career', ink: 'blue' },
  { key: 'first-offer', title: 'First offer', emoji: '🎉', category: 'career', ink: 'gold' },

  { key: 'home-room', title: 'Back in my old room', emoji: '🛏️', category: 'home', ink: 'grape' },
  { key: 'home-dinner', title: 'First family dinner back', emoji: '🍲', category: 'home', ink: 'tangerine' },

  { key: 'rough-exam', title: 'Flopped an exam', emoji: '🌧️', category: 'rough', ink: 'grey' },
  { key: 'rough-homesick', title: 'Homesick', emoji: '🏠', category: 'rough', ink: 'grey' },
  { key: 'rough-rejected', title: "Didn't get it", emoji: '🌫️', category: 'rough', ink: 'grey' },
  { key: 'rough-fallout', title: 'Fell out with someone', emoji: '💔', category: 'rough', ink: 'grey' },
  { key: 'rough-burnout', title: 'Burnt out', emoji: '🔋', category: 'rough', ink: 'grey' },
  { key: 'rough-heartbreak', title: 'Heartbreak', emoji: '🥀', category: 'rough', ink: 'grey', locked: true },
];

export const CATEGORY_LABEL: Record<FirstCategory, string> = {
  uni: 'Uni firsts',
  people: 'People',
  brave: 'Brave ink',
  career: 'Career',
  home: 'Home',
  rough: 'Grey ink',
};

export const PEN_PAL_WHYS = [
  { id: 'language', label: 'Practise a language' },
  { id: 'course', label: 'Same course, elsewhere' },
  { id: 'break', label: 'My break, their term' },
  { id: 'firstyears', label: 'First-years everywhere' },
  { id: 'city', label: 'A city I dream about' },
] as const;

export const NOTEBOOK_PROMPTS = [
  'The view from where you study',
  'Your cheapest good meal',
  'A word only your campus uses',
  'What your campus sounds like at 8 AM',
  'A tradition at your uni',
  'Something you miss from home',
];

// The first eight weeks: the window when most uni friendships start.
export interface Quest { key: string; title: string; sub: string; ink: InkName; foil?: boolean }
export const QUESTS: Quest[] = [
  { key: 'sit-new', title: 'Sit somewhere new', sub: 'A different row, a different table, a different side of the room.', ink: 'mint' },
  { key: 'club-1', title: 'Try a club', sub: 'Societies, サークル, 동아리, whatever your campus calls them.', ink: 'pink' },
  { key: 'club-2', title: 'Try a second club', sub: 'Something you\'ve never done before counts double.', ink: 'pink' },
  { key: 'club-3', title: 'Try a third club', sub: 'Three tasters, then pick.', ink: 'pink' },
  { key: 'join-club', title: 'Join one', sub: 'Pay the fee, get the shirt, go back the next week.', ink: 'gold', foil: true },
  { key: 'night-event', title: 'Go to one night event', sub: 'A gig, a quiz, a film night, a party on your floor.', ink: 'grape' },
  { key: 'eat-new', title: 'Eat with someone new', sub: 'Ask the person next to you if they want to grab food.', ink: 'tangerine' },
  { key: 'office-hours', title: 'Go to office hours once', sub: 'Even with a tiny question. Especially then.', ink: 'blue' },
  { key: 'study-spot', title: 'Find your study spot', sub: 'Library corner, café window, the empty seminar room.', ink: 'yellow' },
  { key: 'explore', title: 'Walk somewhere on campus you\'ve never been', sub: 'The roof garden, the old building, the far car park.', ink: 'mint' },
  { key: 'open-table', title: 'Sit at an Open Table', sub: 'Or open one yourself.', ink: 'tangerine', foil: true },
  { key: 'dear-me', title: 'Write "Dear me, I just arrived"', sub: 'Three nights of writing in your first week. Sealed until later.', ink: 'pink' },
];

export const TABLE_KINDS = [
  { id: 'study', label: 'Study', glyph: '✎', color: '#2B3BFF' },
  { id: 'eat', label: 'Eat', glyph: '◉', color: '#FF7A2F' },
  { id: 'walk', label: 'Walk', glyph: '➶', color: '#2EC99A' },
  { id: 'try', label: 'Try something', glyph: '✦', color: '#FF4F8B' },
] as const;
export const tableKind = (id: string) => TABLE_KINDS.find((k) => k.id === id) ?? TABLE_KINDS[0];

export const DATE_IDEAS = [
  "Cook a dish from each other's home",
  'Free museum day, then the cheapest good coffee nearby',
  'Watch the sunrise somewhere high',
  'Swap playlists and walk to the end of one',
  'Thrift each other an outfit for under 10',
  'Picnic with only food from one shop',
];
