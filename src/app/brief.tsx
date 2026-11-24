import { useEffect, useState } from 'react';
import { Text, View } from 'react-native';
import * as Clipboard from 'expo-clipboard';

import { useBriefActions, useBriefs, type Brief } from '@/lib/api';
import { useUserId } from '@/lib/auth';
import { untilLabel, whenLabel } from '@/lib/dates';
import { pickPhoto, uploadPhoto } from '@/lib/photos';
import { C, F, T } from '@/lib/theme';
import { B, Btn, Cap, Card, Empty, ErrorText, Field, Link, Loading, P, Polaroid, Row, Screen, Title, TopBar, confirm, notify } from '@/components/ui';

// The Field Brief: a real brief, crews of up to 5 from one campus, Expo Night.
export default function FieldBrief() {
  const briefs = useBriefs();
  return (
    <Screen>
      <TopBar title="Field Brief" />
      <View>
        <Cap>A real brief. Your crew. Expo night.</Cap>
        <Title>Field Brief</Title>
      </View>
      {briefs.isLoading ? <Loading /> : null}
      {!briefs.isLoading && (briefs.data ?? []).length === 0 ? <Empty title="No brief this term yet" sub="One lands each term. We'll ping you." /> : null}
      {(briefs.data ?? []).map((b) => <BriefCard key={b.id} b={b} />)}
    </Screen>
  );
}

function BriefCard({ b }: { b: Brief }) {
  const uid = useUserId();
  const act = useBriefActions();
  const [more, setMore] = useState(false);
  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [pitch, setPitch] = useState('');
  const [asset, setAsset] = useState<Awaited<ReturnType<typeof pickPhoto>>>(null);
  const [busy, setBusy] = useState(false);
  const [copied, setCopied] = useState(false);
  useEffect(() => { if (b.pitch) setPitch(b.pitch); }, [b.pitch]);
  const err = act.create.error ?? act.join.error ?? act.submit.error ?? act.leave.error;

  const submit = async () => {
    setBusy(true);
    try {
      const photo = asset && uid ? await uploadPhoto(asset, uid) : null;
      await act.submit.mutateAsync({ crew: b.crew_id!, pitch: pitch.trim(), photo });
      setAsset(null);
      notify('Pitch saved', 'You can change it until the deadline.');
    } catch (e) {
      notify("That didn't save", e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <Card tint={C.ink} style={{ gap: 14 }}>
        <Cap color={C.tangerine}>Set by {b.org_name}</Cap>
        <Text style={{ fontFamily: F.black, fontSize: 28, lineHeight: 30, letterSpacing: -0.8, color: C.paper }}>{b.title}</Text>
        <Row gap={18}>
          <View><Cap color={C.dim}>due</Cap><B style={{ color: C.paper }}>{b.is_open ? untilLabel(b.due_at) : 'closed'}</B></View>
          <View><Cap color={C.dim}>expo night</Cap><B style={{ color: C.paper }}>{whenLabel(b.expo_at)}</B></View>
          <View><Cap color={C.dim}>crews</Cap><B style={{ color: C.paper }}>{b.crews_count}</B></View>
        </Row>
        <P style={{ color: C.paper, opacity: 0.9 }}>{more ? b.body : `${b.body.slice(0, 120)}…`}</P>
        <Link title={more ? 'Less' : 'Read the brief'} color={C.tangerine} onPress={() => setMore(!more)} />
      </Card>

      {b.shortlisted ? (
        <Card tint={C.yellow}>
          <Text style={[T.section, { color: C.ink, fontSize: 22 }]}>You're through to Expo Night</Text>
        </Card>
      ) : null}

      {b.crew_id ? (
        <Card style={{ gap: 12 }}>
          <Row style={{ justifyContent: 'space-between' }}>
            <Text style={[T.section, { color: C.ink, fontSize: 22 }]}>{b.crew_name}</Text>
            <Link title={copied ? 'Copied' : b.crew_code ?? ''} onPress={async () => { await Clipboard.setStringAsync(b.crew_code!); setCopied(true); }} />
          </Row>
          <P muted style={T.secondary}>{(b.members ?? []).join(', ')} · {b.members?.length ?? 0} of 5</P>
          {b.is_open ? (
            <>
              <Field multiline value={pitch} onChangeText={setPitch} placeholder="Who it's for, what happens, what it costs, how you'd know it worked." maxLength={3000} style={{ minHeight: 140 }} />
              <Row style={{ alignItems: 'center' }} gap={12}>
                {asset ? <Polaroid uri={asset.uri} width={88} /> : b.photo_path ? <Polaroid path={b.photo_path} width={88} /> : null}
                <Link title={asset || b.photo_path ? 'Swap the photo' : 'Add a photo'} onPress={async () => { const a = await pickPhoto(); if (a) setAsset(a); }} />
              </Row>
              <Btn title={b.submitted_at ? 'Update pitch' : 'Send pitch'} feather="send" busy={busy} disabled={!pitch.trim()} onPress={submit} />
              {b.submitted_at ? <Cap style={{ textAlign: 'center' }}>Saved {whenLabel(b.submitted_at).toLowerCase()}</Cap> : null}
            </>
          ) : <P muted>{b.submitted_at ? 'Pitch in. Good luck.' : 'This brief has closed.'}</P>}
          <ErrorText error={err} />
          {b.is_open ? <Link title="Leave crew" color={C.muted} style={{ alignSelf: 'center' }} onPress={async () => { if (await confirm('Leave this crew?', 'Your crew keeps the pitch.', 'Leave')) act.leave.mutate(b.crew_id!); }} /> : null}
        </Card>
      ) : b.is_open ? (
        <Card style={{ gap: 12 }}>
          <Text style={[T.section, { color: C.ink, fontSize: 22 }]}>Start a crew</Text>
          <Field value={name} onChangeText={setName} placeholder="Crew name" maxLength={40} />
          <Btn title="Start" busy={act.create.isPending} disabled={!name.trim()} onPress={() => act.create.mutate({ brief: b.id, name: name.trim() })} />
          <Cap style={{ marginTop: 4 }}>Or join with a code</Cap>
          <Row gap={10}>
            <View style={{ flex: 1 }}><Field value={code} onChangeText={(t) => setCode(t.toUpperCase())} placeholder="K7M2QX" autoCapitalize="characters" maxLength={6} /></View>
            <Link title={act.join.isPending ? '…' : 'Join'} onPress={() => { if (code.length >= 6) act.join.mutate(code); }} />
          </Row>
          <ErrorText error={err} />
        </Card>
      ) : null}
      {b.crew_id ? <P muted>{(b.members ?? []).length > 1 ? 'The crew is set. Make it good.' : 'Share the code. Find your crew.'}</P> : null}
    </>
  );
}
