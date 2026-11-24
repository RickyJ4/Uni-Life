import { useState } from 'react';
import { Pressable, View } from 'react-native';
import { router } from 'expo-router';

import { useAcceptedFriends, useDeleteFirst, useFirsts, useSameBoat, useUpdateFirst, type First } from '@/lib/api';
import { CATEGORY_LABEL, type FirstCategory } from '@/lib/content';
import { shortDate } from '@/lib/dates';
import { C, INK, inkOfDay, type InkName } from '@/lib/theme';
import { B, Btn, Cap, Card, Chip, ErrorText, Field, Hand, Link, Loading, P, Row, Screen, Section, Title, TopBar, confirm } from '@/components/ui';
import { Wall } from '@/components/wall';

const FILTERS: (FirstCategory | 'all')[] = ['all', 'people', 'uni', 'brave', 'career', 'home', 'rough'];

// Your firsts: a grid of tiles in today's ink, the rest faded until they
// happen. No count, no leaderboard.
export default function Firsts() {
  const firsts = useFirsts();
  const friends = useAcceptedFriends();
  const [filter, setFilter] = useState<FirstCategory | 'all'>('all');
  const [showList, setShowList] = useState(false);
  const list = (firsts.data ?? []).filter((f) => filter === 'all' || f.category === filter);
  const nameOf = (id: string | null) => (id ? friends.data.find((f) => f.other_id === id)?.name : undefined);

  return (
    <Screen>
      <TopBar title="Firsts" />
      <Row style={{ justifyContent: 'space-between' }}>
        <Title>Your firsts</Title>
        <Link title="Add one" onPress={() => router.push('/first-new')} />
      </Row>

      <Row style={{ flexWrap: 'wrap' }} gap={6}>
        {FILTERS.map((f) => <Chip key={f} small label={f === 'all' ? 'All' : CATEGORY_LABEL[f]} on={filter === f} onPress={() => setFilter(f)} />)}
      </Row>

      <Wall firsts={filter === 'all' ? (firsts.data ?? []) : list} ink={inkOfDay()} />
      <P muted>No leaderboard. Just a fuller book.</P>

      {firsts.isLoading ? <Loading /> : null}
      <ErrorText error={firsts.error} />

      {list.length ? (
        <Row style={{ justifyContent: 'space-between' }}>
          <Section>The story behind each</Section>
          <Link title={showList ? 'Hide' : 'Show'} onPress={() => setShowList(!showList)} />
        </Row>
      ) : null}
      {showList ? <View style={{ gap: 12 }}>{list.map((f) => <FirstRow key={f.id} f={f} friendName={nameOf(f.friend_id)} />)}</View> : null}
    </Screen>
  );
}

function FirstRow({ f, friendName }: { f: First; friendName?: string }) {
  const [revealed, setRevealed] = useState(false);
  const update = useUpdateFirst();
  const del = useDeleteFirst();
  const [note, setNote] = useState('');
  const isGrey = f.ink === 'grey';
  const due = f.comeback_status === 'pending' && !!f.comeback_due && Date.parse(f.comeback_due) <= Date.now();
  const fresh = Date.now() - Date.parse(f.created_at) < 7 * 86_400_000;
  const boat = useSameBoat(isGrey && fresh && f.catalog_key ? f.catalog_key : null);
  const color = f.comeback_status === 'turned' ? INK.gold.bg : INK[(f.ink as InkName) ?? 'blue']?.bg ?? C.blue;
  const hidden = f.locked && !revealed;

  return (
    <Card style={{ gap: 8 }}>
      <Pressable onLongPress={async () => { if (await confirm('Remove this first?', f.title, 'Remove')) del.mutate(f.id); }}>
        <Row style={{ alignItems: 'flex-start' }} gap={12}>
          <View style={{ width: 12, height: 12, borderRadius: 6, backgroundColor: color, marginTop: 4 }} />
          <View style={{ flex: 1, gap: 2 }}>
            <Cap>{shortDate(f.happened_on)}{f.category === 'brave' ? ' · brave' : ''}{isGrey ? ' · grey ink' : ''}{f.comeback_status === 'turned' ? ' · comeback' : ''}</Cap>
            <B>{hidden ? 'A locked first' : f.title}</B>
            {hidden ? (
              <Link title="Only you can see this · show" color={C.muted} onPress={() => setRevealed(true)} />
            ) : (
              <>
                {friendName ? <Hand size={18} color={C.muted}>with {friendName.toLowerCase()}</Hand> : null}
                {f.note ? <Hand size={18} color={C.muted}>{f.note}</Hand> : null}
              </>
            )}
          </View>
        </Row>
      </Pressable>

      {isGrey && f.next_step && f.comeback_status === 'pending' && !due ? <Hand size={18} color={C.graphite}>next: {f.next_step}</Hand> : null}
      {boat.data ? <P muted style={{ fontSize: 14 }}>Same boat: {boat.data} students stamped this too, this week.</P> : null}

      {due ? (
        <View style={{ gap: 10, backgroundColor: C.paper, borderRadius: 18, padding: 14 }}>
          <Cap color={C.ink}>Two weeks on</Cap>
          <P>{f.next_step ? `You said you'd try: ${f.next_step}. How did it go?` : 'How are you doing with it now?'}</P>
          <Field hand value={note} onChangeText={setNote} placeholder="went twice. retake quiz: 78%" maxLength={280} />
          <Row gap={16}>
            <Btn title="I got through it" style={{ flex: 1 }} busy={update.isPending}
              onPress={() => update.mutate({ id: f.id, comeback_status: 'turned', comeback_note: note.trim() || null, comeback_at: new Date().toISOString() })} />
            <Link title="Still in it" color={C.ink}
              onPress={() => update.mutate({ id: f.id, comeback_status: 'still', comeback_note: note.trim() || null, comeback_at: new Date().toISOString() })} />
          </Row>
        </View>
      ) : null}
      {f.comeback_status === 'turned' && f.comeback_note ? <Hand size={18} color={C.gold}>{f.comeback_note}</Hand> : null}
      {f.comeback_status === 'still' ? <P style={{ color: C.graphite, fontSize: 14 }}>Still in it. That's allowed.</P> : null}
    </Card>
  );
}
