import type { Feather } from '@expo/vector-icons';

import { C } from '@/lib/theme';
import type { LineupSlot, SceneId, ShowKind } from '@/lib/api';

// What you're into turns each class into its own world. The data is the same
// everywhere (shows, lineup, drama); only the words and the look change.
export interface Scene {
  id: SceneId;
  name: string;
  emoji: string;
  /** "Your classes become match days." */
  pitch: string;
  /** "match days": what a class turns into. */
  become: string;
  bg: string;
  fg: string;
  accent: string;
  /** Text on the accent. */
  onAccent: string;
  season: (season: string, year: string) => string;
  /** Small label above the countdown on the poster. */
  next: string;
  none: string;
  /** Who's in it, on the poster: "In the squad". */
  crowd: string;
  shows: string;
  addShow: string;
  bookTitle: string;
  bookBtn: string;
  after: string;
  stub: string;
  /** "CMPT 120 vs Midterm". */
  match: (code: string, show: string) => string;
  lineup: string;
  lineupSub: (code: string) => string;
  roles: Record<LineupSlot, string>;
  drama: string;
  spill: string;
  locked: string;
  icon: keyof typeof Feather.glyphMap;
}

const up = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);

export const SCENES: Record<SceneId, Scene> = {
  soccer: {
    id: 'soccer', name: 'Soccer', emoji: '⚽', pitch: 'Your classes become match days.', become: 'match days',
    bg: '#1E8A4C', fg: '#FFFFFF', accent: C.yellow, onAccent: C.ink,
    season: (s) => `${up(s)} season`, next: 'Kick-off', none: 'No fixtures yet', crowd: 'In the squad',
    shows: 'Fixtures', addShow: 'Add a fixture', bookTitle: 'Book a fixture', bookBtn: 'Lock it in',
    after: 'What was the score?', stub: 'Match day', match: (c, s) => `${c} vs ${s}`,
    lineup: 'Starting lineup', lineupSub: (c) => `your team on the pitch for ${c}`,
    roles: { front_row: 'Striker', question: 'Stoppage time', notes: 'Keeper', late: 'Super sub', snacks: 'Half-time oranges', captain: 'Captain' },
    drama: 'The locker room', spill: 'Shout it', locked: 'The locker room opens at 3.', icon: 'flag',
  },
  music: {
    id: 'music', name: 'Music', emoji: '🎤', pitch: 'Your classes become tours.', become: 'tours',
    bg: C.ink, fg: C.paper, accent: C.pink, onAccent: C.ink,
    season: (s) => `The ${s} tour`, next: 'Next show', none: 'No shows booked yet', crowd: 'On the guest list',
    shows: 'The tour', addShow: 'Add a show', bookTitle: 'Book a show', bookBtn: 'Book it',
    after: 'How did the show go?', stub: 'Live', match: (c, s) => `${c} · ${s} night`,
    lineup: 'The band', lineupSub: (c) => `who's on stage in ${c}`,
    roles: { front_row: 'Lead vocals', question: 'The encore', notes: 'Setlist keeper', late: 'Late to soundcheck', snacks: 'Backstage rider', captain: 'Tour manager' },
    drama: 'Backstage', spill: 'Spill it', locked: 'Backstage opens at 3.', icon: 'mic',
  },
  fashion: {
    id: 'fashion', name: 'Fashion', emoji: '👗', pitch: 'Your classes become runway shows.', become: 'runway shows',
    bg: '#FFE3EC', fg: C.ink, accent: C.pink, onAccent: C.ink,
    season: (s, y) => `${s === 'summer' ? 'SS' : 'AW'}${y.slice(2)} collection`, next: 'On the runway', none: 'No shows on the calendar', crowd: 'Front row',
    shows: 'Fashion week', addShow: 'Add a show', bookTitle: 'Save the date', bookBtn: 'Send the invite',
    after: 'Did it slay?', stub: "You're invited", match: (c, s) => `The ${c} ${s.toLowerCase()} show`,
    lineup: 'The runway', lineupSub: (c) => `walking for ${c}`,
    roles: { front_row: 'Opening look', question: 'Showstopper', notes: 'Stylist', late: 'Fashionably late', snacks: 'Catering', captain: 'Creative director' },
    drama: 'Front row gossip', spill: 'Spill the tea', locked: 'The gossip opens at 3.', icon: 'scissors',
  },
  gaming: {
    id: 'gaming', name: 'Gaming', emoji: '🎮', pitch: 'Your classes become boss fights.', become: 'boss fights',
    bg: '#1C1433', fg: '#FFFFFF', accent: '#5CFFB0', onAccent: C.ink,
    season: (s) => `${up(s)} campaign`, next: 'Boss fight', none: 'No bosses spotted yet', crowd: 'Party',
    shows: 'Quest log', addShow: 'Add a boss', bookTitle: 'Add to the quest log', bookBtn: 'Accept quest',
    after: 'Did you beat it?', stub: 'Boss', match: (c, s) => `${c}: ${s} boss`,
    lineup: 'Your party', lineupSub: (c) => `pick your squad for ${c}`,
    roles: { front_row: 'Tank', question: 'Last hit', notes: 'Healer', late: 'AFK', snacks: 'Loot drop', captain: 'Party leader' },
    drama: 'Team chat', spill: 'Send it', locked: 'Team chat unlocks at 3.', icon: 'crosshair',
  },
  film: {
    id: 'film', name: 'Film', emoji: '🎬', pitch: 'Your classes become premieres.', become: 'premieres',
    bg: '#0E0D12', fg: C.paper, accent: C.yellow, onAccent: C.ink,
    season: (s) => `${up(s)} release`, next: 'Premiere', none: 'Nothing in cinemas yet', crowd: 'Starring',
    shows: 'Release dates', addShow: 'Add a premiere', bookTitle: 'Set a release date', bookBtn: 'Set the date',
    after: 'How were the reviews?', stub: 'Admit one', match: (c, s) => `${c}: The ${s}`,
    lineup: 'The cast', lineupSub: (c) => `starring in ${c}`,
    roles: { front_row: 'The lead', question: 'The plot twist', notes: 'Script supervisor', late: 'The surprise cameo', snacks: 'Craft services', captain: 'The director' },
    drama: 'Behind the scenes', spill: 'Roll it', locked: 'Behind the scenes opens at 3.', icon: 'film',
  },
};

/** Soccer: the opposition is named after the first exam you face. */
export const RIVAL: Record<ShowKind, string> = {
  midterm: 'Midterm United', final: 'Finals City', assignment: 'Deadline Rovers', quiz: 'Quiz Athletic', presentation: 'Slides Albion', other: 'Exam Season FC',
};

export const SCENE_IDS = Object.keys(SCENES) as SceneId[];
export const isScene = (x: unknown): x is SceneId => typeof x === 'string' && x in SCENES;

/** Your main scene: the first thing you picked. It styles your team sheet and every class you haven't set. */
export const mainScene = (interests: readonly string[] | null | undefined): SceneId => (interests ?? []).find(isScene) ?? 'music';

/** The scene a class plays in: your pick for it, or your main scene. */
export const sceneFor = (_code: string, picked: SceneId | null | undefined, interests: readonly string[] | null | undefined): SceneId =>
  picked && isScene(picked) ? picked : mainScene(interests);
