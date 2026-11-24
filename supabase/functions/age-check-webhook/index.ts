// Stripe calls this when an age check finishes. It checks Stripe's signature,
// reads the date of birth from the verified ID, and marks the student. Only
// the date of birth is read; Stripe keeps the ID images, not us.
//
// Secrets:
//   STRIPE_SECRET_KEY      to read the verified date of birth
//   STRIPE_WEBHOOK_SECRET  the endpoint's signing secret (whsec_...)
// Stripe events to send: identity.verification_session.verified,
// identity.verification_session.requires_input, identity.verification_session.canceled
import { createClient } from 'npm:@supabase/supabase-js@2.118.0';

const enc = new TextEncoder();

async function validSignature(payload: string, header: string, secret: string): Promise<boolean> {
  const parts = Object.fromEntries(header.split(',').map((p) => p.split('=') as [string, string]));
  const t = Number(parts.t);
  if (!t || Math.abs(Date.now() / 1000 - t) > 300) return false;
  const k = await crypto.subtle.importKey('raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const mac = new Uint8Array(await crypto.subtle.sign('HMAC', k, enc.encode(`${t}.${payload}`)));
  const hex = [...mac].map((b) => b.toString(16).padStart(2, '0')).join('');
  const sent = header.split(',').filter((p) => p.startsWith('v1=')).map((p) => p.slice(3));
  return sent.some((s) => s.length === hex.length && [...s].every((c, i) => c === hex[i]));
}

const ageOn = (dob: { day: number; month: number; year: number }, now = new Date()) => {
  let age = now.getUTCFullYear() - dob.year;
  if (now.getUTCMonth() + 1 < dob.month || (now.getUTCMonth() + 1 === dob.month && now.getUTCDate() < dob.day)) age--;
  return age;
};

Deno.serve(async (req) => {
  const payload = await req.text();
  const sig = req.headers.get('Stripe-Signature') ?? '';
  if (!(await validSignature(payload, sig, Deno.env.get('STRIPE_WEBHOOK_SECRET') ?? ''))) {
    return new Response('bad signature', { status: 400 });
  }
  const event = JSON.parse(payload);
  const session = event?.data?.object;
  const userId: string | undefined = session?.metadata?.user_id;
  if (!session?.id || !userId) return new Response('ignored');

  const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!);
  const now = new Date().toISOString();

  if (event.type === 'identity.verification_session.verified') {
    const res = await fetch(`https://api.stripe.com/v1/identity/verification_sessions/${session.id}?expand[]=verified_outputs.dob`, {
      headers: { Authorization: `Bearer ${Deno.env.get('STRIPE_SECRET_KEY')}` },
    });
    const full = await res.json();
    const dob = full?.verified_outputs?.dob;
    if (!res.ok || !dob?.year) return new Response('could not read the date of birth', { status: 502 });
    await admin.from('age_checks').update({ status: 'verified', decided_at: now }).eq('provider_ref', session.id);
    await admin.from('profiles').update({ age_status: 'verified', age_verified_at: now, is_adult: ageOn(dob) >= 18 }).eq('id', userId);
  } else if (event.type === 'identity.verification_session.requires_input' || event.type === 'identity.verification_session.canceled') {
    await admin.from('age_checks').update({ status: 'failed', decided_at: now }).eq('provider_ref', session.id);
    await admin.from('profiles').update({ age_status: 'failed' }).eq('id', userId).neq('age_status', 'verified');
  }
  return new Response('ok');
});
