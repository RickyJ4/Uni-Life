import { Pressable, Text, View } from 'react-native';
import { Feather } from '@expo/vector-icons';

import { LINEUP, SHOW_LABEL, type LineupSlot, type ShowKind } from '@/lib/api';
import { courseColor, courseInk, daysUntil, showLine, whenShow } from '@/lib/course-color';
import { fromKey } from '@/lib/dates';
import { RIVAL, type Scene } from '@/lib/scenes';
import { C, F, T } from '@/lib/theme';
import { Avatar, Cap, Hand, Row } from '@/components/ui';
import { useFit } from '@/lib/fit';

// The five worlds a class can be. Same data everywhere: a code, the next show,
// who's in it, and six lineup spots. Only the look and the words change.

const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const up = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
const W = 'rgba(255,255,255,';

export interface PosterProps {
  sc: Scene;
  code: string;
  title?: string | null;
  next: { kind: ShowKind; day: string } | null;
  /** "you + Lee + 4 others" */
  crowd: string;
  friends?: { id: string; name: string }[];
  season: string;
  year: string;
}

export function ScenePoster(props: PosterProps) {
  switch (props.sc.id) {
    case 'soccer': return <Scoreboard {...props} />;
    case 'fashion': return <Runway {...props} />;
    case 'gaming': return <Arcade {...props} />;
    case 'film': return <Marquee {...props} />;
    default: return <Gig {...props} />;
  }
}

function Crowd({ sc, crowd, friends, ring }: { sc: Scene; crowd: string; friends?: { id: string; name: string }[]; ring: string }) {
  return (
    <Row gap={10} style={{ marginTop: 4 }}>
      {friends?.length ? (
        <Row gap={0}>
          {friends.slice(0, 4).map((f, i) => (
            <View key={f.id} style={{ marginLeft: i ? -8 : 0, borderRadius: 16, borderWidth: 2, borderColor: ring }}>
              <Avatar name={f.name} id={f.id} size={26} />
            </View>
          ))}
        </Row>
      ) : null}
      <Text style={{ fontFamily: F.bold, fontSize: 14, lineHeight: 18, color: sc.fg, flex: 1, opacity: 0.9 }} numberOfLines={2}>{sc.crowd}: {crowd}</Text>
    </Row>
  );
}

// ⚽ a scoreboard on a mown pitch
function Scoreboard({ sc, code, title, next, crowd, friends, season }: PosterProps) {
  return (
    <View style={{ backgroundColor: sc.bg, borderRadius: 24, padding: 20, gap: 14, overflow: 'hidden' }}>
      <View pointerEvents="none" style={{ position: 'absolute', top: 0, bottom: 0, left: 0, right: 0, flexDirection: 'row' }}>
        {Array.from({ length: 8 }, (_, i) => <View key={i} style={{ flex: 1, backgroundColor: i % 2 ? `${W}0.06)` : 'transparent' }} />)}
      </View>
      <View pointerEvents="none" style={{ position: 'absolute', top: 0, bottom: 0, left: '50%', width: 2, marginLeft: -1, backgroundColor: `${W}0.22)` }} />
      <View pointerEvents="none" style={{ position: 'absolute', top: '50%', left: '50%', width: 150, height: 150, marginLeft: -75, marginTop: -75, borderRadius: 75, borderWidth: 2, borderColor: `${W}0.22)` }} />
      <Cap color={sc.fg} style={{ opacity: 0.85 }}>{season} · match day</Cap>
      <View style={{ backgroundColor: C.ink, borderRadius: 18, paddingVertical: 14, paddingHorizontal: 12, flexDirection: 'row', alignItems: 'center' }}>
        <View style={{ flex: 1, alignItems: 'center', gap: 2 }}>
          <Text style={{ fontFamily: F.black, fontSize: 22, color: '#FFFFFF' }} numberOfLines={1} adjustsFontSizeToFit>{code}</Text>
          <Text style={[T.label, { fontSize: 10, color: `${W}0.55)` }]}>Home</Text>
        </View>
        <Text style={{ fontFamily: F.black, fontSize: 26, color: sc.accent, paddingHorizontal: 8 }}>{next ? 'vs' : '0–0'}</Text>
        <View style={{ flex: 1, alignItems: 'center', gap: 2 }}>
          <Text style={{ fontFamily: F.black, fontSize: 22, color: '#FFFFFF' }} numberOfLines={1} adjustsFontSizeToFit>{next ? SHOW_LABEL[next.kind].toUpperCase() : '???'}</Text>
          <Text style={[T.label, { fontSize: 10, color: `${W}0.55)` }]}>Away</Text>
        </View>
      </View>
      {title ? <Text style={[T.body, { color: sc.fg, opacity: 0.85, marginTop: -4 }]}>{title}</Text> : null}
      {next ? (
        <View>
          <Cap color={sc.accent}>{sc.next}</Cap>
          <Text style={{ fontFamily: F.black, fontSize: 40, lineHeight: 40, letterSpacing: -1.5, color: sc.fg }}>{up(whenShow(next.day))}</Text>
        </View>
      ) : (
        <Text style={{ fontFamily: F.black, fontSize: 30, lineHeight: 32, letterSpacing: -1, color: sc.fg }}>{sc.none}</Text>
      )}
      <Crowd sc={sc} crowd={crowd} friends={friends} ring={sc.bg} />
    </View>
  );
}

// 🎤 a gig poster under coloured light
function Gig({ sc, code, title, next, crowd, friends, season }: PosterProps) {
  const glow = courseColor(code);
  return (
    <View style={{ backgroundColor: sc.bg, borderRadius: 24, padding: 24, gap: 6, overflow: 'hidden' }}>
      <View pointerEvents="none" style={{ position: 'absolute', right: -70, top: -80, width: 240, height: 240, borderRadius: 120, backgroundColor: glow, opacity: 0.35 }} />
      <View pointerEvents="none" style={{ position: 'absolute', right: -20, top: -30, width: 120, height: 120, borderRadius: 60, backgroundColor: glow, opacity: 0.35 }} />
      <Cap color={sc.accent}>{season}</Cap>
      <Text style={{ fontFamily: F.black, fontSize: 64, lineHeight: 60, letterSpacing: -3, color: sc.fg }} numberOfLines={2} adjustsFontSizeToFit>{code}</Text>
      {title ? <Text style={[T.body, { color: sc.fg, opacity: 0.8 }]}>{title}</Text> : null}
      <View style={{ height: 12 }} />
      {next ? (
        <>
          <Cap color={sc.fg} style={{ opacity: 0.7 }}>{sc.next}</Cap>
          <Text style={{ fontFamily: F.black, fontSize: 36, lineHeight: 36, letterSpacing: -1.5, color: sc.fg }}>{showLine(next.kind, next.day)}</Text>
        </>
      ) : (
        <Text style={{ fontFamily: F.black, fontSize: 30, lineHeight: 32, letterSpacing: -1, color: sc.fg }}>{sc.none}</Text>
      )}
      <View style={{ height: 8 }} />
      <Crowd sc={sc} crowd={crowd} friends={friends} ring={sc.bg} />
    </View>
  );
}

// 👗 a magazine cover: serif masthead, one rule, the show in pink italics
function Runway({ sc, code, title, next, crowd, friends, season }: PosterProps) {
  const no = code.replace(/\D/g, '') || '01';
  return (
    <View style={{ backgroundColor: sc.bg, borderRadius: 24, padding: 22, gap: 8, overflow: 'hidden' }}>
      <Row style={{ justifyContent: 'space-between' }}>
        <Cap color={sc.fg}>{season}</Cap>
        <Cap color={sc.fg}>The classes issue</Cap>
      </Row>
      <Text style={{ fontFamily: F.serif, fontSize: 62, lineHeight: 70, letterSpacing: -2, color: sc.fg }} numberOfLines={1} adjustsFontSizeToFit>{code}</Text>
      <View style={{ height: 2, backgroundColor: sc.fg }} />
      {title ? <Text style={{ fontFamily: F.serifLight, fontSize: 20, lineHeight: 26, color: sc.fg }}>{title.toLowerCase()}</Text> : null}
      {next ? (
        <View style={{ marginTop: 6, paddingRight: 84 }}>
          <Text style={{ fontFamily: F.serifItalic, fontSize: 32, lineHeight: 38, color: sc.accent }}>The {SHOW_LABEL[next.kind].toLowerCase()} show</Text>
          <Text style={{ fontFamily: F.bold, fontSize: 13, letterSpacing: 1.6, color: sc.fg, textTransform: 'uppercase' }}>{sc.next} {whenShow(next.day)}</Text>
        </View>
      ) : (
        <Text style={{ fontFamily: F.serifItalic, fontSize: 28, lineHeight: 34, color: sc.fg, marginTop: 6, paddingRight: 84 }}>{sc.none}</Text>
      )}
      <Crowd sc={sc} crowd={crowd} friends={friends} ring={sc.bg} />
      <View style={{ position: 'absolute', right: 18, bottom: 58, width: 72, height: 72, borderRadius: 36, backgroundColor: sc.accent, alignItems: 'center', justifyContent: 'center', transform: [{ rotate: '12deg' }] }}>
        <Text style={{ fontFamily: F.bold, fontSize: 9, letterSpacing: 1.2, color: C.ink }}>N°</Text>
        <Text style={{ fontFamily: F.serif, fontSize: 22, lineHeight: 26, color: C.ink }}>{no}</Text>
      </View>
    </View>
  );
}

// 🎮 a boss screen in the arcade font, health in blocks
const px = (size: number, color: string) => ({ fontFamily: F.pixel, fontSize: size, lineHeight: size * 1.6, color });
function Arcade({ sc, code, title, next, crowd, friends, season }: PosterProps) {
  const n = next ? daysUntil(next.day) : 0;
  return (
    <View style={{ backgroundColor: sc.bg, borderRadius: 24, padding: 20, gap: 10, overflow: 'hidden' }}>
      {[[8, 12], [82, 8], [64, 30], [92, 52], [14, 70], [40, 88], [74, 80]].map(([x, y], i) => (
        <View key={i} pointerEvents="none" style={{ position: 'absolute', left: `${x}%`, top: `${y}%`, width: 3, height: 3, backgroundColor: i % 3 ? '#FFFFFF' : sc.accent, opacity: 0.5 }} />
      ))}
      <Row style={{ justifyContent: 'space-between' }}>
        <Text style={px(8, sc.accent)}>{season.toUpperCase()}</Text>
        <Text style={px(8, '#FFFFFF')}>1UP</Text>
      </Row>
      <Text style={px(26, '#FFFFFF')} numberOfLines={1} adjustsFontSizeToFit>{code}</Text>
      {title ? <Text style={px(8, 'rgba(255,255,255,0.7)')}>{title.toUpperCase()}</Text> : null}
      {next ? (
        <View style={{ gap: 8, marginTop: 4 }}>
          <Row style={{ justifyContent: 'space-between' }}>
            <Text style={px(8, C.pink)}>{sc.next.toUpperCase()}</Text>
            <Text style={px(8, sc.accent)}>{n > 0 ? `${n} ${n === 1 ? 'DAY' : 'DAYS'}` : 'TODAY'}</Text>
          </Row>
          <Row gap={10}>
            <Text style={{ fontSize: 30 }}>🐉</Text>
            <Text style={[px(14, '#FFFFFF'), { flex: 1 }]} numberOfLines={1} adjustsFontSizeToFit>{SHOW_LABEL[next.kind].toUpperCase()}</Text>
          </Row>
          <Row gap={3}>{Array.from({ length: 12 }, (_, i) => <View key={i} style={{ flex: 1, height: 14, backgroundColor: C.pink }} />)}</Row>
          <Text style={px(7, 'rgba(255,255,255,0.65)')}>BOSS HP 100% · {n > 0 ? 'TRAIN UP' : 'FIGHT!'}</Text>
        </View>
      ) : (
        <View style={{ gap: 4, marginTop: 4 }}>
          <Text style={px(12, '#FFFFFF')}>NO BOSS YET</Text>
          <Text style={px(7, sc.accent)}>BOOK AN EXAM TO SPAWN IT</Text>
        </View>
      )}
      <Crowd sc={sc} crowd={crowd} friends={friends} ring={sc.bg} />
    </View>
  );
}

// 🎬 a cinema marquee, bulbs top and bottom
function Bulbs({ color }: { color: string }) {
  return (
    <Row style={{ justifyContent: 'space-between' }} gap={0}>
      {Array.from({ length: 14 }, (_, i) => <View key={i} style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: color, opacity: i % 2 ? 0.45 : 1 }} />)}
    </Row>
  );
}
function Marquee({ sc, code, title, next, crowd, friends, season }: PosterProps) {
  const today = next ? daysUntil(next.day) <= 0 : false;
  return (
    <View style={{ backgroundColor: sc.bg, borderRadius: 24, padding: 20, gap: 10, overflow: 'hidden' }}>
      <Bulbs color={sc.accent} />
      <View style={{ alignItems: 'center', gap: 4, paddingVertical: 6 }}>
        <Cap color={sc.accent}>{today ? 'Now showing' : 'Coming soon'} · {season}</Cap>
        <Text style={{ fontFamily: F.black, fontSize: 56, lineHeight: 54, letterSpacing: -2, color: sc.fg, textAlign: 'center' }} numberOfLines={1} adjustsFontSizeToFit>{code}</Text>
        {title ? <Hand size={22} color={sc.fg} style={{ opacity: 0.8 }}>{title.toLowerCase()}</Hand> : null}
        {next ? (
          <>
            <Text style={{ fontFamily: F.black, fontSize: 26, lineHeight: 28, color: sc.fg, textAlign: 'center', marginTop: 6 }}>The {SHOW_LABEL[next.kind]}</Text>
            <Text style={{ fontFamily: F.bold, fontSize: 18, color: sc.accent }}>{sc.next} {whenShow(next.day)}</Text>
          </>
        ) : (
          <Text style={{ fontFamily: F.black, fontSize: 26, lineHeight: 28, color: sc.fg, textAlign: 'center', marginTop: 6 }}>{sc.none}</Text>
        )}
      </View>
      <Crowd sc={sc} crowd={crowd} friends={friends} ring={sc.bg} />
      <Bulbs color={sc.accent} />
    </View>
  );
}

// ── the lineup, drawn for each scene ─────────────────────────────────────────
export interface Spot { slot: LineupSlot; role: string; classRole: string; who: string | null }
interface LineupProps {
  sc: Scene; code: string; spots: Spot[]; open: LineupSlot | null; onPick: (slot: LineupSlot) => void;
  /** Soccer: this class's exams still to come line up as the opposition. */
  rivals?: { kind: ShowKind; day: string }[];
}

export function SceneLineup(props: LineupProps) {
  switch (props.sc.id) {
    case 'soccer': return <Pitch {...props} />;
    case 'fashion': return <Catwalk {...props} />;
    case 'gaming': return <Party {...props} />;
    case 'film': return <Credits {...props} />;
    default: return <Stage {...props} />;
  }
}

const at = (spots: Spot[], slot: LineupSlot) => spots.find((s) => s.slot === slot)!;
const label = (s: Spot) => `${s.role}, ${s.classRole}: ${s.who ?? 'open spot'}`;

// ⚽ your six in the bottom half attacking up; the opposition (this class's
// exams) in the top half. No exams booked: three question marks.
const PITCH: Record<LineupSlot, [number, number]> = {
  front_row: [50, 56], question: [18, 64], captain: [82, 64], snacks: [32, 77], late: [68, 77], notes: [50, 90],
};
const AWAY_AT: [number, number][][] = [[], [[50, 24]], [[30, 24], [70, 24]], [[22, 28], [50, 17], [78, 28]], [[16, 30], [38, 18], [62, 18], [84, 30]]];
const RED = '#E5484D';
function Pitch({ sc, code, spots, open, onPick, rivals = [] }: LineupProps) {
  const fit = useFit();
  const kit = courseColor(code);
  const kitInk = courseInk(code);
  const line = `${W}0.5)`;
  const away = rivals.slice(0, 4);
  const short = (day: string) => { const d = fromKey(day); return `${d.getDate()} ${MONTHS[d.getMonth()]}`; };
  return (
    <View style={{ height: fit.tall(0.7, 380, 560), borderRadius: 24, backgroundColor: sc.bg, overflow: 'hidden' }}>
      <View pointerEvents="none" style={{ position: 'absolute', top: 0, bottom: 0, left: 0, right: 0 }}>
        {Array.from({ length: 12 }, (_, i) => <View key={i} style={{ flex: 1, backgroundColor: i % 2 ? `${W}0.06)` : 'transparent' }} />)}
      </View>
      <View pointerEvents="none" style={{ position: 'absolute', top: 12, bottom: 12, left: 12, right: 12, borderWidth: 2, borderColor: line, borderRadius: 6 }} />
      <View pointerEvents="none" style={{ position: 'absolute', top: '50%', left: 12, right: 12, height: 2, backgroundColor: line }} />
      <View pointerEvents="none" style={{ position: 'absolute', top: '50%', left: '50%', width: 90, height: 90, marginLeft: -45, marginTop: -45, borderRadius: 45, borderWidth: 2, borderColor: line }} />
      <View pointerEvents="none" style={{ position: 'absolute', top: 12, left: '27%', right: '27%', height: 56, borderWidth: 2, borderTopWidth: 0, borderColor: line }} />
      <View pointerEvents="none" style={{ position: 'absolute', bottom: 12, left: '27%', right: '27%', height: 56, borderWidth: 2, borderBottomWidth: 0, borderColor: line }} />
      <Text style={[T.label, { position: 'absolute', top: '45.5%', left: 0, right: 0, textAlign: 'center', fontSize: 10, color: '#FFFFFF', opacity: 0.85 }]}>
        {code} vs {away[0] ? RIVAL[away[0].kind] : 'the opposition'}
      </Text>

      {away.length ? AWAY_AT[away.length].map(([x, y], i) => (
        <View key={`a-${i}`} style={{ position: 'absolute', left: `${x}%`, top: `${y}%`, width: 104, marginLeft: -52, marginTop: -22, alignItems: 'center', gap: 2 }}>
          <View style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: RED, borderWidth: 2, borderColor: '#FFFFFF', alignItems: 'center', justifyContent: 'center' }}>
            <Text style={{ fontFamily: F.black, fontSize: 15, color: '#FFFFFF' }}>{i + 1}</Text>
          </View>
          <Text style={[T.label, { fontSize: 10, lineHeight: 12, color: '#FFFFFF' }]} numberOfLines={1}>{SHOW_LABEL[away[i].kind]}</Text>
          <Text style={{ fontFamily: F.bold, fontSize: 10, color: sc.accent }}>{short(away[i].day)}</Text>
        </View>
      )) : (
        <>
          {AWAY_AT[3].map(([x, y], i) => (
            <View key={`g-${i}`} style={{ position: 'absolute', left: `${x}%`, top: `${y}%`, width: 60, marginLeft: -30, marginTop: -22, alignItems: 'center' }}>
              <View style={{ width: 40, height: 40, borderRadius: 20, backgroundColor: `${W}0.16)`, alignItems: 'center', justifyContent: 'center' }}>
                <Text style={{ fontFamily: F.black, fontSize: 16, color: '#FFFFFF' }}>?</Text>
              </View>
            </View>
          ))}
          <Hand size={18} color="#FFFFFF" style={{ position: 'absolute', top: '34%', left: 0, right: 0, textAlign: 'center', opacity: 0.9 }}>book a fixture to name the opposition</Hand>
        </>
      )}

      {LINEUP.map((l, i) => {
        const s = at(spots, l.slot);
        const [x, y] = PITCH[l.slot];
        const on = open === l.slot;
        return (
          <Pressable key={l.slot} accessibilityRole="button" accessibilityLabel={label(s)} onPress={() => onPick(l.slot)}
            style={({ pressed }) => ({ position: 'absolute', left: `${x}%`, top: `${y}%`, width: 104, marginLeft: -52, marginTop: -24, alignItems: 'center', gap: 2, opacity: pressed ? 0.8 : 1 })}>
            <View style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: s.who ? kit : `${W}0.16)`, borderWidth: on ? 3 : 2, borderColor: on ? sc.accent : '#FFFFFF', alignItems: 'center', justifyContent: 'center' }}>
              {s.who ? <Text style={{ fontFamily: F.black, fontSize: 16, color: kitInk }}>{i + 1}</Text> : <Feather name="plus" size={18} color="#FFFFFF" />}
              {l.slot === 'captain' && s.who ? (
                <View style={{ position: 'absolute', right: -6, top: -4, width: 18, height: 18, borderRadius: 9, backgroundColor: sc.accent, alignItems: 'center', justifyContent: 'center' }}>
                  <Text style={{ fontFamily: F.black, fontSize: 10, color: C.ink }}>C</Text>
                </View>
              ) : null}
            </View>
            <Hand size={18} color="#FFFFFF" style={{ textAlign: 'center' }}>{s.who ?? 'open'}</Hand>
            <Text style={[T.label, { fontSize: 9, lineHeight: 11, letterSpacing: 0.8, color: '#FFFFFF', opacity: 0.85, textAlign: 'center' }]} numberOfLines={2}>{s.role}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

// 🎤 the band on a stage, lead vocals front and centre
const STAGE: Record<LineupSlot, [number, number]> = {
  notes: [18, 26], captain: [50, 20], snacks: [82, 26], question: [20, 72], front_row: [50, 78], late: [80, 72],
};
const STAGE_ICON: Record<LineupSlot, keyof typeof Feather.glyphMap> = {
  front_row: 'mic', question: 'repeat', notes: 'list', late: 'clock', snacks: 'coffee', captain: 'headphones',
};
function Stage({ sc, code, spots, open, onPick }: LineupProps) {
  const fit = useFit();
  const light = courseColor(code);
  return (
    <View style={{ height: fit.tall(0.48, 280, 380), borderRadius: 24, backgroundColor: sc.bg, overflow: 'hidden' }}>
      {[14, 44, 74].map((x, i) => (
        <View key={x} pointerEvents="none" style={{ position: 'absolute', top: -40, left: `${x}%`, width: 70, height: 300, backgroundColor: light, opacity: 0.13, transform: [{ rotate: `${(i - 1) * -12}deg` }] }} />
      ))}
      <View pointerEvents="none" style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: 160, backgroundColor: '#24212D' }}>
        <View style={{ height: 3, backgroundColor: sc.accent }} />
      </View>
      {LINEUP.map((l) => {
        const s = at(spots, l.slot);
        const [x, y] = STAGE[l.slot];
        const on = open === l.slot;
        return (
          <Pressable key={l.slot} accessibilityRole="button" accessibilityLabel={label(s)} onPress={() => onPick(l.slot)}
            style={({ pressed }) => ({ position: 'absolute', left: `${x}%`, top: `${y}%`, width: 116, marginLeft: -58, marginTop: -26, alignItems: 'center', gap: 2, opacity: pressed ? 0.8 : 1 })}>
            <View style={{ position: 'absolute', top: 40, width: 88, height: 12, borderRadius: 44, backgroundColor: light, opacity: s.who ? 0.55 : 0.25 }} />
            <View style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: s.who ? sc.accent : `${W}0.14)`, borderWidth: on ? 3 : 0, borderColor: C.paper, alignItems: 'center', justifyContent: 'center' }}>
              <Feather name={s.who ? STAGE_ICON[l.slot] : 'plus'} size={19} color={s.who ? C.ink : C.paper} />
            </View>
            <Hand size={19} color={C.paper} style={{ textAlign: 'center', marginTop: 10 }}>{s.who ?? 'open'}</Hand>
            <Text style={[T.label, { fontSize: 9, lineHeight: 11, letterSpacing: 0.8, color: C.paper, opacity: 0.75, textAlign: 'center' }]} numberOfLines={2}>{s.role}</Text>
          </Pressable>
        );
      })}
    </View>
  );
}

// 👗 six looks down a catwalk, left, right, left, in magazine italics
function Catwalk({ sc, spots, open, onPick }: LineupProps) {
  return (
    <View style={{ borderRadius: 24, backgroundColor: sc.bg, padding: 16, gap: 10, overflow: 'hidden' }}>
      <View pointerEvents="none" style={{ position: 'absolute', top: 16, bottom: 16, left: '50%', width: 52, marginLeft: -26, borderRadius: 26, backgroundColor: '#FFFFFF' }}>
        {Array.from({ length: 12 }, (_, i) => <View key={i} style={{ flex: 1, alignItems: 'center', justifyContent: 'center' }}><View style={{ width: 4, height: 4, borderRadius: 2, backgroundColor: sc.accent, opacity: 0.6 }} /></View>)}
      </View>
      {LINEUP.map((l, i) => {
        const s = at(spots, l.slot);
        const on = open === l.slot;
        return (
          <View key={l.slot} style={{ flexDirection: 'row', justifyContent: i % 2 ? 'flex-end' : 'flex-start' }}>
            <Pressable accessibilityRole="button" accessibilityLabel={label(s)} onPress={() => onPick(l.slot)}
              style={({ pressed }) => ({ width: '43%', backgroundColor: C.ink, borderRadius: 16, padding: 12, gap: 2, opacity: pressed ? 0.85 : 1, borderWidth: on ? 3 : 0, borderColor: sc.accent })}>
              <Text style={[T.label, { fontSize: 10, color: sc.accent }]}>Look {String(i + 1).padStart(2, '0')}</Text>
              <Text style={{ fontFamily: F.serifItalic, fontSize: 17, lineHeight: 22, color: C.paper }} numberOfLines={2}>{s.role}</Text>
              <Hand size={20} color={s.who ? C.paper : C.dim}>{s.who ?? 'open'}</Hand>
            </Pressable>
          </View>
        );
      })}
    </View>
  );
}

// 🎮 a character-select screen in the arcade font: badge, level, health in blocks
const HP: Record<LineupSlot, number> = { front_row: 10, question: 7, notes: 9, late: 1, snacks: 6, captain: 9 };
const LV: Record<LineupSlot, number> = { front_row: 12, question: 7, notes: 9, late: 1, snacks: 5, captain: 15 };
function Party({ sc, spots, open, onPick }: LineupProps) {
  return (
    <View style={{ borderRadius: 24, backgroundColor: sc.bg, padding: 12, gap: 10 }}>
      <Text style={[px(10, C.yellow), { textAlign: 'center', marginTop: 4 }]}>CHOOSE YOUR SQUAD</Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10 }}>
        {LINEUP.map((l, i) => {
          const s = at(spots, l.slot);
          const on = open === l.slot;
          const hp = s.who ? HP[l.slot] : 0;
          return (
            <Pressable key={l.slot} accessibilityRole="button" accessibilityLabel={label(s)} onPress={() => onPick(l.slot)}
              style={({ pressed }) => ({ width: '47%', flexGrow: 1, backgroundColor: '#271D47', padding: 10, gap: 6, borderWidth: 3, borderColor: on ? C.pink : s.who ? sc.accent : `${W}0.14)`, opacity: pressed ? 0.85 : 1 })}>
              <Row style={{ justifyContent: 'space-between' }}>
                <View style={{ backgroundColor: s.who ? sc.accent : `${W}0.18)`, paddingHorizontal: 5, paddingVertical: 2 }}>
                  <Text style={px(7, s.who ? C.ink : '#FFFFFF')}>P{i + 1}</Text>
                </View>
                <Text style={px(6.5, 'rgba(255,255,255,0.6)')}>{s.who ? `LV ${LV[l.slot]}` : 'EMPTY'}</Text>
              </Row>
              <Text style={px(9, s.who ? '#FFFFFF' : `${W}0.45)`)} numberOfLines={1}>{(s.who ?? 'press A').toUpperCase()}</Text>
              <Text style={px(6.5, sc.accent)} numberOfLines={1}>{s.role.toUpperCase()}</Text>
              <Row gap={2}>
                {Array.from({ length: 10 }, (_, k) => <View key={k} style={{ flex: 1, height: 7, backgroundColor: k < hp ? (hp <= 2 ? C.pink : sc.accent) : `${W}0.12)` }} />)}
              </Row>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

// 🎬 opening credits
function Credits({ sc, code, spots, open, onPick }: LineupProps) {
  return (
    <View style={{ borderRadius: 24, backgroundColor: sc.bg, paddingVertical: 24, paddingHorizontal: 20, alignItems: 'center', gap: 14 }}>
      <Cap color={sc.accent}>Starring</Cap>
      {LINEUP.map((l) => {
        const s = at(spots, l.slot);
        const on = open === l.slot;
        return (
          <Pressable key={l.slot} accessibilityRole="button" accessibilityLabel={label(s)} onPress={() => onPick(l.slot)}
            style={({ pressed }) => ({ alignItems: 'center', paddingVertical: 4, paddingHorizontal: 16, borderRadius: 12, backgroundColor: on ? `${W}0.08)` : 'transparent', opacity: pressed ? 0.7 : 1 })}>
            <Text style={{ fontFamily: F.black, fontSize: 22, lineHeight: 26, letterSpacing: 1, color: s.who ? sc.fg : C.muted, textTransform: 'uppercase' }}>{s.who ?? 'Casting…'}</Text>
            <Hand size={20} color={C.dim}>as {s.role.toLowerCase()}</Hand>
          </Pressable>
        );
      })}
      <Cap color={C.muted} style={{ marginTop: 4 }}>A {code} production</Cap>
    </View>
  );
}
