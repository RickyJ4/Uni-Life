// The same contact-detail rules the database runs (ul_check_text), so a
// student hears about a handle while typing instead of after pressing send.
// The server is still the one that decides.

const RULES: { re: RegExp; what: string }[] = [
  { re: /[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}/i, what: 'an email address' },
  { re: /(^|[^a-z0-9])@[a-z0-9_.]{2,}/i, what: 'a handle' },
  { re: /(https?:\/\/|www\.|[a-z0-9-]+\.(com|net|org|io|me|ly|gg|co|app|link)(\b|\/))/i, what: 'a link' },
  { re: /\+?[0-9][0-9 ().-]{7,}[0-9]/, what: 'a phone number' },
  {
    re: /\b(snap ?chat|snap|insta|instagram|ig|whats ?app|telegram|discord|wechat|kik|signal|tiktok|facebook|messenger|line id|dm me|add me|text me)\b/i,
    what: 'a way to move to another app',
  },
];

/** What in this text can't travel, or null if it's fine. */
export function contactProblem(text: string): { what: string; match: string } | null {
  for (const r of RULES) {
    const m = text.match(r.re);
    if (m) return { what: r.what, match: m[0].trim() };
  }
  return null;
}
