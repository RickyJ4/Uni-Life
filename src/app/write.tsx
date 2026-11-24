import { useEffect, useMemo, useState } from 'react';
import { Text, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import type { ImagePickerAsset } from 'expo-image-picker';

import { useAcceptedFriends, useMyShows, usePages, useSavePage } from '@/lib/api';
import { useProfile, useUserId } from '@/lib/auth';
import { MOODS, PROMPTS } from '@/lib/content';
import { dayKey, longDate, shortDate } from '@/lib/dates';
import { findPrompt, isRecurring, promptChoices } from '@/lib/prompts';
import { useFit } from '@/lib/fit';
import { Developing, RubberStamp, TapedIn } from '@/components/paper';
import { pickPhoto, takePhoto, uploadPhoto } from '@/lib/photos';
import { C, F, INK, T, inkOfDay } from '@/lib/theme';
import { Btn, Cap, Card, Chip, ErrorText, Field, Link, Polaroid, Row, Screen, Title, Toggle, TopBar } from '@/components/ui';
import { BookStrip } from '@/components/book-strip';
import { ShowFriend } from '@/components/show-friend';

// Capture: a picture, a line, or both, then keep. Everything else is an extra.
export default function Write() {
  const params = useLocalSearchParams<{ day?: string; prompt?: string; shoot?: string; pick?: string; line?: string; first?: string }>();
  const day = typeof params.day === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(params.day) ? params.day : dayKey();
  const asked = typeof params.prompt === 'string' ? params.prompt.slice(0, 120) : null;
  // A moment of its own (a first to capture) keeps its title as the prompt, and can be renamed.
  const isFirst = !!asked && !findPrompt(asked) && !PROMPTS.includes(asked);
  const firstRun = params.first === '1';
  const uid = useUserId();
  const profile = useProfile().data;
  const pages = usePages();
  const shows = useMyShows();
  const friends = useAcceptedFriends();
  const save = useSavePage();
  const existing = pages.data?.find((p) => p.day === day);
  const accent = INK[inkOfDay()].bg;
  const fit = useFit();

  const week = profile ? Math.floor((Date.now() - Date.parse(profile.created_at)) / (7 * 86_400_000)) + 1 : 1;
  const choices = useMemo(() => promptChoices({ week, year: profile?.year_of_study, showDays: (shows.data ?? []).map((s) => s.day) }), [week, profile?.year_of_study, shows.data]);

  const [loaded, setLoaded] = useState(false);
  const [prompt, setPrompt] = useState(() => asked ?? choices[0].text);
  const [renaming, setRenaming] = useState(false);
  const [mood, setMood] = useState<string | null>(null);
  const [body, setBody] = useState('');
  const [song, setSong] = useState('');
  const [artist, setArtist] = useState('');
  const [high, setHigh] = useState('');
  const [low, setLow] = useState('');
  const [funny, setFunny] = useState('');
  const [photoPath, setPhotoPath] = useState<string | null>(null);
  const [asset, setAsset] = useState<ImagePickerAsset | null>(null);
  const [people, setPeople] = useState<string[]>([]);
  const [isPrivate, setPrivate] = useState(true);
  const [more, setMore] = useState(false);
  const [busy, setBusy] = useState(false);
  const [kept, setKept] = useState<{ id: string; no: number } | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Fill the form once from the saved page, if there is one.
  useEffect(() => {
    if (loaded || pages.isLoading) return;
    if (existing) {
      if (existing.prompt) setPrompt(existing.prompt);
      setMood(existing.mood);
      setBody(existing.body);
      setSong(existing.song_title ?? '');
      setArtist(existing.song_artist ?? '');
      setHigh(existing.high ?? '');
      setLow(existing.low ?? '');
      setFunny(existing.funny ?? '');
      setPhotoPath(existing.photo_path);
      setPeople((existing.page_people ?? []).map((x) => x.person));
      setPrivate(existing.is_private);
      if (existing.song_title || existing.page_people?.length) setMore(true);
    }
    setLoaded(true);
  }, [existing, loaded, pages.isLoading]);

  // Arrived from the home with a picture in mind: open the camera or the roll straight away, once.
  const [opened, setOpened] = useState(false);
  useEffect(() => {
    if (opened || !loaded || (!params.shoot && !params.pick)) return;
    setOpened(true);
    void (params.shoot ? takePhoto() : pickPhoto()).then((a) => { if (a) setAsset(a); });
  }, [loaded, opened, params.shoot, params.pick]);

  const bank = findPrompt(prompt);
  const earlier = isRecurring(prompt) ? (pages.data ?? []).find((p) => p.day !== day && p.prompt === prompt) : undefined;
  const highsAndLows = prompt === 'Highs and lows';
  const hasPhoto = !!(asset || photoPath);
  const snap = async () => { const a = await takePhoto(); if (a) setAsset(a); };
  const roll = async () => { const a = await pickPhoto(); if (a) setAsset(a); };
  const another = () => {
    const i = choices.findIndex((x) => x.text === prompt);
    setPrompt(choices[(i + 1) % choices.length].text);
  };

  const onSave = async () => {
    setBusy(true);
    setError(null);
    try {
      let path = photoPath;
      if (asset && uid) path = await uploadPhoto(asset, uid);
      const id = await save.mutateAsync({
        day, mood, prompt: prompt.trim() || 'Free page', body: body.trim(), song_title: song.trim() || null, song_artist: artist.trim() || null,
        photo_path: path, high: high.trim() || null, low: low.trim() || null, funny: funny.trim() || null,
        is_private: isPrivate, people,
      });
      setKept({ id, no: (pages.data ?? []).filter((p) => p.day !== day).length + 1 });
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  if (kept) {
    return <Kept id={kept.id} no={kept.no} uri={asset?.uri ?? null} path={asset ? null : photoPath} line={body} prompt={prompt} canShare={!firstRun && friends.data.length > 0} />;
  }

  return (
    <Screen>
      <TopBar title={day === dayKey() ? 'Today' : longDate(day)} right={isFirst ? null : <Link title="another ↻" color={accent} onPress={another} />} />

      {/* 1. the picture */}
      <View style={{ alignItems: 'center', gap: 14, paddingVertical: 6 }}>
        <Polaroid uri={asset?.uri} path={asset ? null : photoPath} width={fit.short || (params.line && !hasPhoto) ? 180 : 272} tilt={-2} />
        <Row gap={22}>
          {hasPhoto ? (
            <>
              <Link title="Retake" color={C.ink} onPress={snap} />
              <Link title="Camera roll" color={C.ink} onPress={roll} />
              <Link title="Remove" color={C.muted} onPress={() => { setAsset(null); setPhotoPath(null); }} />
            </>
          ) : (
            <>
              <Link title="Snap a photo" color={C.ink} onPress={snap} />
              <Link title="Camera roll" color={C.ink} onPress={roll} />
            </>
          )}
        </Row>
        {!firstRun ? <Link title="Remix a photo" color={C.grape} onPress={() => router.push({ pathname: '/remix', params: { day } })} /> : null}
      </View>

      {/* 2. the prompt, the line, the mood */}
      <View style={{ gap: 14 }}>
        <View style={{ gap: 4 }}>
          <Row style={{ justifyContent: 'space-between' }}>
            <Cap color={accent === C.yellow ? C.ink : accent}>{isFirst ? 'A first' : 'Today'}</Cap>
            {isFirst && !renaming ? <Link title="Rename" color={C.muted} onPress={() => setRenaming(true)} /> : null}
          </Row>
          {renaming ? (
            <Field value={prompt} onChangeText={setPrompt} maxLength={120} autoFocus placeholder="Call it something else" />
          ) : (
            <Title>{prompt}</Title>
          )}
        </View>
        {earlier ? <Text style={[T.stamp, { color: C.sepia, fontSize: 11 }]}>You answered this on {shortDate(earlier.day)}. Write first, then see.</Text> : null}
        <Field hand multiline autoFocus={!!params.line} value={body} onChangeText={setBody} placeholder={bank?.eg ?? 'one line about it'} maxLength={4000} />
        <Row style={{ flexWrap: 'wrap' }}>
          {MOODS.map((m) => <Chip key={m.id} label={`${m.emoji} ${m.label}`} on={mood === m.id} color={m.color} onPress={() => setMood(mood === m.id ? null : m.id)} />)}
        </Row>
        {highsAndLows ? (
          <Card style={{ gap: 12 }}>
            <Field label="High" value={high} onChangeText={setHigh} maxLength={140} placeholder="the gig, obviously" />
            <Field label="Low" value={low} onChangeText={setLow} maxLength={140} placeholder="the stats quiz" />
            <Field label="Funniest" value={funny} onChangeText={setFunny} maxLength={140} placeholder="the haunted vending machine" />
          </Card>
        ) : null}
      </View>

      {/* extras stay out of the way */}
      {firstRun ? null : more ? (
        <Card style={{ gap: 14 }}>
          <Row gap={10}>
            <View style={{ flex: 1 }}><Field label="Song" value={song} onChangeText={setSong} placeholder="Free Mind" maxLength={120} /></View>
            <View style={{ flex: 1 }}><Field label="By" value={artist} onChangeText={setArtist} placeholder="Tems" maxLength={120} /></View>
          </Row>
          {friends.data.length ? (
            <View style={{ gap: 8 }}>
              <Cap>Who you were with</Cap>
              <Row style={{ flexWrap: 'wrap' }}>
                {friends.data.map((f) => (
                  <Chip key={f.other_id} label={f.name} on={people.includes(f.other_id)} color={C.mint}
                    onPress={() => setPeople((p) => (p.includes(f.other_id) ? p.filter((x) => x !== f.other_id) : [...p, f.other_id]))} />
                ))}
              </Row>
            </View>
          ) : null}
          {people.length ? (
            <Toggle value={!isPrivate} onChange={(v) => setPrivate(!v)} label="Show them this page" sub={isPrivate ? 'Just you.' : 'They can read it and leave a note.'} />
          ) : null}
        </Card>
      ) : (
        <Btn title="song · who you were with" kind="ghost" onPress={() => setMore(true)} />
      )}

      <ErrorText error={error} />
      {/* 3. keep */}
      <Btn title="Keep this moment" feather="check" kind={accent === C.blue ? 'blue' : 'yellow'} style={{ backgroundColor: accent }} onPress={onSave} busy={busy} disabled={!body.trim() && !asset && !photoPath && !mood} />
    </Screen>
  );
}

// The moment is kept: it drops into the book, then two choices. Showing a
// friend is optional, the audience is named before anything is sent, and
// Done always works.
function Kept({ id, no, uri, path, line, prompt, canShare }: { id: string; no: number; uri: string | null; path: string | null; line: string; prompt: string; canShare: boolean }) {
  const pages = usePages();
  const fit = useFit();
  const [picking, setPicking] = useState(false);
  const [sent, setSent] = useState<string | null>(null);
  const [developed, setDeveloped] = useState(!(uri || path));
  const strip = [{ id, uri, photo_path: path, body: line, prompt }, ...(pages.data ?? []).filter((p) => p.id !== id)];
  const done = () => (router.canGoBack() ? router.back() : router.replace('/'));
  // Same question again: what you said last time, shown only now that you've answered.
  const before = isRecurring(prompt) ? (pages.data ?? []).find((p) => p.id !== id && p.prompt === prompt && (p.body || p.photo_path)) : undefined;
  const stampDay = new Date().toLocaleDateString('en-GB', { weekday: 'short', day: '2-digit', month: 'short' }).toUpperCase().replace(',', '');

  return (
    <Screen bg={C.yellow} style={{ flexGrow: 1, justifyContent: 'space-between', paddingTop: 32, paddingBottom: 32 }}>
      <Cap color={C.ink}>{longDate(dayKey())}</Cap>
      {!picking ? (
        <View style={{ alignItems: 'center', gap: 16 }}>
          {uri || path ? (
            <Developing uri={uri} path={path} width={fit.short ? 190 : 230} caption={line ? line.slice(0, 60) : undefined} onDone={() => setDeveloped(true)} />
          ) : (
            <View style={{ alignSelf: 'stretch', gap: 14 }}>
              <Text style={{ fontFamily: F.hand, fontSize: 30, lineHeight: 32, color: C.ink, textAlign: 'center' }}>{line.slice(0, 120)}</Text>
              <View style={{ alignSelf: 'center' }}><RubberStamp text={`Kept · ${stampDay}`} slam delay={350} color={C.sepia} /></View>
            </View>
          )}
          {before && developed ? (
            <TapedIn fresh style={{ alignSelf: 'stretch' }}>
              <View style={{ backgroundColor: C.sheet, borderRadius: 4, padding: 14, gap: 4 }}>
                <Text style={[T.stamp, { color: C.sepia, fontSize: 11 }]}>Last time · {shortDate(before.day)}</Text>
                <Text style={{ fontFamily: F.hand, fontSize: 22, lineHeight: 24, color: C.ink }}>{before.body ? `“${before.body.slice(0, 120)}”` : 'a photo, no words'}</Text>
              </View>
            </TapedIn>
          ) : null}
        </View>
      ) : null}
      <View style={{ gap: 14 }}>
        <Text style={{ fontFamily: F.book, fontSize: 60, lineHeight: 62, letterSpacing: -1.5, color: C.ink }}>Kept.</Text>
        <Text style={[T.section, { color: C.ink }]}>{no === 1 ? 'Page one of your book.' : `Page ${no} of your book.`}</Text>
        <BookStrip pages={strip} fresh={id} />
        {sent ? <Text style={[T.body, { color: C.ink }]}>{sent} can see it now.</Text> : picking ? <ShowFriend pageId={id} onSent={setSent} /> : null}
        <Row gap={10}>
          {canShare && !picking && !sent ? <Btn title="Show a friend" feather="send" kind="white" style={{ flex: 1 }} onPress={() => setPicking(true)} /> : null}
          <Btn title="Done" style={{ flex: 1 }} onPress={done} />
        </Row>
      </View>
    </Screen>
  );
}
