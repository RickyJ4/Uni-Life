import { useEffect, useState } from 'react';
import { View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';

import { useFriendActions } from '@/lib/api';
import { extractCode } from '@/lib/invite';
import { C } from '@/lib/theme';
import { B, Btn, ErrorText, Loading, P, Screen, Title, TopBar } from '@/components/ui';

// An invite link lands here: one tap to add them.
export default function AddByLink() {
  const { code: raw } = useLocalSearchParams<{ code: string }>();
  const code = extractCode(raw ?? '');
  const act = useFriendActions();
  const [found, setFound] = useState<{ name: string; university: string; already: string | null } | null | undefined>(undefined);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!code) { setFound(null); return; }
    act.lookup(code).then(setFound).catch((e) => { setError(e instanceof Error ? e.message : String(e)); setFound(null); });
  }, [code]);

  const done = () => router.replace('/people');
  return (
    <Screen style={{ flexGrow: 1, justifyContent: 'center', gap: 18 }}>
      <TopBar />
      {found === undefined ? <Loading /> : found === null ? (
        <>
          <Title size={36}>That link didn&apos;t work.</Title>
          <P muted>Ask for a fresh one.</P>
          <ErrorText error={error} />
          <Btn title="Your people" kind="white" onPress={done} />
        </>
      ) : (
        <View style={{ gap: 14 }}>
          <Title size={40}>{found.name}</Title>
          <P muted>{found.university}</P>
          {found.already === 'friends' ? <P><B>Already friends.</B></P> : found.already === 'sent' ? <P>Request sent already.</P> : (
            <Btn title={found.already === 'incoming' ? `Accept ${found.name}` : `Add ${found.name}`} kind="pink" busy={act.request.isPending}
              onPress={() => act.request.mutate(code!, { onSuccess: done })} />
          )}
          <ErrorText error={act.request.error} />
          <Btn title="Not now" kind="ghost" onPress={done} />
        </View>
      )}
      <View style={{ height: 1, backgroundColor: C.line, opacity: 0 }} />
    </Screen>
  );
}
