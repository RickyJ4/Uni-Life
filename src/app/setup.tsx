import { Screen, Title, P, Card, Cap } from '@/components/ui';
import { C } from '@/lib/theme';

// Shown until .env.local holds the Supabase project's URL and key.
export default function Setup() {
  return (
    <Screen>
      <Title size={44}>Connect your{'\n'}database</Title>
      <P muted>Add your Supabase project to sign in.</P>
      <Card style={{ gap: 12 }}>
        <Cap>1 · Make .env.local in the uni-life folder</Cap>
        <P style={{ backgroundColor: C.paper, borderRadius: 12, padding: 12, fontSize: 14 }}>
          EXPO_PUBLIC_SUPABASE_URL={'\n'}https://your-ref.supabase.co{'\n\n'}EXPO_PUBLIC_SUPABASE_ANON_KEY={'\n'}your-anon-key
        </P>
        <Cap>2 · Run the files in supabase/migrations</Cap>
        <P>In order, with "npm run db:push" or pasted into the SQL Editor.</P>
        <Cap>3 · Restart</Cap>
        <P>Run "npx expo start -c".</P>
      </Card>
    </Screen>
  );
}
