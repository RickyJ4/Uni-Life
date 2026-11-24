import { useState, type ReactNode } from 'react';
import { View } from 'react-native';

import { useBriefs, useMe, useModActions, useModBriefActions, useModQueue, useSubmissions, type QueueItem } from '@/lib/api';
import { agoLabel } from '@/lib/dates';
import { C, F } from '@/lib/theme';
import { B, Btn, Cap, Card, Chip, Empty, ErrorText, Field, Hand, Link, Loading, P, Polaroid, Row, Screen, Title, TopBar, confirm } from '@/components/ui';

const REASONS: Record<string, string> = {
  money: 'Money talk', sexual: 'Sexual wording', hostile: 'Hostile wording',
  bothers_me: 'It bothered them', contact: 'Contact details', scam: 'Scam', other: 'Other',
};

// The review queue: held notebook pages and reports. Reviewers only; the
// database refuses everyone else.
export default function Review() {
  const me = useMe();
  const isMod = !!me.data?.is_mod;
  const queue = useModQueue(isMod);
  const act = useModActions();
  const items = queue.data ?? [];
  const held = items.filter((i) => i.kind === 'held');
  const reports = items.filter((i) => i.kind === 'report');

  if (me.isLoading) return <Screen><TopBar title="Review" /><Loading /></Screen>;
  if (!isMod) return <Screen><TopBar title="Review" /><Empty title="Reviewers only" sub="For people who check reports." /></Screen>;

  return (
    <Screen>
      <TopBar title="Review" />
      <Title>The queue</Title>
      <P muted>When unsure, keep students safe.</P>
      <ErrorText error={queue.error ?? act.page.error ?? act.report.error} />
      {queue.isLoading ? <Loading /> : null}
      {!queue.isLoading && items.length === 0 ? <Empty title="All clear" sub="Nothing waiting." /> : null}

      {held.length ? <Cap>Held pages · {held.length}</Cap> : null}
      {held.map((i) => (
        <Item key={i.id} i={i}>
          <Row style={{ justifyContent: 'space-between' }}>
            <Link title="Release" color={C.ink} onPress={() => act.page.mutate({ id: i.id, release: true })} />
            <Btn title="Remove" kind="pink" style={{ paddingHorizontal: 24 }}
              onPress={async () => { if (await confirm('Remove this page?', 'It never lands. The writer is told.', 'Remove')) act.page.mutate({ id: i.id, release: false }); }} />
          </Row>
        </Item>
      ))}

      {reports.length ? <Cap>Reports · {reports.length}</Cap> : null}
      {reports.map((i) => (
        <Item key={i.id} i={i}>
          <Row gap={6} style={{ flexWrap: 'wrap' }}>
            <Chip label="Nothing wrong" onPress={() => act.report.mutate({ id: i.id, action: 'dismiss' })} />
            <Chip label={i.table_id ? 'Cancel table' : isOther(i) ? 'Take it down' : 'Close notebook'} onPress={() => act.report.mutate({ id: i.id, action: 'close' })} />
            <Chip label="Pause pen pals" color={C.pink} on
              onPress={async () => {
                if (await confirm(`Pause ${i.author_name}?`, 'Closes notebooks, cancels tables, stops pen pals till lifted.', 'Pause')) {
                  act.report.mutate({ id: i.id, action: 'pause' });
                }
              }} />
          </Row>
        </Item>
      ))}

      <BriefsAdmin />
    </Screen>
  );
}

// Reports about map pins, margins, Big Sib notes and the rest carry their own label.
const isOther = (i: QueueItem) => i.kind === 'report' && !i.table_id && !i.page_id && !i.notebook_id;
const whatLabel = (i: QueueItem) => (i.table_id ? 'Open Table' : isOther(i) ? i.prompt ?? 'Report' : 'Notebook page');

// Field Briefs: set a new one, shortlist crews for Expo Night.
function BriefsAdmin() {
  const briefs = useBriefs();
  const act = useModBriefActions();
  const [pick, setPick] = useState<string | null>(null);
  const subs = useSubmissions(pick);
  const [adding, setAdding] = useState(false);
  const [org, setOrg] = useState('');
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [weeks, setWeeks] = useState(4);

  return (
    <>
      <Row style={{ justifyContent: 'space-between', marginTop: 10 }}>
        <Cap>Field Briefs</Cap>
        <Link title={adding ? 'Close' : 'New brief'} onPress={() => setAdding(!adding)} />
      </Row>
      {adding ? (
        <Card style={{ gap: 8 }}>
          <Field label="Organization" value={org} onChangeText={setOrg} maxLength={80} />
          <Field label="Title" value={title} onChangeText={setTitle} maxLength={120} />
          <Field label="The brief" multiline value={body} onChangeText={setBody} maxLength={3000} />
          <Row gap={6}><Cap>due in</Cap>{[2, 4, 6, 8].map((w) => <Chip key={w} small label={`${w} wk`} on={weeks === w} onPress={() => setWeeks(w)} />)}</Row>
          <ErrorText error={act.create.error} />
          <Btn title="Publish" busy={act.create.isPending} disabled={!org.trim() || !title.trim() || !body.trim()}
            onPress={() => {
              const due = new Date(Date.now() + weeks * 7 * 86_400_000);
              act.create.mutate({ org: org.trim(), title: title.trim(), body: body.trim(), due: due.toISOString(), expo: new Date(due.getTime() + 14 * 86_400_000).toISOString() },
                { onSuccess: () => { setAdding(false); setOrg(''); setTitle(''); setBody(''); } });
            }} />
        </Card>
      ) : null}
      {(briefs.data ?? []).map((b) => (
        <Card key={b.id} onPress={() => setPick(pick === b.id ? null : b.id)} style={{ gap: 6 }}>
          <B>{b.title}</B>
          <Cap>{b.org_name} · {b.crews_count} crews</Cap>
          {pick === b.id ? (
            <View style={{ gap: 8 }}>
              {subs.isLoading ? <Loading /> : null}
              {(subs.data ?? []).length === 0 && !subs.isLoading ? <P muted>No pitches yet.</P> : null}
              {(subs.data ?? []).map((s) => (
                <View key={s.crew_id} style={{ gap: 4, borderTopWidth: 1, borderColor: C.line, paddingTop: 8 }}>
                  <Row style={{ justifyContent: 'space-between' }}>
                    <B>{s.crew_name} · {s.university}</B>
                    <Chip small label={s.shortlisted ? 'Shortlisted' : 'Shortlist'} on={s.shortlisted} color={C.yellow}
                      onPress={() => act.shortlist.mutate({ crew: s.crew_id, on: !s.shortlisted })} />
                  </Row>
                  <P style={{ fontSize: 13.5 }}>{s.pitch}</P>
                  {s.photo_path ? <Polaroid path={s.photo_path} width={120} tilt={-2} /> : null}
                </View>
              ))}
            </View>
          ) : null}
        </Card>
      ))}
    </>
  );
}

function Item({ i, children }: { i: QueueItem; children: ReactNode }) {
  const act = useModActions();
  return (
    <Card style={{ gap: 8 }}>
      <Row style={{ justifyContent: 'space-between' }}>
        <Cap color={i.kind === 'held' ? C.tangerine : '#C2185B'}>{whatLabel(i)} · {REASONS[i.reason ?? ''] ?? i.reason}</Cap>
        <Cap>{agoLabel(i.created_at)}</Cap>
      </Row>
      {i.prompt && !isOther(i) ? <Cap>{i.prompt}</Cap> : null}
      <View style={{ backgroundColor: C.paper, borderRadius: 18, padding: 14 }}>
        <Hand size={21}>{i.body ?? '(no longer there)'}</Hand>
      </View>
      {i.detail ? <P muted style={{ fontSize: 13 }}>Their note: {i.detail}</P> : null}
      <P style={{ fontSize: 13 }}>
        <B style={{ fontSize: 13 }}>{i.author_name ?? 'Unknown'}</B>{i.author_university ? ` · ${i.author_university}` : ''}
        {i.author_reports ? ` · ${i.author_reports} report${i.author_reports === 1 ? '' : 's'} in total` : ''}
        {i.reporter_name ? ` · reported by ${i.reporter_name}` : ''}
      </P>
      {i.author_paused ? (
        <Row gap={8}>
          <P style={{ fontFamily: F.bold, fontSize: 14, color: '#C2185B', flex: 1 }}>Pen pals paused</P>
          <Link title="Lift pause" onPress={() => i.author_id && act.unpause.mutate(i.author_id)} />
        </Row>
      ) : null}
      {children}
    </Card>
  );
}
