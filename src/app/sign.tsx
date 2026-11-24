import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';

import { useAskSign, useMySignature, useSignatureActions, useSignatures, type Seal } from '@/lib/api';
import { useProfile } from '@/lib/auth';
import { C } from '@/lib/theme';
import { Btn, Chip, ErrorText, Field, P, Row, Screen, Title, TopBar } from '@/components/ui';
import { RubberStamp } from '@/components/paper';
import { SealAndSend } from '@/components/paper';

const SEALS: { id: Seal; label: string }[] = [
  { id: 'term', label: 'End of term' },
  { id: 'exam', label: 'After their last exam' },
  { id: 'next_term', label: 'First week back' },
  { id: 'need', label: 'When they need it' },
];

// Sign a friend's book. It stays sealed until the day you pick.
export default function Sign() {
  const { id, name } = useLocalSearchParams<{ id: string; name?: string }>();
  const me = useProfile().data;
  const mine = useMySignature(id);
  const act = useSignatureActions();
  const [body, setBody] = useState('');
  const [seal, setSeal] = useState<Seal>('term');
  const [sealing, setSealing] = useState(false);
  const [asking, setAsking] = useState(false);
  const theirs = useSignatures();
  const ask = useAskSign();
  // They haven't signed mine yet: offer the swap once the envelope has gone.
  const signedMine = (theirs.data ?? []).some((x) => x.signer === id);
  const who = name ?? 'your friend';

  useEffect(() => { if (mine.data && !mine.data.opened) { setBody(mine.data.body); setSeal(mine.data.seal); } }, [mine.data]);

  if (sealing) {
    return (
      <Screen style={{ flexGrow: 1, justifyContent: 'center', paddingTop: 80 }}>
        <SealAndSend from={`${(me?.first_name ?? 'A friend').toUpperCase()}, ${me?.universities?.short_name ?? ''}`} line={body}
          onSent={() => (signedMine ? router.back() : (setSealing(false), setAsking(true)))} />
      </Screen>
    );
  }

  if (asking) {
    const sent = ask.data === 'sent' || ask.data === 'already';
    return (
      <Screen style={{ flexGrow: 1, justifyContent: 'center', paddingTop: 80, gap: 18 }}>
        <View style={{ alignItems: 'center' }}><RubberStamp text="Sealed" color={C.airmail} tilt={-6} /></View>
        <Title size={36} style={{ textAlign: 'center' }}>{sent ? `Asked ${who}.` : `Ask ${who} to sign yours?`}</Title>
        <ErrorText error={ask.error} />
        {!sent ? <Btn title={`Ask ${who}`} feather="send" busy={ask.isPending} onPress={() => ask.mutate(id)} /> : null}
        <Btn title="Done" kind={sent ? 'ink' : 'ghost'} onPress={() => router.back()} />
      </Screen>
    );
  }

  return (
    <Screen>
      <TopBar />
      <Title size={40}>Sign {who}&apos;s book</Title>
      <P muted>Sealed. {who} reads it when it opens.</P>
      {mine.data?.opened ? <P>They&apos;ve opened yours already.</P> : null}
      <Field hand multiline value={body} onChangeText={setBody} placeholder="what this term was, with you in it" maxLength={400} autoFocus />
      <View style={{ gap: 8 }}>
        <Row style={{ flexWrap: 'wrap' }} gap={8}>
          {SEALS.map((s) => <Chip key={s.id} label={s.label} on={seal === s.id} color={C.ink} onPress={() => setSeal(s.id)} />)}
        </Row>
      </View>
      <ErrorText error={act.sign.error} />
      <Btn title={mine.data ? 'Seal it again' : 'Seal it'} feather="mail" busy={act.sign.isPending} disabled={!body.trim() || !!mine.data?.opened}
        onPress={() => act.sign.mutate({ owner: id, body: body.trim(), seal }, { onSuccess: () => setSealing(true) })} />
      {mine.data && !mine.data.opened ? <Btn title="Take it back" kind="ghost" onPress={() => act.unsign.mutate(id, { onSuccess: () => router.back() })} /> : null}
    </Screen>
  );
}
