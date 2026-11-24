import { Linking, View } from 'react-native';

import { useSupport } from '@/lib/api';
import { C } from '@/lib/theme';
import { B, Btn, Card, Hand, Link, Loading, P, Screen, Section, Title, TopBar } from '@/components/ui';

// The quiet safety net. Only the student ever sees this; nobody is told.
export default function Support() {
  const support = useSupport();
  const list = support.data ?? [];
  const campus = list.filter((s) => s.on_campus);
  const world = list.filter((s) => !s.on_campus);

  return (
    <Screen>
      <TopBar title="Talk to someone" />
      <Title>You're not alone</Title>
      <Hand size={22} color={C.muted}>nobody is told you opened this.</Hand>

      <Card tint={C.pink} style={{ gap: 4 }}>
        <B>In danger right now?</B>
        <P>Call your local emergency number.</P>
      </Card>

      {support.isLoading ? <Loading /> : null}
      {campus.length ? <Section>On your campus</Section> : null}
      {campus.map((s) => <Contact key={s.id} {...s} />)}
      <Section>Anywhere in the world</Section>
      {world.map((s) => <Contact key={s.id} {...s} />)}
      <P muted style={{ fontSize: 14 }}>Student services and your GP can help too.</P>
    </Screen>
  );
}

function Contact({ name, detail, url, phone }: { name: string; detail: string | null; url: string | null; phone: string | null }) {
  return (
    <Card style={{ gap: 10 }}>
      <B>{name}</B>
      {detail ? <P muted style={{ fontSize: 14 }}>{detail}</P> : null}
      <View style={{ flexDirection: 'row', gap: 16, alignItems: 'center', justifyContent: 'space-between' }}>
        {url ? <Link title="Open the site" onPress={() => void Linking.openURL(url)} /> : <View />}
        {phone ? <Btn title={`Call ${phone}`} feather="phone" style={{ paddingHorizontal: 20 }} onPress={() => void Linking.openURL(`tel:${phone.replace(/[^+0-9]/g, '')}`)} /> : null}
      </View>
    </Card>
  );
}
