import { useEffect, useState } from 'react';
import { Pressable, View } from 'react-native';
import { router } from 'expo-router';
import { Feather } from '@expo/vector-icons';

import { useDeleteAccount, useMe, useRtwActions, useRtwMember, useSetInterests, useSetStudy, useSetYear, useUpdateLook } from '@/lib/api';
import { nudgeLabel, useNudge } from '@/lib/nudge';
import { signOut, useProfile } from '@/lib/auth';
import { SCENES, SCENE_IDS, isScene } from '@/lib/scenes';
import { C, T } from '@/lib/theme';
import { AgeCheckCard } from '@/components/age-check';
import { Avatar, B, Btn, Cap, Card, Chip, ErrorText, Field, Link, P, Row, Screen, Title, Toggle, TopBar } from '@/components/ui';
import { setSoundOn, soundOn } from '@/lib/sound';

const COVERS = ['#4A0F1A', '#1D2A3A', '#1D3B2C', '#16141D', '#FF4F8B', '#FF7A2F', '#5B3F8C', '#0F766E'];
const CARDS = [
  { id: 'stayer', label: 'I · The Stayer' },
  { id: 'wanderer', label: 'II · The Wanderer' },
  { id: 'apprentice', label: 'III · The Apprentice' },
  { id: 'scholar', label: 'IV · The Scholar' },
];

export default function Me() {
  const profile = useProfile();
  const update = useUpdateLook();
  const me = useMe();
  const setYear = useSetYear();
  const nudge = useNudge();
  const p = profile.data;
  const [title, setTitle] = useState('');
  useEffect(() => { if (p) setTitle(p.book_title ?? ''); }, [p?.book_title]);

  if (!p) return <Screen><TopBar /></Screen>;
  return (
    <Screen>
      <TopBar title="You" />
      <Row gap={14}>
        <Avatar name={p.first_name} id={p.id} size={60} />
        <View style={{ flex: 1 }}>
          <Title>{p.first_name}</Title>
          <P muted>{p.universities?.name} · year {p.year_of_study}</P>
        </View>
      </Row>

      <View style={{ height: 200, borderRadius: 24, backgroundColor: p.cover_color, padding: 20, justifyContent: 'flex-end' }}>
        <Title size={44} color="#FFFFFF">{p.book_title || `${p.first_name}'s book`}</Title>
      </View>
      <Row style={{ flexWrap: 'wrap' }} gap={10}>
        {COVERS.map((c) => (
          <Pressable key={c} accessibilityLabel={`Cover colour ${c}`} onPress={() => update.mutate({ cover_color: c })}
            style={{ width: 36, height: 36, borderRadius: 18, backgroundColor: c, alignItems: 'center', justifyContent: 'center' }}>
            {p.cover_color.toUpperCase() === c ? <Feather name="check" size={18} color="#FFFFFF" /> : null}
          </Pressable>
        ))}
      </Row>
      <Row gap={12} style={{ alignItems: 'flex-end' }}>
        <View style={{ flex: 1 }}><Field label="Book title" value={title} onChangeText={setTitle} placeholder={`${p.first_name}'s book`} maxLength={40} /></View>
        <Link title="Save" style={{ paddingBottom: 18 }} onPress={() => update.mutate({ book_title: title.trim() || null })} />
      </Row>

      <Card style={{ gap: 8 }}>
        <Cap>Your break card</Cap>
        <Row style={{ flexWrap: 'wrap' }} gap={6}>
          {CARDS.map((c) => <Chip key={c.id} small label={c.label} on={p.off_card === c.id} onPress={() => update.mutate({ off_card: p.off_card === c.id ? null : c.id })} />)}
        </Row>
        {p.off_card === 'stayer' ? <Cap color={C.tangerine}>Stayers get the Long Table on Campus</Cap> : null}
      </Card>
      <ErrorText error={update.error} />

      <Card style={{ gap: 10 }}>
        <Cap>Year</Cap>
        <Row style={{ flexWrap: 'wrap' }} gap={6}>
          {[1, 2, 3, 4, 5, 6].map((y) => <Chip key={y} small label={`Year ${y}`} on={p.year_of_study === y} onPress={() => setYear.mutate(y)} />)}
        </Row>
        <ErrorText error={setYear.error} />
      </Card>

      <Into interests={p.interests ?? []} />

      <Study program={p.program} gradYear={p.grad_year} />

      <Card>
        <B>Who sees what</B>
        <P muted style={{ fontSize: 14 }}>Friends: name, uni, year. Pen pals: name, uni, country. Pages: only who you show.</P>
      </Card>

      <AgeCheckCard showDone />

      <Sounds />
      <LettersSwitch />
      <Card onPress={() => router.push('/signatures')} style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        <B style={{ flex: 1 }}>Your book, signed</B>
        <Feather name="chevron-right" size={20} color={C.ink} />
      </Card>
      <Card onPress={() => router.push('/nudge')} style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        <B style={{ flex: 1 }}>Daily nudge</B>
        <P muted style={{ fontSize: 14 }}>{nudge.value && nudge.value !== 'off' ? nudgeLabel(nudge.value) : 'Off'}</P>
        <Feather name="chevron-right" size={20} color={C.ink} />
      </Card>
      <Card onPress={() => router.push('/inbox')} style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        <B style={{ flex: 1 }}>Inbox</B>
        <Feather name="chevron-right" size={20} color={C.ink} />
      </Card>
      <Card onPress={() => router.push('/support')} style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        <B style={{ flex: 1 }}>Talk to someone</B>
        <Feather name="chevron-right" size={20} color={C.ink} />
      </Card>
      <Card onPress={() => router.push('/tutorial')} style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        <B style={{ flex: 1 }}>How Uni Life works</B>
        <Feather name="chevron-right" size={20} color={C.ink} />
      </Card>
      {me.data?.is_mod ? (
        <Card onPress={() => router.push('/review')} tint={C.pink} style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
          <B style={{ flex: 1 }}>Review queue</B>
          <Feather name="chevron-right" size={20} color={C.ink} />
        </Card>
      ) : null}

      <Link title="Sign out" color={C.muted} style={{ textAlign: 'center' }} onPress={() => void signOut()} />
      <DeleteAccount />
    </Screen>
  );
}

// What you're into: each class turns into one of these unless you pick per class.
function Into({ interests }: { interests: string[] }) {
  const set = useSetInterests();
  const mine = interests.filter(isScene);
  return (
    <Card style={{ gap: 10 }}>
      <View>
        <Cap>What you're into</Cap>
        <P muted style={T.secondary}>Your classes turn into it.</P>
      </View>
      <Row style={{ flexWrap: 'wrap' }} gap={6}>
        {SCENE_IDS.map((id) => {
          const on = mine.includes(id);
          return <Chip key={id} small label={`${SCENES[id].emoji} ${SCENES[id].name}`} on={on} onPress={() => set.mutate(on ? mine.filter((x) => x !== id) : [...mine, id])} />;
        })}
      </Row>
      <ErrorText error={set.error} />
    </Card>
  );
}

// Course and graduation: for Big Sib matching and Ask a Grad.
function Study({ program, gradYear }: { program: string | null; gradYear: number | null }) {
  const set = useSetStudy();
  const [prog, setProg] = useState(program ?? '');
  const [grad, setGrad] = useState(gradYear ? String(gradYear) : '');
  const [graduated, setGraduated] = useState(gradYear != null);
  const gy = Number(grad);
  const validGrad = !graduated || (/^\d{4}$/.test(grad) && gy <= new Date().getFullYear() && gy > 1950);
  const changed = prog.trim() !== (program ?? '') || (graduated ? gy : null) !== gradYear;

  return (
    <Card style={{ gap: 8 }}>
      <Field label="Course" value={prog} onChangeText={setProg} placeholder="Economics" maxLength={60} style={{ backgroundColor: C.paper }} />
      <Row gap={8}>
        <Chip small label="I've graduated" on={graduated} onPress={() => setGraduated(!graduated)} />
        {graduated ? <View style={{ width: 100 }}><Field value={grad} onChangeText={(t) => setGrad(t.replace(/\D/g, '').slice(0, 4))} placeholder="2025" keyboardType="number-pad" style={{ backgroundColor: C.paper }} /></View> : null}
      </Row>
      <ErrorText error={set.error} />
      {changed ? <Btn title="Save" busy={set.isPending} disabled={!validGrad}
        onPress={() => set.mutate({ program: prog.trim() || null, gradYear: graduated ? gy : null })} /> : null}
    </Card>
  );
}

function DeleteAccount() {
  const del = useDeleteAccount();
  const [open, setOpen] = useState(false);
  const [typed, setTyped] = useState('');
  if (!open) {
    return <Pressable onPress={() => setOpen(true)} style={{ alignSelf: 'center', padding: 8 }}><Cap>Delete my account</Cap></Pressable>;
  }
  return (
    <Card style={{ gap: 10 }}>
      <B>Delete your account?</B>
      <P muted style={{ fontSize: 14 }}>Your whole book goes, for good. Pages, photos, friends, notebooks.</P>
      <Field label='Type "delete" to confirm' value={typed} onChangeText={setTyped} autoCapitalize="none" style={{ backgroundColor: C.paper }} />
      <ErrorText error={del.error} />
      <Btn title="Delete forever" kind="pink" busy={del.isPending} disabled={typed.trim().toLowerCase() !== 'delete'} onPress={() => del.mutate()} />
      <Link title="Keep it" color={C.muted} style={{ textAlign: 'center' }} onPress={() => { setOpen(false); setTyped(''); }} />
    </Card>
  );
}

// Paper sounds: shutter, stamp, rustle, tape, envelope. Quiet, and off with the silent switch.
function LettersSwitch() {
  const profile = useProfile().data;
  const member = useRtwMember();
  const act = useRtwActions();
  if (!profile?.is_adult || member.data === undefined) return null;
  const on = member.data;
  return <Toggle value={on} onChange={(v) => (v ? act.join.mutate() : act.leave.mutate())} label="Letters from abroad" sub={on ? 'Round the world letters can find you.' : 'Off. No letters arrive.'} />;
}

function Sounds() {
  const [on, setOn] = useState(true);
  useEffect(() => { void soundOn().then(setOn); }, []);
  return <Toggle value={on} onChange={(v) => { setOn(v); void setSoundOn(v); }} label="Sounds" sub={on ? 'Paper sounds when you keep things.' : 'Silent.'} />;
}
