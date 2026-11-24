import { useEffect, useState } from 'react';
import { Platform, View } from 'react-native';
import { router } from 'expo-router';
import { Feather } from '@expo/vector-icons';

import { useInbox, useMarkRead } from '@/lib/api';
import { agoLabel } from '@/lib/dates';
import { pushBlocker, pushPermission, turnOnPush } from '@/lib/push';
import { C } from '@/lib/theme';
import { B, Btn, Cap, Card, Empty, ErrorText, Loading, P, Screen, Title, TopBar } from '@/components/ui';

const ICON: Record<string, keyof typeof Feather.glyphMap> = {
  friend_request: 'user-plus', friend_accepted: 'users', both_sides: 'book-open', both_open: 'book-open', us_request: 'heart', us_active: 'heart', letter: 'mail',
  pen_pal: 'send', notebook: 'send', page_removed: 'alert-circle', comeback: 'rotate-ccw', capsule: 'mail', drop: 'zap', table_seat: 'coffee', table_soon: 'coffee',
  table_cancelled: 'coffee', review: 'flag', page_note: 'edit-3', page_shown: 'book-open', signature: 'edit-3', postcard: 'mail', rtw_arrived: 'globe', rtw_home: 'globe', rtw_moved: 'globe', sign_ask: 'edit-3',
};

export default function Inbox() {
  const inbox = useInbox();
  const read = useMarkRead();
  const list = inbox.data ?? [];
  const unread = list.some((n) => !n.read_at);

  // Opening the inbox reads it.
  useEffect(() => {
    if (unread && !read.isPending) read.mutate();
  }, [unread]);

  return (
    <Screen>
      <TopBar title="Inbox" />
      <Title>What's new</Title>
      <PushCard />
      {inbox.isLoading ? <Loading /> : null}
      <ErrorText error={inbox.error} />
      {!inbox.isLoading && list.length === 0 ? <Empty title="Nothing new" sub="Requests, notebooks and the Drop land here." /> : null}
      {list.map((n) => (
        <Card key={n.id} onPress={n.link ? () => router.push(n.link as never) : undefined}
          tint={n.read_at ? C.sheet : C.yellow} style={{ flexDirection: 'row', gap: 12, alignItems: 'center', paddingVertical: 14 }}>
          <View style={{ width: 40, height: 40, borderRadius: 20, alignItems: 'center', justifyContent: 'center', backgroundColor: n.kind === 'page_removed' ? C.pink : n.read_at ? C.paper : 'rgba(255,255,255,0.6)' }}>
            <Feather name={ICON[n.kind] ?? 'bell'} size={18} color={C.ink} />
          </View>
          <View style={{ flex: 1, gap: 2 }}>
            <B>{n.title}</B>
            {n.body ? <P style={{ fontSize: 14, color: n.read_at ? C.muted : C.ink }}>{n.body}</P> : null}
          </View>
          <Cap>{agoLabel(n.created_at)}</Cap>
        </Card>
      ))}
    </Screen>
  );
}

function PushCard() {
  const [state, setState] = useState<'granted' | 'denied' | 'undetermined' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const blocked = pushBlocker();
  useEffect(() => { void pushPermission().then(setState); }, []);
  if (Platform.OS === 'web' || state === 'granted') return null;

  return (
    <Card tint={C.mint} style={{ gap: 10 }}>
      <B>Get a nudge</B>
      <P style={{ fontSize: 14 }}>Three a day max. Never at night.</P>
      {blocked ? <P style={{ fontSize: 14 }}>{blocked}</P> : (
        <Btn title="Turn on notifications" feather="bell" busy={busy}
          onPress={async () => {
            setBusy(true); setError(null);
            try { await turnOnPush(true); setState('granted'); } catch (e) { setError(e instanceof Error ? e.message : String(e)); } finally { setBusy(false); }
          }} />
      )}
      <ErrorText error={error} />
    </Card>
  );
}
