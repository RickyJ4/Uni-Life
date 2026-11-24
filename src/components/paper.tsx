import { useEffect, useRef, useState, type ReactNode } from 'react';
import { AccessibilityInfo, Animated, Easing, Image, Platform, StyleSheet, Text, View, type StyleProp, type ViewStyle } from 'react-native';
import Svg, { Circle, Path, Rect, Polygon } from 'react-native-svg';

import { haptic } from '@/lib/haptic';
import { usePhotoUrl } from '@/lib/photos';
import { C, F, SOFT, T } from '@/lib/theme';

// Paper things: the stamp, the ticket, the tape, the envelope, and the
// moments that make keeping something feel like keeping something.
const native = Platform.OS !== 'web';
const GRAIN = require('../../assets/tex/grain.png');

function useReduceMotion() {
  const [reduce, setReduce] = useState(false);
  useEffect(() => {
    void AccessibilityInfo.isReduceMotionEnabled().then(setReduce).catch(() => {});
  }, []);
  return reduce;
}

/** Film grain and a warm fade over a photo. */
export function PhotoGrain() {
  return (
    <>
      <View pointerEvents="none" style={[StyleSheet.absoluteFill, { backgroundColor: 'rgba(243,224,190,0.10)' }]} />
      <Image source={GRAIN} resizeMode="repeat" style={[StyleSheet.absoluteFill, { opacity: 0.35, width: '100%', height: '100%' }]} />
    </>
  );
}

/** The film date in the photo's corner, like an old point-and-shoot: '26 11 09. */
export const imprintDate = (d: Date = new Date()) => `'${String(d.getFullYear()).slice(2)} ${String(d.getMonth() + 1).padStart(2, '0')} ${String(d.getDate()).padStart(2, '0')}`;
export function Imprint({ date }: { date?: Date }) {
  return (
    <Text style={{ position: 'absolute', right: 8, bottom: 6, fontFamily: F.stamp, fontSize: 11, letterSpacing: 1, color: C.imprint, textShadowColor: 'rgba(242,134,46,0.6)', textShadowRadius: 3 }}>
      {imprintDate(date)}
    </Text>
  );
}

/** A strip of masking tape with torn ends. */
export function Tape({ width = 84, tilt = -4, style }: { width?: number; tilt?: number; style?: StyleProp<ViewStyle> }) {
  const h = 24;
  const zig = (x: number, dir: 1 | -1) => Array.from({ length: 6 }, (_, i) => `L${x + (i % 2 ? 3 * dir : 0)} ${(i + 1) * (h / 6)}`).join(' ');
  return (
    <View pointerEvents="none" style={[{ width, height: h, transform: [{ rotate: `${tilt}deg` }] }, style]}>
      <Svg width={width} height={h}>
        <Path d={`M0 0 L${width} 0 ${zig(width, -1)} L0 ${h} ${zig(0, 1).replace(/L0 /g, 'L0 ')} Z`} fill={C.tape} />
      </Svg>
    </View>
  );
}

/** A rubber stamp: Courier capitals in a double border, slightly crooked. Slams down when `slam`. */
export function RubberStamp({ text, sub, color = C.sepia, tilt = -6, round, slam, delay = 0 }: { text: string; sub?: string; color?: string; tilt?: number; round?: boolean; slam?: boolean; delay?: number }) {
  const reduce = useReduceMotion();
  const v = useRef(new Animated.Value(slam ? 0 : 1)).current;
  useEffect(() => {
    if (!slam) return;
    const t = setTimeout(() => {
      void haptic('stamp');
      if (reduce) Animated.timing(v, { toValue: 1, duration: 150, useNativeDriver: native }).start();
      else Animated.sequence([
        Animated.timing(v, { toValue: 1.08, duration: 140, easing: Easing.out(Easing.quad), useNativeDriver: native }),
        Animated.timing(v, { toValue: 1, duration: 80, useNativeDriver: native }),
      ]).start();
    }, delay);
    return () => clearTimeout(t);
  }, [slam]);
  const scale = v.interpolate({ inputRange: [0, 1, 1.08], outputRange: [1.6, 1, 0.92] });
  const opacity = v.interpolate({ inputRange: [0, 0.5, 1], outputRange: [0, 0.6, 0.88] });
  return (
    <Animated.View style={{ opacity, transform: [{ rotate: `${tilt}deg` }, { scale }], alignSelf: 'flex-start' }}>
      <View style={{ borderWidth: 2.5, borderColor: color, borderRadius: round ? 999 : 6, padding: 2 }}>
        <View style={{ borderWidth: 1, borderColor: color, borderRadius: round ? 999 : 4, paddingHorizontal: round ? 18 : 12, paddingVertical: round ? 14 : 6, alignItems: 'center' }}>
          <Text style={[T.stamp, { color, fontSize: 15 }]}>{text}</Text>
          {sub ? <Text style={[T.stamp, { color, fontSize: 10, marginTop: 2 }]}>{sub}</Text> : null}
        </View>
      </View>
    </Animated.View>
  );
}

/** A ticket: a stub, a perforated line, then the main part. */
export function Ticket({ color = C.sheet, stub, children, style }: { color?: string; stub?: ReactNode; children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const holes = Array.from({ length: 9 });
  return (
    <View style={[{ flexDirection: 'row', backgroundColor: color, borderRadius: 10, overflow: 'hidden' }, style]}>
      {stub ? (
        <>
          <View style={{ width: 76, alignItems: 'center', justifyContent: 'center', padding: 10 }}>{stub}</View>
          <View style={{ width: 10, alignItems: 'center', justifyContent: 'space-evenly' }}>
            {holes.map((_, i) => <View key={i} style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: C.paper }} />)}
          </View>
        </>
      ) : null}
      <View style={{ flex: 1, minWidth: 0, padding: 14 }}>{children}</View>
    </View>
  );
}

/** Airmail: red and blue stripes round the edge, a stamp in the corner. */
export function Envelope({ children, from, style }: { children?: ReactNode; from?: string; style?: StyleProp<ViewStyle> }) {
  const stripes = Array.from({ length: 70 });
  return (
    <View style={[{ backgroundColor: C.sheet, borderRadius: 6, padding: 7, ...SOFT }, style]}>
      <View style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, borderRadius: 6, overflow: 'hidden' }}>
        <View style={{ position: 'absolute', top: -600, left: -400, width: 1400, height: 1400, flexDirection: 'row', transform: [{ rotate: '45deg' }] }}>
          {stripes.map((_, i) => <View key={i} style={{ width: 20, height: '100%', backgroundColor: i % 2 ? C.airmail : C.blue, opacity: 0.9 }} />)}
        </View>
      </View>
      <View style={{ backgroundColor: C.sheet, borderRadius: 3, padding: 16, minHeight: 120 }}>
        <View style={{ position: 'absolute', top: 10, right: 10, width: 42, height: 50, borderWidth: 1.5, borderColor: C.sepia, borderStyle: 'dashed', alignItems: 'center', justifyContent: 'center' }}>
          <Svg width={30} height={36}><Rect x={0} y={0} width={30} height={36} fill={C.paper} /><Circle cx={21} cy={11} r={5} fill={C.yellow} /><Polygon points="0,36 0,24 9,15 17,25 22,20 30,28 30,36" fill={C.blue} opacity={0.85} /></Svg>
        </View>
        {from ? <Text style={[T.stamp, { color: C.sepia, fontSize: 11, marginBottom: 8 }]}>{from}</Text> : null}
        {children}
      </View>
    </View>
  );
}

/** It develops: a photo that starts dusky grey-green and warms into itself, the date last. */
export function Developing({ path, uri, width, caption, date, onDone }: { path?: string | null; uri?: string | null; width: number; caption?: string; date?: Date; onDone?: () => void }) {
  const reduce = useReduceMotion();
  const signed = usePhotoUrl(uri ? null : path ?? null);
  const src = uri ?? signed.data ?? null;
  const eject = useRef(new Animated.Value(0)).current;
  const dev = useRef(new Animated.Value(0)).current;
  const [imprint, setImprint] = useState(false);
  useEffect(() => {
    void haptic('shutter');
    Animated.spring(eject, { toValue: 1, friction: 8, tension: 60, useNativeDriver: native }).start();
    Animated.timing(dev, { toValue: 1, duration: reduce ? 300 : 3200, delay: reduce ? 0 : 400, easing: Easing.inOut(Easing.cubic), useNativeDriver: false }).start(({ finished }) => {
      if (!finished) return;
      setImprint(true);
      void haptic('develop');
      onDone?.();
    });
  }, []);
  const pad = Math.max(10, Math.round(width * 0.045));
  const inner = width - pad * 2;
  const veil = dev.interpolate({ inputRange: [0, 0.55, 1], outputRange: ['rgba(58,63,58,1)', 'rgba(233,217,184,0.55)', 'rgba(233,217,184,0)'] });
  return (
    <Animated.View style={{ width, backgroundColor: C.sheet, padding: pad, paddingBottom: caption ? pad : pad * 3.2, borderRadius: 3, ...SOFT,
      transform: [{ translateY: eject.interpolate({ inputRange: [0, 1], outputRange: [-160, 0] }) }, { rotate: '-2deg' }] }}>
      <View style={{ width: inner, height: inner, backgroundColor: '#3A3F3A', overflow: 'hidden' }}>
        {src ? <Image source={{ uri: src }} style={{ width: '100%', height: '100%' }} resizeMode="cover" /> : null}
        <PhotoGrain />
        <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: veil }]} />
        {imprint ? <Imprint date={date} /> : null}
      </View>
      {caption ? <Text style={{ fontFamily: F.hand, fontSize: Math.max(18, width * 0.09), lineHeight: Math.max(20, width * 0.1), color: C.ink, paddingTop: pad }} numberOfLines={2}>{caption}</Text> : null}
    </Animated.View>
  );
}

/** The page turns in from the right edge, like opening a book. */
export function PageTurn({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) {
  const reduce = useReduceMotion();
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    void haptic('turn');
    Animated.timing(v, { toValue: 1, duration: reduce ? 150 : 420, easing: Easing.inOut(Easing.cubic), useNativeDriver: native }).start();
  }, []);
  const rotateY = v.interpolate({ inputRange: [0, 1], outputRange: [reduce ? '0deg' : '-75deg', '0deg'] });
  return (
    <Animated.View style={[{ opacity: v.interpolate({ inputRange: [0, 0.3, 1], outputRange: [0, 1, 1] }), transformOrigin: 'left center', transform: [{ perspective: 1200 }, { rotateY }] }, style]}>
      {children}
    </Animated.View>
  );
}

/** Taped in: a scrap drops onto the page, then the tape lands across its corner. */
export function TapedIn({ children, fresh, tilt = -1.2, style }: { children: ReactNode; fresh?: boolean; tilt?: number; style?: StyleProp<ViewStyle> }) {
  const reduce = useReduceMotion();
  const drop = useRef(new Animated.Value(fresh ? 0 : 1)).current;
  const tape = useRef(new Animated.Value(fresh ? 0 : 1)).current;
  useEffect(() => {
    if (!fresh) return;
    Animated.sequence([
      Animated.timing(drop, { toValue: 1, duration: reduce ? 120 : 320, easing: Easing.out(Easing.back(1.4)), useNativeDriver: native }),
      Animated.timing(tape, { toValue: 1, duration: reduce ? 100 : 220, easing: Easing.out(Easing.quad), useNativeDriver: native }),
    ]).start(() => { void haptic('tape'); });
  }, [fresh]);
  return (
    <Animated.View style={[{ transform: [{ rotate: `${tilt}deg` }, { translateY: drop.interpolate({ inputRange: [0, 1], outputRange: [-40, 0] }) }], opacity: drop }, style]}>
      {children}
      <Animated.View style={{ position: 'absolute', top: -10, left: 18, transform: [{ scaleX: tape }] }}><Tape width={70} tilt={-8} /></Animated.View>
    </Animated.View>
  );
}

/** Sealed and sent: the letter folds into an airmail envelope, the postmark thunks, it slides away. */
export function SealAndSend({ from, line, onSent }: { from: string; line?: string; onSent?: () => void }) {
  const reduce = useReduceMotion();
  const fold = useRef(new Animated.Value(0)).current;
  const away = useRef(new Animated.Value(0)).current;
  const [mark, setMark] = useState(false);
  useEffect(() => {
    Animated.timing(fold, { toValue: 1, duration: reduce ? 150 : 420, easing: Easing.inOut(Easing.cubic), useNativeDriver: native }).start(() => {
      setMark(true);
      void haptic('seal');
      Animated.timing(away, { toValue: 1, delay: reduce ? 300 : 900, duration: reduce ? 150 : 480, easing: Easing.in(Easing.cubic), useNativeDriver: native }).start(() => onSent?.());
    });
  }, []);
  return (
    <Animated.View style={{ alignItems: 'center', transform: [{ translateX: away.interpolate({ inputRange: [0, 1], outputRange: [0, 600] }) }, { rotate: away.interpolate({ inputRange: [0, 1], outputRange: ['-3deg', '8deg'] }) }] }}>
      <Animated.View style={{ width: 300, transform: [{ scaleY: fold.interpolate({ inputRange: [0, 1], outputRange: [1.25, 1] }) }] }}>
        <Envelope from={from}>
          {line ? <Text style={{ fontFamily: F.hand, fontSize: 22, lineHeight: 24, color: C.ink, paddingRight: 48 }} numberOfLines={3}>{line}</Text> : null}
          {mark ? <View style={{ marginTop: 10 }}><RubberStamp text={from.split(',')[0].slice(0, 14)} sub={imprintDate()} round slam color={C.airmail} tilt={-12} /></View> : null}
        </Envelope>
      </Animated.View>
    </Animated.View>
  );
}
