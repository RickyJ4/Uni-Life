import { useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Easing, Image, Platform, Pressable, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { Feather } from '@expo/vector-icons';

import { usePages, useSaveProfile, useUniversities, useUpdateLook } from '@/lib/api';
import { gateHold, signOut } from '@/lib/auth';
import { coverUrl } from '@/lib/covers';
import { todayPrompt } from '@/lib/prompts';
import { C, F, R, T } from '@/lib/theme';
import { B, Btn, Cap, Chip, ErrorText, Fade, Field, Hand, Loading, P, Row, KEYBOARD_SCROLL, KeyboardFrame } from '@/components/ui';
import { Rise } from '@/components/motion';
import { useFit } from '@/lib/fit';

const COVERS = ['#4A0F1A', '#1D2A3A', '#1D3B2C', '#16141D', '#FF4F8B', '#FF7A2F', '#5B3F8C', '#0F766E'];
const STEPS = ['name', 'uni', 'first', 'cover'] as const;
const ACCENT = [C.yellow, C.mint, C.pink, C.grape];
const LAST = STEPS.length - 1;
const FIRST = 2;

const flag = (cc: string) => (cc?.length === 2 ? String.fromCodePoint(...[...cc.toUpperCase()].map((c) => 127397 + c.charCodeAt(0))) : '');

// Four little pages: who you are, where you study, your first page, your
// cover. Everything else (classes, year, gender for pen pals) is asked later,
// when it's needed. One colour per page, one question, one primary.
export default function Onboarding() {
  const fit = useFit();
  const unis = useUniversities();
  const save = useSaveProfile();
  const look = useUpdateLook();
  const pages = usePages();
  const [step, setStep] = useState(0);
  const [name, setName] = useState('');
  const [query, setQuery] = useState('');
  const [uni, setUni] = useState<string | null>(null);
  const [birthYear, setBirthYear] = useState('');
  const [year, setYear] = useState<number | null>(null);
  const [cover, setCover] = useState(COVERS[0]);
  const [title, setTitle] = useState('');
  const [opening, setOpening] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const open = useRef(new Animated.Value(0)).current;

  const matches = useMemo(() => {
    const q = query.trim().toLowerCase();
    const all = unis.data ?? [];
    if (!q) return all.slice(0, 8);
    return all.filter((u) => `${u.name} ${u.short_name} ${u.city} ${u.country}`.toLowerCase().includes(q)).slice(0, 12);
  }, [query, unis.data]);
  const chosen = unis.data?.find((u) => u.id === uni);
  const by = Number(birthYear);
  const validBirth = /^\d{4}$/.test(birthYear) && by > 1940 && by <= new Date().getFullYear() - 13;
  const first = name.trim() || 'you';
  const ready = [!!name.trim(), !!uni && validBirth && year !== null, true, true][step];
  const prompt = todayPrompt();
  const kept = (pages.data ?? []).length > 0;

  // The profile is made before page one, since a page needs an owner. The gate
  // is held until the cover opens, so it doesn't jump to the home mid-way.
  const saveProfile = async () => {
    setError(null);
    gateHold.current = true;
    try {
      await save.mutateAsync({ firstName: name.trim(), university: uni!, year: year ?? 1, birthYear: by, gender: 'undisclosed' });
      setStep(FIRST);
    } catch (e) {
      gateHold.current = false;
      setError(e instanceof Error ? e.message : String(e));
    }
  };

  // Back from the writer with page one kept: on to the cover.
  useEffect(() => { if (step === FIRST && kept) setStep(LAST); }, [step, kept]);

  const writeFirst = (how: 'shoot' | 'line') => router.push({ pathname: '/write', params: { prompt: prompt.text, first: '1', [how]: '1' } });

  const finish = async () => {
    setError(null);
    gateHold.current = true;
    try {
      await look.mutateAsync({ cover_color: cover, book_title: title.trim() || null });
      setOpening(true);
      Animated.timing(open, { toValue: 1, duration: 900, easing: Easing.inOut(Easing.cubic), useNativeDriver: Platform.OS !== 'web' }).start(() => {
        gateHold.current = false;
        router.replace('/');
      });
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    }
  };

  const next = () => (step === 1 ? void saveProfile() : step < LAST ? setStep(step + 1) : void finish());

  return (
    <View style={{ flex: 1, backgroundColor: ACCENT[step] }}>
      <SafeAreaView edges={['top']} style={{ flex: 1 }}>
        <KeyboardFrame>
        <ScrollView contentContainerStyle={{ flexGrow: 1 }} {...KEYBOARD_SCROLL}>
          <View style={{ width: '100%', maxWidth: 560, alignSelf: 'center', flexGrow: 1, padding: 20, gap: 20 }}>
            <Row style={{ justifyContent: 'space-between' }}>
              <Pressable accessibilityRole="button" accessibilityLabel="Back" onPress={() => (step ? setStep(step - 1) : void signOut())} style={{ flexDirection: 'row', alignItems: 'center', gap: 4, paddingVertical: 6 }}>
                {step ? <Feather name="chevron-left" size={18} color={C.ink} /> : null}
                <Text style={{ fontFamily: F.bold, fontSize: 16, color: C.ink }}>{step ? 'Back' : 'Sign out'}</Text>
              </Pressable>
              <Row gap={4} style={{ flex: 1, marginLeft: 24 }}>
                {STEPS.map((s, i) => (
                  <View key={s} style={{ flex: 1, height: 3, borderRadius: 2, backgroundColor: C.ink, opacity: i <= step ? 1 : 0.25 }} />
                ))}
              </Row>
            </Row>

            <View key={step} style={{ gap: 20, flexGrow: 1 }}>
              {step === 0 ? (
                <>
                  <Rise><Cap color={C.ink}>Hello</Cap></Rise>
                  <Rise delay={80}><Text style={s.big}>What do your friends call you?</Text></Rise>
                  <Rise delay={160}>
                    <Field hand autoFocus value={name} onChangeText={setName} placeholder="Amara" autoCapitalize="words" maxLength={40}
                      style={{ fontSize: 40, height: 76 }} onSubmitEditing={() => ready && next()} />
                  </Rise>
                  <Rise delay={240}><P>First name only. Just friends see it.</P></Rise>
                </>
              ) : step === 1 ? (
                <>
                  <Rise><Cap color={C.ink}>Nice to meet you, {first}</Cap></Rise>
                  <Rise delay={80}><Text style={s.big}>Where are you studying?</Text></Rise>
                  {chosen ? (
                    <Rise>
                      <View style={s.sheet}>
                        <Text style={{ fontSize: 34 }}>{flag(chosen.country_code)}</Text>
                        <View style={{ flex: 1 }}>
                          <B style={{ fontSize: 18 }}>{chosen.name}</B>
                          <P muted style={T.secondary}>{chosen.city} · {chosen.country}</P>
                        </View>
                        <Chip label="Change" small onPress={() => setUni(null)} />
                      </View>
                    </Rise>
                  ) : null}
                  {chosen ? (
                    <Rise delay={120} style={{ gap: 8 }}>
                      <Field label="Year you were born" value={birthYear} onChangeText={(t) => setBirthYear(t.replace(/\D/g, '').slice(0, 4))} keyboardType="number-pad" placeholder="2006"
                        autoFocus onSubmitEditing={() => ready && next()} />
                      <P style={T.secondary}>Keeps under-13s out. Pen pals are 18+. Never shown to anyone.</P>
                      <Cap color={C.ink}>Which year?</Cap>
                      <Row gap={8} style={{ flexWrap: 'wrap' }}>
                        {[1, 2, 3, 4].map((y) => <Chip key={y} label={y === 4 ? '4th+' : ['1st', '2nd', '3rd'][y - 1]} on={year === y} color={C.ink} onPress={() => setYear(y)} />)}
                      </Row>
                    </Rise>
                  ) : (
                    <Rise delay={120} style={{ gap: 12 }}>
                      <Field value={query} onChangeText={setQuery} placeholder="Search by name, city or country" autoFocus />
                      {unis.isLoading ? <Loading /> : null}
                      <ErrorText error={unis.error} />
                      <View style={[s.sheet, { flexDirection: 'column', alignItems: 'stretch', padding: 6, gap: 0 }]}>
                        {matches.map((u) => (
                          <Pressable key={u.id} onPress={() => setUni(u.id)} style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 12, padding: 12, backgroundColor: pressed ? C.paper : 'transparent', borderRadius: R.tile })}>
                            <Text style={{ fontSize: 22 }}>{flag(u.country_code)}</Text>
                            <View style={{ flex: 1 }}>
                              <B>{u.name}</B>
                              <P muted style={T.secondary}>{u.city} · {u.country}</P>
                            </View>
                          </Pressable>
                        ))}
                        {matches.length === 0 && !unis.isLoading ? <P muted style={{ padding: 12 }}>No match yet. More coming soon.</P> : null}
                      </View>
                    </Rise>
                  )}
                </>
              ) : step === FIRST ? (
                <>
                  <Rise><Cap color={C.ink}>Page one</Cap></Rise>
                  <Rise delay={80}><Text style={s.big}>{prompt.text}</Text></Rise>
                  <Rise delay={160}>
                    <View style={{ height: fit.tall(0.32, 180, 300), borderRadius: R.card, overflow: 'hidden', backgroundColor: C.ink, justifyContent: 'flex-end', padding: 20 }}>
                      <Image source={{ uri: coverUrl(prompt.cover) }} style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }} resizeMode="cover" />
                      <Fade />
                      <Text style={[T.label, { color: C.sheet, opacity: 0.85 }]}>Like this</Text>
                      <Hand size={26} color={C.sheet}>{prompt.eg}</Hand>
                    </View>
                  </Rise>
                  <Rise delay={240}><P>A photo, a line, or both. Only you see it.</P></Rise>
                </>
              ) : (
                <>
                  <Rise><Cap color={C.ink}>Last thing</Cap></Rise>
                  <Rise delay={80}><Text style={s.big}>Pick your cover</Text></Rise>
                  <View style={{ alignItems: 'center', paddingVertical: 8 }}>
                    <Animated.View style={{
                      width: 200, height: 264, borderRadius: 8, backgroundColor: cover, padding: 18, justifyContent: 'space-between', overflow: 'hidden',
                      transformOrigin: 'left center',
                      transform: [
                        { perspective: 900 },
                        { rotateY: open.interpolate({ inputRange: [0, 1], outputRange: ['0deg', '-110deg'] }) },
                        { rotate: opening ? '0deg' : '-2deg' },
                      ],
                      shadowColor: C.ink, shadowOffset: { width: 0, height: 16 }, shadowOpacity: 0.25, shadowRadius: 28, elevation: 8,
                    }}>
                      <View style={{ position: 'absolute', left: 0, top: 0, bottom: 0, width: 12, backgroundColor: 'rgba(0,0,0,0.18)' }} />
                      <Text style={{ fontFamily: F.bold, fontSize: 11, color: 'rgba(255,255,255,0.8)', letterSpacing: 1.5, textTransform: 'uppercase', paddingLeft: 8 }}>{chosen?.short_name}</Text>
                      <Hand size={32} color="#FFFFFF" style={{ paddingLeft: 8 }}>{title.trim() || `${first.toLowerCase()}'s book`}</Hand>
                    </Animated.View>
                  </View>
                  <Row style={{ flexWrap: 'wrap', justifyContent: 'center' }} gap={10}>
                    {COVERS.map((c) => (
                      <Pressable key={c} accessibilityLabel={`Cover colour ${c}`} onPress={() => setCover(c)}
                        style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: c, alignItems: 'center', justifyContent: 'center', transform: [{ scale: cover === c ? 1.15 : 1 }] }}>
                        {cover === c ? <Feather name="check" size={18} color="#FFFFFF" /> : null}
                      </Pressable>
                    ))}
                  </Row>
                  <Field label="Name your book (optional)" value={title} onChangeText={setTitle} placeholder={`${first.toLowerCase()}'s book`} maxLength={40} />
                </>
              )}
            </View>

            <ErrorText error={error} />
            {step === FIRST ? (
              <>
                <Row gap={10}>
                  <Btn title="Snap it" feather="camera" style={{ flex: 1 }} onPress={() => writeFirst('shoot')} />
                  <Btn title="Just a line" feather="edit-3" kind="white" style={{ flex: 1 }} onPress={() => writeFirst('line')} />
                </Row>
                <Pressable accessibilityRole="button" hitSlop={10} onPress={() => setStep(LAST)} style={{ alignSelf: 'center', padding: 8 }}>
                  <Text style={{ fontFamily: F.bold, fontSize: 16, color: C.ink }}>Later</Text>
                </Pressable>
              </>
            ) : (
              <Btn
                title={step < LAST ? 'Next' : opening ? 'Opening…' : 'Open my book'}
                feather={step < LAST ? 'arrow-right' : 'book-open'}
                busy={save.isPending || look.isPending}
                disabled={!ready || opening}
                onPress={next}
              />
            )}
          </View>
        </ScrollView>
        </KeyboardFrame>
      </SafeAreaView>
    </View>
  );
}

const s = {
  big: { fontFamily: F.book, fontSize: 40, lineHeight: 42, letterSpacing: -1, color: C.ink },
  sheet: { backgroundColor: C.sheet, borderRadius: R.card, padding: 16, flexDirection: 'row' as const, alignItems: 'center' as const, gap: 12 },
};
