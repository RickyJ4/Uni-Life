import { Linking } from 'react-native';

/** The phone's language, e.g. "pt" or "fr". */
export const myLang = (): string => {
  try { return (Intl.DateTimeFormat().resolvedOptions().locale || 'en').split('-')[0]; } catch { return 'en'; }
};

/** Opens a line in Google Translate, into the phone's language. Nothing is sent until the student taps. */
export const translate = (text: string) =>
  Linking.openURL(`https://translate.google.com/?sl=auto&tl=${myLang()}&op=translate&text=${encodeURIComponent(text)}`).catch(() => {});

/** "Yours till Friday", or "till tonight" when it's today. */
export const tillLabel = (iso: string | null | undefined): string => {
  if (!iso) return '';
  const d = new Date(iso);
  const now = new Date();
  if (d.toDateString() === now.toDateString()) return 'till tonight';
  return `till ${d.toLocaleDateString('en-GB', { weekday: 'long' })}`;
};
