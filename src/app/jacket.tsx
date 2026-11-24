import { Text, View } from 'react-native';

import { usePatches, useQuests } from '@/lib/api';
import { useProfile } from '@/lib/auth';
import { QUESTS, tableKind } from '@/lib/content';
import { shortDate } from '@/lib/dates';
import { C, F, INK } from '@/lib/theme';
import { Cap, Empty, Hand, Loading, P, Screen, Title, TopBar } from '@/components/ui';

interface PatchView { id: string; label: string; date: string; color: string; fg: string }

// Every table you clinked at and every quest you stamped sews a patch onto a
// jacket in your cover colour, like the overalls Finnish students fill with patches.
export default function Jacket() {
  const profile = useProfile();
  const patches = usePatches();
  const quests = useQuests();
  const cover = profile.data?.cover_color ?? C.ink;

  const all: PatchView[] = [
    ...(patches.data ?? []).map((p) => {
      const k = tableKind(p.kind);
      return { id: p.table_id, label: p.title, date: p.clinked_at, color: k.color, fg: k.id === 'study' ? '#FFFFFF' : C.ink };
    }),
    ...(quests.data ?? []).map((q) => {
      const def = QUESTS.find((x) => x.key === q.quest_key);
      const ink = INK[def?.ink ?? 'blue'];
      return { id: q.quest_key, label: def?.title ?? q.quest_key, date: q.done_at, color: ink.bg, fg: ink.fg };
    }),
  ].sort((a, b) => a.date.localeCompare(b.date));

  return (
    <Screen>
      <TopBar title="Jacket" />
      <View>
        <Cap>Yours alone</Cap>
        <Title>Your jacket</Title>
      </View>
      {patches.isLoading || quests.isLoading ? <Loading /> : null}

      <View style={{ backgroundColor: cover, borderRadius: 24, padding: 20, paddingTop: 24, minHeight: 320, gap: 16 }}>
        <Hand size={24} color="#FFFFFF" style={{ textAlign: 'center' }}>{(profile.data?.first_name ?? '').toLowerCase()}</Hand>
        {all.length === 0 && !patches.isLoading ? (
          <Empty title="No patches yet" sub="Clink at a table or finish a quest." />
        ) : (
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 10, justifyContent: 'center' }}>
            {all.map((p) => (
              <View key={p.id} style={{ width: 96, height: 96, borderRadius: 20, backgroundColor: p.color, padding: 10, justifyContent: 'space-between' }}>
                <Text numberOfLines={3} style={{ fontFamily: F.black, fontSize: 12, lineHeight: 14, letterSpacing: -0.2, color: p.fg }}>{p.label}</Text>
                <Text style={{ fontFamily: F.bold, fontSize: 10, letterSpacing: 1, color: p.fg, opacity: 0.8 }}>{shortDate(new Date(p.date)).toUpperCase()}</Text>
              </View>
            ))}
          </View>
        )}
      </View>
      <P muted style={{ textAlign: 'center', fontSize: 14 }}>Nobody's counting.</P>
    </Screen>
  );
}
