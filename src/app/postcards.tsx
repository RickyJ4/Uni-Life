import { useEffect, useState } from 'react';
import { Image, StyleSheet, Text, View } from 'react-native';
import type { ImagePickerAsset } from 'expo-image-picker';

import { usePostcardActions, usePostcards, useReport, type Postcard } from '@/lib/api';
import { useProfile, useUserId } from '@/lib/auth';
import { untilLabel, utcWeekStart } from '@/lib/dates';
import { pickPhoto, takePhoto, uploadPhoto, usePhotoUrl } from '@/lib/photos';
import { C, F, T } from '@/lib/theme';
import { translate } from '@/lib/translate';
import { Btn, ErrorText, Field, Link, Loading, P, Row, Screen, Title, TopBar, confirm } from '@/components/ui';
import { Envelope, Imprint, PhotoGrain, RubberStamp, SealAndSend, TapedIn } from '@/components/paper';

// Postmark: one postcard a week to a student abroad. One lands from somewhere you didn't pick.
export default function Postcards() {
  const cards = usePostcards();
  const profile = useProfile().data;
  const list = cards.data ?? [];
  // The server's week starts Monday.
  const monday = utcWeekStart();
  const thisWeek = list.find((c) => c.mine && Date.parse(c.sent_at) >= monday);
  const incoming = list.filter((c) => !c.mine);
  // Kept here, not in Compose: posting refetches the list and swaps Compose out mid-animation.
  const [seal, setSeal] = useState<{ from: string; line: string } | null>(null);

  return (
    <Screen>
      <TopBar title="Postcards" />
      <Title size={44}>Post one.{'\n'}Get one.</Title>
      <P muted>From somewhere you didn&apos;t pick.</P>
      {cards.isLoading ? <Loading /> : null}
      {profile && !profile.is_adult ? <P>Postcards abroad open at 18.</P> : seal ? <SealAndSend from={seal.from} line={seal.line} onSent={() => setSeal(null)} /> : thisWeek ? <Sent card={thisWeek} /> : <Compose onSealed={setSeal} />}
      {incoming.map((c) => <Incoming key={c.id} card={c} />)}
    </Screen>
  );
}

function Compose({ onSealed }: { onSealed: (x: { from: string; line: string }) => void }) {
  const uid = useUserId();
  const profile = useProfile().data;
  const act = usePostcardActions();
  const [asset, setAsset] = useState<ImagePickerAsset | null>(null);
  const [line, setLine] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const from = `${profile?.universities?.city ?? ''}, ${profile?.universities?.country ?? ''}`.toUpperCase();

  const post = async () => {
    setBusy(true);
    setError(null);
    try {
      const path = asset && uid ? await uploadPhoto(asset, uid) : null;
      await act.send.mutateAsync({ body: line.trim(), photo: path });
      onSealed({ from, line: line.trim() || 'a photo from campus' });
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <View style={{ gap: 12 }}>
      <View style={{ backgroundColor: C.sheet, padding: 10, borderRadius: 3, transform: [{ rotate: '-1.5deg' }] }}>
        <View style={{ aspectRatio: 1.4, backgroundColor: C.grey, overflow: 'hidden', alignItems: 'center', justifyContent: 'center' }}>
          {asset ? <Image source={{ uri: asset.uri }} style={StyleSheet.absoluteFill} resizeMode="cover" /> : <Text style={[T.stamp, { color: C.muted }]}>Your campus, today</Text>}
          {asset ? <PhotoGrain /> : null}
        </View>
      </View>
      <Row gap={22} style={{ justifyContent: 'center' }}>
        <Link title="Snap" color={C.ink} onPress={async () => { const a = await takePhoto(); if (a) setAsset(a); }} />
        <Link title="Camera roll" color={C.ink} onPress={async () => { const a = await pickPhoto(); if (a) setAsset(a); }} />
      </Row>
      <Field hand value={line} onChangeText={setLine} placeholder="one line from here" maxLength={140} />
      <ErrorText error={error} />
      <Btn title="Post it" feather="send" busy={busy} disabled={!asset && !line.trim()} onPress={post} />
    </View>
  );
}

function Sent({ card }: { card: Postcard }) {
  return (
    <Envelope from="YOUR POSTCARD THIS WEEK">
      <View style={{ paddingRight: 48, gap: 6 }}>
        {card.to_city ? (
          <>
            <Text style={{ fontFamily: F.book, fontSize: 24, lineHeight: 28, color: C.ink }}>Landed in {card.to_city}.</Text>
            <RubberStamp text="Delivered" color={C.airmail} tilt={-8} />
          </>
        ) : (
          <Text style={{ fontFamily: F.book, fontSize: 22, lineHeight: 26, color: C.ink }}>{card.lands_at ? 'In the post.' : 'Waiting for someone abroad to post theirs.'}</Text>
        )}
        <P muted style={T.secondary}>Next one Monday.</P>
      </View>
    </Envelope>
  );
}

function Incoming({ card }: { card: Postcard }) {
  const act = usePostcardActions();
  const report = useReport(['postcards']);
  const photo = usePhotoUrl(card.photo_path);
  useEffect(() => { if (card.landed && !card.opened) act.open.mutate(card.id); }, [card.landed, card.opened]);
  if (!card.landed) {
    return (
      <Envelope from={`FROM ${card.from_city.toUpperCase()}, ${card.from_country.toUpperCase()}`}>
        <Text style={{ fontFamily: F.book, fontSize: 22, lineHeight: 26, color: C.ink, paddingRight: 48 }}>On its way. Lands {card.lands_at ? untilLabel(card.lands_at) : 'soon'}.</Text>
      </Envelope>
    );
  }
  return (
    <TapedIn fresh={!card.opened} tilt={1}>
      <View style={{ backgroundColor: C.sheet, padding: 10, borderRadius: 3, gap: 10 }}>
        {card.photo_path ? (
          <View style={{ aspectRatio: 1.4, backgroundColor: C.grey, overflow: 'hidden' }}>
            {photo.data ? <Image source={{ uri: photo.data }} style={StyleSheet.absoluteFill} resizeMode="cover" /> : null}
            <PhotoGrain />
            <Imprint date={new Date(card.sent_at)} />
          </View>
        ) : null}
        <Row style={{ alignItems: 'flex-start', paddingHorizontal: 4 }} gap={12}>
          <Text style={{ flex: 1, fontFamily: F.hand, fontSize: 24, lineHeight: 26, color: C.ink }}>{card.body || ' '}</Text>
          <RubberStamp text={card.from_city.slice(0, 14)} sub={card.from_country.slice(0, 16)} round color={C.airmail} tilt={-10} />
        </Row>
        <Row gap={16} style={{ justifyContent: 'flex-end' }}>
          {card.body ? <Link title="Translate" color={C.sepia} style={{ fontSize: 13 }} onPress={() => translate(card.body ?? '')} /> : null}
          <Link title="Report" color={C.muted} style={{ fontSize: 13 }}
            onPress={async () => { if (await confirm('Report this postcard?', 'It disappears for you and a reviewer takes a look.', 'Report')) report.mutate({ kind: 'postcard', id: card.id }); }} />
        </Row>
      </View>
    </TapedIn>
  );
}
