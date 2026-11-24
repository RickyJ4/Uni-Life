// A photo for every prompt, so the home always opens on a picture.
// The photos are bundled in assets/covers (Unsplash photos via Lorem Picsum,
// free licence), so nothing depends on a third party at runtime.
import type { ImageSourcePropType } from 'react-native';
import { Asset } from 'expo-asset';

import { findPrompt } from '@/lib/prompts';

const ASSETS: Record<number, ImageSourcePropType> = {
  164: require('../../assets/covers/164.jpg'),
  180: require('../../assets/covers/180.jpg'),
  201: require('../../assets/covers/201.jpg'),
  292: require('../../assets/covers/292.jpg'),
  338: require('../../assets/covers/338.jpg'),
  342: require('../../assets/covers/342.jpg'),
  367: require('../../assets/covers/367.jpg'),
  435: require('../../assets/covers/435.jpg'),
  452: require('../../assets/covers/452.jpg'),
  513: require('../../assets/covers/513.jpg'),
  548: require('../../assets/covers/548.jpg'),
  744: require('../../assets/covers/744.jpg'),
  823: require('../../assets/covers/823.jpg'),
  883: require('../../assets/covers/883.jpg'),
  996: require('../../assets/covers/996.jpg'),
  1018: require('../../assets/covers/1018.jpg'),
  1047: require('../../assets/covers/1047.jpg'),
};

const COVER_ID: Record<string, number> = {
  'Best thing I ate': 292,
  'Who made me laugh': 513,
  'Overheard on campus': 342,
  'Main character moment': 996,
  'Highs and lows': 1018,
  'Rate today out of 10': 452,
  'Something I noticed for the first time': 1047,
  'A small win': 180,
  'What I want to remember about today': 435,
  'Someone I want to thank': 548,
  'The view right now': 883,
  'Free page': 367,
};
export const COVERS = { drop: 744, life: 338, campus: 164 };

/** The bundled photo as an Image source. */
export const coverSrc = (id: number): ImageSourcePropType => ASSETS[id] ?? ASSETS[201];
/** The same photo as a uri, for components that take one. Size args are kept for old call sites. */
// expo-asset resolves a bundled module to a uri on iOS, Android and web alike.
export const coverUrl = (id: number, _w = 800, _h = 1000): string => Asset.fromModule(coverSrc(id) as number).uri;
export const promptCover = (prompt: string) => coverUrl(COVER_ID[prompt] ?? findPrompt(prompt)?.cover ?? 201);

// Firsts as invitations for a student's first weeks, not a checklist: five
// show at a time, any can be skipped, and the next one takes its place.
// Nothing here assumes everyone goes out or lives in halls.
export const FIRST_INVITES: { title: string; short: string; id: number }[] = [
  { title: 'Your first lecture', short: 'First lecture', id: 180 },
  { title: 'Your first campus meal', short: 'Campus meal', id: 292 },
  { title: 'The first person you met', short: 'Someone new', id: 513 },
  { title: 'Your study spot', short: 'Study spot', id: 435 },
  { title: 'The view from your window', short: 'Your view', id: 1047 },
  { title: 'Your first club or society', short: 'A club', id: 744 },
  { title: 'The first time you got lost on campus', short: 'Got lost', id: 164 },
  { title: 'Your first office hours', short: 'Office hours', id: 548 },
  { title: 'The first thing you cooked', short: 'You cooked', id: 367 },
];

/** Final year: the lasts, before they go. */
export const LAST_INVITES: { title: string; short: string; id: number }[] = [
  { title: 'Your last first lecture', short: 'Last first lecture', id: 180 },
  { title: 'The study spot you will miss', short: 'Your spot', id: 435 },
  { title: 'The friend from week one', short: 'Week-one friend', id: 513 },
  { title: 'The view you will miss', short: 'The view', id: 1047 },
  { title: 'Your last society night', short: 'Last society night', id: 744 },
  { title: 'Your last campus meal', short: 'Last campus meal', id: 292 },
  { title: 'Your last office hours', short: 'Last office hours', id: 548 },
];
