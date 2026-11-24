import { useMemo } from 'react';
import { Image, Pressable, Text, View } from 'react-native';
import { router } from 'expo-router';
import { Feather } from '@expo/vector-icons';

import { usePages, useSharedWithMe, type JournalPage } from '@/lib/api';
import { usePhotoUrl } from '@/lib/photos';
import { addDays, dayKey, fromKey, monthLabel, shortDate } from '@/lib/dates';
import { moodEmoji } from '@/lib/content';
import { C, F, T } from '@/lib/theme';
import { coverUrl } from '@/lib/covers';
import { B, Btn, Cap, Card, Hand, Loading, P, PhotoCard, Row, Screen, Title, TopBar } from '@/components/ui';

// Your book, month by month, plus pages friends shared with you.
export default function Pages() {
  const pages = usePages();
  const shared = useSharedWithMe();
  const byDay = useMemo(() => new Map((pages.data ?? []).map((p) => [p.day, p])), [pages.data]);
  const list = pages.data ?? [];

  const memory = useMemo(() => {
    for (const [n, label] of [[365, 'a year ago today'], [30, 'a month ago'], [7, 'a week ago']] as const) {
      const p = byDay.get(dayKey(addDays(new Date(), -n)));
      if (p && (p.body || p.photo_path)) return { p, label };
    }
    return null;
  }, [byDay]);

  const months = useMemo(() => {
    const m = new Map<string, JournalPage[]>();
    for (const p of list) {
      const k = monthLabel(fromKey(p.day));
      m.set(k, [...(m.get(k) ?? []), p]);
    }
    return [...m.entries()];
  }, [list]);

  const open = (p: JournalPage) => router.push({ pathname: '/page/[id]', params: { id: p.id } });
  const moments = list.filter((p) => p.photo_path);

  return (
    <Screen>
      <TopBar title="Your book" />
      <Title>Pages</Title>

      {/* 1. hero: a memory, or what a week looks like */}
      {memory ? (
        <PhotoCard path={memory.p.photo_path} height={360} onPress={() => open(memory.p)} tint={C.grape}>
          <Text style={[T.label, { color: C.sheet, opacity: 0.85 }]}>{memory.label}</Text>
          <Hand size={26} color={C.sheet}>{(memory.p.body || memory.p.prompt || 'a page').slice(0, 90)}</Hand>
        </PhotoCard>
      ) : !pages.isLoading && !list.length ? (
        <View style={{ gap: 14 }}>
          <Row gap={10}>
            {[[292, 'best thing i ate'], [513, 'who made me laugh'], [1047, 'the view right now']].map(([id, cap]) => (
              <View key={String(id)} style={{ flex: 1, gap: 6 }}>
                <Image source={{ uri: coverUrl(Number(id), 400, 400) }} style={{ width: '100%', aspectRatio: 1, borderRadius: 18, backgroundColor: C.grey }} />
                <Hand size={17} color={C.muted}>{String(cap)}</Hand>
              </View>
            ))}
          </Row>
          <P muted style={T.secondary}>Example pages. Yours replace them with the first one you keep.</P>
          <Btn title="Snap your first moment" feather="camera" kind="ink" onPress={() => router.push({ pathname: '/write', params: { shoot: '1' } })} />
        </View>
      ) : null}
      {pages.isLoading ? <Loading /> : null}

      {/* 2. the rest of the book */}
      <Card style={{ padding: 8, gap: 0 }}>
        {([['award', 'Firsts', '/firsts'], ['mail', 'Dear me', '/capsules'], ['sun', 'Break list', '/break-list'], ['calendar', 'This week', '/week']] as const).map(([icon, label, go]) => (
          <Pressable key={label} onPress={() => router.push(go as never)} accessibilityRole="button" accessibilityLabel={label}
            style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 12, paddingHorizontal: 12, borderRadius: 16, backgroundColor: pressed ? C.paper : 'transparent' })}>
            <View style={{ width: 36, height: 36, borderRadius: 18, backgroundColor: C.paper, alignItems: 'center', justifyContent: 'center' }}><Feather name={icon} size={17} color={C.ink} /></View>
            <Text style={{ fontFamily: F.bold, fontSize: 16, color: C.ink, flex: 1 }}>{label}</Text>
            <Feather name="chevron-right" size={18} color={C.muted} />
          </Pressable>
        ))}
      </Card>

      {moments.length ? (
        <View style={{ gap: 10 }}>
          <Row style={{ justifyContent: 'space-between' }}><B>Moments</B><Pressable accessibilityRole="link" onPress={() => router.push('/remix')}><Text style={{ fontFamily: F.bold, fontSize: 16, color: C.grape }}>Remix a photo</Text></Pressable></Row>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {moments.slice(0, 30).map((p) => <Tile key={p.id} page={p} onPress={() => open(p)} />)}
          </View>
        </View>
      ) : null}

      {(shared.data ?? []).length ? (
        <View style={{ gap: 10 }}>
          <B>Shared with you</B>
          {shared.data!.slice(0, 8).map((p) => (
            <Card key={p.id} onPress={() => open(p)} style={{ gap: 4 }}>
              <Cap>{shortDate(p.day)} · {p.prompt || 'Free page'}</Cap>
              <Hand size={21}>{p.body.slice(0, 80)}</Hand>
            </Card>
          ))}
        </View>
      ) : null}

      {months.map(([label, items]) => (
        <View key={label} style={{ gap: 4 }}>
          <B style={{ fontFamily: F.black, fontSize: 20, marginBottom: 6 }}>{label}</B>
          {items.map((p) => (
            <Pressable key={p.id} onPress={() => open(p)} style={({ pressed }) => ({ flexDirection: 'row', gap: 12, alignItems: 'center', paddingVertical: 10, paddingHorizontal: 12, borderRadius: 16, backgroundColor: pressed ? C.sheet : 'transparent' })}>
              <Text style={{ fontSize: 20, width: 28 }}>{moodEmoji(p.mood)}</Text>
              <Text style={[T.secondary, { color: C.muted, width: 56 }]}>{shortDate(p.day)}</Text>
              <Hand size={20} style={{ flex: 1 }}>{p.body ? p.body.slice(0, 60) : p.prompt ?? 'A page'}</Hand>
              {p.photo_path ? <Feather name="camera" size={16} color={C.muted} /> : null}
            </Pressable>
          ))}
        </View>
      ))}
    </Screen>
  );
}

// A plain rounded photo, a third of the row.
function Tile({ page, onPress }: { page: JournalPage; onPress: () => void }) {
  const src = usePhotoUrl(page.photo_path).data ?? null;
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={`${shortDate(page.day)} moment`} style={{ width: '31.5%', aspectRatio: 1, borderRadius: 18, overflow: 'hidden', backgroundColor: C.grey }}>
      {src ? <Image source={{ uri: src }} style={{ width: '100%', height: '100%' }} resizeMode="cover" /> : null}
      <View style={{ position: 'absolute', left: 8, bottom: 6 }}><Text style={{ fontFamily: F.bold, fontSize: 11, color: C.sheet }}>{shortDate(page.day)}</Text></View>
    </Pressable>
  );
}
