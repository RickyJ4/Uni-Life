import { Pressable, Text, View } from 'react-native';
import { Feather } from '@expo/vector-icons';

import { useQuestActions, useQuests } from '@/lib/api';
import { QUESTS } from '@/lib/content';
import { shortDate } from '@/lib/dates';
import { C, F, INK, T } from '@/lib/theme';
import { Cap, Card, ErrorText, Loading, P, Screen, Title, TopBar, confirm } from '@/components/ui';

// A quest book for the first eight weeks, when most uni friendships start.
// Nothing is checked or counted by anyone else: tap it when you've done it.
export default function Quests() {
  const quests = useQuests();
  const act = useQuestActions();
  const done = new Map((quests.data ?? []).map((q) => [q.quest_key, q]));
  const open = QUESTS.filter((q) => !done.has(q.key));
  const finished = QUESTS.filter((q) => done.has(q.key));

  return (
    <Screen>
      <TopBar title="Quests" />
      <View>
        <Cap>First eight weeks · {done.size} of {QUESTS.length}</Cap>
        <Title>Campus quests</Title>
      </View>
      {quests.isLoading ? <Loading /> : null}
      <ErrorText error={act.stamp.error ?? act.unstamp.error} />

      {open.map((q) => {
        const ink = INK[q.ink];
        return (
          <Card key={q.key} tint={ink.bg} style={{ gap: 10 }}>
            <Text style={[T.section, { color: ink.fg, fontSize: 24, lineHeight: 26 }]}>{q.title}</Text>
            <P style={{ color: ink.fg, opacity: 0.85 }}>{q.sub}</P>
            <Pressable accessibilityRole="button" accessibilityLabel={`Done: ${q.title}`} onPress={() => act.stamp.mutate({ key: q.key })}
              style={({ pressed }) => ({ height: 48, borderRadius: 16, backgroundColor: C.ink, alignItems: 'center', justifyContent: 'center', flexDirection: 'row', gap: 8, opacity: pressed ? 0.85 : 1, marginTop: 4 })}>
              <Feather name="check" size={18} color={C.paper} />
              <Text style={{ fontFamily: F.black, fontSize: 15, color: C.paper }}>Done it</Text>
            </Pressable>
          </Card>
        );
      })}

      {finished.map((q) => {
        const d = done.get(q.key)!;
        const ink = INK[q.ink];
        return (
          <Pressable key={q.key} accessibilityRole="button" accessibilityState={{ checked: true }} accessibilityLabel={q.title}
            onPress={async () => { if (await confirm('Unstamp this?', q.title, 'Unstamp')) act.unstamp.mutate(q.key); }}
            style={({ pressed }) => ({ opacity: pressed ? 0.8 : 1 })}>
            <View style={{ height: 120, borderRadius: 24, backgroundColor: ink.bg, padding: 20, justifyContent: 'space-between', overflow: 'hidden' }}>
              <View style={{ position: 'absolute', right: -30, top: -30, width: 140, height: 140, borderRadius: 70, backgroundColor: 'rgba(22,20,29,0.08)' }} />
              <View style={{ alignSelf: 'flex-start', backgroundColor: C.ink, borderRadius: 999, paddingHorizontal: 10, height: 26, justifyContent: 'center' }}>
                <Text style={{ fontFamily: F.bold, fontSize: 11, letterSpacing: 1.2, color: ink.bg }}>DONE · {shortDate(new Date(d.done_at)).toUpperCase()}</Text>
              </View>
              <Text style={[T.section, { color: ink.fg, fontSize: 22 }]} numberOfLines={2}>{q.title}</Text>
            </View>
          </Pressable>
        );
      })}

      <P muted style={[T.secondary, { textAlign: 'center' }]}>Skip any. Nobody's counting but you.</P>
    </Screen>
  );
}
