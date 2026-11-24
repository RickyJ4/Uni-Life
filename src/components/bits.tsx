import { Text, View } from 'react-native';
import { Feather } from '@expo/vector-icons';

import { moodColor, moodEmoji } from '@/lib/content';
import { C, F } from '@/lib/theme';
import { Row } from '@/components/ui';

export const MoodPill = ({ mood }: { mood: string }) => (
  <View style={{ backgroundColor: moodColor(mood), borderRadius: 999, paddingHorizontal: 12, height: 30, justifyContent: 'center' }}>
    <Text style={{ fontFamily: F.semi, fontSize: 13, color: mood === 'rough' ? '#FFFFFF' : C.ink }}>{moodEmoji(mood)} {mood}</Text>
  </View>
);

export const SongLine = ({ title, artist }: { title: string; artist: string | null }) => (
  <Row style={{ backgroundColor: C.ink, borderRadius: 999, paddingVertical: 8, paddingHorizontal: 10, paddingRight: 16 }} gap={10}>
    <View style={{ width: 28, height: 28, borderRadius: 14, backgroundColor: C.mint, alignItems: 'center', justifyContent: 'center' }}>
      <Feather name="music" size={14} color={C.ink} />
    </View>
    <Text numberOfLines={1} style={{ flex: 1, fontFamily: F.bold, color: C.paper, fontSize: 14 }}>
      {title}{artist ? <Text style={{ fontFamily: F.medium, color: C.dim }}> · {artist}</Text> : null}
    </Text>
  </Row>
);
