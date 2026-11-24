import { C } from '@/lib/theme';
import { SHOW_LABEL, type ShowKind } from '@/lib/api';
import { fromKey } from '@/lib/dates';

// Every class gets its own colour, the same everywhere it appears.
const COLORS = [C.blue, C.pink, C.yellow, C.mint, C.tangerine, C.grape] as const;

export const courseColor = (code: string): string => {
  let h = 0;
  for (let i = 0; i < code.length; i++) h = (h * 31 + code.charCodeAt(i)) | 0;
  return COLORS[Math.abs(h) % COLORS.length];
};

/** Text that reads on the class colour: paper on blue, ink on the rest. */
export const courseInk = (code: string): string => (courseColor(code) === C.blue ? C.paper : C.ink);

/** Whole days from today to a yyyy-mm-dd day (negative when past). */
export const daysUntil = (day: string): number => {
  const t = new Date();
  const today = new Date(t.getFullYear(), t.getMonth(), t.getDate());
  return Math.round((fromKey(day).getTime() - today.getTime()) / 86_400_000);
};

/** "in 9 days", "tomorrow", "tonight", "2 days ago". */
export const whenShow = (day: string): string => {
  const n = daysUntil(day);
  if (n === 0) return 'tonight';
  if (n === 1) return 'tomorrow';
  if (n > 1) return `in ${n} days`;
  if (n === -1) return 'yesterday';
  return `${-n} days ago`;
};

/** "Midterm in 9 days", "Final tomorrow". */
export const showLine = (kind: ShowKind, day: string): string => `${SHOW_LABEL[kind]} ${whenShow(day)}`;
