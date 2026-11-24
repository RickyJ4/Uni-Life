// Starts a real age check: a photo ID plus a live selfie, through Stripe
// Identity. Returns the hosted check's URL for the app to open. The result
// arrives later at age-check-webhook, which is the only thing that can mark a
// student as checked.
//
// Secrets (set once with `npx supabase secrets set ...`):
//   STRIPE_SECRET_KEY   a restricted key with Identity write access
// SUPABASE_URL, SUPABASE_ANON_KEY and SUPABASE_SERVICE_ROLE_KEY are provided
// by the platform.
import { createClient } from 'npm:@supabase/supabase-js@2.118.0';

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};
const reply = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, 'Content-Type': 'application/json' } });

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { headers: cors });
  if (req.method !== 'POST') return reply(405, { error: 'POST only' });

  const url = Deno.env.get('SUPABASE_URL')!;
  const asUser = createClient(url, Deno.env.get('SUPABASE_ANON_KEY')!, {
    global: { headers: { Authorization: req.headers.get('Authorization') ?? '' } },
  });
  const { data: { user } } = await asUser.auth.getUser();
  if (!user) return reply(401, { error: 'Sign in first' });

  const admin = createClient(url, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
  const { data: settings } = await admin.from('app_settings').select('age_check_mode').single();
  if (settings?.age_check_mode !== 'provider') return reply(400, { error: 'Real age checks are not switched on yet' });

  const { data: profile } = await admin.from('profiles').select('age_status').eq('id', user.id).single();
  if (!profile) return reply(400, { error: 'Finish setting up your book first' });
  if (profile.age_status === 'verified') return reply(200, { already: true });

  const key = Deno.env.get('STRIPE_SECRET_KEY');
  if (!key) return reply(500, { error: 'Age checks are not configured (STRIPE_SECRET_KEY is missing)' });

  const { returnUrl } = await req.json().catch(() => ({ returnUrl: null }));
  const form = new URLSearchParams({
    type: 'document',
    'options[document][require_live_capture]': 'true',
    'options[document][require_matching_selfie]': 'true',
    'metadata[user_id]': user.id,
  });
  if (typeof returnUrl === 'string' && /^https?:\/\//.test(returnUrl)) form.set('return_url', returnUrl);

  const res = await fetch('https://api.stripe.com/v1/identity/verification_sessions', {
    method: 'POST',
    headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/x-www-form-urlencoded' },
    body: form,
  });
  const session = await res.json();
  if (!res.ok) return reply(502, { error: session?.error?.message ?? 'The age check could not start' });

  await admin.from('age_checks').insert({ user_id: user.id, provider: 'stripe', provider_ref: session.id });
  await admin.from('profiles').update({ age_status: 'pending' }).eq('id', user.id);
  return reply(200, { url: session.url });
});
