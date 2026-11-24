import { useState } from 'react';
import { Text, View } from 'react-native';

import { useAddLore, useLore, useReport } from '@/lib/api';
import { useProfile } from '@/lib/auth';
import { C, F } from '@/lib/theme';
import { Btn, ErrorText, Field, Link, Loading, P, Row, Screen, Title, TopBar, confirm } from '@/components/ui';

// Campus lore: the words only your campus uses. One reaches everyone's Home each morning.
export default function Lore() {
  const lore = useLore();
  const add = useAddLore();
  const report = useReport(['lore']);
  const uni = useProfile().data?.universities?.short_name ?? 'Campus';
  const [term, setTerm] = useState('');
  const [meaning, setMeaning] = useState('');
  const list = lore.data ?? [];

  return (
    <Screen>
      <TopBar title="Lore" />
      <Title size={44}>{uni} lore</Title>
      <P muted>Words only your campus uses.</P>

      <View style={{ gap: 10 }}>
        <Field value={term} onChangeText={setTerm} placeholder="The word" maxLength={40} />
        <Field hand value={meaning} onChangeText={setMeaning} placeholder="what it means here" maxLength={160} />
        <ErrorText error={add.error} />
        <Btn title="Add to the lore" feather="plus" busy={add.isPending} disabled={!term.trim() || !meaning.trim()}
          onPress={() => add.mutate({ term: term.trim(), meaning: meaning.trim() }, { onSuccess: () => { setTerm(''); setMeaning(''); } })} />
      </View>

      {lore.isLoading ? <Loading /> : null}
      {!lore.isLoading && !list.length ? <P muted>No lore yet. Be the first.</P> : null}
      {list.map((l) => (
        <View key={l.id} style={{ gap: 2, paddingVertical: 10, borderBottomWidth: 1, borderBottomColor: C.line }}>
          <Row style={{ justifyContent: 'space-between' }}>
            <Text style={{ fontFamily: F.bookBold, fontSize: 22, color: C.ink }}>{l.term}</Text>
            {!l.mine ? <Link title="Report" color={C.muted} style={{ fontSize: 13 }} onPress={async () => { if (await confirm('Report this?', 'It disappears for you and a reviewer takes a look.', 'Report')) report.mutate({ kind: 'lore', id: l.id }); }} /> : null}
          </Row>
          <Text style={{ fontFamily: F.hand, fontSize: 21, lineHeight: 23, color: C.ink }}>{l.meaning}</Text>
        </View>
      ))}
    </Screen>
  );
}
