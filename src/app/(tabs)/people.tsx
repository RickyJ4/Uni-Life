import { useState } from 'react';
import { Share, Text, View } from 'react-native';
import { router } from 'expo-router';
import * as Clipboard from 'expo-clipboard';

import { useBothSides, useFlats, useFriendActions, useFriendCode, useFriends, useNotebooks, usePages, useSharedWithMe, useUnblock, useUs } from '@/lib/api';
import { useProfile } from '@/lib/auth';
import { shortDate } from '@/lib/dates';
import { extractCode, inviteMessage } from '@/lib/invite';
import { promptCover } from '@/lib/covers';
import { C, F, T } from '@/lib/theme';
import { Feather } from '@expo/vector-icons';
import { Tip } from '@/components/tip';
import { Avatar, B, Btn, Cap, Card, Chip, ErrorText, Field, Hand, Link, Loading, P, PhotoCard, Row, Screen, Section, Title, confirm } from '@/components/ui';

const pretty = (c: string) => (c.length === 8 ? `${c.slice(0, 4)}-${c.slice(4)}` : c);

// People, pink. Three blocks: the latest page you share (hero), what you can
// make together, then the quiet list of who is here. The code is a text link.
export default function People() {
  const code = useFriendCode();
  const friends = useFriends();
  const both = useBothSides();
  const us = useUs();
  const act = useFriendActions();
  const unblock = useUnblock();
  const flats = useFlats();
  const pages = usePages();
  const shared = useSharedWithMe();
  const [adding, setAdding] = useState(false);
  const [typed, setTyped] = useState('');
  const [found, setFound] = useState<{ name: string; university: string; already: string | null } | null>(null);
  const [lookupErr, setLookupErr] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const rows = friends.data ?? [];
  const incoming = rows.filter((r) => r.state === 'incoming');
  const sent = rows.filter((r) => r.state === 'sent');
  const accepted = rows.filter((r) => r.state === 'friend');
  const blocked = rows.filter((r) => r.state === 'blocked');
  const waitingOnMe = (both.data ?? []).filter((b) => !b.i_wrote);
  const nameOf = (id: string) => accepted.find((f) => f.other_id === id)?.name;

  // The hero: the newest page with a friend in it, theirs or yours, photo first.
  const mine = (pages.data ?? []).filter((p) => (p.page_people ?? []).length);
  const hero = [...(shared.data ?? []), ...mine].sort((a, b) => (a.day < b.day ? 1 : -1)).find((p) => p.photo_path) ?? mine[0] ?? shared.data?.[0] ?? null;
  const heroWith = hero ? (hero.page_people ?? []).map((x) => nameOf(x.person)).filter(Boolean)[0] ?? nameOf(hero.owner) : undefined;

  const lookup = async () => {
    setLookupErr(null);
    setFound(null);
    try {
      const c = extractCode(typed);
      if (!c) { setLookupErr('No code in that.'); return; }
      setTyped(`${c.slice(0, 4)}-${c.slice(4)}`);
      const r = await act.lookup(c);
      if (!r) setLookupErr('No one has that code.');
      else setFound(r);
    } catch (e) {
      setLookupErr(e instanceof Error ? e.message : String(e));
    }
  };

  return (
    <Screen>
      <Row style={{ justifyContent: 'space-between', marginTop: 6 }}>
        <Title>Your people</Title>
        <Link title="Add by code" color={C.pink} onPress={() => setAdding(!adding)} />
      </Row>

      {adding ? (
        <Card style={{ gap: 12 }}>
          <Row style={{ justifyContent: 'space-between' }}>
            <Cap>My code</Cap>
            {code.isLoading ? <Loading /> : <Text selectable style={{ fontFamily: F.black, fontSize: 24, letterSpacing: 2, color: C.ink }}>{code.data ? pretty(code.data) : '—'}</Text>}
          </Row>
          <Row gap={16}>
            <Link title={copied ? 'Copied' : 'Copy'} color={C.ink} onPress={async () => { if (code.data) { await Clipboard.setStringAsync(code.data); setCopied(true); setTimeout(() => setCopied(false), 1500); } }} />
            <Link title="Text it" color={C.ink} onPress={async () => { if (!code.data) return; try { await Share.share({ message: inviteMessage(code.data) }); } catch { await Clipboard.setStringAsync(code.data); } }} />
            <Link title="New code" color={C.muted} onPress={async () => { if (await confirm('Make a new code?', 'Your old code stops working straight away.', 'New code')) act.resetCode.mutate(); }} />
          </Row>
          <ErrorText error={code.error} />
          <Field label="Their code, or paste their message" value={typed} onChangeText={(t) => { setTyped(t.toUpperCase()); setFound(null); }} placeholder="ABCD-2345" autoCapitalize="characters" maxLength={300} style={{ backgroundColor: C.paper }} />
          {found ? (
            <View style={{ gap: 8 }}>
              <P><B>{found.name}</B> · {found.university}</P>
              {found.already === 'friends' ? <P muted>You're already friends.</P> : found.already === 'sent' ? <P muted>Request sent already.</P> : (
                <Btn title={found.already === 'incoming' ? `Accept ${found.name}` : `Add ${found.name}`} kind="pink" busy={act.request.isPending}
                  onPress={() => act.request.mutate(extractCode(typed) ?? typed, { onSuccess: () => { setTyped(''); setFound(null); setAdding(false); } })} />
              )}
            </View>
          ) : (
            <Btn title="Look up code" disabled={!extractCode(typed)} onPress={lookup} />
          )}
          <ErrorText error={lookupErr ?? act.request.error} />
        </Card>
      ) : null}

      {accepted.length ? <Tip id="notes">Show a friend a page and they can leave you a note.</Tip> : null}

      {incoming.map((r) => (
        <Card key={r.other_id} tint={C.pink} style={{ gap: 12 }}>
          <Row><Avatar name={r.name} id={r.other_id} /><P style={{ flex: 1 }}><B>{r.name}</B> wants to be friends · {r.university}</P></Row>
          <Row gap={16}>
            <Btn title="Accept" style={{ flex: 1 }} onPress={() => act.respond.mutate({ id: r.friendship_id!, accept: true })} />
            <Link title="Not now" color={C.ink} onPress={() => act.respond.mutate({ id: r.friendship_id!, accept: false })} />
          </Row>
        </Card>
      ))}

      {/* 1 · hero */}
      {hero ? (
        <PhotoCard path={hero.photo_path} uri={hero.photo_path ? undefined : promptCover(hero.prompt ?? 'Free page')} height={420} tint={C.pink}
          onPress={() => router.push({ pathname: '/page/[id]', params: { id: hero.id } })}>
          <Cap color="rgba(255,255,255,0.85)">{shortDate(hero.day)}{heroWith ? ` · with ${heroWith}` : ''}</Cap>
          <Title size={32} color="#FFFFFF">Your memories, together</Title>
          {hero.body ? <Text numberOfLines={2} style={{ fontFamily: F.hand, fontSize: 22, lineHeight: 23, color: '#FFFFFF' }}>{hero.body}</Text> : null}
        </PhotoCard>
      ) : accepted.length === 0 && !friends.isLoading ? <FirstFriend onAdd={() => setAdding(true)} /> : (
        <PhotoCard uri={promptCover('Who made me laugh')} height={420} tint={C.pink} onPress={() => router.push('/write')}>
          <Title size={32} color="#FFFFFF">Your memories, together</Title>
          <P style={{ color: '#FFFFFF' }}>Show a friend a page and it lands here.</P>
        </PhotoCard>
      )}

      <PenPal />

      <Row gap={10} style={{ alignItems: 'stretch' }}>
        <Together tint={C.sheet} title="Postcards" sub="one a week, from somewhere you didn't pick" onPress={() => router.push('/postcards')} />
        <Together tint={C.sheet} title="Round the world" sub="a letter, six countries, one line each" onPress={() => router.push('/letters')} />
        <Together tint={C.sheet} title="Your book, signed" sub="sealed till term ends" onPress={() => router.push('/signatures')} />
      </Row>

      {/* 2 · together */}
      <Row gap={10} style={{ alignItems: 'stretch' }}>
        <Together tint={C.mint} title="Both sides" sub={waitingOnMe.length ? `${waitingOnMe[0].other_name} wrote. your turn.` : 'one night, two tellings'}
          onPress={() => (waitingOnMe[0] ? router.push({ pathname: '/both/[id]', params: { id: waitingOnMe[0].id } }) : accepted[0] ? router.push({ pathname: '/friend/[id]', params: { id: accepted[0].other_id } }) : setAdding(true))} />
        <Together tint={C.yellow} title="A book for two" sub={us.data ? (us.data.status === 'active' ? `you + ${us.data.partner_name}` : us.data.i_requested ? `waiting for ${us.data.partner_name}` : `${us.data.partner_name} asked`) : 'just you two'}
          onPress={() => router.push('/us')} />
        <Together tint={C.grape} title="Flat book" sub={(flats.data ?? []).length ? flats.data![0].title : 'one for the whole flat'}
          onPress={() => ((flats.data ?? []).length ? router.push({ pathname: '/flat/[id]', params: { id: flats.data![0].id } }) : router.push('/flat-new'))} />
      </Row>

      {(flats.data ?? []).length > 1 ? (
        <Row style={{ flexWrap: 'wrap' }} gap={8}>
          {flats.data!.slice(1).map((b) => <Chip key={b.id} small label={b.title} onPress={() => router.push({ pathname: '/flat/[id]', params: { id: b.id } })} />)}
          <Chip small label="New flat book" onPress={() => router.push('/flat-new')} />
        </Row>
      ) : null}

      {/* 3 · who is here */}
      <Row style={{ justifyContent: 'space-between' }}>
        <Section>Friends</Section>
        {sent.length ? <P muted style={{ fontSize: 14 }}>waiting on {sent.map((r) => r.name).join(', ')}</P> : null}
      </Row>
      {friends.isLoading ? <Loading /> : null}
      <ErrorText error={friends.error} />
      {!friends.isLoading && accepted.length === 0 ? <P muted>No one yet. Swap codes in person.</P> : null}
      {accepted.map((r) => (
        <Card key={r.other_id} onPress={() => router.push({ pathname: '/friend/[id]', params: { id: r.other_id } })} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 14 }}>
          <Avatar name={r.name} id={r.other_id} size={40} />
          <View style={{ flex: 1 }}>
            <B>{r.name}</B>
            <P muted style={{ fontSize: 14 }}>{r.university} · since {shortDate(new Date(r.since))}</P>
          </View>
        </Card>
      ))}

      {blocked.length ? (
        <View style={{ gap: 8 }}>
          <Cap>Blocked</Cap>
          {blocked.map((r) => (
            <Row key={r.other_id} style={{ justifyContent: 'space-between' }}>
              <P muted style={{ flex: 1 }}>{r.name} · {r.university}</P>
              <Link title="Unblock" color={C.muted} onPress={async () => {
                if (await confirm(`Unblock ${r.name}?`, "You won't be friends again automatically. You'd need to swap codes again.", 'Unblock')) unblock.mutate(r.other_id);
              }} />
            </Row>
          ))}
          <ErrorText error={unblock.error} />
        </View>
      ) : null}
    </Screen>
  );
}

// The pen pal: a world away, one tap from here. Live state when there is one.
function PenPal() {
  const books = useNotebooks();
  const profile = useProfile().data;
  const active = (books.data ?? []).filter((b) => b.status === 'active');
  const landed = active.find((b) => b.can_write || b.needs_vote);
  const pal = landed ?? active[0];
  const sub = landed ? `${landed.other_name}'s page landed. Your turn.`
    : pal ? `${pal.other_name} · ${pal.other_university}`
    : profile && !profile.is_adult ? 'Opens at 18.'
    : 'A notebook with a student at another university.';
  return (
    <Card tint={C.blue} onPress={() => router.push('/pen-pals')} style={{ flexDirection: 'row', alignItems: 'center', gap: 14, padding: 18 }}>
      <View style={{ width: 52, height: 52, borderRadius: 26, backgroundColor: 'rgba(255,255,255,0.18)', alignItems: 'center', justifyContent: 'center' }}>
        <Feather name="globe" size={24} color="#FFFFFF" />
      </View>
      <View style={{ flex: 1, minWidth: 0, gap: 2 }}>
        <Text style={{ fontFamily: F.black, fontSize: 20, letterSpacing: -0.4, color: '#FFFFFF' }}>{pal ? 'Your pen pal' : 'A pen pal, a world away'}</Text>
        <Text style={[T.secondary, { color: '#FFFFFF', opacity: 0.9 }]} numberOfLines={2}>{sub}</Text>
      </View>
      <Feather name="chevron-right" size={20} color="#FFFFFF" />
    </Card>
  );
}

function Together({ tint, title, sub, onPress }: { tint: string; title: string; sub: string; onPress: () => void }) {
  return (
    <Card tint={tint} onPress={onPress} style={{ flex: 1, minHeight: 120, padding: 14, justifyContent: 'space-between' }}>
      <B style={{ fontFamily: F.black, fontSize: 15, lineHeight: 17 }}>{title}</B>
      <Text numberOfLines={2} style={[T.secondary, { color: C.ink }]}>{sub}</Text>
    </Card>
  );
}

// No friends yet: a preview of a shared page, then the one thing to do.
function FirstFriend({ onAdd }: { onAdd: () => void }) {
  const code = useFriendCode();
  return (
    <PhotoCard uri={promptCover('Who made me laugh')} height={420} tint={C.pink}>
      <Cap color="rgba(255,255,255,0.85)">a page you'd share</Cap>
      <Title size={32} color="#FFFFFF">Your memories, together</Title>
      <Hand size={22} color="#FFFFFF">the vending machine gave me two. it gave jo none. same machine, same day.</Hand>
      <Btn title="Text someone your code" kind="white" feather="send" style={{ marginTop: 8 }} onPress={async () => {
        if (!code.data) { onAdd(); return; }
        try { await Share.share({ message: inviteMessage(code.data) }); } catch { await Clipboard.setStringAsync(code.data); }
      }} />
    </PhotoCard>
  );
}
