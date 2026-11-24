import { useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { router } from 'expo-router';
import { Feather } from '@expo/vector-icons';

import { useAnswerDrop, useDropNearby, useDropPeek, useDropWall, useReport, type DropVisibility, useCampus, useDrop, useLongTable, useOpenTables, useTableActions, type OpenTable } from '@/lib/api';
import { useUserId } from '@/lib/auth';
import { tableKind } from '@/lib/content';
import { untilLabel, whenLabel } from '@/lib/dates';
import { pickPhoto, uploadPhoto } from '@/lib/photos';
import { C, F, T } from '@/lib/theme';
import { ShareLineup } from '@/components/team-sheet';
import { B, Btn, Cap, Card, Chip, ErrorText, Field, Hand, Link, Loading, P, PhotoCard, Polaroid, Row, Screen, Section, Title, confirm, notify } from '@/components/ui';
import { Tip } from '@/components/tip';

// Campus: the Drop first when it's open, otherwise your lineup. One live
// table if there is one. Everything else waits in "More on campus".
export default function Campus() {
  const campus = useCampus();
  const tables = useOpenTables();
  const long = useLongTable();
  const drop = useDrop();
  const c = campus.data;
  const all = (tables.data ?? []).filter((t) => t.status !== 'cancelled');
  const live = (long.data?.i_am_stayer ? all.find((t) => t.kind === 'long') : null) ?? all.find((t) => t.kind !== 'long') ?? null;
  const rest = all.filter((t) => t.id !== live?.id);
  const [more, setMore] = useState(false);
  const dropFirst = !!drop.data?.is_open;

  return (
    <Screen>
      <View style={{ marginTop: 6 }}>
        <Cap>{c ? c.short_name : 'your campus'}</Cap>
        <Title>Tonight</Title>
      </View>

      <Tip id="campus">{dropFirst ? 'One question for your whole campus. Answer to read the wall.' : 'Your classes on one card. Post it anywhere.'}</Tip>

      {dropFirst ? <TheDrop /> : <Courses />}
      {dropFirst ? <Courses /> : <TheDrop />}

      <ErrorText error={tables.error} />
      {c?.tables_open && live ? (
        <>
          <TableHero t={live} />
          <Row style={{ justifyContent: 'space-between' }}>
            <Link title="Open a table" onPress={() => router.push('/table-new')} />
            {rest.length ? <Link title={more ? 'Fewer' : `${rest.length} more`} color={C.muted} onPress={() => setMore(!more)} /> : null}
          </Row>
          {more ? rest.map((t) => <TableHero key={t.id} t={t} compact />) : null}
        </>
      ) : null}

      <MoreOnCampus tablesOpen={!!c?.tables_open} />
    </Screen>
  );
}

// The quieter things, one tap away, none competing with the Drop.
function MoreOnCampus({ tablesOpen }: { tablesOpen: boolean }) {
  const items: { label: string; icon: keyof typeof Feather.glyphMap; go: '/map' | '/quests' | '/jacket' | '/twin' | '/table-new' | '/lore' }[] = [
    { label: 'Map', icon: 'map-pin', go: '/map' },
    { label: 'Quests', icon: 'star', go: '/quests' },
    { label: 'Jacket', icon: 'tag', go: '/jacket' },
    { label: 'Lore', icon: 'book-open', go: '/lore' },
    { label: 'Twin week', icon: 'repeat', go: '/twin' },
    ...(tablesOpen ? [{ label: 'Open a table', icon: 'coffee' as const, go: '/table-new' as const }] : []),
  ];
  return (
    <View style={{ gap: 10 }}>
      <Section>More on campus</Section>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
        {items.map((t) => (
          <Pressable key={t.label} accessibilityRole="button" accessibilityLabel={t.label} onPress={() => router.push(t.go)}
            style={({ pressed }) => ({ width: '31%', flexGrow: 1, minHeight: 72, borderRadius: 18, backgroundColor: C.sheet, padding: 14, gap: 8, justifyContent: 'space-between', opacity: pressed ? 0.7 : 1 })}>
            <Feather name={t.icon} size={20} color={C.ink} />
            <Text style={{ fontFamily: F.bold, fontSize: 14, color: C.ink }}>{t.label}</Text>
          </Pressable>
        ))}
      </View>
    </View>
  );
}

// Your courses this term: friends in them by name, everyone else only as a count.
// All your classes on one card, made to be posted.
function Courses() {
  return (
    <View style={{ gap: 10 }}>
      <Row style={{ justifyContent: 'space-between' }}>
        <Section>Your courses</Section>
        <Link title="Edit" onPress={() => router.push('/courses')} />
      </Row>
      <ShareLineup />
    </View>
  );
}

// One prompt a day for the whole campus. Open until midnight.
function TheDrop() {
  const uid = useUserId();
  const drop = useDrop();
  const answer = useAnswerDrop();
  const [text, setText] = useState('');
  const [vis, setVis] = useState<DropVisibility>('anon');
  const [photo, setPhoto] = useState<{ uri: string; asset: Awaited<ReturnType<typeof pickPhoto>> } | null>(null);
  const [busy, setBusy] = useState(false);
  const d = drop.data;
  if (drop.isLoading) return <Loading />;
  if (!d) return null;

  if (!d.is_open) {
    return (
      <Card tint={C.ink} style={{ gap: 6 }}>
        <Cap color={C.yellow}>The Drop</Cap>
        <Text style={[T.section, { color: C.paper, fontSize: 24 }]}>Lands {untilLabel(d.lands_at)}</Text>
      </Card>
    );
  }

  const answered = !!(d.my_body || d.my_photo);
  const send = async () => {
    setBusy(true);
    try {
      const path = photo?.asset ? await uploadPhoto(photo.asset, uid!) : null;
      await answer.mutateAsync({ body: text.trim(), photo: path, visibility: vis });
      setText('');
      setPhoto(null);
    } catch (e) {
      notify("That didn't save", e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <View style={{ gap: 12 }}>
      <Card tint={C.yellow} style={{ gap: 14 }}>
        <Row style={{ justifyContent: 'space-between' }}>
          <Cap color={C.ink}>The Drop</Cap>
          <View style={{ backgroundColor: C.ink, borderRadius: 999, paddingHorizontal: 12, height: 30, justifyContent: 'center' }}>
            <Text style={{ fontFamily: F.bold, fontSize: 13, color: C.yellow }}>closes midnight</Text>
          </View>
        </Row>
        <Text style={{ fontFamily: F.black, fontSize: 30, lineHeight: 32, letterSpacing: -0.8, color: C.ink }}>{d.prompt}</Text>
        {answered ? (
          <Row style={{ alignItems: 'flex-start' }} gap={12}>
            {d.my_photo ? <Polaroid path={d.my_photo} width={96} /> : null}
            <View style={{ flex: 1, gap: 6 }}>
              {d.my_body ? <Hand size={24}>{d.my_body}</Hand> : null}
              <Cap color={C.ink}>{d.my_visibility === 'me' ? 'just you' : d.my_visibility === 'friends' ? 'friends see your name' : 'on the wall, no name'}</Cap>
            </View>
          </Row>
        ) : (
          <>
            <Row style={{ alignItems: 'center' }} gap={10}>
              {photo ? <Polaroid uri={photo.uri} width={72} /> : null}
              <View style={{ flex: 1 }}>
                <Field hand value={text} onChangeText={setText} placeholder="one line. no names." maxLength={280} />
              </View>
            </Row>
            <Row style={{ flexWrap: 'wrap' }} gap={6}>
              {([['anon', 'campus, no name'], ['friends', 'friends see my name'], ['me', 'just me']] as const).map(([v, l]) => (
                <Chip key={v} small label={l} on={vis === v} onPress={() => setVis(v)} />
              ))}
            </Row>
            <Btn title="Drop it" feather="send" busy={busy} disabled={!text.trim() && !photo} onPress={send} />
            <Link title={photo ? 'Swap the photo' : 'Add a photo'} color={C.ink} style={{ alignSelf: 'center', fontSize: 15 }}
              onPress={async () => { const a = await pickPhoto(); if (a) setPhoto({ uri: a.uri, asset: a }); }} />
          </>
        )}
      </Card>
      {answered ? <Wall /> : <WallPeek />}
    </View>
  );
}

// Before you answer: one real line, one you can't read yet.
function WallPeek() {
  const peek = useDropPeek();
  if (!peek.data) return null;
  return (
    <View style={{ gap: 8 }}>
      <Row style={{ justifyContent: 'space-between' }}>
        <Section>The wall so far</Section>
        <P muted style={T.secondary}>answer to read all</P>
      </Row>
      <Card style={{ paddingVertical: 14 }}><Hand size={22}>{peek.data}</Hand></Card>
      <Card style={{ paddingVertical: 14, opacity: 0.35 }}><Hand size={22} color={C.muted}>·  ·  ·</Hand></Card>
    </View>
  );
}

// Today's lines on your campus. Text only, anonymous unless a friend chose otherwise.
function Wall() {
  const wall = useDropWall(true);
  const report = useReport(['drop-wall'], ['drop-peek']);
  const lines = (wall.data ?? []).filter((l) => !l.mine);
  // A quiet campus borrows today's answers from the same city, then country, then anywhere.
  const nearby = useDropNearby(wall.isFetched && lines.length < 3);
  const far = nearby.data ?? [];
  const flag = async (id: string) => { if (await confirm('Does this bother you?', 'It disappears for you and a reviewer takes a look.', 'Report')) report.mutate({ kind: 'drop_answer', id }); };
  if (!lines.length && !far.length) return <P muted style={{ textAlign: 'center' }}>First on the wall. A new question tomorrow.</P>;
  return (
    <View style={{ gap: 8 }}>
      {lines.length ? <Section>The wall</Section> : <P muted style={{ textAlign: 'center' }}>First here today.</P>}
      {lines.slice(0, 30).map((l) => (
        <Card key={l.id} style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 10, paddingVertical: 14 }}>
          <View style={{ flex: 1, gap: 2 }}>
            <Hand size={22}>{l.body}</Hand>
            {l.by_name ? <Cap>{l.by_name}</Cap> : null}
          </View>
          <Pressable hitSlop={12} accessibilityRole="button" accessibilityLabel="Report this line" onPress={async () => { if (await confirm('Does this bother you?', 'It disappears for you and a reviewer takes a look.', 'Report')) report.mutate({ kind: 'drop_answer', id: l.id }); }}
            style={{ flexDirection: 'row', alignItems: 'center', gap: 4, paddingVertical: 4 }}>
            <Feather name="flag" size={13} color={C.muted} />
            <Text style={{ fontFamily: F.bold, fontSize: 13, color: C.muted }}>Report</Text>
          </Pressable>
        </Card>
      ))}
      {lines.length < 3 && far.length ? (
        <>
          <Section>Elsewhere today</Section>
          {far.slice(0, 8).map((l) => (
            <Card key={l.id} style={{ gap: 4, paddingVertical: 14 }}>
              <Text style={[T.stamp, { color: C.sepia, fontSize: 10 }]} numberOfLines={1}>{l.place} · {l.prompt}</Text>
              <Hand size={22}>{l.body}</Hand>
              <Pressable hitSlop={12} accessibilityRole="button" accessibilityLabel="Report this line" onPress={() => flag(l.id)} style={{ alignSelf: 'flex-end' }}>
                <Text style={{ fontFamily: F.bold, fontSize: 13, color: C.muted }}>Report</Text>
              </Pressable>
            </Card>
          ))}
        </>
      ) : null}
      <P muted style={[T.secondary, { textAlign: 'center' }]}>A new question tomorrow.</P>
    </View>
  );
}

// The one live invitation: time, place, seats, Sit.
function TableHero({ t, compact }: { t: OpenTable; compact?: boolean }) {
  const act = useTableActions();
  const k = t.kind === 'long' ? { id: 'long', label: 'Long table', color: C.tangerine } : tableKind(t.kind);
  const full = t.taken >= t.seats;
  const left = Math.max(0, t.seats - t.taken);
  const err = act.join.error ?? act.clink.error ?? act.leave.error ?? act.cancel.error;

  return (
    <View style={{ gap: 8 }}>
      <PhotoCard height={compact ? 150 : 190} tint={k.color}>
        <Cap color={C.paper}>{k.label} · {whenLabel(t.starts_at)}</Cap>
        <Text style={{ fontFamily: F.black, fontSize: compact ? 20 : 24, lineHeight: compact ? 22 : 26, letterSpacing: -0.5, color: '#FFFFFF' }}>{t.title}</Text>
        <P style={{ color: '#FFFFFF', opacity: 0.9 }}>{t.place} · {t.i_host ? 'you' : t.host_name}</P>
        <Row style={{ justifyContent: 'space-between', marginTop: 4 }}>
          <B style={{ color: '#FFFFFF', fontSize: 14 }}>{t.taken} going · {full ? 'full' : `${left} seat${left === 1 ? '' : 's'} left`}</B>
          {t.i_clinked ? (
            <B style={{ color: C.mint, fontSize: 14 }}>Clinked</B>
          ) : t.can_clink ? (
            <SitPill label="I'm here" busy={act.clink.isPending} onPress={() => act.clink.mutate(t.id)} />
          ) : t.i_seated ? (
            <B style={{ color: '#FFFFFF', fontSize: 14, opacity: 0.9 }}>{untilLabel(t.starts_at)}</B>
          ) : (
            <SitPill label="Sit" disabled={full} busy={act.join.isPending} onPress={() => act.join.mutate(t.id)} />
          )}
        </Row>
      </PhotoCard>
      {t.people && t.people.length > 1 ? <Hand size={20} color={C.muted}>{t.people.join(', ').toLowerCase()}</Hand> : null}
      <ErrorText error={err} />
      {t.i_seated && !t.i_clinked ? (
        <Row style={{ justifyContent: 'flex-end' }} gap={18}>
          {t.i_host ? (
            <Link title="Cancel table" color={C.muted} onPress={async () => { if (await confirm('Cancel this table?', 'Everyone at it is told.', 'Cancel table')) act.cancel.mutate(t.id); }} />
          ) : (
            <Link title="Leave" color={C.muted} onPress={() => act.leave.mutate(t.id)} />
          )}
        </Row>
      ) : !t.i_seated ? (
        <Row style={{ justifyContent: 'flex-end' }}>
          <Link title="Report" color={C.muted} onPress={async () => { if (await confirm('Report this table?', 'A reviewer takes a look.', 'Report')) act.report.mutate({ id: t.id, reason: 'bothers_me' }); }} />
        </Row>
      ) : null}
    </View>
  );
}

const SitPill = ({ label, onPress, disabled, busy }: { label: string; onPress: () => void; disabled?: boolean; busy?: boolean }) => (
  <Pressable accessibilityRole="button" accessibilityLabel={label} disabled={disabled || busy} onPress={onPress}
    style={({ pressed }) => ({ height: 40, paddingHorizontal: 18, borderRadius: 999, backgroundColor: C.mint, alignItems: 'center', justifyContent: 'center', opacity: disabled ? 0.5 : pressed ? 0.8 : 1 })}>
    <Text style={{ fontFamily: F.black, fontSize: 15, color: C.ink }}>{busy ? '…' : label}</Text>
  </Pressable>
);
