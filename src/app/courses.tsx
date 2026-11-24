import { useState } from 'react';
import { Text, View } from 'react-native';
import { router } from 'expo-router';

import { courseLine, useCourseActions, useMyCourses, type Course } from '@/lib/api';
import { useProfile } from '@/lib/auth';
import { showLine } from '@/lib/course-color';
import { termKey } from '@/lib/dates';
import { SCENES, sceneFor } from '@/lib/scenes';
import { C, T } from '@/lib/theme';
import { ShareLineup } from '@/components/team-sheet';
import { Avatar, B, Btn, Cap, Card, ErrorText, Field, Link, Loading, P, Row, Screen, Title, TopBar, confirm } from '@/components/ui';

// Your courses this term. Friends taking the same course are named; everyone
// else on campus is a count, from 3 up. Nobody can look you up by course.
export default function Courses() {
  const courses = useMyCourses();
  const act = useCourseActions();
  const [code, setCode] = useState('');
  const [title, setTitle] = useState('');
  const [y, season] = termKey().split('-');
  const list = courses.data ?? [];

  // Adding a class drops you straight into its page.
  const add = () =>
    act.add.mutate({ code: code.trim(), title: title.trim() }, {
      onSuccess: (tidy) => { setCode(''); setTitle(''); router.push({ pathname: '/course', params: { code: tidy } }); },
    });

  return (
    <Screen>
      <TopBar title="Courses" />
      <View>
        <Cap>{season} {y}</Cap>
        <Title>Your courses</Title>
      </View>
      {list.length ? <ShareLineup /> : null}

      <Card style={{ gap: 12 }}>
        <Field value={code} onChangeText={setCode} placeholder="Course code, like ECON 101" autoCapitalize="characters" autoCorrect={false} maxLength={16} style={{ backgroundColor: C.paper }} />
        <Field value={title} onChangeText={setTitle} placeholder="Name (optional)" maxLength={60} style={{ backgroundColor: C.paper }} />
        <ErrorText error={act.add.error} />
        <Btn title="Add course" feather="plus" busy={act.add.isPending} disabled={code.trim().length < 2} onPress={add} />
      </Card>

      {courses.isLoading ? <Loading /> : null}
      <ErrorText error={courses.error ?? act.remove.error} />
      {list.map((c) => <ClassRow key={c.code} c={c} onRemove={async () => { if (await confirm(`Remove ${c.code}?`, 'Friends stop seeing you in it.', 'Remove')) act.remove.mutate(c.code); }} />)}

      <P muted style={[T.secondary, { textAlign: 'center' }]}>Friends see you in a course. Nobody else sees your name.</P>
    </Screen>
  );
}

function ClassRow({ c, onRemove }: { c: Course; onRemove: () => void }) {
  const sc = SCENES[sceneFor(c.code, c.scene, useProfile().data?.interests)];
  return (
    <Card style={{ gap: 10 }} onPress={() => router.push({ pathname: '/course', params: { code: c.code } })}>
      <Row style={{ justifyContent: 'space-between', alignItems: 'flex-start' }}>
        <View style={{ flex: 1 }}>
          <Text style={[T.section, { color: C.ink, fontSize: 24, lineHeight: 26 }]}>{c.code}</Text>
          {c.title ? <P muted>{c.title}</P> : null}
        </View>
        <View style={{ width: 48, height: 48, borderRadius: 16, backgroundColor: sc.bg, alignItems: 'center', justifyContent: 'center' }}>
          <Text style={{ fontSize: 22 }}>{sc.emoji}</Text>
        </View>
      </Row>
      {c.next_kind && c.next_day ? <B style={{ fontSize: 17, color: C.pink }}>{sc.next}: {showLine(c.next_kind, c.next_day).toLowerCase()}</B> : null}
      <Row gap={8}>
        {c.friends.slice(0, 4).map((f) => <Avatar key={f.id} name={f.name} id={f.id} size={28} />)}
        <Text style={[T.body, { color: c.friends.length ? C.blue : C.muted, fontFamily: T.section.fontFamily, fontSize: 15, flex: 1 }]} numberOfLines={1}>{courseLine(c)}</Text>
      </Row>
      <Row style={{ justifyContent: 'space-between', marginTop: 4 }}>
        <Link title="Open a study table" onPress={() => router.push({ pathname: '/table-new', params: { kind: 'study', title: `Study: ${c.code}` } })} />
        <Link title="Remove" color={C.muted} onPress={onRemove} />
      </Row>
    </Card>
  );
}
