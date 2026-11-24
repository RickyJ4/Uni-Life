import * as Linking from 'expo-linking';

// Set EXPO_PUBLIC_INVITE_URL (e.g. https://unilife.app) once there's a web home.
// Until then the link is the app's own scheme, and the code travels with it.
const BASE = (process.env.EXPO_PUBLIC_INVITE_URL ?? '').replace(/\/$/, '');

export const inviteLink = (code: string): string => (BASE ? `${BASE}/add/${code}` : Linking.createURL(`/add/${code}`));

/** One line to paste anywhere: the link, and the code for anyone it doesn't open for. */
export const inviteMessage = (code: string, lead = 'add me on Uni Life'): string =>
  BASE ? `${lead}: ${inviteLink(code)}` : `${lead}. my code is ${code.slice(0, 4)}-${code.slice(4)}`;

/** Pull a friend code out of anything pasted: a link, a whole WhatsApp message, "abcd 2345". */
export const extractCode = (text: string): string | null => {
  const t = text.toUpperCase();
  const valid = (x: string) => /^[A-HJ-NP-Z2-9]{8}$/.test(x);
  const bare = t.replace(/[^A-Z0-9]/g, '');
  if (valid(bare)) return bare;
  const fromLink = t.match(/\/ADD\/([A-Z0-9]{8})/);
  if (fromLink && valid(fromLink[1])) return fromLink[1];
  const dashed = t.match(/\b([A-Z0-9]{4})-([A-Z0-9]{4})\b/);
  if (dashed && valid(dashed[1] + dashed[2])) return dashed[1] + dashed[2];
  return null;
};
