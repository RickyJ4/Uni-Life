// Today's prompt: one for everyone on a given local date, so friends answer
// the same thing. Each comes with a sample answer and a photo.
// Tags use only what we know for sure: the weekday, the student's own week
// since joining, and exams they booked. No university calendars.
import { addDays, dayKey } from '@/lib/dates';

export interface Prompt { text: string; eg: string; cover: number }
const p = (text: string, eg: string, cover: number): Prompt => ({ text, eg, cover });

const ANY: Prompt[] = [
  p('Where did you end up after class?', 'library roof, obviously', 883),
  p('What surprised you today?', 'the prof knew my name', 1047),
  p('Who made your day easier?', 'sam saved me a seat', 513),
  p('Overheard on campus', '"is cereal a soup" — very serious debate', 342),
  p('Best thing you ate today', 'dumplings from the van by the bus stop', 292),
  p('Your seat right now', 'back row, next to the only plug', 180),
  p('The view right now', 'rain on the library window', 883),
  p('A small win', 'handed it in. 11:58pm.', 180),
  p('Main character moment', 'walked into the wrong lecture and stayed', 996),
  p('Who made you laugh?', 'jo vs the vending machine', 513),
  p('Something you noticed for the first time', "there's a piano in the atrium", 1047),
  p('Where you studied today', 'café window, third coffee', 435),
  p('The best five minutes of today', 'sun came out between lectures', 338),
  p('Someone you want to thank', 'the TA who stayed late', 548),
  p("What's in your bag right now?", 'three pens, none of them work', 367),
  p('Your walk across campus', 'took the long way. worth it.', 164),
  p('Something you learned that stuck', 'octopuses have three hearts', 1018),
  p('Your lunch spot', 'the steps outside the arts building', 292),
  p("A conversation you didn't expect", 'talked to my seatmate for an hour', 513),
  p('What made today different?', 'fire drill mid-seminar', 996),
  p('Your desk tonight', 'tea, laptop, too many tabs', 435),
  p('The song of today', 'on repeat since 9am', 744),
  p('Rate today out of 10, and why', '7. good coffee, bad quiz', 452),
  p("What you'll remember about today", 'the whole flat in one kitchen', 435),
  p('A place on campus you love', 'the bench behind the chem building', 164),
  p('Something that went wrong (funny now)', 'locked out in my towel', 996),
  p('Who you sat with today', 'new people from the seminar', 513),
  p('Your outfit, honestly', 'hoodie. same hoodie.', 996),
  p('The sky today', 'pink at 5pm', 883),
  p("What you're looking forward to", 'friday, mostly', 338),
];

// Monday 1 … Sunday 0, matching Date.getDay().
const WEEKDAY: Record<number, Prompt[]> = {
  1: [
    p('Your first class this week', 'stats at 9. brave.', 180),
    p("This week's plan, in one line", 'survive, then pizza', 435),
    p('Monday energy, in a photo', 'cold brew, no talking', 452),
  ],
  5: [
    p("Where's tonight going?", 'flat 4, apparently', 744),
    p('Friday feeling', 'last lecture, done', 338),
    p("Who you're spending tonight with", 'the usual suspects', 513),
  ],
  6: [
    p('How you spent the morning', 'slept till 11. no regrets.', 367),
    p('Somewhere you went off campus', 'a market by the river', 164),
    p("What you cooked (or didn't)", 'pasta, again', 292),
  ],
  0: [
    p('Best bit of the week', 'the gig on wednesday', 338),
    p('Your Sunday reset', 'laundry and a long walk', 1047),
    p('One thing for next week', 'actually go to office hours', 435),
  ],
};

// Your first three weeks.
const EARLY: Prompt[] = [
  p('The first person who said hi', 'maya, in the lift', 513),
  p('Your room, right now', "half unpacked. it's a look.", 1047),
  p('Somewhere you found this week', 'a quiet floor in the library', 164),
  p('Your first campus meal', 'chips, eaten walking', 292),
];

// One of your exams is close.
const EXAM: Prompt[] = [
  p('Your desk at 1am', 'flashcards everywhere', 435),
  p('Your study snack', 'grapes, then crisps, then grapes', 292),
  p("Who you're revising with", 'jo, on a call, muted', 513),
  p('The night before', 'one more chapter', 452),
];
// The day of, or the day after.
const AFTER: Prompt[] = [
  p('How it went, honestly', 'question 4 was a stranger', 996),
  p('What you did after', 'slept twelve hours', 367),
];

// Same question again: these come back. Week counts from when you joined, so
// the first return lands in the same term, then once a year after that.
// Your old answer stays hidden until you've written the new one.
interface Recurring extends Prompt { weeks: number[] }
const r = (text: string, eg: string, cover: number, weeks: number[]): Recurring => ({ text, eg, cover, weeks });
export const RECURRING: Recurring[] = [
  r('What do you hope this year turns into?', 'a few people I can call at 2am', 435, [1, 11, 53, 105, 157]),
  r('Who do you eat lunch with?', 'mostly my laptop', 292, [2, 12, 54, 106, 158]),
  r('Your favourite spot on campus', 'the third floor window seat', 164, [3, 13, 55, 107, 159]),
  r("What's worrying you right now?", 'the stats midterm, honestly', 1018, [4, 14, 56, 108, 160]),
  r('Your room in three words', 'small, loud, mine', 1047, [5, 15, 57, 109, 161]),
  r('The song you keep playing', 'same one since freshers', 744, [6, 16, 58, 110, 162]),
  r('Who would you call first with good news?', 'mum, then jo', 513, [7, 17, 59, 111, 163]),
  r('What would you tell yourself on day one?', 'go to the thing', 548, [8, 18, 60, 112, 164]),
];
export const isRecurring = (text: string | null | undefined) => !!text && RECURRING.some((q) => q.text === text);
/** The question that comes back this week, if any. */
export const dueRecurring = (week: number) => RECURRING.find((q) => q.weeks.includes(week)) ?? null;

const ALL = [...ANY, ...Object.values(WEEKDAY).flat(), ...EARLY, ...EXAM, ...AFTER, ...RECURRING];
const BY_TEXT = new Map(ALL.map((x) => [x.text, x]));

/** A day number that is the same for everyone on the same local date. */
const dayNo = (d: Date) => Math.floor(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 86_400_000);
const pick = <T,>(xs: T[], n: number) => xs[((n % xs.length) + xs.length) % xs.length];

/** Today's prompt: Mon, Fri, Sat and Sun have their own; other days draw from the general set. */
export function todayPrompt(d: Date = new Date()): Prompt {
  const n = dayNo(d);
  const own = WEEKDAY[d.getDay()];
  return own ? pick(own, Math.floor(n / 7)) : pick(ANY, n * 7);
}

export interface PromptContext { week: number; showDays?: string[]; year?: number }

/** Today's prompt first, then the ones that fit this student, then the general set: what "another" steps through. */
export function promptChoices(ctx: PromptContext, d: Date = new Date()): Prompt[] {
  const today = dayKey(d);
  const yesterday = dayKey(addDays(d, -1));
  const soon = dayKey(addDays(d, 3));
  const days = ctx.showDays ?? [];
  const due = dueRecurring(ctx.week);
  const personal = [
    ...(due ? [due] : []),
    ...(days.some((x) => x === today || x === yesterday) ? AFTER : []),
    ...(days.some((x) => x > today && x <= soon) ? EXAM : []),
    // Fresher prompts are for first-years only; a fourth-year isn't at their first lecture.
    ...(ctx.week <= 3 && (ctx.year ?? 1) <= 1 ? EARLY : []),
  ];
  const n = dayNo(d);
  const rest = ANY.map((_, i) => pick(ANY, n * 7 + i + 1));
  const seen = new Set<string>();
  // A question that's back this week leads; otherwise everyone shares today's.
  return [...(due ? [due] : []), todayPrompt(d), ...personal, ...rest].filter((x) => (seen.has(x.text) ? false : (seen.add(x.text), true)));
}

/** The bank entry for a saved prompt, if it came from the bank. */
export const findPrompt = (text: string | null | undefined): Prompt | undefined => (text ? BY_TEXT.get(text) : undefined);
