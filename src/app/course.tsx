import { useState } from 'react';
import { Pressable, Share, Text, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';

import {
  LINEUP, SHOW_LABEL, useCourseActions, useCourseLines, useCoursePage, useReport,
  type CoursePage, type LineupSlot, type SceneId, type ShowKind,
} from '@/lib/api';
import { useProfile, useUserId } from '@/lib/auth';
import { courseColor, courseInk, daysUntil, whenShow } from '@/lib/course-color';
import { agoLabel, dayKey, fromKey, localSeason, termKey } from '@/lib/dates';
import { SCENES, SCENE_IDS, sceneFor, type Scene } from '@/lib/scenes';
import { C, F, T } from '@/lib/theme';
import { ScenePoster, SceneLineup } from '@/components/scene';
import {
  B, Btn, Cap, Card, Chip, Empty, ErrorText, Field, Hand, Link, Loading, P, Row, Screen, Section, TopBar, confirm,
} from '@/components/ui';

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const KINDS = Object.keys(SHOW_LABEL) as ShowKind[];

// The class page. Each class plays in a scene from what you're into: a match,
// a tour, fashion week, a boss fight or a premiere. The shows are your exams
// and deadlines, the lineup is your six, the drama is what happened today.
export default function Course() {
  const { code: raw } = useLocalSearchParams<{ code?: string }>();
  const code = (raw ?? '').toString();
  const page = useCoursePage(code);
  const profile = useProfile();
  const act = useCourseActions();
  // Switching shows at once; the server catches up behind it.
  const [picked, setPicked] = useState<SceneId | null | undefined>(undefined);
  const p = page.data;

  if (page.isLoading) return <Screen><TopBar title={code} /><Loading /></Screen>;
  if (!p) {
    return (
      <Screen>
        <TopBar title={code || 'Class'} />
        <ErrorText error={page.error} />
        <Empty title="You're not in this class" sub="Add it to see the tour, the lineup and the drama.">
          <Link title="Your courses" onPress={() => router.replace('/courses')} />
        </Empty>
      </Screen>
    );
  }

  const mine = picked !== undefined ? picked : p.scene;
  const sc = SCENES[sceneFor(p.code, mine, profile.data?.interests)];
  const pick = (id: SceneId) => {
    const next = id === mine ? null : id;
    setPicked(next);
    act.setScene.mutate({ code: p.code, scene: next });
  };

  return (
    <Screen>
      <TopBar title={p.code} />
      <Hero p={p} sc={sc} />
      <ScenePicker sc={sc} mine={mine} onPick={pick} />
      <Tour p={p} sc={sc} />
      <Lineup p={p} sc={sc} />
      {p.placed_me.length ? <PlacedMe p={p} sc={sc} /> : null}
      <Drama p={p} sc={sc} />
      <Footer code={p.code} />
    </Screen>
  );
}

// ── hero: the poster, drawn in the class's scene ────────────────────────────
function Hero({ p, sc }: { p: CoursePage; sc: Scene }) {
  const tz = useProfile().data?.universities?.timezone;
  const [year, rawSeason] = termKey().split('-');
  const season = localSeason(rawSeason, tz);
  const next = p.dates.find((d) => daysUntil(d.day) >= 0) ?? null;
  const crowd = [
    'you',
    ...p.friends.slice(0, 2).map((f) => f.name),
    ...(p.friends.length > 2 ? [`${p.friends.length - 2} more friends`] : []),
    ...(p.classmates ? [`${Math.max(0, p.classmates - p.friends.length)} others`] : []),
  ].filter((x) => x !== '0 others').join(' + ');

  return <ScenePoster sc={sc} code={p.code} title={p.title} next={next} crowd={crowd} friends={p.friends} season={sc.season(season, year)} year={year} />;
}

// Five scenes, one tap each. Tapping your pick again goes back to your interests.
function ScenePicker({ sc, mine, onPick }: { sc: Scene; mine: SceneId | null; onPick: (id: SceneId) => void }) {
  return (
    <Row style={{ justifyContent: 'space-between', marginTop: -6 }} gap={12}>
      <View style={{ flex: 1 }}>
        <Cap>{sc.name}</Cap>
        <P muted style={T.secondary} numberOfLines={1}>{mine ? 'your pick' : 'from your interests'}</P>
      </View>
      <Row gap={5}>
        {SCENE_IDS.map((id) => {
          const on = id === sc.id;
          return (
            <Pressable key={id} accessibilityRole="button" accessibilityState={{ selected: on }} accessibilityLabel={`Make it ${SCENES[id].name.toLowerCase()}`} onPress={() => onPick(id)}
              style={({ pressed }) => ({ width: 36, height: 36, borderRadius: 18, backgroundColor: on ? SCENES[id].bg : C.sheet, borderWidth: on ? 2 : 0, borderColor: C.ink, alignItems: 'center', justifyContent: 'center', opacity: pressed ? 0.7 : 1 })}>
              <Text style={{ fontSize: 17 }}>{SCENES[id].emoji}</Text>
            </Pressable>
          );
        })}
      </Row>
    </Row>
  );
}

// ── the tour: shows as ticket stubs ──────────────────────────────────────────
// The ticket stub takes the scene's colour; on a tour it's the class colour.
const stubOf = (sc: Scene, code: string) =>
  sc.id === 'music' ? { bg: courseColor(code), fg: courseInk(code) }
  : sc.id === 'fashion' || sc.id === 'film' ? { bg: sc.accent, fg: sc.onAccent }
  : { bg: sc.bg, fg: sc.id === 'gaming' ? sc.accent : sc.fg };

function Tour({ p, sc }: { p: CoursePage; sc: Scene }) {
  const act = useCourseActions();
  const [adding, setAdding] = useState(p.dates.length === 0);
  const shows = p.dates.filter((d) => daysUntil(d.day) >= -7);
  const stub = stubOf(sc, p.code);

  return (
    <View style={{ gap: 12 }}>
      <Row style={{ justifyContent: 'space-between' }}>
        <Section>{sc.shows}</Section>
        {!adding ? <Link title={sc.addShow} onPress={() => setAdding(true)} /> : null}
      </Row>

      {shows.map((d) => {
        const n = daysUntil(d.day);
        const past = n < 0;
        const label = SHOW_LABEL[d.kind];
        const date = fromKey(d.day);
        return (
          <Pressable key={d.id} onLongPress={async () => { if (await confirm(`Remove the ${label.toLowerCase()}?`, `${date.getDate()} ${MONTHS[date.getMonth()]}`, 'Remove')) act.removeDate.mutate({ code: p.code, id: d.id }); }}>
            <View style={{ flexDirection: 'row', backgroundColor: C.sheet, borderRadius: 24, overflow: 'hidden', opacity: past ? 0.85 : 1 }}>
              <View style={{ width: 92, alignItems: 'center', justifyContent: 'center', paddingVertical: 18, backgroundColor: past ? C.grey : stub.bg }}>
                <Text style={{ fontFamily: F.black, fontSize: 40, lineHeight: 40, letterSpacing: -2, color: past ? C.muted : stub.fg }}>{date.getDate()}</Text>
                <Text style={[T.label, { color: past ? C.muted : stub.fg }]}>{MONTHS[date.getMonth()]}</Text>
              </View>
              {/* the tear: two notches cut where the stub meets the ticket */}
              <View style={{ position: 'absolute', left: 82, top: -10, width: 20, height: 20, borderRadius: 10, backgroundColor: C.paper }} />
              <View style={{ position: 'absolute', left: 82, bottom: -10, width: 20, height: 20, borderRadius: 10, backgroundColor: C.paper }} />
              <View style={{ flex: 1, padding: 16, paddingLeft: 20, gap: 2, justifyContent: 'center' }}>
                <Cap color={past ? C.muted : C.ink}>{sc.stub} · {label}</Cap>
                <Text style={[T.section, { color: C.ink }]} numberOfLines={2}>{d.title || sc.match(p.code, label)}</Text>
                {past ? (
                  <Link title={sc.after} onPress={() => router.push({ pathname: '/write', params: { prompt: `The ${p.code} ${label.toLowerCase()}` } })} style={{ marginTop: 4 }} />
                ) : (
                  <B style={{ fontSize: 15, color: n <= 3 ? C.pink : C.blue }}>{whenShow(d.day)}</B>
                )}
                {d.others ? <P muted style={T.secondary}>{d.others} others have it</P> : null}
              </View>
            </View>
          </Pressable>
        );
      })}

      {p.suggestions.map((s) => {
        const date = fromKey(s.day);
        return (
          <Card key={`${s.kind}-${s.day}`} tint={C.yellow} style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <View style={{ flex: 1 }}>
              <B>{s.others} classmates have the {SHOW_LABEL[s.kind].toLowerCase()} on {date.getDate()} {MONTHS[date.getMonth()]}</B>
            </View>
            <Link title="Add" color={C.ink} onPress={() => act.addDate.mutate({ code: p.code, kind: s.kind, day: s.day })} />
          </Card>
        );
      })}

      {!shows.length && !adding ? <P muted>Nothing booked yet. Add your midterm and the countdown starts.</P> : null}
      {adding ? <AddShow code={p.code} sc={sc} onDone={() => setAdding(false)} canCancel={p.dates.length > 0} /> : null}
      {shows.length ? <P muted style={[T.secondary, { textAlign: 'center' }]}>Hold a ticket to remove it.</P> : null}
    </View>
  );
}

function AddShow({ code, sc, onDone, canCancel }: { code: string; sc: Scene; onDone: () => void; canCancel: boolean }) {
  const act = useCourseActions();
  const now = new Date();
  const months = Array.from({ length: 5 }, (_, i) => new Date(now.getFullYear(), now.getMonth() + i, 1));
  const [kind, setKind] = useState<ShowKind>('midterm');
  const [month, setMonth] = useState(0);
  const [day, setDay] = useState('');
  const [title, setTitle] = useState('');

  const m = months[month];
  const n = Number(day);
  const candidate = day ? new Date(m.getFullYear(), m.getMonth(), n) : null;
  const exists = !!candidate && candidate.getMonth() === m.getMonth() && n >= 1;
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const future = exists && candidate!.getTime() >= today.getTime();
  const problem = day && !exists ? 'That date does not exist' : day && !future ? 'Pick today or later' : null;

  const book = () =>
    act.addDate.mutate({ code, kind, day: dayKey(candidate!), title: title.trim() || undefined }, {
      onSuccess: () => { setDay(''); setTitle(''); onDone(); },
    });

  return (
    <Card style={{ gap: 14 }}>
      <Section>{sc.bookTitle}</Section>
      <Row style={{ flexWrap: 'wrap' }} gap={6}>
        {KINDS.map((k) => <Chip key={k} small label={SHOW_LABEL[k]} on={kind === k} onPress={() => setKind(k)} />)}
      </Row>
      <Row style={{ flexWrap: 'wrap' }} gap={6}>
        {months.map((d, i) => <Chip key={i} small label={MONTHS[d.getMonth()]} on={month === i} color={courseColor(code)} onPress={() => setMonth(i)} />)}
      </Row>
      <Row gap={10}>
        <View style={{ width: 96 }}>
          <Field value={day} onChangeText={(t) => setDay(t.replace(/\D/g, '').slice(0, 2))} placeholder="Day" keyboardType="number-pad" style={{ backgroundColor: C.paper }} />
        </View>
        <View style={{ flex: 1 }}>
          <Field value={title} onChangeText={setTitle} placeholder="Name (optional)" maxLength={40} style={{ backgroundColor: C.paper }} />
        </View>
      </Row>
      {problem ? <P style={{ color: C.pink, fontFamily: F.bold }}>{problem}</P> : null}
      <ErrorText error={act.addDate.error} />
      <Btn title={sc.bookBtn} feather="calendar" busy={act.addDate.isPending} disabled={!future} onPress={book} />
      {canCancel ? <Link title="Not now" color={C.muted} style={{ alignSelf: 'center' }} onPress={onDone} /> : null}
    </Card>
  );
}

// ── the starting lineup, drawn in the scene ─────────────────────────────────
function Lineup({ p, sc }: { p: CoursePage; sc: Scene }) {
  const act = useCourseActions();
  const me = useUserId();
  const [open, setOpen] = useState<LineupSlot | null>(null);
  const [nick, setNick] = useState('');
  const bySlot = new Map(p.lineup.map((l) => [l.slot, l]));
  const role = LINEUP.find((l) => l.slot === open);
  const spots = LINEUP.map((l) => {
    const who = bySlot.get(l.slot);
    return { slot: l.slot, role: sc.roles[l.slot], classRole: l.role, who: who ? (who.me ? 'you' : who.name.toLowerCase()) : null };
  });

  const put = (a: { person?: string | null; nickname?: string | null }) =>
    open && act.setSlot.mutate({ code: p.code, slot: open, ...a }, { onSuccess: () => { setNick(''); setOpen(null); } });

  return (
    <View style={{ gap: 12 }}>
      <View>
        <Section>{sc.lineup}</Section>
        <P muted style={T.secondary}>{sc.lineupSub(p.code)}. Tap a spot.</P>
      </View>
      <SceneLineup sc={sc} code={p.code} spots={spots} rivals={p.dates.filter((d) => daysUntil(d.day) >= 0)} open={open} onPick={(slot) => { setOpen(open === slot ? null : slot); setNick(''); }} />

      {open && role ? (
        <Card style={{ gap: 12 }}>
          <View>
            <Cap>{sc.roles[open]}</Cap>
            <Hand size={22} color={C.muted}>the {role.role.toLowerCase()}</Hand>
          </View>
          <Row style={{ flexWrap: 'wrap' }} gap={6}>
            {me ? <Chip label="Me" on={!!bySlot.get(open)?.me} onPress={() => put({ person: me })} /> : null}
            {p.friends.map((f) => <Chip key={f.id} label={f.name} on={bySlot.get(open)?.person_id === f.id} color={role.color} onPress={() => put({ person: f.id })} />)}
          </Row>
          {!p.friends.length ? <P muted style={T.secondary}>Friends in {p.code} show up here.</P> : null}
          <Field hand value={nick} onChangeText={setNick} placeholder="or a nickname, like green hoodie" maxLength={24} style={{ backgroundColor: C.paper }} />
          <ErrorText error={act.setSlot.error} />
          <Btn title="Put them in" feather="user-check" busy={act.setSlot.isPending} disabled={!nick.trim()} onPress={() => put({ nickname: nick.trim() })} />
          <Row style={{ justifyContent: 'space-between' }}>
            {bySlot.get(open) ? <Link title="Clear" color={C.muted} onPress={() => put({})} /> : <View />}
            <Link title="Done" color={C.muted} onPress={() => setOpen(null)} />
          </Row>
        </Card>
      ) : null}
    </View>
  );
}

function PlacedMe({ p, sc }: { p: CoursePage; sc: Scene }) {
  return (
    <Card tint={C.yellow} style={{ gap: 6 }}>
      <Cap color={C.ink}>Where friends put you</Cap>
      {p.placed_me.map((x, i) => (
        <Hand key={i} size={24}>{x.by.toLowerCase()} made you {sc.roles[x.slot].toLowerCase()}</Hand>
      ))}
    </Card>
  );
}

// ── the drama ────────────────────────────────────────────────────────────────
function Drama({ p, sc }: { p: CoursePage; sc: Scene }) {
  const act = useCourseActions();
  const lines = useCourseLines(p.code, p.wall_open);
  const report = useReport(['course-lines', p.code]);
  const [text, setText] = useState('');

  if (!p.wall_open) {
    return (
      <View style={{ gap: 12 }}>
        <Section>{sc.drama}</Section>
        <Card tint={C.ink} style={{ gap: 10 }}>
          <Text style={{ fontFamily: F.black, fontSize: 30, lineHeight: 32, letterSpacing: -1, color: C.paper }}>{sc.locked}</Text>
          <P style={{ color: C.paper, opacity: 0.85 }}>{p.wall_needs} more to go. Bring your classmates.</P>
          <Btn title="Invite classmates" feather="share" kind="yellow" onPress={() => void Share.share({ message: `I'm in ${p.code} on Uni Life. Add it so ${sc.drama.toLowerCase()} opens.` }).catch(() => {})} />
          <P style={{ color: C.paper, opacity: 0.6, fontSize: 14 }}>Anonymous, for people in {p.code} on your campus only.</P>
        </Card>
      </View>
    );
  }

  return (
    <View style={{ gap: 12 }}>
      <Section>{sc.drama}</Section>
      <Card tint={C.ink} style={{ gap: 12 }}>
        <Cap color={C.yellow}>What happened in {p.code}?</Cap>
        <Field hand value={text} onChangeText={setText} placeholder="one line. no names." maxLength={200} />
        <ErrorText error={act.addLine.error} />
        <Btn title={sc.spill} feather="zap" kind="yellow" busy={act.addLine.isPending} disabled={!text.trim()}
          onPress={() => act.addLine.mutate({ code: p.code, body: text.trim() }, { onSuccess: () => setText('') })} />
        <P style={{ color: C.paper, opacity: 0.6, fontSize: 14 }}>No names. Only people in {p.code} here can read it.</P>
      </Card>
      {lines.isLoading ? <Loading /> : null}
      <ErrorText error={lines.error ?? report.error} />
      {(lines.data ?? []).map((l) => (
        <Pressable key={l.id} onLongPress={async () => {
          if (l.mine) return;
          if (await confirm('Does this bother you?', 'It disappears for you and a reviewer takes a look.', 'Report')) report.mutate({ kind: 'course_line', id: l.id });
        }}>
          <Card style={{ gap: 4, paddingVertical: 16 }}>
            <Hand size={24}>{l.body}</Hand>
            <Cap>{l.mine ? 'you · ' : ''}{agoLabel(l.created_at)}</Cap>
          </Card>
        </Pressable>
      ))}
      {lines.data && lines.data.length === 0 ? <P muted style={{ textAlign: 'center' }}>Quiet so far. Say what happened.</P> : null}
      {lines.data && lines.data.length > 0 ? <P muted style={[T.secondary, { textAlign: 'center' }]}>Hold a line to report it.</P> : null}
    </View>
  );
}

function Footer({ code }: { code: string }) {
  const act = useCourseActions();
  return (
    <View style={{ gap: 14, alignItems: 'center', paddingVertical: 8 }}>
      <Link title="Open a study table" onPress={() => router.push({ pathname: '/table-new', params: { kind: 'study', title: `Study: ${code}` } })} />
      <Link title="Remove this course" color={C.muted} onPress={async () => {
        if (await confirm(`Remove ${code}?`, 'Your tour and lineup for it go too.', 'Remove')) act.remove.mutate(code, { onSuccess: () => router.back() });
      }} />
    </View>
  );
}
