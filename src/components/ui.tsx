import React, { forwardRef, type ReactNode } from 'react';
import {
  ActivityIndicator, Alert, Image, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View,
  type DimensionValue, type StyleProp, type TextInputProps, type TextStyle, type ViewStyle,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { router } from 'expo-router';
import { Feather } from '@expo/vector-icons';

import { C, F, INK, R, SOFT, T, avatarColor, type InkName } from '@/lib/theme';
import { usePhotoUrl } from '@/lib/photos';
import { Imprint, PhotoGrain, Tape } from '@/components/paper';

// ── layout ─────────────────────────────────────────────────────────────────
const PAPER_TEX = require('../../assets/tex/paper.png');
/** The paper itself: a faint fibre texture over every screen, so nothing looks printed on glass. */
export function Grain({ opacity = 1 }: { opacity?: number }) {
  return <Image source={PAPER_TEX} resizeMode="repeat" pointerEvents="none" style={[StyleSheet.absoluteFill, { width: '100%', height: '100%', opacity }]} />;
}
/** Keeps the field you're typing in above the keyboard. iOS: the scroll view
 * insets itself and scrolls to the field. Android (edge-to-edge, so the window
 * no longer resizes): the frame pads up by the keyboard's height. */
export function KeyboardFrame({ children }: { children: ReactNode }) {
  if (Platform.OS !== 'android') return <>{children}</>;
  return <KeyboardAvoidingView behavior="padding" style={{ flex: 1 }}>{children}</KeyboardAvoidingView>;
}
/** Props every scrolling screen gives its ScrollView, for the keyboard. */
export const KEYBOARD_SCROLL = {
  keyboardShouldPersistTaps: 'handled',
  keyboardDismissMode: Platform.OS === 'ios' ? 'interactive' : 'on-drag',
  ...(Platform.OS === 'ios' ? { automaticallyAdjustKeyboardInsets: true } : null),
} as const;

export function Screen({ children, scroll = true, pad = true, style, bg, scrollEnabled = true, wide = false }: { children: ReactNode; scroll?: boolean; pad?: boolean; style?: StyleProp<ViewStyle>; bg?: string; scrollEnabled?: boolean; wide?: boolean }) {
  const inner = <View style={[pad && s.pad, { gap: 20 }, style]}>{children}</View>;
  return (
    <SafeAreaView style={[s.screen, bg ? { backgroundColor: bg } : null]} edges={['top', 'left', 'right']}>
      <Grain />
      <KeyboardFrame>
        {scroll ? (
          <ScrollView contentContainerStyle={s.scroll} {...KEYBOARD_SCROLL} scrollEnabled={scrollEnabled}>
            <View style={[s.column, wide && { maxWidth: 1120 }]}>{inner}</View>
          </ScrollView>
        ) : (
          <View style={[s.column, wide && { maxWidth: 1120 }, { flex: 1 }]}>{inner}</View>
        )}
      </KeyboardFrame>
    </SafeAreaView>
  );
}

export const Row = ({ children, style, gap = 8 }: { children: ReactNode; style?: StyleProp<ViewStyle>; gap?: number }) => (
  <View style={[{ flexDirection: 'row', alignItems: 'center', gap }, style]}>{children}</View>
);

export function TopBar({ title, right, onBack }: { title?: string; right?: ReactNode; onBack?: () => void }) {
  return (
    <Row style={{ justifyContent: 'space-between', minHeight: 44 }}>
      <IconBtn label="Back" icon="chevron-left" onPress={onBack ?? (() => (router.canGoBack() ? router.back() : router.replace('/')))} />
      {title ? <B style={{ flex: 1, textAlign: 'center', fontSize: 16 }}>{title}</B> : <View style={{ flex: 1 }} />}
      <View style={{ minWidth: 44, alignItems: 'flex-end' }}>{right}</View>
    </Row>
  );
}

// ── type ───────────────────────────────────────────────────────────────────
/** Small uppercase label. */
export const Cap = ({ children, style, color }: { children: ReactNode; style?: StyleProp<TextStyle>; color?: string }) => (
  <Text style={[s.cap, color ? { color } : null, style]}>{children}</Text>
);
/** The student's own words. One line per screen. */
export const Hand = ({ children, style, size = 24, color }: { children: ReactNode; style?: StyleProp<TextStyle>; size?: number; color?: string }) => (
  <Text style={[{ fontFamily: F.hand, fontSize: size, lineHeight: size * 1.05, color: color ?? C.ink }, style]}>{children}</Text>
);
export const P = ({ children, style, muted, numberOfLines }: { children: ReactNode; style?: StyleProp<TextStyle>; muted?: boolean; numberOfLines?: number }) => (
  <Text style={[s.p, muted && { color: C.muted }, style]} numberOfLines={numberOfLines}>{children}</Text>
);
export const B = ({ children, style, numberOfLines }: { children: ReactNode; style?: StyleProp<TextStyle>; numberOfLines?: number }) => <Text style={[s.b, style]} numberOfLines={numberOfLines}>{children}</Text>;

/** Screen title. `size` 32 by default; 44–72 for a display statement. */
export function Title({ children, size = 32, color = C.ink, style }: { children: ReactNode; size?: number; color?: string; swoosh?: string | null; style?: StyleProp<TextStyle> }) {
  const big = size >= 44;
  return (
    <Text style={[{ fontFamily: F.book, fontSize: size, lineHeight: big ? size * 0.98 : size * 1.1, letterSpacing: big ? -1.5 : -0.6, color }, style]}>{children}</Text>
  );
}
export const Section = ({ children, style }: { children: ReactNode; style?: StyleProp<TextStyle> }) => <Text style={[T.section, { color: C.ink }, style]}>{children}</Text>;

// ── controls ───────────────────────────────────────────────────────────────
type BtnKind = 'ink' | 'yellow' | 'pink' | 'blue' | 'mint' | 'white' | 'ghost';
/** One per screen. `ghost` is a text link, not a button. */
export function Btn({ title, onPress, kind = 'ink', busy, disabled, icon, feather, style }: {
  title: string; onPress?: () => void; kind?: BtnKind; busy?: boolean; disabled?: boolean; icon?: string; feather?: keyof typeof Feather.glyphMap; style?: StyleProp<ViewStyle>;
}) {
  const bg = kind === 'ink' ? C.ink : kind === 'yellow' ? C.yellow : kind === 'pink' ? C.pink : kind === 'blue' ? C.blue : kind === 'mint' ? C.mint : kind === 'white' ? C.sheet : 'transparent';
  const fg = kind === 'ink' || kind === 'blue' ? C.paper : C.ink;
  const off = disabled || busy;
  if (kind === 'ghost') {
    return (
      <Pressable accessibilityRole="button" accessibilityLabel={title} disabled={off} onPress={onPress} style={({ pressed }) => [{ alignSelf: 'center', paddingVertical: 10, paddingHorizontal: 8, opacity: off ? 0.5 : pressed ? 0.6 : 1 }, style]}>
        <Text style={s.link}>{title}</Text>
      </Pressable>
    );
  }
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={title}
      disabled={off}
      onPress={onPress}
      style={({ pressed }) => [s.btn, { backgroundColor: bg, opacity: off ? 0.5 : 1 }, pressed && !off && { transform: [{ scale: 0.985 }] }, style]}
    >
      {busy ? <ActivityIndicator color={fg} /> : (
        <Row gap={10}>
          {feather ? <Feather name={feather} size={20} color={fg} /> : icon ? <Text style={[s.btnText, { color: fg }]}>{icon}</Text> : null}
          <Text style={[s.btnText, { color: fg }]}>{title}</Text>
        </Row>
      )}
    </Pressable>
  );
}

/** A text link in the screen's colour. The second action on any screen. */
export function Link({ title, onPress, color = C.blue, style }: { title: string; onPress?: () => void; color?: string; style?: StyleProp<TextStyle> }) {
  return (
    <Pressable accessibilityRole="link" accessibilityLabel={title} onPress={onPress} hitSlop={{ top: 12, bottom: 12, left: 8, right: 8 }} style={({ pressed }) => ({ opacity: pressed ? 0.6 : 1 })}>
      <Text style={[s.link, { color }, style]}>{title}</Text>
    </Pressable>
  );
}

export function IconBtn({ children, onPress, label, icon, bg = C.sheet, color = C.ink }: { children?: ReactNode; onPress?: () => void; label: string; icon?: keyof typeof Feather.glyphMap; bg?: string; color?: string }) {
  return (
    <Pressable accessibilityRole="button" accessibilityLabel={label} onPress={onPress} style={({ pressed }) => [s.iconBtn, { backgroundColor: bg }, pressed && { transform: [{ scale: 0.94 }] }]}>
      {icon ? <Feather name={icon} size={22} color={color} /> : <Text style={{ fontFamily: F.black, fontSize: 22, lineHeight: 24, color, marginTop: -2 }}>{children}</Text>}
    </Pressable>
  );
}

export function Chip({ label, on, onPress, color = C.ink, small }: { label: string; on?: boolean; onPress?: () => void; color?: string; small?: boolean }) {
  const dark = color === C.ink || color === C.blue;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ selected: !!on }}
      onPress={onPress}
      hitSlop={small ? 8 : 4}
      style={[s.chip, small && { height: 30, paddingHorizontal: 11 }, on && { backgroundColor: color }]}
    >
      <Text style={[s.chipText, small && { fontSize: 13 }, on && { color: dark ? '#FFFFFF' : C.ink }]}>{label}</Text>
    </Pressable>
  );
}

export const Field = forwardRef<React.ComponentRef<typeof TextInput>, TextInputProps & { label?: string; hand?: boolean }>(function Field({ label, hand, style, multiline, ...rest }, ref) {
  return (
    <View style={{ gap: 8 }}>
      {label ? <Cap>{label}</Cap> : null}
      <TextInput
        ref={ref}
        placeholderTextColor={C.dim}
        multiline={multiline}
        style={[s.field, hand && s.fieldHand, multiline && { minHeight: 120, paddingTop: 16, textAlignVertical: 'top' }, style]}
        {...rest}
      />
    </View>
  );
});

export function Toggle({ value, onChange, label, sub }: { value: boolean; onChange: (v: boolean) => void; label: string; sub?: string }) {
  return (
    <Pressable accessibilityRole="switch" accessibilityState={{ checked: value }} onPress={() => onChange(!value)} style={[s.card, { flexDirection: 'row', alignItems: 'center', gap: 12 }]}>
      <View style={{ flex: 1, gap: 2 }}>
        <B>{label}</B>
        {sub ? <P muted style={T.secondary}>{sub}</P> : null}
      </View>
      <View style={[s.toggle, { backgroundColor: value ? C.ink : C.grey }]}>
        <View style={[s.knob, value ? { right: 3 } : { left: 3 }]} />
      </View>
    </Pressable>
  );
}

// ── surfaces ───────────────────────────────────────────────────────────────
/** Flat card, radius 24, no border. `tint` fills it with a colour. */
export const Card = ({ children, style, onPress, tint }: { children: ReactNode; style?: StyleProp<ViewStyle>; onPress?: () => void; flat?: boolean; tint?: string }) =>
  onPress ? (
    <Pressable accessibilityRole="button" onPress={onPress} style={({ pressed }) => [s.card, tint ? { backgroundColor: tint } : null, pressed && { opacity: 0.85 }, style]}>
      {children}
    </Pressable>
  ) : (
    <View style={[s.card, tint ? { backgroundColor: tint } : null, style]}>{children}</View>
  );

/** A smooth fade to a colour at the foot of a photo, built from thin bands so no gradient library is needed. */
export function Fade({ color = C.ink, to = 0.78, height = '60%' }: { color?: string; to?: number; height?: DimensionValue }) {
  const m = /^#?([0-9a-f]{6})$/i.exec(color);
  const v = m ? parseInt(m[1], 16) : 0x16141d;
  const rgb = `${v >> 16},${(v >> 8) & 255},${v & 255}`;
  const N = 20;
  return (
    <View pointerEvents="none" style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height }}>
      {Array.from({ length: N }, (_, i) => {
        const t = (i + 1) / N;
        return <View key={i} style={{ flex: 1, backgroundColor: `rgba(${rgb},${(to * t * t).toFixed(3)})` }} />;
      })}
    </View>
  );
}

/** A photo filling a rounded card, text sitting on a gradient at the foot. */
export function PhotoCard({ uri, path, height = 400, children, onPress, style, tint = C.ink }: { uri?: string | null; path?: string | null; height?: number; children?: ReactNode; onPress?: () => void; style?: StyleProp<ViewStyle>; tint?: string }) {
  const signed = usePhotoUrl(uri ? null : path);
  const src = uri ?? signed.data ?? null;
  const body = (
    <View style={[s.photoCard, { height, backgroundColor: tint }, style]}>
      {src ? <Image source={{ uri: src }} style={StyleSheet.absoluteFill} resizeMode="cover" /> : null}
      <Fade />
      <View style={{ position: 'absolute', left: 20, right: 20, bottom: 20, gap: 6 }}>{children}</View>
    </View>
  );
  return onPress ? <Pressable accessibilityRole="button" onPress={onPress} style={({ pressed }) => ({ opacity: pressed ? 0.92 : 1 })}>{body}</Pressable> : body;
}

export function Avatar({ name, id, size = 32 }: { name: string; id: string; size?: number }) {
  return (
    <View style={[s.avatar, { width: size, height: size, borderRadius: size / 2, backgroundColor: avatarColor(id) }]}>
      <Text style={{ fontFamily: F.black, fontSize: size * 0.42, color: C.ink }}>{(name.trim()[0] ?? '?').toUpperCase()}</Text>
    </View>
  );
}

/** A first, as a flat colour tile. Undone tiles sit at 35%. */
export function Stamp({ title, cap, ink = 'blue', w = 120, h = 128, tilt = 0, foil, done = true, emoji }: { title: string; cap?: string; ink?: InkName; w?: number; h?: number; tilt?: number; foil?: boolean; done?: boolean; emoji?: string }) {
  const c = INK[ink];
  return (
    <View style={[s.tile, { width: w, height: h, backgroundColor: foil ? '#FFE9F4' : done ? c.bg : C.sheet, opacity: done ? 1 : 0.35, transform: tilt ? [{ rotate: `${tilt}deg` }] : undefined }]}>
      {emoji ? <Text style={{ fontSize: w < 100 ? 22 : 28 }}>{emoji}</Text> : cap ? <Text style={[s.cap, { color: c.fg }]} numberOfLines={1}>{cap}</Text> : <View />}
      <Text style={[s.tileTitle, { color: done ? c.fg : C.ink, fontSize: w < 100 ? 12 : 14 }]} numberOfLines={3}>{title}</Text>
    </View>
  );
}

/** The unit of a kept moment. One per screen, barely tilted. */
export function Polaroid({ path, uri, caption, width = 150, tilt = -2, tape, date }: { path?: string | null; uri?: string | null; caption?: string; width?: number; tilt?: number; tape?: boolean; date?: Date }) {
  const signed = usePhotoUrl(uri ? null : path);
  const src = uri ?? signed.data ?? null;
  const pad = Math.max(8, Math.round(width * 0.04));
  return (
    <View style={[s.polaroid, { width, padding: pad, paddingBottom: caption ? pad : pad * 3, transform: [{ rotate: `${Math.max(-2, Math.min(2, tilt))}deg` }] }]}>
      <View style={{ width: width - pad * 2, height: width - pad * 2, backgroundColor: C.grey, borderRadius: 4, overflow: 'hidden' }}>
        {src ? <Image source={{ uri: src }} style={{ width: '100%', height: '100%' }} resizeMode="cover" /> : signed.isLoading ? <ActivityIndicator style={{ marginTop: 40 }} color={C.muted} /> : null}
        {src ? <PhotoGrain /> : null}
        {src && date ? <Imprint date={date} /> : null}
      </View>
      {caption ? <Hand size={Math.max(16, width * 0.11)} style={{ paddingTop: pad, paddingBottom: pad }}>{caption}</Hand> : null}
      {tape ? <View style={{ position: 'absolute', top: -12, alignSelf: 'center' }}><Tape width={Math.round(width * 0.38)} tilt={-3} /></View> : null}
    </View>
  );
}

/** Empty states are previews: a white card that says what you'll get. */
export const Empty = ({ title, sub, children }: { title: string; sub?: string; children?: ReactNode }) => (
  <View style={[s.card, { gap: 8, alignItems: 'flex-start' }]}>
    <Section>{title}</Section>
    {sub ? <P muted>{sub}</P> : null}
    {children}
  </View>
);

export const ErrorText = ({ error }: { error: unknown }) =>
  error ? <Text style={s.error}>{error instanceof Error ? error.message : String(error)}</Text> : null;

export const Loading = () => <ActivityIndicator style={{ marginTop: 40 }} color={C.ink} />;

// ── dialogs that work on web too ───────────────────────────────────────────
export function confirm(title: string, message: string, ok = 'OK'): Promise<boolean> {
  if (Platform.OS === 'web') return Promise.resolve(window.confirm(`${title}\n\n${message}`));
  return new Promise((resolve) =>
    Alert.alert(title, message, [
      { text: 'Cancel', style: 'cancel', onPress: () => resolve(false) },
      { text: ok, style: 'destructive', onPress: () => resolve(true) },
    ]),
  );
}

export function notify(title: string, message?: string) {
  if (Platform.OS === 'web') window.alert(message ? `${title}\n\n${message}` : title);
  else Alert.alert(title, message);
}

// ── styles ─────────────────────────────────────────────────────────────────
export const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: C.paper },
  scroll: { paddingBottom: 120 },
  column: { width: '100%', maxWidth: 560, alignSelf: 'center' },
  pad: { paddingHorizontal: 20, paddingTop: 8 },
  cap: { ...T.label, color: C.muted },
  p: { ...T.body, color: C.ink },
  b: { fontFamily: F.bold, fontSize: 16, lineHeight: 20, color: C.ink },
  link: { fontFamily: F.bold, fontSize: 16, color: C.blue },
  // V1's offset shadow. Kept as a no-op so old call sites compile; V2 has no card shadows.
  shadow3: {},
  swoosh: { display: 'none' },
  btn: { height: 56, borderRadius: R.tile, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 20 },
  btnText: { fontFamily: F.black, fontSize: 17, textAlign: 'center' },
  iconBtn: { width: 44, height: 44, borderRadius: 22, alignItems: 'center', justifyContent: 'center' },
  chip: { height: 36, borderRadius: R.pill, paddingHorizontal: 14, backgroundColor: C.sheet, alignItems: 'center', justifyContent: 'center' },
  chipText: { fontFamily: F.semi, fontSize: 14, color: C.ink },
  field: { height: 56, borderRadius: R.tile, backgroundColor: C.sheet, paddingHorizontal: 16, fontFamily: F.medium, fontSize: 17, color: C.ink },
  fieldHand: { fontFamily: F.hand, fontSize: 22 },
  card: { backgroundColor: C.sheet, borderRadius: 14, padding: 20, gap: 8, borderWidth: 1, borderColor: C.line },
  photoCard: { borderRadius: R.card, overflow: 'hidden', width: '100%' },
  toggle: { width: 50, height: 30, borderRadius: 999 },
  knob: { position: 'absolute', top: 3, width: 24, height: 24, borderRadius: 12, backgroundColor: C.sheet },
  avatar: { alignItems: 'center', justifyContent: 'center' },
  tile: { borderRadius: 20, padding: 12, justifyContent: 'space-between' },
  tileTitle: { fontFamily: F.black, lineHeight: 16, letterSpacing: -0.2 },
  polaroid: { backgroundColor: C.sheet, borderRadius: 3, ...SOFT },
  error: { fontFamily: F.bold, fontSize: 14, color: '#C2185B' },
});
