import { useState } from 'react';
import { Image, View } from 'react-native';
import { router } from 'expo-router';

import { useAddCapsule, useCapsules, usePages } from '@/lib/api';
import { useProfile } from '@/lib/auth';
import { shortDate } from '@/lib/dates';
import { usePhotoUrl } from '@/lib/photos';
import { C, F } from '@/lib/theme';
import { B, Btn, Cap, Card, Chip, ErrorText, Field, Hand, Link, Loading, P, Row, Screen, Section, Title, TopBar } from '@/components/ui';
import { useFit } from '@/lib/fit';

// The semester capsule: your pages fanning out of an ink card, Wrapped on
// its way, letters to a later you, and the printed book at the end.
export default function Capsules() {
  const fit = useFit();
  const caps = useCapsules();
  const add = useAddCapsule();
  const profile = useProfile();
  const pages = usePages();
  const [writing, setWriting] = useState(false);
  const [title, setTitle] = useState('Dear me, I just arrived');
  const [body, setBody] = useState('');
  const yearsLeft = Math.max(1, 4 - (profile.data?.year_of_study ?? 1) + 1);
  const OPENS = [
    { label: 'In 1 minute (to test)', ms: 60_000 },
    { label: 'End of term', ms: 120 * 86_400_000 },
    { label: 'In a year', ms: 365 * 86_400_000 },
    { label: 'Graduation', ms: yearsLeft * 365 * 86_400_000 },
  ];
  const [opens, setOpens] = useState(3);

  const photos = (pages.data ?? []).filter((p) => p.photo_path).slice(0, 3).map((p) => p.photo_path!);
  const count = pages.data?.length ?? 0;
  const term = new Date().getMonth() >= 8 || new Date().getMonth() < 1 ? 'Sep – Dec' : 'Jan – Apr';

  return (
    <Screen>
      <TopBar title="Your capsule" />
      <Row style={{ justifyContent: 'space-between' }}>
        <Title>Your capsule</Title>
        <P muted>{term}</P>
      </Row>

      {/* 1 · hero: the pages so far, fanning out */}
      <Card tint={C.ink} style={{ height: fit.tall(0.38, 220, 300), overflow: 'hidden', justifyContent: 'flex-end' }} onPress={() => router.push('/wrapped')}>
        <View style={{ position: 'absolute', left: 0, right: 0, top: 24, height: 180, alignItems: 'center' }}>
          {photos.length ? photos.map((p, i) => <Fan key={p} path={p} i={i} n={photos.length} />) : (
            <View style={{ width: 150, height: 150, borderRadius: 20, backgroundColor: 'rgba(241,240,234,0.12)', alignItems: 'center', justifyContent: 'center' }}>
              <P style={{ color: C.paper }}>Your pages land here.</P>
            </View>
          )}
        </View>
        <Cap color="rgba(241,240,234,0.7)">Semester Wrapped</Cap>
        <B style={{ fontFamily: F.black, fontSize: 24, lineHeight: 26, color: C.paper, letterSpacing: -0.6 }}>Five slides. Tap to peek.</B>
        <P style={{ color: C.yellow }}>{count ? `${count} pages in so far.` : 'A quiet term gets a lovely one too.'}</P>
      </Card>

      {/* 2 · letters to a later you */}
      <Row style={{ justifyContent: 'space-between' }}>
        <Section>Letters to later</Section>
        <Link title={writing ? 'Close' : 'Write one'} onPress={() => setWriting(!writing)} />
      </Row>
      {writing ? (
        <Card style={{ gap: 12 }}>
          <Field label="Title" value={title} onChangeText={setTitle} maxLength={80} style={{ backgroundColor: C.paper }} />
          <Field hand multiline value={body} onChangeText={setBody} placeholder="dear me…" maxLength={4000} style={{ backgroundColor: C.paper }} />
          <Cap>Opens</Cap>
          <Row style={{ flexWrap: 'wrap' }} gap={6}>{OPENS.map((o, i) => <Chip key={o.label} small label={o.label} on={opens === i} onPress={() => setOpens(i)} />)}</Row>
          <ErrorText error={add.error} />
          <Btn title="Seal it" feather="lock" disabled={!body.trim()} busy={add.isPending}
            onPress={() => add.mutate({ title: title.trim() || 'Dear me', body: body.trim(), opens_at: new Date(Date.now() + OPENS[opens].ms).toISOString() }, { onSuccess: () => { setBody(''); setWriting(false); } })} />
        </Card>
      ) : null}
      {caps.isLoading ? <Loading /> : null}
      {caps.data?.length === 0 && !writing ? <P muted>Nothing sealed yet. Write to future you.</P> : null}
      {(caps.data ?? []).map((c) => (
        <Card key={c.id} style={{ gap: 6, opacity: c.is_open ? 1 : 0.85 }}>
          <Row style={{ justifyContent: 'space-between' }}>
            <B>{c.title}</B>
            <Cap color={c.is_open ? C.muted : C.blue}>{c.is_open ? 'Open' : `Opens ${shortDate(c.opens_at)} ${new Date(c.opens_at).getFullYear()}`}</Cap>
          </Row>
          {c.is_open ? <Hand size={21}>{c.body}</Hand> : <P muted style={{ fontSize: 14 }}>Sealed. Written {shortDate(c.created_at)}.</P>}
        </Card>
      ))}

      {/* 3 · the payoff */}
      <Btn title="Your year, in print" kind="yellow" feather="book" onPress={() => setWriting(true)} />
      <P muted style={{ textAlign: 'center', fontSize: 14 }}>Hardcover, in June. Preview comes with Wrapped.</P>
    </Screen>
  );
}

function Fan({ path, i, n }: { path: string; i: number; n: number }) {
  const url = usePhotoUrl(path);
  const mid = (n - 1) / 2;
  const rot = (i - mid) * 7;
  const dx = (i - mid) * 64;
  return (
    <View style={{ position: 'absolute', top: Math.abs(i - mid) * 10, width: 140, height: 170, borderRadius: 16, overflow: 'hidden', backgroundColor: C.grey, transform: [{ translateX: dx }, { rotate: `${rot}deg` }] }}>
      {url.data ? <Image source={{ uri: url.data }} style={{ width: '100%', height: '100%' }} resizeMode="cover" /> : null}
    </View>
  );
}
