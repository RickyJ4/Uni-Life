import { useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Easing, Image, Platform, Pressable, Text, View, type LayoutChangeEvent } from 'react-native';
import { router } from 'expo-router';

import { useCampus, useCampusPulse, useCampusSameBoat, useDrop, useNotebooks, usePages, useTwin } from '@/lib/api';
import { usePhotoUrl } from '@/lib/photos';
import { FIRSTS, moodColor } from '@/lib/content';
import { dayName, dayKey, shortDate } from '@/lib/dates';
import { C, F, T } from '@/lib/theme';
import { Pop } from '@/components/motion';

const native = Platform.OS !== 'web';
const HOLD = 6000;

// Tonight's story: a few full-bleed slides about your campus that play on
// their own, like a story. Tap the right side for the next one, the left to
// go back. Counts only, never names.
interface Slide { key: string; bg: string; fg: string; accent: string; go: string; body: (w: number, h: number) => React.ReactNode }

export function Story() {
  const campus = useCampus();
  const pulse = useCampusPulse();
  const drop = useDrop();
  const twin = useTwin();
  const boat = useCampusSameBoat();
  const books = useNotebooks();
  const pages = usePages();
  const latestPhoto = (pages.data ?? []).find((p) => p.photo_path)?.photo_path ?? null;
  const pagePhoto = usePhotoUrl(latestPhoto).data ?? null;
  const dropPhoto = usePhotoUrl(drop.data?.my_photo ?? null).data ?? null;
  const [box, setBox] = useState({ w: 0, h: 0 });
  const [at, setAt] = useState(0);
  const [now, setNow] = useState(Date.now());
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 30_000); return () => clearInterval(t); }, []);

  const short = campus.data?.short_name ?? 'campus';
  const p = pulse.data;
  const d = drop.data;

  const slides = useMemo<Slide[]>(() => {
    const out: Slide[] = [];
    const moods = p?.moods ? Object.entries(p.moods).flatMap(([m, n]) => Array.from({ length: Math.min(n, 20) }, () => m)) : [];
    const lit = Math.min(p?.wrote_today ?? 0, 5);

    // 1. Tonight on campus.
    out.push({
      key: 'tonight', bg: C.ink, fg: C.sheet, accent: C.yellow, go: '/campus',
      body: (w, h) => (
        <>
          {pagePhoto ? <Photo uri={pagePhoto} dim={0.55} /> : <Blobs w={w} h={h} colors={[C.yellow, C.pink, C.mint, C.grape]} seed={1} />}
          {moods.map((m, i) => {
            const x = ((i * 137.5) % 100) / 100, y = ((i * 71.3) % 100) / 100, size = 16 + ((i * 7) % 14);
            return (
              <Pop key={`${m}-${i}`} delay={i * 40} tilt={0} style={{ position: 'absolute', left: 16 + x * (w - 32 - size), top: 44 + y * (Math.max(0, h - 150) - size) }}>
                <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: moodColor(m) }} />
              </Pop>
            );
          })}
          <Bottom>
            <Text style={{ fontFamily: F.hand, fontSize: 24, color: C.dim }}>tonight on {short}</Text>
            {moods.length ? (
              <Text style={{ fontFamily: F.black, fontSize: 48, lineHeight: 50, color: C.sheet }}>{p!.wrote_today} <Text style={{ fontSize: 24 }}>writing</Text></Text>
            ) : (
              <>
                <Text style={{ fontFamily: F.black, fontSize: 48, lineHeight: 50, color: C.yellow }}>{p ? p.students : '·'} <Text style={{ fontSize: 24, color: C.sheet }}>{p?.students === 1 ? 'book' : 'books'}</Text></Text>
                <View style={{ flexDirection: 'row', gap: 5, marginTop: 4 }}>
                  {Array.from({ length: 5 }, (_, i) => <View key={i} style={{ flex: 1, height: 7, borderRadius: 4, backgroundColor: i < lit ? C.yellow : 'rgba(255,255,255,0.22)' }} />)}
                </View>
                <Text style={{ fontFamily: F.hand, fontSize: 19, color: C.dim }}>{p?.joined_week ? `+${p.joined_week} this week · ` : ''}{lit}/5 lit</Text>
              </>
            )}
          </Bottom>
        </>
      ),
    });

    // 2. The Drop.
    if (d) {
      const mid = new Date(); mid.setHours(24, 0, 0, 0);
      const left = Math.max(0, mid.getTime() - now);
      const hrs = Math.floor(left / 3_600_000), mins = Math.floor((left % 3_600_000) / 60_000);
      const answered = !!(d.my_body || d.my_photo);
      out.push({
        key: 'drop', bg: d.is_open ? C.yellow : C.grape, fg: C.ink, accent: C.ink, go: '/campus',
        body: (w, h) => (
          <>
            {dropPhoto ? <Photo uri={dropPhoto} dim={0.35} light /> : <Blobs w={w} h={h} colors={d.is_open ? [C.pink, C.tangerine, C.sheet] : [C.pink, C.blue, C.yellow]} seed={2} />}
            {dropPhoto ? null : <Big>{d.is_open ? '✦' : '?'}</Big>}
            <Bottom>
              <Text style={{ ...T.label, color: C.ink }}>THE DROP</Text>
              {d.is_open ? (
                <>
                  <Text style={{ fontFamily: F.black, fontSize: 30, lineHeight: 32, color: C.ink }} numberOfLines={3}>{d.prompt}</Text>
                  <Text style={{ fontFamily: F.hand, fontSize: 20, color: C.ink }}>{answered ? (d.campus_count ? `${d.campus_count} dropped · you're in` : "you're in") : `${hrs ? `${hrs}h ${mins}m` : `${mins}m`} left · tap to answer`}</Text>
                </>
              ) : (
                <>
                  <Text style={{ fontFamily: F.black, fontSize: 30, lineHeight: 32, color: C.ink }}>lands later today</Text>
                  <Text style={{ fontFamily: F.hand, fontSize: 20, color: C.ink }}>one question, the whole campus, a secret time</Text>
                </>
              )}
            </Bottom>
          </>
        ),
      });
    }

    // 3. Same boat, when enough people share it.
    const b = (boat.data ?? [])[0];
    if (b) {
      const title = FIRSTS.find((f) => f.key === b.catalog_key)?.title ?? 'a rough week';
      out.push({
        key: 'boat', bg: C.blue, fg: C.sheet, accent: C.sheet, go: '/campus',
        body: (w, h) => (
          <>
            <Blobs w={w} h={h} colors={[C.sheet, C.mint, C.yellow]} seed={3} />
            <Bottom>
              <Text style={{ fontFamily: F.black, fontSize: 48, lineHeight: 50, color: C.sheet }}>{b.n}</Text>
              <Text style={{ fontFamily: F.black, fontSize: 24, lineHeight: 26, color: C.sheet }}>{title.toLowerCase()} this week</Text>
              <Text style={{ fontFamily: F.hand, fontSize: 22, color: C.yellow }}>same boat.</Text>
            </Bottom>
          </>
        ),
      });
    }

    // 4. Twin week.
    if (twin.data) {
      const t = twin.data;
      out.push({
        key: 'twin', bg: C.mint, fg: C.ink, accent: C.ink, go: '/twin',
        body: (w, h) => (
          <>
            <Blobs w={w} h={h} colors={[C.blue, C.sheet, C.pink]} seed={4} />
            <Big>{flag(t.other_country_code)}</Big>
            <Bottom>
              <Text style={{ ...T.label, color: C.ink }}>TWIN WEEK</Text>
              <Text style={{ fontFamily: F.black, fontSize: 30, lineHeight: 32, color: C.ink }}>{short} ✕ {t.other_short}</Text>
              <Text style={{ fontFamily: F.hand, fontSize: 20, color: C.ink }}>{t.progress}/{t.goal} lines on the shared page</Text>
            </Bottom>
          </>
        ),
      });
    }

    // 5. A notebook landed.
    const landed = (books.data ?? []).filter((n) => n.can_write || n.needs_vote);
    if (landed.length) {
      const n = landed[0];
      out.push({
        key: 'nb', bg: C.pink, fg: C.ink, accent: C.ink, go: '/pen-pals',
        body: (w, h) => (
          <>
            <Blobs w={w} h={h} colors={[C.yellow, C.sheet, C.grape]} seed={5} />
            <Big>✈</Big>
            <Bottom>
              <Text style={{ ...T.label, color: C.ink }}>LANDED</Text>
              <Text style={{ fontFamily: F.black, fontSize: 30, lineHeight: 32, color: C.ink }}>{n.other_name}'s notebook</Text>
              <Text style={{ fontFamily: F.hand, fontSize: 20, color: C.ink }}>from {n.other_university} · page {n.page_count + 1} is yours</Text>
            </Bottom>
          </>
        ),
      });
    }
    return out;
  }, [p, d, twin.data, boat.data, books.data, short, now, pagePhoto, dropPhoto]);

  const n = slides.length;
  const i = Math.min(at, n - 1);
  const s = slides[i];

  // The segment fills over HOLD ms, then the next slide plays.
  const fill = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    fill.setValue(0);
    const a = Animated.timing(fill, { toValue: 1, duration: HOLD, easing: Easing.linear, useNativeDriver: false });
    a.start(({ finished }) => { if (finished) setAt((x) => (x + 1) % n); });
    return () => a.stop();
  }, [i, n]);

  return (
    <View onLayout={(e: LayoutChangeEvent) => setBox({ w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height })}
      style={{ flex: 1, borderRadius: 24, overflow: 'hidden', backgroundColor: s.bg }}>
      {box.w ? s.body(box.w, box.h) : null}

      {/* segments */}
      <View style={{ position: 'absolute', top: 10, left: 12, right: 12, flexDirection: 'row', gap: 4 }}>
        {slides.map((x, k) => (
          <View key={x.key} style={{ flex: 1, height: 3, borderRadius: 2, backgroundColor: s.fg === C.sheet ? 'rgba(255,255,255,0.3)' : 'rgba(22,20,29,0.25)', overflow: 'hidden' }}>
            {k < i ? <View style={{ flex: 1, backgroundColor: s.fg }} /> : k === i ? (
              <Animated.View style={{ height: '100%', backgroundColor: s.fg, width: fill.interpolate({ inputRange: [0, 1], outputRange: ['0%', '100%'] }) }} />
            ) : null}
          </View>
        ))}
      </View>
      <View style={{ position: 'absolute', top: 20, left: 14, right: 14, flexDirection: 'row', justifyContent: 'space-between' }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 7 }}>
          <LiveDot color={s.accent} />
          <Text style={{ ...T.label, color: s.fg }}>{short.toUpperCase()}</Text>
        </View>
        <Text style={{ ...T.label, color: s.fg, opacity: 0.8 }}>{dayName(new Date()).slice(0, 3).toUpperCase()} {shortDate(dayKey()).toUpperCase()}</Text>
      </View>

      {/* tap zones: back, open, next */}
      <View style={{ position: 'absolute', inset: 0, flexDirection: 'row' }}>
        <Pressable accessibilityLabel="Previous" style={{ width: '28%' }} onPress={() => setAt((x) => (x - 1 + n) % n)} />
        <Pressable accessibilityRole="button" accessibilityLabel="Open" style={{ flex: 1 }} onPress={() => router.push(s.go as never)} />
        <Pressable accessibilityLabel="Next" style={{ width: '28%' }} onPress={() => setAt((x) => (x + 1) % n)} />
      </View>
    </View>
  );
}

const Bottom = ({ children }: { children: React.ReactNode }) => <View style={{ position: 'absolute', left: 20, right: 20, bottom: 20, gap: 6 }}>{children}</View>;
const Big = ({ children }: { children: React.ReactNode }) => (
  <Text style={{ position: 'absolute', right: 12, top: 36, fontFamily: F.black, fontSize: 120, lineHeight: 130, color: 'rgba(22,20,29,0.16)' }}>{children}</Text>
);
const flag = (cc: string) => cc && cc.length === 2 ? String.fromCodePoint(...[...cc.toUpperCase()].map((c) => 0x1f1e6 + c.charCodeAt(0) - 65)) : '⇄';

// Your own photo as the picture behind a slide. Nobody else's photos ever show here.
function Photo({ uri, dim, light }: { uri: string; dim: number; light?: boolean }) {
  return (
    <View style={{ position: 'absolute', inset: 0 }}>
      <Image source={{ uri }} style={{ width: '100%', height: '100%' }} resizeMode="cover" />
      <View style={{ position: 'absolute', inset: 0, backgroundColor: light ? C.yellow : C.ink, opacity: dim }} />
      <View style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: '55%', backgroundColor: light ? C.yellow : C.ink, opacity: 0.55 }} />
    </View>
  );
}

// Soft shapes in the brand inks, drifting. The "picture" behind each slide.
function Blobs({ w, h, colors, seed }: { w: number; h: number; colors: string[]; seed: number }) {
  const shapes = Array.from({ length: 7 }, (_, i) => {
    const r = (k: number) => ((Math.sin((i + 1) * (k + seed) * 12.9898) * 43758.5453) % 1 + 1) % 1;
    const size = 50 + r(1) * 110;
    return { key: i, size, left: r(2) * (w - size), top: 30 + r(3) * (h - size - 40), color: colors[i % colors.length], tilt: r(4) * 40 - 20, round: r(5) > 0.45 };
  });
  return (
    <>
      {shapes.map((s) => (
        <Pop key={s.key} delay={s.key * 120} tilt={s.tilt} style={{ position: 'absolute', left: s.left, top: s.top }}>
          <View style={{ width: s.size, height: s.size, borderRadius: s.round ? s.size / 2 : 18, backgroundColor: s.color, opacity: 0.2 }} />
        </Pop>
      ))}
    </>
  );
}

function LiveDot({ color }: { color: string }) {
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const loop = Animated.loop(Animated.sequence([
      Animated.timing(v, { toValue: 1, duration: 900, easing: Easing.inOut(Easing.sin), useNativeDriver: native }),
      Animated.timing(v, { toValue: 0, duration: 900, easing: Easing.inOut(Easing.sin), useNativeDriver: native }),
    ]));
    loop.start();
    return () => loop.stop();
  }, []);
  return (
    <View style={{ width: 14, height: 14, alignItems: 'center', justifyContent: 'center' }}>
      <Animated.View style={{ position: 'absolute', width: 14, height: 14, borderRadius: 7, backgroundColor: color, opacity: v.interpolate({ inputRange: [0, 1], outputRange: [0.45, 0] }), transform: [{ scale: v.interpolate({ inputRange: [0, 1], outputRange: [0.6, 1.4] }) }] }} />
      <View style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: color }} />
    </View>
  );
}
