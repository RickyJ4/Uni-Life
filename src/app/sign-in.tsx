import { useState } from 'react';
import { Pressable, ScrollView, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { coverUrl } from '@/lib/covers';
import { supabase } from '@/lib/supabase';
import { C, F } from '@/lib/theme';
import { Btn, Cap, Card, ErrorText, Field, Link, P, Polaroid, Section, KEYBOARD_SCROLL, KeyboardFrame } from '@/components/ui';
import { Pop, Rise } from '@/components/motion';

// The cover of the book: one statement in display type on blue, one kept
// moment, then the form on a sheet of paper.
export default function SignIn() {
  const [mode, setMode] = useState<'in' | 'up'>('up');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);

  const go = async () => {
    setBusy(true);
    setError(null);
    try {
      const e = email.trim().toLowerCase();
      if (mode === 'up') {
        const { data, error: err } = await supabase.auth.signUp({ email: e, password });
        if (err) throw err;
        // With "Confirm email" on, there's no session until they click the link.
        if (!data.session) setSent(true);
      } else {
        const { error: err } = await supabase.auth.signInWithPassword({ email: e, password });
        if (err) throw err;
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <View style={{ flex: 1, backgroundColor: C.blue }}>
      <SafeAreaView edges={['top']} style={{ flex: 1 }}>
        <KeyboardFrame>
        <ScrollView contentContainerStyle={{ flexGrow: 1 }} {...KEYBOARD_SCROLL}>
          <View style={{ width: '100%', maxWidth: 560, alignSelf: 'center', flexGrow: 1 }}>
            <View style={{ paddingHorizontal: 20, paddingTop: 24, gap: 18 }}>
              <Rise>
                <Text style={{ fontFamily: F.bold, fontSize: 12, letterSpacing: 1.5, textTransform: 'uppercase', color: C.paper, opacity: 0.85 }}>Uni Life</Text>
              </Rise>
              <Rise delay={120}>
                <Text style={{ fontFamily: F.black, fontSize: 64, lineHeight: 59, letterSpacing: -3, color: C.paper }}>Your years.</Text>
                <Text style={{ fontFamily: F.black, fontSize: 64, lineHeight: 59, letterSpacing: -3, color: C.yellow }}>One book.</Text>
              </Rise>
              <Rise delay={240} style={{ alignItems: 'flex-end', paddingRight: 6, marginTop: -6 }}>
                <Pop delay={320} tilt={2} float={false}>
                  <Polaroid uri={coverUrl(292)} width={168} caption="dumplings at 11pm with the floor." />
                </Pop>
              </Rise>
            </View>

            <Rise delay={420} style={{ flexGrow: 1, marginTop: 26 }}>
              <View style={{ flexGrow: 1, backgroundColor: C.paper, borderTopLeftRadius: 32, borderTopRightRadius: 32, padding: 20, paddingTop: 24, paddingBottom: 40, gap: 16 }}>
                <View style={{ flexDirection: 'row', backgroundColor: C.sheet, borderRadius: 999, padding: 4 }}>
                  {(['up', 'in'] as const).map((m) => (
                    <Pressable key={m} accessibilityRole="tab" accessibilityState={{ selected: mode === m }} onPress={() => { setMode(m); setError(null); }}
                      style={{ flex: 1, height: 44, borderRadius: 999, alignItems: 'center', justifyContent: 'center', backgroundColor: mode === m ? C.ink : 'transparent' }}>
                      <Text style={{ fontFamily: F.bold, fontSize: 15, color: mode === m ? C.paper : C.ink }}>{m === 'up' ? "I'm new here" : 'I have a book'}</Text>
                    </Pressable>
                  ))}
                </View>

                {sent ? (
                  <Card style={{ gap: 10 }}>
                    <Section>Check your inbox</Section>
                    <P>Tap the link we sent to {email}.</P>
                    <Link title="I've confirmed it" onPress={() => { setSent(false); setMode('in'); }} />
                  </Card>
                ) : (
                  <>
                    <Cap color={C.blue}>{mode === 'up' ? 'Start a new book' : 'Welcome back'}</Cap>
                    <Field label="Email" value={email} onChangeText={setEmail} autoCapitalize="none" keyboardType="email-address" autoComplete="email" placeholder="you@university.edu" />
                    <Field label="Password" value={password} onChangeText={setPassword} secureTextEntry autoComplete={mode === 'up' ? 'new-password' : 'password'} placeholder="At least 6 characters" onSubmitEditing={() => { if (email.includes('@') && password.length >= 6) void go(); }} />
                    <ErrorText error={error} />
                    <Btn title={mode === 'up' ? 'Start my book' : 'Open my book'} feather="arrow-right" onPress={go} busy={busy} disabled={!email.includes('@') || password.length < 6} />
                    <P muted style={{ fontSize: 14, textAlign: 'center' }}>No feed. No likes. Nobody can search for you.</P>
                  </>
                )}
              </View>
            </Rise>
          </View>
        </ScrollView>
        </KeyboardFrame>
      </SafeAreaView>
    </View>
  );
}
