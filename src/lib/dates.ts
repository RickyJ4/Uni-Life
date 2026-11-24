const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

/** "2026-10-22" in the phone's own time zone. */
export const dayKey = (d: Date = new Date()): string =>
  `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

/** A "2026-10-22" key as a local Date at midnight. */
export const fromKey = (k: string): Date => {
  const [y, m, d] = k.split('-').map(Number);
  return new Date(y, m - 1, d);
};

export const addDays = (d: Date, n: number): Date => new Date(d.getFullYear(), d.getMonth(), d.getDate() + n);

/** Which term we are in, e.g. "2026-autumn": Sep–Dec autumn, Jan–Apr winter, May–Aug summer. */
export const termKey = (d: Date = new Date()): string => {
  const m = d.getMonth();
  return `${d.getFullYear()}-${m >= 8 ? 'autumn' : m < 4 ? 'winter' : 'summer'}`;
};

/** Campuses south of the equator, told apart by timezone (Nairobi, 1° south, runs a northern year). */
const SOUTH = /^(Australia\/|Pacific\/(Auckland|Chatham|Fiji)|Africa\/(Johannesburg|Windhoek|Gaborone|Maseru|Mbabane|Maputo|Harare|Lusaka)|America\/(Sao_Paulo|Argentina|Buenos_Aires|Santiago|Montevideo|Lima|La_Paz|Asuncion|Recife|Fortaleza|Bahia|Belem|Manaus|Cuiaba|Campo_Grande|Porto_Velho))/;
export const isSouthern = (tz?: string | null): boolean => !!tz && SOUTH.test(tz);
/** The season word students actually feel: November is spring in São Paulo. */
export const localSeason = (season: string, tz?: string | null): string =>
  !isSouthern(tz) ? season : season === 'autumn' ? 'spring' : season === 'winter' ? 'summer' : 'winter';

/** Monday 00:00 UTC of this week, in ms: the server's postcard week (date_trunc('week', now())). */
export const utcWeekStart = (d: Date = new Date()): number => {
  const t = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate());
  return t - ((d.getUTCDay() + 6) % 7) * 86_400_000;
};

/** Monday of the week the date is in. */
export const weekStart = (d: Date): Date => addDays(d, -((d.getDay() + 6) % 7));

export const shortDate = (k: string | Date): string => {
  const d = typeof k === 'string' ? fromKey(k) : k;
  return `${d.getDate()} ${MONTHS[d.getMonth()]}`;
};
export const longDate = (k: string): string => {
  const d = fromKey(k);
  return `${DAYS[d.getDay()]} ${d.getDate()} ${MONTHS[d.getMonth()]} ${d.getFullYear()}`;
};
export const dayName = (d: Date): string => DAYS[d.getDay()];
export const monthLabel = (d: Date): string => `${MONTHS[d.getMonth()]} ${d.getFullYear()}`;

export const daysBetween = (a: Date, b: Date): number =>
  Math.round((new Date(b.getFullYear(), b.getMonth(), b.getDate()).getTime() - new Date(a.getFullYear(), a.getMonth(), a.getDate()).getTime()) / 86_400_000);

/** "in 2 days", "in 3 hours", "in 40 seconds", "now". */
export function untilLabel(iso: string, now = Date.now()): string {
  const s = Math.round((Date.parse(iso) - now) / 1000);
  if (s <= 0) return 'now';
  if (s < 90) return `in ${s} seconds`;
  const m = Math.round(s / 60);
  if (m < 90) return `in ${m} minutes`;
  const h = Math.round(m / 60);
  if (h < 36) return `in ${h} hours`;
  return `in ${Math.round(h / 24)} days`;
}

export const timeAgoDate = (iso: string): string => shortDate(new Date(iso));

/** "Today 18:30", "Tomorrow 09:00", "Thu 23 Oct 18:30" in the phone's time zone. */
export function whenLabel(iso: string): string {
  const d = new Date(iso);
  const hm = `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  const gap = daysBetween(new Date(), d);
  if (gap === 0) return `Today ${hm}`;
  if (gap === 1) return `Tomorrow ${hm}`;
  return `${DAYS[d.getDay()]} ${d.getDate()} ${MONTHS[d.getMonth()]} ${hm}`;
}

/** "just now", "5 min ago", "3 h ago", "2 Oct". */
export function agoLabel(iso: string, now = Date.now()): string {
  const m = Math.round((now - Date.parse(iso)) / 60_000);
  if (m < 1) return 'just now';
  if (m < 60) return `${m} min ago`;
  if (m < 24 * 60) return `${Math.round(m / 60)} h ago`;
  return shortDate(new Date(iso));
}
