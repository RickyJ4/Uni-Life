import { useMemo, useState } from 'react';
import { Image, Pressable, Text, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import type { ImagePickerAsset } from 'expo-image-picker';
import { Feather } from '@expo/vector-icons';

import { usePages, useSavePage } from '@/lib/api';
import { useUserId } from '@/lib/auth';
import { MOODS } from '@/lib/content';
import { dayKey, longDate, shortDate } from '@/lib/dates';
import { pickPhoto, takePhoto, uploadPhoto } from '@/lib/photos';
import { haptic } from '@/lib/haptic';
import { C, F, R } from '@/lib/theme';
import { SongLine } from '@/components/bits';
import { Btn, Cap, Chip, ErrorText, Field, Hand, Link, P, Polaroid, Row, Screen, Title } from '@/components/ui';

// Memory remix: a photo becomes a finished page with a caption, a sticker and
// a song. Nothing beyond the photo is required.
const CAPTIONS = ['main character moment', 'no notes', 'we survived'];
const STICKERS = MOODS.slice(0, 4);
const pick = <T,>(xs: readonly T[]) => xs[Math.floor(Math.random() * xs.length)];

export default function Remix() {
  const params = useLocalSearchParams<{ day?: string }>();
  const day = typeof params.day === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(params.day) ? params.day : dayKey();
  const uid = useUserId();
  const pages = usePages();
  const save = useSavePage();

  const [asset, setAsset] = useState<ImagePickerAsset | null>(null);
  const [caption, setCaption] = useState<string>(CAPTIONS[0]);
  const [own, setOwn] = useState(false);
  const [ownText, setOwnText] = useState('');
  const [sticker, setSticker] = useState<string>(STICKERS[0].id);
  const [songOpen, setSongOpen] = useState(false);
  const [song, setSong] = useState('');
  const [artist, setArtist] = useState('');
  const [busy, setBusy] = useState(false);
  const [kept, setKept] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const line = (own ? ownText : caption).trim();
  const emoji = STICKERS.find((s) => s.id === sticker)?.emoji ?? '⚡';
  const pageNo = useMemo(() => {
    const list = pages.data ?? [];
    return list.some((p) => p.day === day) ? list.length : list.length + 1;
  }, [pages.data, day]);

  const shuffle = () => {
    setOwn(false);
    setCaption(pick(CAPTIONS.filter((c) => c !== caption)));
    setSticker(pick(STICKERS.filter((s) => s.id !== sticker)).id);
  };
  const snap = async () => { const a = await takePhoto(); if (a) setAsset(a); };
  const roll = async () => { const a = await pickPhoto(); if (a) setAsset(a); };

  const onSave = async () => {
    if (!asset || !uid) return;
    setBusy(true);
    setError(null);
    try {
      const path = await uploadPhoto(asset, uid);
      await save.mutateAsync({
        day, mood: sticker, prompt: own ? 'Free page' : caption.charAt(0).toUpperCase() + caption.slice(1), body: line,
        song_title: song.trim() || null, song_artist: artist.trim() || null, photo_path: path,
        high: null, low: null, funny: null, is_private: true, people: [],
      });
      setKept(true);
      void haptic();
      setTimeout(() => router.back(), 1200);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Screen>
      {kept ? <Kept uri={asset?.uri ?? null} line={line} /> : null}
      <Row style={{ justifyContent: 'space-between', minHeight: 44 }}>
        <Pressable accessibilityRole="button" accessibilityLabel="Back" onPress={() => (router.canGoBack() ? router.back() : router.replace('/'))} style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: C.sheet, alignItems: 'center', justifyContent: 'center' }}>
          <Feather name="chevron-left" size={22} color={C.ink} />
        </Pressable>
        <Title>Remix</Title>
        <Link title="shuffle" color={C.grape} onPress={shuffle} />
      </Row>

      {/* 1. the page, finished */}
      {asset ? (
        <View style={{ backgroundColor: C.grape, borderRadius: R.card, padding: 20, gap: 14 }}>
          <View>
            <Image source={{ uri: asset.uri }} style={{ width: '100%', height: 250, borderRadius: 16, backgroundColor: C.sheet }} resizeMode="cover" />
            <View style={{ position: 'absolute', right: -6, top: -14, width: 64, height: 64, borderRadius: 32, backgroundColor: C.yellow, alignItems: 'center', justifyContent: 'center' }}>
              <Text style={{ fontSize: 32, lineHeight: 40 }}>{emoji}</Text>
            </View>
          </View>
          <Hand size={26}>{line || 'your line goes here'}</Hand>
          {song.trim() ? <SongLine title={song.trim()} artist={artist.trim() || null} /> : null}
          <Cap color={C.ink}>{shortDate(day)} · page {pageNo}</Cap>
        </View>
      ) : (
        <View style={{ backgroundColor: C.grape, borderRadius: R.card, padding: 20, gap: 16, alignItems: 'center' }}>
          <Polaroid width={220} tilt={-2} />
          <P>One photo. We'll do the rest.</P>
          <Btn title="Snap a photo" feather="camera" onPress={snap} style={{ alignSelf: 'stretch' }} />
          <Link title="Camera roll" color={C.ink} onPress={roll} />
        </View>
      )}

      {/* 2. caption, sticker, song */}
      <View style={{ gap: 10 }}>
        <Row style={{ flexWrap: 'wrap' }}>
          {CAPTIONS.map((c) => <Chip key={c} label={c} on={!own && caption === c} onPress={() => { setOwn(false); setCaption(c); }} />)}
          <Chip label="write my own" on={own} onPress={() => setOwn(true)} />
        </Row>
        {own ? <Field hand value={ownText} onChangeText={setOwnText} placeholder="one line about it" maxLength={140} autoFocus /> : null}
        <Row>
          {STICKERS.map((s) => (
            <Pressable key={s.id} accessibilityRole="button" accessibilityLabel={s.label} accessibilityState={{ selected: sticker === s.id }} onPress={() => setSticker(s.id)}
              style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: sticker === s.id ? C.ink : C.sheet, alignItems: 'center', justifyContent: 'center' }}>
              <Text style={{ fontSize: 22, lineHeight: 28 }}>{s.emoji}</Text>
            </Pressable>
          ))}
          <View style={{ flex: 1 }} />
          {songOpen ? null : <Link title="song · optional" color={C.grape} onPress={() => setSongOpen(true)} />}
        </Row>
        {songOpen ? (
          <Row gap={10}>
            <View style={{ flex: 1 }}><Field label="Song" value={song} onChangeText={setSong} placeholder="Good Days" maxLength={120} /></View>
            <View style={{ flex: 1 }}><Field label="By" value={artist} onChangeText={setArtist} placeholder="SZA" maxLength={120} /></View>
          </Row>
        ) : null}
      </View>

      <ErrorText error={error} />
      {/* 3. keep */}
      <Btn title="Keep this page" feather="check" kind="yellow" onPress={onSave} busy={busy} disabled={!asset} />
    </Screen>
  );
}

function Kept({ uri, line }: { uri: string | null; line: string }) {
  return (
    <View style={{ position: 'absolute', inset: 0, zIndex: 10, backgroundColor: C.yellow, paddingHorizontal: 20, paddingTop: 80, paddingBottom: 48, justifyContent: 'space-between' }} pointerEvents="none">
      <Cap color={C.ink}>{longDate(dayKey())}</Cap>
      <View style={{ alignItems: 'center' }}>
        {uri ? <Polaroid uri={uri} width={240} tilt={-2} caption={line ? line.slice(0, 60) : undefined} /> : null}
      </View>
      <View style={{ gap: 10 }}>
        <Text style={{ fontFamily: F.black, fontSize: 72, lineHeight: 66, letterSpacing: -3, color: C.ink }}>Kept.</Text>
        <Hand size={24}>see you tomorrow.</Hand>
      </View>
    </View>
  );
}
