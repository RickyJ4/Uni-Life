import { useState } from 'react';
import { Text, View } from 'react-native';

import { useAcceptedFriends, useSharePage } from '@/lib/api';
import { haptic } from '@/lib/haptic';
import { C, T } from '@/lib/theme';
import { Btn, Cap, Chip, ErrorText, Row } from '@/components/ui';

export const andList = (n: string[]) => (n.length > 1 ? `${n.slice(0, -1).join(', ')} and ${n[n.length - 1]}` : n[0] ?? '');

// Pick who sees a page. The audience is named before anything is sent, and
// friends who can already see it are left out of the list.
export function ShowFriend({ pageId, already = [], onSent, color = C.ink }: { pageId: string; already?: string[]; onSent?: (names: string) => void; color?: string }) {
  const friends = useAcceptedFriends();
  const share = useSharePage();
  const [to, setTo] = useState<string[]>([]);
  const options = friends.data.filter((f) => !already.includes(f.other_id));
  const names = andList(to.map((x) => friends.data.find((f) => f.other_id === x)?.name).filter(Boolean) as string[]);
  if (!options.length) return <Text style={[T.secondary, { color }]}>Everyone you could show can already see it.</Text>;
  return (
    <View style={{ gap: 10 }}>
      <Cap color={color}>Show it to</Cap>
      <Row style={{ flexWrap: 'wrap' }} gap={8}>
        {options.map((f) => {
          const on = to.includes(f.other_id);
          return <Chip key={f.other_id} label={f.name} on={on} color={C.ink} onPress={() => setTo(on ? to.filter((x) => x !== f.other_id) : [...to, f.other_id])} />;
        })}
      </Row>
      <Text style={[T.secondary, { color }]}>{to.length ? `Only ${names} will see this page. They can leave you a note.` : 'Pick who sees it. Nobody else will.'}</Text>
      <ErrorText error={share.error} />
      {to.length ? (
        <Btn title={`Show ${names}`} feather="send" busy={share.isPending}
          onPress={() => share.mutate({ id: pageId, people: to }, { onSuccess: () => { void haptic('light'); onSent?.(names); setTo([]); } })} />
      ) : null}
    </View>
  );
}
