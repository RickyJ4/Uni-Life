import { useMemo, useRef, useState } from 'react';
import { Image, PanResponder, Platform, Pressable, Text, View } from 'react-native';
import { Feather } from '@expo/vector-icons';

import { useCampusCenter, useMargins, useReport, useSpotActions, useSpots, type Spot, type SpotKind } from '@/lib/api';
import { agoLabel } from '@/lib/dates';
import { C, F, T } from '@/lib/theme';
import { B, Btn, Cap, Card, Chip, Empty, ErrorText, Field, Hand, IconBtn, Link, Loading, P, Row, Screen, Title, TopBar, confirm, notify } from '@/components/ui';

// The campus map: hidden spots pinned by students on your campus, and the
// margins people leave on them. Map data © OpenStreetMap, tiles © MapTiler.

const SPOT_KINDS: { id: SpotKind; label: string; icon: keyof typeof Feather.glyphMap; color: string }[] = [
  { id: 'study', label: 'Study spot', icon: 'edit-3', color: C.blue },
  { id: 'eat', label: 'Cheap eat', icon: 'coffee', color: C.tangerine },
  { id: 'quiet', label: 'Quiet place', icon: 'moon', color: C.grape },
  { id: 'view', label: 'Good view', icon: 'sun', color: C.mint },
  { id: 'hidden', label: 'Hidden gem', icon: 'star', color: C.pink },
  { id: 'event', label: 'Where things happen', icon: 'music', color: C.yellow },
];
const kindOf = (k: string) => SPOT_KINDS.find((x) => x.id === k) ?? SPOT_KINDS[0];

const TILE = 256;
// Tiles. Free keyless servers refuse apps: OpenStreetMap answers phones with a
// 403 "Access blocked" picture and CARTO stamps "API key required" on every
// tile. So the app uses MapTiler with a free key (EXPO_PUBLIC_MAPTILER_KEY in
// .env.local; it is a public client key, like the Supabase publishable one).
// Without a key, the web build can still use OpenStreetMap (a browser sends
// the Referer it asks for); a phone shows a plain map ground and the pins.
const MAPTILER_KEY = process.env.EXPO_PUBLIC_MAPTILER_KEY ?? '';
const TILES_ON = !!MAPTILER_KEY || Platform.OS === 'web';
const TILE_CREDIT = MAPTILER_KEY ? '© MapTiler © OpenStreetMap contributors' : '© OpenStreetMap contributors';
const tileUrl = (z: number, x: number, y: number) =>
  MAPTILER_KEY
    ? `https://api.maptiler.com/maps/streets-v2/256/${z}/${x}/${y}@2x.png?key=${MAPTILER_KEY}`
    : `https://tile.openstreetmap.org/${z}/${x}/${y}.png`;

function Tile({ z, x, y, style }: { z: number; x: number; y: number; style: { left: number; top: number; width: number; height: number } }) {
  return <Image source={{ uri: tileUrl(z, x, y) }} style={[{ position: 'absolute' }, style]} />;
}
const toPx = (lat: number, lon: number, z: number) => {
  const n = TILE * 2 ** z;
  const s = Math.sin((lat * Math.PI) / 180);
  return { x: ((lon + 180) / 360) * n, y: (0.5 - Math.log((1 + s) / (1 - s)) / (4 * Math.PI)) * n };
};
const toLatLon = (x: number, y: number, z: number) => {
  const n = TILE * 2 ** z;
  const lon = (x / n) * 360 - 180;
  const lat = (Math.atan(Math.sinh(Math.PI * (1 - (2 * y) / n))) * 180) / Math.PI;
  return { lat, lon };
};

export default function CampusMap() {
  const center = useCampusCenter();
  const spots = useSpots();
  const act = useSpotActions();
  const [filter, setFilter] = useState<SpotKind | null>(null);
  const [selected, setSelected] = useState<Spot | null>(null);
  const [adding, setAdding] = useState(false);
  const [draft, setDraft] = useState<{ lat: number; lon: number } | null>(null);
  const [kind, setKind] = useState<SpotKind>('study');
  const [name, setName] = useState('');
  const [tip, setTip] = useState('');
  // While a finger is on the map, the page holds still so the drag moves the map.
  const [onMap, setOnMap] = useState(false);

  const list =(spots.data ?? []).filter((s) => !filter || s.kind === filter);
  const save = () =>
    draft && act.add.mutate({ kind, name: name.trim(), tip: tip.trim(), lat: draft.lat, lon: draft.lon }, {
      onSuccess: () => { setAdding(false); setDraft(null); setName(''); setTip(''); },
    });

  return (
    <Screen scrollEnabled={!onMap}>
      <TopBar title="Map" />
      <View>
        <Cap>Spots only students know</Cap>
        <Title>Hidden spots</Title>
      </View>

      {center.isLoading ? <Loading /> : !center.data ? <Empty title="Finish your book first" /> : (
        <MapView
          center={center.data}
          spots={list}
          draft={draft}
          selectedId={selected?.id ?? null}
          onTouch={setOnMap}
          onTap={(p) => { if (adding) setDraft(p); else setSelected(null); }}
          onPin={(s) => { setAdding(false); setDraft(null); setSelected(s); }}
        />
      )}

      <Row style={{ flexWrap: 'wrap' }} gap={6}>
        <Chip small label="All" on={!filter} onPress={() => setFilter(null)} />
        {SPOT_KINDS.map((k) => <Chip key={k.id} small label={k.label} on={filter === k.id} color={k.color} onPress={() => setFilter(filter === k.id ? null : k.id)} />)}
      </Row>

      {adding ? (
        <Card tint={C.mint} style={{ gap: 12 }}>
          <Text style={[T.section, { color: C.ink }]}>{draft ? 'Tell people about it' : 'Tap the map where it is'}</Text>
          {draft ? (
            <>
              <Row style={{ flexWrap: 'wrap' }} gap={6}>
                {SPOT_KINDS.map((k) => <Chip key={k.id} small label={k.label} on={kind === k.id} onPress={() => setKind(k.id)} />)}
              </Row>
              <Field label="What is it" value={name} onChangeText={setName} placeholder="Library 4th floor, window side" maxLength={60} />
              <Field label="A tip (optional)" value={tip} onChangeText={setTip} placeholder="Plugs under every desk. Silent after 6." maxLength={200} />
              <ErrorText error={act.add.error} />
              <Btn title="Pin it" feather="map-pin" busy={act.add.isPending} disabled={!name.trim()} onPress={save} />
            </>
          ) : null}
          <Link title="Cancel" color={C.ink} style={{ alignSelf: 'center' }} onPress={() => { setAdding(false); setDraft(null); }} />
        </Card>
      ) : selected ? (
        <SpotCard spot={selected} onClose={() => setSelected(null)} />
      ) : (
        <Btn title="Pin a spot" feather="plus" onPress={() => { setSelected(null); setAdding(true); }} />
      )}

      {spots.isLoading ? <Loading /> : null}
      {!spots.isLoading && list.length === 0 ? <Empty title="No pins yet" sub="Pin the first one." /> : null}
      {list.map((s) => {
        const k = kindOf(s.kind);
        return (
          <Card key={s.id} onPress={() => { setAdding(false); setSelected(s); }} style={{ flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 14 }}>
            <View style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: k.color, alignItems: 'center', justifyContent: 'center' }}>
              <Feather name={k.icon} size={18} color={k.id === 'study' ? '#FFFFFF' : C.ink} />
            </View>
            <View style={{ flex: 1 }}>
              <B>{s.name}</B>
              <P muted style={T.secondary}>{k.label} · {s.mine ? 'you' : s.by_name}{s.margins ? ` · ${s.margins} in the margin` : ''}</P>
            </View>
          </Card>
        );
      })}
    </Screen>
  );
}

function MapView({ center, spots, draft, selectedId, onTap, onPin, onTouch }: {
  center: { lat: number; lon: number }; spots: Spot[]; draft: { lat: number; lon: number } | null; selectedId: string | null;
  onTap: (p: { lat: number; lon: number }) => void; onPin: (s: Spot) => void; onTouch: (on: boolean) => void;
}) {
  const [w, setW] = useState(0);
  const [z, setZ] = useState(16);
  const [focus, setFocus] = useState(center);
  const [drag, setDrag] = useState({ dx: 0, dy: 0 });
  const h = Math.round(w * 1.05);
  const T = w / 2.4; // shown tile size: about 2.4 tiles across

  const c = toPx(focus.lat, focus.lon, z);
  const k = T / TILE;
  const screen = (lat: number, lon: number) => {
    const p = toPx(lat, lon, z);
    return { x: (p.x - c.x) * k + w / 2 + drag.dx, y: (p.y - c.y) * k + h / 2 + drag.dy };
  };

  const tiles = useMemo(() => {
    if (!w) return [];
    const out: { key: string; x: number; y: number; left: number; top: number }[] = [];
    const half = { x: w / 2 / k, y: h / 2 / k };
    const max = 2 ** z;
    for (let tx = Math.floor((c.x - half.x) / TILE) - 1; tx <= Math.floor((c.x + half.x) / TILE) + 1; tx++) {
      for (let ty = Math.floor((c.y - half.y) / TILE) - 1; ty <= Math.floor((c.y + half.y) / TILE) + 1; ty++) {
        if (ty < 0 || ty >= max) continue;
        out.push({ key: `${z}/${tx}/${ty}`, x: ((tx % max) + max) % max, y: ty, left: (tx * TILE - c.x) * k + w / 2, top: (ty * TILE - c.y) * k + h / 2 });
      }
    }
    return out;
  }, [w, h, z, c.x, c.y, k]);

  // Drag to pan; a press that barely moves is a tap. The tiles ignore touches,
  // so locationX/Y are measured from the map's own corner on every platform.
  const start = useRef({ x: 0, y: 0 });
  const state = useRef({ c, k, w, h, z, drag });
  state.current = { c, k, w, h, z, drag };
  const pan = useMemo(() => PanResponder.create({
    onStartShouldSetPanResponder: () => true,
    onMoveShouldSetPanResponder: (_e, g) => Math.abs(g.dx) + Math.abs(g.dy) > 4,
    // Keep the gesture: without this the page's ScrollView takes it over on a phone.
    onPanResponderTerminationRequest: () => false,
    onShouldBlockNativeResponder: () => true,
    onPanResponderGrant: (e) => { onTouch(true); start.current = { x: e.nativeEvent.locationX, y: e.nativeEvent.locationY }; },
    onPanResponderMove: (_e, g) => setDrag({ dx: g.dx, dy: g.dy }),
    onPanResponderRelease: (_e, g) => {
      onTouch(false);
      const s = state.current;
      if (Math.abs(g.dx) + Math.abs(g.dy) < 6) {
        const px = s.c.x + (start.current.x - s.w / 2) / s.k;
        const py = s.c.y + (start.current.y - s.h / 2) / s.k;
        setDrag({ dx: 0, dy: 0 });
        onTap(toLatLon(px, py, s.z));
        return;
      }
      setFocus(toLatLon(s.c.x - g.dx / s.k, s.c.y - g.dy / s.k, s.z));
      setDrag({ dx: 0, dy: 0 });
    },
    onPanResponderTerminate: () => { onTouch(false); setDrag({ dx: 0, dy: 0 }); },
  }), [onTap, onTouch]);

  return (
    <View onLayout={(e) => setW(Math.round(e.nativeEvent.layout.width))} style={{ borderRadius: 24, overflow: 'hidden', backgroundColor: '#EDEAE0' }}>
      <View style={{ width: '100%', height: h || 320 }} {...pan.panHandlers}>
        <View pointerEvents="none" style={{ position: 'absolute', top: 0, right: 0, bottom: 0, left: 0 }}>
          {TILES_ON ? tiles.map((t) => (
            <Tile key={t.key} z={z} x={t.x} y={t.y} style={{ left: t.left + drag.dx, top: t.top + drag.dy, width: T + 0.5, height: T + 0.5 }} />
          )) : (
            <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: 32 }}>
              <Feather name="map" size={28} color={C.muted} />
              <Text style={{ fontFamily: F.bold, fontSize: 14, color: C.muted, textAlign: 'center', marginTop: 8 }}>The map needs its key. Pins still work.</Text>
            </View>
          )}
        </View>
        {spots.map((s) => {
          const p = screen(s.lat, s.lon);
          if (p.x < -20 || p.y < -20 || p.x > w + 20 || p.y > h + 20) return null;
          const kd = kindOf(s.kind);
          const on = s.id === selectedId;
          return (
            <Pressable key={s.id} accessibilityLabel={s.name} onPress={() => onPin(s)}
              style={{ position: 'absolute', left: p.x - (on ? 18 : 14), top: p.y - (on ? 36 : 28), alignItems: 'center' }}>
              <View style={{ width: on ? 36 : 28, height: on ? 36 : 28, borderRadius: 18, backgroundColor: kd.color, borderWidth: 2, borderColor: '#FFFFFF', alignItems: 'center', justifyContent: 'center' }}>
                <Feather name={kd.icon} size={on ? 16 : 12} color={kd.id === 'study' ? '#FFFFFF' : C.ink} />
              </View>
              <View style={{ width: 2, height: 8, backgroundColor: '#FFFFFF' }} />
            </Pressable>
          );
        })}
        {draft ? (() => {
          const p = screen(draft.lat, draft.lon);
          return (
            <View pointerEvents="none" style={{ position: 'absolute', left: p.x - 16, top: p.y - 40, alignItems: 'center' }}>
              <View style={{ width: 32, height: 32, borderRadius: 16, backgroundColor: C.ink, alignItems: 'center', justifyContent: 'center' }}>
                <Feather name="plus" size={18} color={C.paper} />
              </View>
              <View style={{ width: 2, height: 8, backgroundColor: C.ink }} />
            </View>
          );
        })() : null}
      </View>
      <View style={{ position: 'absolute', right: 10, top: 10, gap: 8 }}>
        <IconBtn label="Zoom in" icon="plus" onPress={() => setZ(Math.max(14, Math.min(18, z + 1)))} />
        <IconBtn label="Zoom out" icon="minus" onPress={() => setZ(Math.max(14, Math.min(18, z - 1)))} />
        <IconBtn label="Back to campus" icon="home" bg={C.ink} color={C.paper} onPress={() => { setFocus(center); setZ(16); }} />
      </View>
      <Text style={{ position: 'absolute', right: 8, bottom: 6, fontFamily: F.medium, fontSize: 10, color: C.muted, backgroundColor: 'rgba(255,255,255,0.8)', paddingHorizontal: 6, borderRadius: 6 }}>
        {TILE_CREDIT}
      </Text>
    </View>
  );
}

function SpotCard({ spot, onClose }: { spot: Spot; onClose: () => void }) {
  const margins = useMargins(spot.id);
  const act = useSpotActions();
  const report = useReport(['spots'], ['margins', spot.id]);
  const [text, setText] = useState('');
  const k = kindOf(spot.kind);

  return (
    <Card style={{ gap: 12 }}>
      <Row style={{ justifyContent: 'space-between' }}>
        <Row gap={8}>
          <Feather name={k.icon} size={14} color={k.color} />
          <Cap>{k.label}</Cap>
        </Row>
        <Pressable onPress={onClose} accessibilityLabel="Close" hitSlop={10}><Feather name="x" size={20} color={C.ink} /></Pressable>
      </Row>
      <Text style={[T.section, { color: C.ink, fontSize: 24, lineHeight: 26 }]}>{spot.name}</Text>
      {spot.tip ? <Hand size={24}>{spot.tip}</Hand> : null}
      <Cap>{spot.mine ? 'you' : spot.by_name} · {agoLabel(spot.created_at)}</Cap>

      <View style={{ backgroundColor: C.paper, borderRadius: 18, padding: 14, gap: 10 }}>
        <Cap>In the margin</Cap>
        {margins.isLoading ? <Loading /> : null}
        {(margins.data ?? []).length === 0 && !margins.isLoading ? <P muted style={T.secondary}>Nothing written here yet.</P> : null}
        {(margins.data ?? []).map((m) => (
          <Pressable key={m.id} onLongPress={async () => {
            if (m.mine) { if (await confirm('Rub this out?', m.body, 'Remove')) act.removeMargin.mutate({ id: m.id, spot: spot.id }); }
            else if (await confirm('Report this note?', 'It disappears for you and a reviewer takes a look.', 'Report')) report.mutate({ kind: 'margin', id: m.id });
          }}>
            <Hand size={21}>{m.body}</Hand>
            <Cap>{m.mine ? 'you' : m.by_name.toLowerCase()}</Cap>
          </Pressable>
        ))}
      </View>
      <Field value={text} onChangeText={setText} placeholder="Write in the margin" maxLength={200} />
      <ErrorText error={act.margin.error ?? report.error} />
      <Btn title="Add to the margin" disabled={!text.trim()} busy={act.margin.isPending}
        onPress={() => act.margin.mutate({ spot: spot.id, body: text.trim() }, { onSuccess: () => setText('') })} />
      <Row style={{ justifyContent: 'space-between' }}>
        {spot.mine ? (
          <Link title="Remove my pin" color={C.muted} onPress={async () => { if (await confirm('Remove this pin?', spot.name, 'Remove')) act.remove.mutate(spot.id, { onSuccess: onClose }); }} />
        ) : (
          <Link title="Report pin" color={C.muted} onPress={async () => {
            if (await confirm('Report this pin?', 'It disappears for you and a reviewer takes a look.', 'Report')) {
              report.mutate({ kind: 'spot', id: spot.id }, { onSuccess: () => { onClose(); notify('Thanks for telling us', 'A reviewer will take a look.'); } });
            }
          }} />
        )}
        <P muted style={T.secondary}>Hold a note to report or remove</P>
      </Row>
    </Card>
  );
}
