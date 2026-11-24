import { useEffect, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import Svg, { Circle, Path } from 'react-native-svg';
import type { ImagePickerAsset } from 'expo-image-picker';
import { Feather } from '@expo/vector-icons';

import { useNotebookPages, useNotebooks, usePenPalActions, type NotebookPage } from '@/lib/api';
import { useUserId } from '@/lib/auth';
import { NOTEBOOK_PROMPTS, PEN_PAL_WHYS } from '@/lib/content';
import { shortDate, untilLabel } from '@/lib/dates';
import { pickPhoto, uploadPhoto } from '@/lib/photos';
import { contactProblem } from '@/lib/safety';
import { C, F, T } from '@/lib/theme';
import { Avatar, B, Btn, Cap, Card, Chip, ErrorText, Field, Hand, Link, Loading, P, Polaroid, Row, Screen, Section, TopBar, confirm, notify } from '@/components/ui';

const REPORTS = [
  { id: 'bothers_me', label: 'It bothers me' },
  { id: 'contact', label: 'Asks for contact details' },
  { id: 'sexual', label: 'Sexual' },
  { id: 'hostile', label: 'Mean or threatening' },
  { id: 'scam', label: 'Money or a scam' },
];

export default function NotebookScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const books = useNotebooks();
  const pages = useNotebookPages(id);
  const act = usePenPalActions();
  const n = books.data?.find((b) => b.id === id);
  const [tick, setTick] = useState(0);

  // Keep "lands in 40 seconds" moving.
  useEffect(() => {
    const t = setInterval(() => setTick((x) => x + 1), 5000);
    return () => clearInterval(t);
  }, []);
  void tick;

  if (!n) return <Screen><TopBar />{books.isLoading ? <Loading /> : <P muted>This notebook isn't yours.</P>}</Screen>;

  const why = PEN_PAL_WHYS.find((w) => w.id === n.why)?.label;
  const list = pages.data ?? [];
  const nextNo = n.page_count + 1;

  return (
    <Screen>
      <TopBar title={n.other_university} />

      {/* Hero: the two of you, the route, the one status line. */}
      <Card tint={C.blue} style={{ gap: 14, paddingBottom: 16 }}>
        <Row style={{ justifyContent: 'space-between' }}>
          <Avatar name="you" id="me" size={56} />
          <View style={{ alignItems: 'center', gap: 2 }}>
            <Text style={{ fontFamily: F.black, fontSize: 26, letterSpacing: -0.8, color: C.paper }}>You &amp; {n.other_name}</Text>
            <Cap color={C.paper} style={{ opacity: 0.8 }}>{n.other_university} · {n.other_country}</Cap>
          </View>
          <Avatar name={n.other_name} id={n.id} size={56} />
        </Row>
        <Route travelDays={n.travel_days} km={n.distance_km} landing={!!n.next_lands_at} />
        <Row style={{ justifyContent: 'space-between' }}>
          <Cap color={C.paper} style={{ opacity: 0.8 }}>{n.page_count} pages{why ? ` · ${why}` : ''}</Cap>
          <StatusLine n={n} />
        </Row>
      </Card>

      {n.needs_vote ? <Vote id={n.id} name={n.other_name} /> : null}
      {n.can_write ? <Composer id={n.id} nextNo={nextNo} other={n.other_name} university={n.other_university} /> : null}

      {pages.isLoading ? <Loading /> : null}
      <ErrorText error={pages.error} />
      {[...list].reverse().map((p) => <PageCard key={p.id} p={p} notebook={n.id} />)}
      {list.length === 0 && !pages.isLoading ? <P muted>{n.can_write ? 'Page 1 is yours.' : `${n.other_name} is writing page 1.`}</P> : null}

      {n.status === 'active' ? (
        <Btn title="Close kindly" kind="ghost" onPress={async () => {
          if (await confirm('Close this notebook?', `${n.other_name} gets a kind note. You won't be rematched.`, 'Close it')) {
            act.close.mutate(n.id, { onSuccess: () => router.back() });
          }
        }} />
      ) : <P muted style={{ textAlign: 'center' }}>Closed. Pages stay in your book.</P>}
    </Screen>
  );
}

function Route({ travelDays, km, landing }: { travelDays: number; km: number; landing: boolean }) {
  return (
    <View style={{ gap: 2 }}>
      <Svg width="100%" height={60} viewBox="0 0 320 60">
        <Path d="M14,52 Q160,-14 306,52" fill="none" stroke={C.paper} strokeWidth={2} strokeOpacity={0.35} />
        <Circle cx={14} cy={52} r={4} fill={C.paper} />
        <Circle cx={306} cy={52} r={4} fill={C.paper} />
        <Circle cx={landing ? 200 : 14} cy={landing ? 24 : 52} r={8} fill={C.yellow} />
      </Svg>
      <Row style={{ justifyContent: 'center' }}><Cap color={C.paper} style={{ opacity: 0.8 }}>{km.toLocaleString()} km · {travelDays} {travelDays === 1 ? 'day' : 'days'} each way</Cap></Row>
    </View>
  );
}

function StatusLine({ n }: { n: NonNullable<ReturnType<typeof useNotebooks>['data']>[number] }) {
  const text = n.status === 'closed' ? 'Closed'
    : n.needs_vote ? 'Keep writing?'
    : n.can_write ? 'Your turn'
    : n.next_lands_at ? (n.holder_is_me ? `Lands ${untilLabel(n.next_lands_at)}` : `Lands ${untilLabel(n.next_lands_at)}`)
    : n.holder_is_me ? 'Waiting on both' : `${n.other_name} is writing`;
  const live = n.can_write || n.needs_vote;
  return (
    <View style={{ backgroundColor: live ? C.yellow : 'rgba(241,240,234,0.18)', borderRadius: 999, paddingHorizontal: 12, height: 30, justifyContent: 'center' }}>
      <Text style={{ fontFamily: F.bold, fontSize: 13, color: live ? C.ink : C.paper }}>{text}</Text>
    </View>
  );
}

function Vote({ id, name }: { id: string; name: string }) {
  const act = usePenPalActions();
  return (
    <Card tint={C.yellow} style={{ gap: 12 }}>
      <Section>Keep writing?</Section>
      <P>Answers are private. Two yeses unlock photos. One no closes it kindly.</P>
      <Btn title="Keep writing" busy={act.vote.isPending} onPress={() => act.vote.mutate({ id, keep: true })} />
      <Btn title="Close it" kind="ghost" onPress={async () => {
        if (await confirm('Close the notebook?', `${name} will be matched with someone new.`, 'Close it')) act.vote.mutate({ id, keep: false });
      }} />
    </Card>
  );
}

function Composer({ id, nextNo, other, university }: { id: string; nextNo: number; other: string; university: string }) {
  const uid = useUserId();
  const act = usePenPalActions();
  const [prompt, setPrompt] = useState<string | null>(NOTEBOOK_PROMPTS[(nextNo - 1) % NOTEBOOK_PROMPTS.length]);
  const [body, setBody] = useState('');
  const [asset, setAsset] = useState<ImagePickerAsset | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const problem = contactProblem(body);
  const photosOpen = nextNo >= 5;
  const freeOpen = nextNo >= 5;

  const send = async () => {
    setBusy(true);
    setError(null);
    try {
      const photo = asset && uid ? await uploadPhoto(asset, uid) : null;
      const lands = await act.send.mutateAsync({ id, prompt, body, photo });
      setBody('');
      setAsset(null);
      notify('On its way', `Lands with ${other} ${untilLabel(lands)}.`);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card style={{ gap: 12 }}>
      <Row style={{ justifyContent: 'space-between' }}>
        <Section>Page {nextNo}</Section>
        <Cap>to {university}</Cap>
      </Row>
      <Row style={{ flexWrap: 'wrap' }} gap={8}>
        {NOTEBOOK_PROMPTS.map((p) => <Chip key={p} small label={p} on={prompt === p} color={C.blue} onPress={() => setPrompt(p)} />)}
        {freeOpen ? <Chip small label="Free page" on={prompt === null} color={C.blue} onPress={() => setPrompt(null)} /> : null}
      </Row>
      <Field hand multiline value={body} onChangeText={setBody} placeholder="write your page…" maxLength={1200} style={{ backgroundColor: C.paper }} />
      {problem ? (
        <View style={{ backgroundColor: C.pink, borderRadius: 18, padding: 14, gap: 2 }}>
          <B>"{problem.match}" can't go in the notebook</B>
          <P style={T.secondary}>Looks like {problem.what}. No handles, numbers or links.</P>
        </View>
      ) : null}
      {photosOpen ? (
        <Row style={{ alignItems: 'center' }} gap={12}>
          {asset ? <Polaroid uri={asset.uri} width={96} /> : null}
          <View style={{ flex: 1, gap: 4 }}>
            <Link title={asset ? 'Change photo' : 'Add a photo'} onPress={async () => { const a = await pickPhoto(); if (a) setAsset(a); }} />
            <P muted style={T.secondary}>Places, food and things. No one else's face.</P>
          </View>
        </Row>
      ) : <P muted style={T.secondary}>Photos open up from page 5. Every page is checked on its way.</P>}
      <ErrorText error={error} />
      <Btn title={`Send to ${university}`} feather="send" busy={busy} disabled={!body.trim() || !!problem} onPress={send} />
    </Card>
  );
}

function PageCard({ p, notebook }: { p: NotebookPage; notebook: string }) {
  const act = usePenPalActions();
  const [reporting, setReporting] = useState(false);
  return (
    <Card style={{ gap: 10, backgroundColor: p.mine ? C.sheet : '#FFF8E1' }}>
      <Row style={{ justifyContent: 'space-between' }}>
        <Cap>Page {p.page_no} · {p.mine ? 'you' : p.author_name} · {shortDate(p.sent_at)}</Cap>
        {p.mine && !p.landed ? <Cap color={C.blue}>lands {untilLabel(p.lands_at)}</Cap> : null}
      </Row>
      {p.prompt ? <B>{p.prompt}</B> : null}
      {p.photo_path ? <Polaroid path={p.photo_path} width={170} /> : null}
      <Hand size={22} color={p.mine ? C.blue : C.ink}>{p.body}</Hand>
      {p.mine && p.check_status === 'held' ? (
        <P style={[T.secondary, { color: '#C2185B' }]}>Held for a quick check.</P>
      ) : null}
      {!p.mine ? (
        reporting ? (
          <View style={{ gap: 6 }}>
            <Cap>What's wrong?</Cap>
            {REPORTS.map((r) => (
              <Pressable key={r.id} onPress={() => act.report.mutate({ page: p.id, notebook, reason: r.id }, { onSuccess: () => notify('Thanks for telling us', "Page hidden. We'll take a look.") })}
                style={{ paddingVertical: 8 }}>
                <P>{r.label}</P>
              </Pressable>
            ))}
            <Chip small label="Cancel" onPress={() => setReporting(false)} />
          </View>
        ) : (
          <Pressable onPress={() => setReporting(true)} style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <Feather name="flag" size={12} color={C.muted} />
            <Cap>Does this bother you?</Cap>
          </Pressable>
        )
      ) : null}
    </Card>
  );
}
