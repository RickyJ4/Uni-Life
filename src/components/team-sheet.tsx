import { useEffect, useRef, useState, type ComponentRef, type ReactNode } from 'react';
import { Image, Platform, Pressable, ScrollView, Share, Text, View } from 'react-native';
import { router } from 'expo-router';
import AsyncStorage from '@react-native-async-storage/async-storage';
import * as Clipboard from 'expo-clipboard';
import * as Sharing from 'expo-sharing';

import { SHOW_LABEL, useCourseActions, useMyCourses, useMyShows, useSetInterests, type SceneId, type Show, type ShowKind } from '@/lib/api';
import { useProfile } from '@/lib/auth';
import { daysUntil } from '@/lib/course-color';
import { coverUrl } from '@/lib/covers';
import { addDays, dayKey, fromKey, localSeason, termKey } from '@/lib/dates';
import { pickPhoto } from '@/lib/photos';
import { RIVAL, SCENES, SCENE_IDS, isScene, mainScene, type Scene } from '@/lib/scenes';
import { C, F } from '@/lib/theme';
import { Btn, Cap, Chip, ErrorText, Fade, Link, Row, notify } from '@/components/ui';

// Your courses as one card, made to be posted, story-shaped (9:16). On soccer
// it's a matchday graphic: you're the home side, your classes are the players,
// the exams you've booked are the opposition, your MVP is player of the match.
// Every post is an invite: classmates who see it add theirs.

export interface CardCourse { code: string; next_kind: ShowKind | null; next_day: string | null; friends?: number }
export interface CardProps {
  sc: Scene; name: string; uni: string; courses: CardCourse[]; shows: Show[];
  /** Your MVP class: your pick, or the one most of your friends are in. */
  mvp: string | null;
  mates: number; width: number; season: string; year: string;
  /** Fashion only: your own cover photo. */
  cover?: string | null;
  onOpen?: (code: string) => void;
}

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
// A code never breaks across lines: "HIST 101", not "HIST / 101".
const nb = (code: string) => code.replace(/ /g, ' ');
const short = (day: string) => { const d = fromKey(day); return `${d.getDate()} ${MONTHS[d.getMonth()]}`; };
const ASPECT = 16 / 9;

export function LineupCard(props: CardProps) {
  switch (props.sc.id) {
    case 'soccer': return <TeamSheet {...props} />;
    case 'fashion': return <Magazine {...props} />;
    case 'gaming': return <LevelMap {...props} />;
    default: return <Poster {...props} />;
  }
}

function Tap({ code, onOpen, style, children }: { code: string; onOpen?: (code: string) => void; style?: object; children: ReactNode }) {
  return onOpen
    ? <Pressable accessibilityRole="button" accessibilityLabel={`Open ${code}`} onPress={() => onOpen(code)} style={style}>{children}</Pressable>
    : <View style={style}>{children}</View>;
}

// ⚽ ── matchday ───────────────────────────────────────────────────────────────
// Rows from attack to the keeper. Four or more get a keeper.
const FORMATION: Record<number, number[]> = {
  1: [1], 2: [2], 3: [1, 2], 4: [1, 2, 1], 5: [2, 2, 1], 6: [1, 2, 2, 1],
  7: [2, 2, 2, 1], 8: [2, 3, 2, 1], 9: [2, 3, 3, 1], 10: [3, 3, 3, 1], 11: [3, 3, 4, 1],
};
const NUMBERS = [9, 7, 11, 10, 8, 6, 4, 5, 3, 2];
const NIGHT = '#0D2818';
const GRASS = '#1E8A4C';
const RED = '#E5484D';
const KEEPER = '#7FD6FF';
const LINE = 'rgba(255,255,255,0.42)';
const initials = (club: string) => club.split(' ').map((w) => w[0]).join('').slice(0, 3).toUpperCase();

/** Spread players over rows, attack first. `y0` is the attack row, `y1` the keeper's, in % of the pitch. */
function place<T>(items: T[], y0: number, y1: number) {
  const rows = FORMATION[items.length] ?? [1];
  let k = 0;
  let outfield = 0;
  return rows.flatMap((count, r) => {
    const row = items.slice(k, k + count);
    k += count;
    return row.map((item, j) => {
      const keeper = items.length >= 4 && r === rows.length - 1;
      return { item, keeper, no: keeper ? 1 : NUMBERS[outfield++] ?? outfield + 1, x: ((j + 1) / (count + 1)) * 100, y: rows.length === 1 ? (y0 + y1) / 2 : y0 + ((y1 - y0) * r) / (rows.length - 1) };
    });
  });
}

function Crest({ size, bg, ring, label }: { size: number; bg: string; ring: string; label: string }) {
  return (
    <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: bg, borderWidth: size * 0.07, borderColor: ring, alignItems: 'center', justifyContent: 'center' }}>
      <Text style={{ fontFamily: F.black, fontSize: size * 0.3, color: '#FFFFFF', letterSpacing: -0.5 }}>{label}</Text>
    </View>
  );
}

function TeamSheet({ sc, name, uni, courses, shows, mvp, mates, width: W, season, year, onOpen }: CardProps) {
  const s = W / 360;
  const xi = courses.slice(0, 11);
  const bench = courses.slice(11);
  const club = `${name.toUpperCase()} FC`;
  const rival = shows[0] ? RIVAL[shows[0].kind] : 'Exam Season FC';
  const kickoff = shows[0] ?? null;
  const captain = kickoff?.code ?? null;
  const home = place(xi, 58, 91);
  const away = place(shows.slice(0, 11), 42, 9);
  const ghosts = place(['?', '?', '?'], 30, 30);
  const days = kickoff ? daysUntil(kickoff.day) : null;
  const call = kickoff
    ? `${days === 0 ? 'kick-off today' : days === 1 ? 'kick-off tomorrow' : `${days} days to kick-off`} against ${rival.toLowerCase()}.${mvp ? ` ${mvp.toLowerCase()} is in form.` : ''}`
    : 'pre-season. book an exam and the rivalry starts.';
  const stat = (n: number | string, label: string) => (
    <View style={{ flex: 1, alignItems: 'center' }}>
      <Text style={{ fontFamily: F.black, fontSize: 20 * s, lineHeight: 22 * s, color: '#FFFFFF' }}>{n}</Text>
      <Text style={{ fontFamily: F.bold, fontSize: 8 * s, letterSpacing: 1.2, color: 'rgba(255,255,255,0.6)', textTransform: 'uppercase' }}>{label}</Text>
    </View>
  );

  return (
    <View style={{ width: W, height: W * ASPECT, backgroundColor: NIGHT, overflow: 'hidden' }}>
      {/* home vs away */}
      <View style={{ paddingHorizontal: 14 * s, paddingTop: 16 * s, gap: 8 * s }}>
        <Text style={{ fontFamily: F.bold, fontSize: 9.5 * s, letterSpacing: 2, color: sc.accent, textTransform: 'uppercase', textAlign: 'center' }}>Matchday · {season} {year.slice(2)}</Text>
        <Row style={{ alignItems: 'center' }} gap={6 * s}>
          <Row gap={7 * s} style={{ flex: 1, minWidth: 0 }}>
            <Crest size={42 * s} bg={GRASS} ring={sc.accent} label={`${(name[0] ?? 'U').toUpperCase()}FC`} />
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={{ fontFamily: F.black, fontSize: 13 * s, lineHeight: 14 * s, color: '#FFFFFF' }} numberOfLines={2}>{club}</Text>
              <Text style={{ fontFamily: F.bold, fontSize: 7.5 * s, letterSpacing: 1.4, color: 'rgba(255,255,255,0.55)', textTransform: 'uppercase' }}>Home</Text>
            </View>
          </Row>
          <View style={{ alignItems: 'center', width: 58 * s }}>
            <Text style={{ fontFamily: F.black, fontSize: 24 * s, lineHeight: 25 * s, color: sc.accent }}>VS</Text>
            <Text style={{ fontFamily: F.black, fontSize: 10 * s, color: '#FFFFFF' }}>{kickoff ? short(kickoff.day).toUpperCase() : 'TBC'}</Text>
          </View>
          <Row gap={7 * s} style={{ flex: 1, minWidth: 0, flexDirection: 'row-reverse' }}>
            <Crest size={42 * s} bg={kickoff ? RED : '#3A3F3C'} ring="#FFFFFF" label={kickoff ? initials(rival) : '?'} />
            <View style={{ flex: 1, minWidth: 0, alignItems: 'flex-end' }}>
              <Text style={{ fontFamily: F.black, fontSize: 13 * s, lineHeight: 14 * s, color: '#FFFFFF', textAlign: 'right' }} numberOfLines={2}>{rival.toUpperCase()}</Text>
              <Text style={{ fontFamily: F.bold, fontSize: 7.5 * s, letterSpacing: 1.4, color: 'rgba(255,255,255,0.55)', textTransform: 'uppercase' }}>Away</Text>
            </View>
          </Row>
        </Row>
        <Text style={{ fontFamily: F.bold, fontSize: 8.5 * s, letterSpacing: 0.8, color: 'rgba(255,255,255,0.6)', textAlign: 'center' }} numberOfLines={1}>
          Venue: {uni || 'campus'} · Ref: the prof{kickoff ? ` · ${SHOW_LABEL[kickoff.kind]}, ${kickoff.code}` : ''}
        </Text>
      </View>

      {/* both sides on one pitch */}
      <View style={{ flex: 1, marginHorizontal: 12 * s, marginTop: 10 * s, borderRadius: 14 * s, overflow: 'hidden', backgroundColor: GRASS }}>
        <View pointerEvents="none" style={{ position: 'absolute', top: 0, bottom: 0, left: 0, right: 0 }}>
          {Array.from({ length: 12 }, (_, i) => <View key={i} style={{ flex: 1, backgroundColor: i % 2 ? 'rgba(255,255,255,0.06)' : 'transparent' }} />)}
        </View>
        <View pointerEvents="none" style={{ position: 'absolute', top: 8 * s, bottom: 8 * s, left: 8 * s, right: 8 * s, borderWidth: 1.5 * s, borderColor: LINE, borderRadius: 4 * s }} />
        <View pointerEvents="none" style={{ position: 'absolute', top: '50%', left: 8 * s, right: 8 * s, height: 1.5 * s, backgroundColor: LINE }} />
        <View pointerEvents="none" style={{ position: 'absolute', top: '50%', left: '50%', width: 62 * s, height: 62 * s, marginLeft: -31 * s, marginTop: -31 * s, borderRadius: 31 * s, borderWidth: 1.5 * s, borderColor: LINE }} />
        <View pointerEvents="none" style={{ position: 'absolute', top: 8 * s, left: '27%', right: '27%', height: 34 * s, borderWidth: 1.5 * s, borderTopWidth: 0, borderColor: LINE }} />
        <View pointerEvents="none" style={{ position: 'absolute', bottom: 8 * s, left: '27%', right: '27%', height: 34 * s, borderWidth: 1.5 * s, borderBottomWidth: 0, borderColor: LINE }} />

        {away.map(({ item: sh, keeper, no, x, y }, i) => (
          <View key={`a-${i}`} style={{ position: 'absolute', left: `${x}%`, top: `${y}%`, width: 96 * s, marginLeft: -48 * s, marginTop: -16 * s, alignItems: 'center' }}>
            <View style={{ width: 28 * s, height: 28 * s, borderRadius: 14 * s, backgroundColor: keeper ? C.ink : RED, borderWidth: 1.5 * s, borderColor: '#FFFFFF', alignItems: 'center', justifyContent: 'center' }}>
              <Text style={{ fontFamily: F.black, fontSize: 12 * s, color: '#FFFFFF' }}>{no}</Text>
            </View>
            <View style={{ marginTop: 3 * s, backgroundColor: 'rgba(120,20,30,0.9)', borderRadius: 4 * s, paddingHorizontal: 5 * s, paddingVertical: 1.5 * s }}>
              <Text style={{ fontFamily: F.black, fontSize: 9 * s, letterSpacing: 0.4, color: '#FFFFFF', textTransform: 'uppercase' }} numberOfLines={1}>{SHOW_LABEL[sh.kind]}</Text>
            </View>
            <Text style={{ fontFamily: F.bold, fontSize: 7.5 * s, color: 'rgba(255,255,255,0.85)', marginTop: 1 * s }} numberOfLines={1}>{sh.code} · {short(sh.day)}</Text>
          </View>
        ))}
        {!shows.length ? (
          <>
            {ghosts.map(({ x, y }, i) => (
              <View key={`g-${i}`} style={{ position: 'absolute', left: `${x}%`, top: `${y}%`, width: 60 * s, marginLeft: -30 * s, marginTop: -16 * s, alignItems: 'center' }}>
                <View style={{ width: 28 * s, height: 28 * s, borderRadius: 14 * s, backgroundColor: 'rgba(255,255,255,0.16)', alignItems: 'center', justifyContent: 'center' }}>
                  <Text style={{ fontFamily: F.black, fontSize: 13 * s, color: '#FFFFFF' }}>?</Text>
                </View>
                <Text style={{ fontFamily: F.black, fontSize: 8 * s, color: 'rgba(255,255,255,0.7)', marginTop: 3 * s }}>TBC</Text>
              </View>
            ))}
            <Text style={{ position: 'absolute', top: '12%', left: 0, right: 0, textAlign: 'center', fontFamily: F.hand, fontSize: 15 * s, color: 'rgba(255,255,255,0.85)' }}>book your exams to name the opposition</Text>
          </>
        ) : null}

        {home.map(({ item: c, keeper, no, x, y }) => {
          const star = c.code === mvp;
          return (
            <Tap key={c.code} code={c.code} onOpen={onOpen} style={{ position: 'absolute', left: `${x}%`, top: `${y}%`, width: 96 * s, marginLeft: -48 * s, marginTop: -16 * s, alignItems: 'center' }}>
              <View style={{ width: 30 * s, height: 30 * s, borderRadius: 15 * s, backgroundColor: star ? sc.accent : keeper ? KEEPER : '#FFFFFF', borderWidth: star ? 2 * s : 0, borderColor: '#FFFFFF', alignItems: 'center', justifyContent: 'center' }}>
                <Text style={{ fontFamily: F.black, fontSize: 12.5 * s, color: C.ink }}>{no}</Text>
                {c.code === captain ? (
                  <View style={{ position: 'absolute', left: -6 * s, top: -4 * s, width: 14 * s, height: 14 * s, borderRadius: 7 * s, backgroundColor: C.ink, borderWidth: 1 * s, borderColor: sc.accent, alignItems: 'center', justifyContent: 'center' }}>
                    <Text style={{ fontFamily: F.black, fontSize: 7.5 * s, color: sc.accent }}>C</Text>
                  </View>
                ) : null}
                {star ? <Text style={{ position: 'absolute', right: -12 * s, top: 8 * s, fontSize: 13 * s }}>⭐</Text> : null}
              </View>
              <View style={{ marginTop: 3 * s, backgroundColor: star ? sc.accent : 'rgba(13,40,24,0.9)', borderRadius: 4 * s, paddingHorizontal: 5 * s, paddingVertical: 1.5 * s }}>
                <Text style={{ fontFamily: F.black, fontSize: 9.5 * s, letterSpacing: 0.3, color: star ? C.ink : '#FFFFFF' }} numberOfLines={1}>{c.code}</Text>
              </View>
            </Tap>
          );
        })}
      </View>

      {/* player of the match, the numbers, the call */}
      <View style={{ paddingHorizontal: 14 * s, paddingTop: 10 * s, gap: 8 * s }}>
        {mvp ? (
          <Row gap={8 * s} style={{ backgroundColor: 'rgba(255,216,61,0.14)', borderRadius: 10 * s, paddingHorizontal: 10 * s, paddingVertical: 7 * s }}>
            <Text style={{ fontSize: 16 * s }}>⭐</Text>
            <Text style={{ fontFamily: F.bold, fontSize: 9 * s, letterSpacing: 1.4, color: sc.accent, textTransform: 'uppercase' }}>Player of the match</Text>
            <Text style={{ fontFamily: F.black, fontSize: 14 * s, color: '#FFFFFF', flex: 1, textAlign: 'right' }} numberOfLines={1}>{mvp}</Text>
          </Row>
        ) : null}
        <Row gap={0}>
          {stat(courses.length, 'Squad')}
          {stat(shows.length, 'Fixtures')}
          {mates ? stat(mates, 'Mates in it') : stat(days ?? '–', 'Days to KO')}
          {stat(shows.some((x) => x.kind === 'final') ? 'Yes' : 'No', 'Final booked')}
        </Row>
        <Text style={{ fontFamily: F.hand, fontSize: 16 * s, lineHeight: 17 * s, color: sc.accent, textAlign: 'center' }} numberOfLines={2}>{call}</Text>
      </View>

      <View style={{ paddingHorizontal: 14 * s, paddingTop: 6 * s, paddingBottom: 14 * s, gap: 2 * s }}>
        {bench.length ? <Text style={{ fontFamily: F.bold, fontSize: 8.5 * s, letterSpacing: 1, color: 'rgba(255,255,255,0.7)', textTransform: 'uppercase' }} numberOfLines={1}>Bench: {bench.map((c) => nb(c.code)).join(' · ')}</Text> : null}
        <Row style={{ justifyContent: 'space-between' }}>
          <Text style={{ fontFamily: F.bold, fontSize: 9.5 * s, color: 'rgba(255,255,255,0.8)' }}>in any of these? add yours on uni life</Text>
          <Text style={{ fontFamily: F.black, fontSize: 16 * s, letterSpacing: -0.5, color: '#FFFFFF' }}>uni life</Text>
        </Row>
      </View>
    </View>
  );
}

// 👗 ── the magazine cover ───────────────────────────────────────────────────
const TAGLINES = ['the it class of the season', 'front row at 9am', "lecture looks we're obsessed with", 'the 2:59 question, styled', 'what to wear to a deadline'];
const COVER_ID = 996;

function Magazine({ sc, name, uni, courses, shows, mvp, width: W, season, year, cover, onOpen }: CardProps) {
  const s = W / 360;
  const N = name.toUpperCase();
  const issue = `${season === 'summer' || season === 'spring' ? 'SS' : 'AW'}${year.slice(2)}`;
  // The masthead fills the width: Playfair capitals run about 0.74em wide.
  const mast = Math.min(96, 328 / (Math.max(4, N.length) * 0.74)) * s;
  const star = courses.find((c) => c.code === mvp) ?? courses[0];
  const others = courses.filter((c) => c !== star);
  const lead = others.slice(0, 2);
  const rest = others.slice(2);
  const edit = shows[0] ?? null;
  const bars = '3121321131221312311213'.split('').map(Number);

  return (
    <View style={{ width: W, height: W * ASPECT, backgroundColor: sc.bg, overflow: 'hidden' }}>
      <Image source={{ uri: cover || coverUrl(COVER_ID) }} style={{ position: 'absolute', width: '100%', height: '100%' }} resizeMode="cover" />
      <View pointerEvents="none" style={{ position: 'absolute', top: 0, left: 0, right: 0, height: '30%' }}>
        {Array.from({ length: 24 }, (_, i) => <View key={i} style={{ flex: 1, backgroundColor: `rgba(22,20,29,${(0.5 * (1 - i / 24) ** 2).toFixed(3)})` }} />)}
      </View>
      <Fade to={0.88} height="58%" />

      {/* masthead */}
      <View style={{ paddingHorizontal: 14 * s, paddingTop: 14 * s }}>
        <Row style={{ justifyContent: 'space-between' }}>
          <Text style={{ fontFamily: F.bold, fontSize: 8.5 * s, letterSpacing: 2.2, color: '#FFFFFF' }}>{issue}</Text>
          <Text style={{ fontFamily: F.bold, fontSize: 8.5 * s, letterSpacing: 2.2, color: '#FFFFFF' }}>THE CLASSES ISSUE</Text>
          <Text style={{ fontFamily: F.bold, fontSize: 8.5 * s, letterSpacing: 2.2, color: '#FFFFFF' }} numberOfLines={1}>{(uni || 'campus').toUpperCase()}</Text>
        </Row>
        <Text style={{ fontFamily: F.serif, fontSize: mast, lineHeight: mast * 1.02, letterSpacing: -mast * 0.03, color: '#FFFFFF', textAlign: 'center', marginTop: 2 * s }} numberOfLines={1}>{N}</Text>
      </View>

      {/* the sticker */}
      <View style={{ position: 'absolute', right: 16 * s, top: W * ASPECT * 0.3, width: 80 * s, height: 80 * s, borderRadius: 40 * s, backgroundColor: sc.accent, alignItems: 'center', justifyContent: 'center', transform: [{ rotate: '12deg' }] }}>
        <Text style={{ fontFamily: F.bold, fontSize: 8 * s, letterSpacing: 1.2, color: C.ink }}>THE</Text>
        <Text style={{ fontFamily: F.serif, fontSize: 20 * s, lineHeight: 22 * s, color: C.ink }}>{courses.length}</Text>
        <Text style={{ fontFamily: F.bold, fontSize: 8 * s, letterSpacing: 1.2, color: C.ink }}>LOOKS</Text>
      </View>

      {/* cover lines */}
      <View style={{ position: 'absolute', left: 16 * s, top: W * ASPECT * 0.27, width: W * 0.6, gap: 12 * s }}>
        {star ? (
          <Tap code={star.code} onOpen={onOpen}>
            <Text style={{ fontFamily: F.bold, fontSize: 8.5 * s, letterSpacing: 2, color: sc.accent }}>COVER STAR</Text>
            <Text style={{ fontFamily: F.serifItalic, fontSize: 36 * s, lineHeight: 40 * s, color: '#FFFFFF' }} numberOfLines={1}>{star.code}</Text>
            <Text style={{ fontFamily: F.serifLight, fontSize: 14 * s, color: '#FFFFFF' }}>{TAGLINES[0]}</Text>
          </Tap>
        ) : null}
        {lead.map((c, i) => (
          <Tap key={c.code} code={c.code} onOpen={onOpen}>
            <Text style={{ fontFamily: F.serif, fontSize: 20 * s, lineHeight: 24 * s, color: '#FFFFFF' }} numberOfLines={1}>{c.code}</Text>
            <Text style={{ fontFamily: F.bold, fontSize: 9.5 * s, letterSpacing: 0.4, color: 'rgba(255,255,255,0.9)' }}>{TAGLINES[(i + 1) % TAGLINES.length]}</Text>
          </Tap>
        ))}
      </View>

      {/* the edit, the rest, the barcode */}
      <View style={{ position: 'absolute', left: 16 * s, right: 16 * s, bottom: 14 * s, gap: 8 * s }}>
        {edit ? (
          <View>
            <Text style={{ fontFamily: F.serifItalic, fontSize: 26 * s, lineHeight: 30 * s, color: sc.accent }}>The {SHOW_LABEL[edit.kind].toLowerCase()} edit</Text>
            <Text style={{ fontFamily: F.bold, fontSize: 9.5 * s, letterSpacing: 1.2, color: '#FFFFFF' }}>{edit.code} · {short(edit.day).toUpperCase()} · {TAGLINES[4].toUpperCase()}</Text>
          </View>
        ) : null}
        {rest.length ? <Text style={{ fontFamily: F.bold, fontSize: 10 * s, lineHeight: 15 * s, letterSpacing: 1.6, color: '#FFFFFF' }}>PLUS {rest.map((c) => nb(c.code)).join('  /  ')}</Text> : null}
        <Row style={{ justifyContent: 'space-between', alignItems: 'flex-end' }}>
          <View style={{ backgroundColor: '#FFFFFF', paddingHorizontal: 5 * s, paddingTop: 4 * s, paddingBottom: 2 * s, borderRadius: 2 * s }}>
            <Row gap={1 * s} style={{ alignItems: 'stretch', height: 24 * s }}>
              {bars.map((b, i) => <View key={i} style={{ width: b * s, backgroundColor: i % 2 ? 'transparent' : C.ink }} />)}
            </Row>
            <Text style={{ fontFamily: F.bold, fontSize: 6 * s, letterSpacing: 1, color: C.ink, textAlign: 'center' }}>0 {year.slice(2)} {courses.length}0 01</Text>
          </View>
          <View style={{ alignItems: 'flex-end' }}>
            <Text style={{ fontFamily: F.serifLight, fontSize: 14 * s, color: '#FFFFFF' }}>front row? add yours on</Text>
            <Text style={{ fontFamily: F.serif, fontSize: 20 * s, lineHeight: 24 * s, color: '#FFFFFF' }}>uni life</Text>
          </View>
        </Row>
      </View>
    </View>
  );
}

// 🎮 ── level select ─────────────────────────────────────────────────────────
const NEON = '#5CFFB0';
const VOID = '#140F26';
const TILE = '#2A1F4D';
const PATH = '#3B2E6E';
// Fixed star positions, so the sky is the same every time it renders.
const STARS = Array.from({ length: 34 }, (_, i) => ({ x: ((i * 37) % 97) + 1.5, y: ((i * 61) % 97) + 1.5, big: i % 3 === 0, neon: i % 5 === 0 }));

function LevelMap({ name, courses, shows, mvp, mates, width: W, season, year, onOpen }: CardProps) {
  const s = W / 360;
  const H = W * ASPECT;
  const levels = courses.slice(0, 12);
  const cols = levels.length > 8 ? 3 : 2;
  const rows = Math.max(1, Math.ceil(levels.length / cols));
  const top = 118 * s;
  const mapH = H - top - 120 * s;
  const tileW = (cols === 3 ? 92 : 120) * s;
  const tileH = 52 * s;
  const xs = cols === 3 ? [0.2, 0.5, 0.8] : [0.29, 0.71];
  // Snake order: left to right, then back.
  const nodes = levels.map((c, i) => {
    const r = Math.floor(i / cols);
    const k = i % cols;
    const col = r % 2 ? cols - 1 - k : k;
    return { c, i, x: xs[col] * W, y: top + tileH / 2 + (rows === 1 ? mapH * 0.25 : (mapH * 0.66 * r) / (rows - 1)) };
  });
  const boss = { x: W / 2, y: top + mapH * 0.9 };
  const xp = courses.length * 100 + shows.length * 250 + mates * 50;
  const ko = shows[0] ?? null;
  const px = (size: number, color: string) => ({ fontFamily: F.pixel, fontSize: size * s, lineHeight: size * 1.6 * s, color });
  const bar = (x1: number, y1: number, x2: number, y2: number, key: string) => (
    <View key={key} style={{ position: 'absolute', left: Math.min(x1, x2) - 3 * s, top: Math.min(y1, y2) - 3 * s, width: Math.abs(x2 - x1) + 6 * s, height: Math.abs(y2 - y1) + 6 * s, backgroundColor: PATH }} />
  );
  const last = nodes[nodes.length - 1];

  return (
    <View style={{ width: W, height: H, backgroundColor: VOID, overflow: 'hidden' }}>
      {STARS.map((st, i) => (
        <View key={i} style={{ position: 'absolute', left: `${st.x}%`, top: `${st.y}%`, width: (st.big ? 3 : 2) * s, height: (st.big ? 3 : 2) * s, backgroundColor: st.neon ? NEON : '#FFFFFF', opacity: 0.5 }} />
      ))}

      {/* the HUD */}
      <View style={{ paddingHorizontal: 14 * s, paddingTop: 14 * s, gap: 4 * s }}>
        <Row style={{ justifyContent: 'space-between' }}>
          <Text style={px(9, '#FFFFFF')} numberOfLines={1}>P1 {name.toUpperCase().slice(0, 10)}</Text>
          <Row gap={2 * s}>{[0, 1, 2].map((i) => <Text key={i} style={{ fontSize: 11 * s }}>❤️</Text>)}</Row>
        </Row>
        <Row style={{ justifyContent: 'space-between' }}>
          <Text style={px(7, NEON)}>WORLD {season.toUpperCase()}-{year.slice(2)}</Text>
          <Text style={px(7, C.yellow)}>XP {xp}</Text>
        </Row>
        <Text style={[px(14, C.yellow), { textAlign: 'center', marginTop: 10 * s }]}>SELECT LEVEL</Text>
      </View>

      {/* the path, then the levels on it */}
      {nodes.map((n, i) => {
        const next = nodes[i + 1];
        if (!next) return null;
        return Math.abs(next.y - n.y) < 1 ? bar(n.x, n.y, next.x, next.y, `p-${i}`) : bar(n.x, n.y, n.x, next.y, `p-${i}`);
      })}
      {last ? bar(last.x, last.y, boss.x, last.y, 'p-across') : null}
      {last ? bar(boss.x, last.y, boss.x, boss.y, 'p-down') : null}

      {nodes.map(({ c, i, x, y }) => {
        const legend = c.code === mvp;
        return (
          <Tap key={c.code} code={c.code} onOpen={onOpen} style={{ position: 'absolute', left: x - tileW / 2, top: y - tileH / 2, width: tileW, height: tileH, backgroundColor: TILE, borderWidth: 3 * s, borderColor: legend ? C.yellow : NEON, alignItems: 'center', justifyContent: 'center' }}>
            <Text style={px(6, legend ? C.yellow : NEON)}>{legend ? 'LEGENDARY' : `LEVEL 1-${i + 1}`}</Text>
            <Text style={px(cols === 3 ? 7 : 8.5, '#FFFFFF')} numberOfLines={1}>{c.code}</Text>
          </Tap>
        );
      })}
      {nodes[0] ? (
        <View style={{ position: 'absolute', left: nodes[0].x - 14 * s, top: nodes[0].y - tileH / 2 - 24 * s, alignItems: 'center', width: 28 * s }}>
          <Text style={px(7, C.yellow)}>P1</Text>
          <View style={{ width: 0, height: 0, borderLeftWidth: 6 * s, borderRightWidth: 6 * s, borderTopWidth: 8 * s, borderLeftColor: 'transparent', borderRightColor: 'transparent', borderTopColor: C.yellow }} />
        </View>
      ) : null}

      {/* the boss: your first exam */}
      <View style={{ position: 'absolute', left: boss.x - 124 * s, top: boss.y - 34 * s, width: 248 * s, height: 68 * s, backgroundColor: '#3A0F2A', borderWidth: 3 * s, borderColor: C.pink, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 10 * s, gap: 10 * s }}>
        <Text style={{ fontSize: 30 * s }}>{ko ? '🐉' : '❔'}</Text>
        <View style={{ flex: 1 }}>
          <Text style={px(7, C.pink)}>FINAL BOSS</Text>
          <Text style={px(10, '#FFFFFF')} numberOfLines={1}>{ko ? SHOW_LABEL[ko.kind].toUpperCase() : '???'}</Text>
          <Text style={px(6, 'rgba(255,255,255,0.75)')} numberOfLines={1}>{ko ? `${ko.code} ${short(ko.day).toUpperCase()}` : 'BOOK AN EXAM TO SPAWN IT'}</Text>
        </View>
      </View>

      <View style={{ position: 'absolute', left: 0, right: 0, bottom: 14 * s, alignItems: 'center', gap: 4 * s }}>
        <Text style={px(12, C.yellow)}>PRESS START</Text>
        <Text style={px(6.5, NEON)}>JOIN THE PARTY ON UNI LIFE</Text>
        <Text style={{ fontFamily: F.black, fontSize: 15 * s, letterSpacing: -0.5, color: '#FFFFFF' }}>uni life</Text>
      </View>
    </View>
  );
}

// 🎤 🎬 ── the bill: your MVP headlines ───────────────────────────────────────
function Poster({ sc, name, uni, courses, shows, mvp, width: W, season, year, onOpen }: CardProps) {
  const s = W / 360;
  const N = name.toUpperCase();
  const S = season.toUpperCase();
  const yy = year.slice(2);
  const film = sc.id === 'film';
  const [small, big, crown, hook] = film
    ? [`${uni || 'campus'} pictures presents`, `${N} IN ${S} '${yy}`, '★ best picture ★', 'in the cast? add yours on uni life']
    : [`${uni || 'campus'} presents`, `${N}'S ${S} TOUR`, 'headliner', 'on the guest list? add yours on uni life'];
  const first = courses.find((c) => c.code === mvp) ?? courses[0];
  const rest = courses.filter((c) => c !== first);
  const second = rest.slice(0, 2);
  const others = rest.slice(2);
  const opener = shows[0] ?? null;
  const code = (c: CardCourse, size: number) => (
    <Tap key={c.code} code={c.code} onOpen={onOpen}>
      <Text style={{ fontFamily: F.black, fontSize: size * s, lineHeight: size * 1.05 * s, letterSpacing: -size * 0.03, color: sc.fg, textAlign: 'center' }} numberOfLines={1}>{c.code}</Text>
    </Tap>
  );
  const bulbs = (edge: object, key: string) => (
    <Row key={key} style={{ position: 'absolute', left: 16 * s, right: 16 * s, justifyContent: 'space-between', ...edge }} gap={0}>
      {Array.from({ length: 16 }, (_, i) => <View key={i} style={{ width: 7 * s, height: 7 * s, borderRadius: 4 * s, backgroundColor: sc.accent, opacity: i % 2 ? 0.45 : 1 }} />)}
    </Row>
  );

  return (
    <View style={{ width: W, height: W * ASPECT, backgroundColor: sc.bg, overflow: 'hidden', padding: 22 * s, justifyContent: 'space-between' }}>
      {film ? (
        <>
          {bulbs({ top: 10 * s }, 'top')}
          {bulbs({ bottom: 10 * s }, 'bottom')}
        </>
      ) : (
        <>
          <View pointerEvents="none" style={{ position: 'absolute', right: -90 * s, top: -90 * s, width: 300 * s, height: 300 * s, borderRadius: 150 * s, backgroundColor: C.pink, opacity: 0.3 }} />
          <View pointerEvents="none" style={{ position: 'absolute', left: -90 * s, bottom: -110 * s, width: 300 * s, height: 300 * s, borderRadius: 150 * s, backgroundColor: C.grape, opacity: 0.3 }} />
        </>
      )}

      <View style={{ alignItems: 'center', gap: 4 * s, paddingTop: 14 * s }}>
        <Text style={{ fontFamily: F.bold, fontSize: 10 * s, letterSpacing: 2, color: sc.accent, textTransform: 'uppercase' }}>{small}</Text>
        <Text style={{ fontFamily: F.black, fontSize: 32 * s, lineHeight: 34 * s, letterSpacing: -1, color: sc.fg, textAlign: 'center' }} numberOfLines={2}>{big}</Text>
      </View>

      <View style={{ alignItems: 'center', gap: 10 * s }}>
        {first ? (
          <View style={{ alignItems: 'center', gap: 2 * s }}>
            <Text style={{ fontFamily: F.bold, fontSize: 10 * s, letterSpacing: 2, color: sc.accent, textTransform: 'uppercase' }}>{crown}</Text>
            {code(first, 58)}
          </View>
        ) : null}
        {second.length ? <View style={{ alignItems: 'center', gap: 2 * s }}>{second.map((c) => code(c, 34))}</View> : null}
        {others.length ? <Text style={{ fontFamily: F.bold, fontSize: 18 * s, lineHeight: 26 * s, color: sc.fg, opacity: 0.85, textAlign: 'center' }}>{others.map((c) => nb(c.code)).join('  ·  ')}</Text> : null}
        {opener ? (
          <View style={{ marginTop: 8 * s, borderWidth: 1.5 * s, borderColor: sc.accent, borderRadius: 999, paddingHorizontal: 14 * s, paddingVertical: 6 * s }}>
            <Text style={{ fontFamily: F.bold, fontSize: 10.5 * s, letterSpacing: 1.2, color: sc.accent, textTransform: 'uppercase' }}>{film ? 'Premiere' : 'Opening night'}: {SHOW_LABEL[opener.kind]} · {opener.code} · {short(opener.day)}</Text>
          </View>
        ) : null}
      </View>

      <View style={{ alignItems: 'center', gap: 2 * s, paddingBottom: film ? 10 * s : 0 }}>
        <Text style={{ fontFamily: F.hand, fontSize: 20 * s, color: sc.accent, textAlign: 'center' }}>{hook}</Text>
        <Text style={{ fontFamily: F.black, fontSize: 17 * s, letterSpacing: -0.5, color: sc.fg }}>uni life</Text>
      </View>
    </View>
  );
}

// ── the card on Campus: shown, restyled, shared ─────────────────────────────
const SAMPLE: CardCourse[] = ['ECON 101', 'PSYC 100', 'MATH 110', 'ENGL 105', 'HIST 120'].map((code) => ({ code, next_kind: null, next_day: null }));
const SAMPLE_SHOWS: Show[] = [{ code: 'ECON 101', kind: 'midterm', day: dayKey(addDays(new Date(), 12)), title: null }];
const COVER_KEY = 'ul-cover-photo';
const MVP_LABEL: Record<SceneId, string> = { soccer: 'Your MVP ⭐', fashion: 'Cover star', gaming: 'Legendary level', film: 'Best picture', music: 'Headliner' };

export function ShareLineup() {
  const courses = useMyCourses();
  const showsQ = useMyShows();
  const profile = useProfile().data;
  const set = useSetInterests();
  const act = useCourseActions();
  const ref = useRef<ComponentRef<typeof View>>(null);
  const [w, setW] = useState(0);
  const [busy, setBusy] = useState(false);
  const [local, setLocal] = useState<SceneId | null>(null);
  // Your own cover photo stays on this phone; it is never uploaded.
  const [cover, setCover] = useState<string | null>(null);
  useEffect(() => { void AsyncStorage.getItem(COVER_KEY).then(setCover).catch(() => {}); }, []);
  const interests = (profile?.interests ?? []).filter(isScene);
  const sc = SCENES[local ?? mainScene(interests)];
  const list = courses.data ?? [];
  const sample = !courses.isLoading && !list.length;
  const [year, rawSeason] = termKey().split('-');
  const season = localSeason(rawSeason, profile?.universities?.timezone);
  const shown: CardCourse[] = sample ? SAMPLE : list.map((c) => ({ code: c.code, next_kind: c.next_kind, next_day: c.next_day, friends: c.friends.length }));
  const shows = sample ? SAMPLE_SHOWS : showsQ.data ?? [];
  // Your pick; otherwise the class most of your friends are in, otherwise the first.
  const picked = list.find((c) => c.mvp)?.code ?? null;
  const crowd = [...list].sort((a, b) => b.friends.length - a.friends.length)[0];
  const mvp = sample ? 'PSYC 100' : picked ?? (crowd && crowd.friends.length ? crowd.code : list[0]?.code ?? null);
  const mates = new Set(list.flatMap((c) => c.friends.map((f) => f.id))).size;
  const cardW = Math.min(w, 340);

  // Restyling makes that scene your main one, so your classes follow it.
  const restyle = (id: SceneId) => { setLocal(id); set.mutate([id, ...interests.filter((x) => x !== id)]); };
  const beCover = async () => {
    const a = await pickPhoto();
    if (!a) return;
    setCover(a.uri);
    void AsyncStorage.setItem(COVER_KEY, a.uri).catch(() => {});
  };

  const share = async () => {
    setBusy(true);
    const words = `My ${season} lineup: ${list.map((c) => c.code).join(' · ')}. In any of these? Add yours on Uni Life.`;
    try {
      if (Platform.OS === 'web') {
        // The picture shares from the phone app; on the web the words go to the clipboard.
        await Clipboard.setStringAsync(words);
        notify('Lineup copied', 'Paste it anywhere. Post the card itself from the Uni Life app on your phone.');
        return;
      }
      if (!(await Sharing.isAvailableAsync())) throw new Error('no image sharing here');
      // Loaded on tap, so a build without the native module still runs and shares the words.
      const { captureRef } = require('react-native-view-shot') as typeof import('react-native-view-shot');
      const uri = await captureRef(ref, { format: 'png', quality: 1, result: 'tmpfile' });
      await Sharing.shareAsync(uri, { mimeType: 'image/png', UTI: 'public.png', dialogTitle: 'Share your lineup' });
    } catch {
      await Share.share({ message: words }).catch(() => {});
    } finally {
      setBusy(false);
    }
  };

  return (
    <View style={{ gap: 12 }}>
      <View onLayout={(e) => setW(Math.round(e.nativeEvent.layout.width))} style={{ alignItems: 'center' }}>
        {cardW ? (
          <View style={{ borderRadius: 24, overflow: 'hidden' }}>
            <View ref={ref} collapsable={false}>
              <LineupCard sc={sc} name={profile?.first_name ?? 'You'} uni={profile?.universities?.short_name ?? ''} courses={shown} shows={shows} mvp={mvp} mates={mates}
                width={cardW} season={season} year={year} cover={cover} onOpen={sample ? undefined : (code) => router.push({ pathname: '/course', params: { code } })} />
            </View>
            {sample ? (
              <View style={{ position: 'absolute', top: 0, bottom: 0, left: 0, right: 0, backgroundColor: 'rgba(22,20,29,0.55)', alignItems: 'center', justifyContent: 'center', padding: 28, gap: 14 }}>
                <Text style={{ fontFamily: F.black, fontSize: 22, lineHeight: 26, color: '#FFFFFF', textAlign: 'center' }}>Your lineup drops when you add a class</Text>
                <Btn title="Add your classes" feather="plus" kind="yellow" onPress={() => router.push('/courses')} style={{ alignSelf: 'stretch' }} />
              </View>
            ) : null}
          </View>
        ) : <View style={{ width: '100%', aspectRatio: 9 / 16 }} />}
      </View>

      {!sample ? <Btn title="Share to your story" feather="instagram" busy={busy} onPress={share} /> : null}

      <Row style={{ justifyContent: 'space-between' }}>
        <Cap>{sc.name}</Cap>
        <Row gap={5}>
          {SCENE_IDS.map((id) => {
            const on = id === sc.id;
            return (
              <Pressable key={id} accessibilityRole="button" accessibilityState={{ selected: on }} accessibilityLabel={`Style it ${SCENES[id].name.toLowerCase()}`} onPress={() => restyle(id)}
                style={({ pressed }) => ({ width: 36, height: 36, borderRadius: 18, backgroundColor: on ? SCENES[id].bg : C.sheet, borderWidth: on ? 2 : 0, borderColor: C.ink, alignItems: 'center', justifyContent: 'center', opacity: pressed ? 0.7 : 1 })}>
                <Text style={{ fontSize: 17 }}>{SCENES[id].emoji}</Text>
              </Pressable>
            );
          })}
        </Row>
      </Row>

      {!sample ? (
        <View style={{ gap: 8 }}>
          <Row style={{ justifyContent: 'space-between' }}>
            <Cap>{MVP_LABEL[sc.id]}</Cap>
            {sc.id === 'fashion' ? <Link title={cover ? 'Change the cover' : 'Be the cover'} onPress={() => void beCover()} /> : null}
          </Row>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
            {list.map((c) => <Chip key={c.code} small label={c.code} on={c.code === mvp} color={C.yellow} onPress={() => act.setMvp.mutate(c.mvp ? null : c.code)} />)}
          </ScrollView>
          <ErrorText error={act.setMvp.error ?? set.error} />
        </View>
      ) : null}
    </View>
  );
}
