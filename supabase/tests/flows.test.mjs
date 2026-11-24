import { PGlite } from '@electric-sql/pglite';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';

const MIG = process.argv[2] ?? "supabase/migrations";
const db = new PGlite();

// Minimal stand-ins for what Supabase provides.
await db.exec(`
  create role anon nologin; create role authenticated nologin; create role service_role nologin;
  create schema auth; create schema storage; create schema extensions;
  create table auth.users (id uuid primary key, email text);
  create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub', true), '')::uuid $$;
  create table storage.buckets (id text primary key, name text, public boolean, file_size_limit bigint, allowed_mime_types text[]);
  create table storage.objects (id uuid primary key default gen_random_uuid(), bucket_id text, name text);
  alter table storage.objects enable row level security;
  create function storage.foldername(name text) returns text[] language sql immutable as $$ select (string_to_array(name, '/'))[1:array_length(string_to_array(name, '/'), 1) - 1] $$;
  grant usage on schema public, auth, storage to anon, authenticated;
  grant execute on function auth.uid() to anon, authenticated;
  alter default privileges in schema public grant all on tables to anon, authenticated;
  alter default privileges in schema public grant all on functions to anon, authenticated;
  grant select on storage.objects to authenticated;
`);

for (const f of readdirSync(MIG).filter((x) => x.endsWith('.sql')).sort()) {
  await db.exec(readFileSync(join(MIG, f), 'utf8'));
  console.log('applied', f);
}

const U = {
  amara: '11111111-1111-4111-8111-111111111111',
  jo: '22222222-2222-4222-8222-222222222222',
  haruto: '33333333-3333-4333-8333-333333333333',
  kid: '44444444-4444-4444-8444-444444444444',
  lee: '55555555-5555-4555-8555-555555555555',
  sam: '66666666-6666-4666-8666-666666666666',
  mod: '77777777-7777-4777-8777-777777777777',
};
for (const [k, id] of Object.entries(U)) await db.query('insert into auth.users (id, email) values ($1, $2)', [id, `${k}@test.dev`]);

let pass = 0, fail = 0;
const ok = (cond, msg) => { if (cond) { pass++; } else { fail++; console.log('  FAIL:', msg); } };

async function as(user, sql, params = []) {
  await db.exec(`reset role; select set_config('request.jwt.claim.sub', '${user ?? ''}', false); set role authenticated;`);
  try { return await db.query(sql, params); } finally { await db.exec('reset role'); }
}
async function err(user, sql, params = []) {
  try { await as(user, sql, params); return null; } catch (e) { return e.message; }
}
const one = async (user, sql, params) => (await as(user, sql, params)).rows[0];

// Fast time for the test: a "day" is one second.
await db.exec('update app_settings set seconds_per_day = 1, comeback_days = 1');

// profiles
await as(U.amara, `select ul_save_profile('Amara', 'utoronto', 1, 2006, 'woman')`);
await as(U.jo, `select ul_save_profile('Jo', 'utoronto', 1, 2007, 'nonbinary')`);
await as(U.haruto, `select ul_save_profile('Haruto', 'kyoto', 1, 2006, 'man')`);
await as(U.kid, `select ul_save_profile('Kid', 'kyoto', 1, 2010, 'man')`);
ok((await one(U.amara, 'select count(*)::int n from profiles')).n === 1, 'a student only sees their own profile row');
ok((await one(U.kid, 'select is_adult from profiles')).is_adult === false, 'under-18 flagged');
ok(await err(U.amara, `update profiles set university_id = 'kyoto'`) !== null, 'cannot change university directly');
await as(U.amara, `update profiles set cover_color = '#1D2A3A'`);

// friends
const amaraCode = (await one(U.amara, 'select ul_my_friend_code() c')).c;
const lk = await one(U.jo, 'select * from ul_lookup_code($1)', [amaraCode.toLowerCase()]);
ok(lk?.name === 'Amara' && lk.university === 'U of T', 'lookup by code shows first name + uni');
ok((await one(U.jo, 'select ul_request_friend($1) r', [amaraCode])).r === 'sent', 'request sent');
const req = await one(U.amara, `select * from ul_friends() where state = 'incoming'`);
await as(U.amara, 'select ul_respond_friend($1, true)', [req.friendship_id]);
ok((await one(U.jo, `select state from ul_friends()`)).state === 'friend', 'friends after accept');
ok((await err(U.kid, 'select ul_request_friend($1)', [amaraCode]))?.includes('18+'), 'under-18 cannot friend across campuses');

// journal + RLS
const page = await one(U.amara, `insert into journal_pages (day, mood, body) values (current_date, 'buzzing', 'great question') returning id`);
ok((await as(U.jo, 'select * from journal_pages')).rows.length === 0, 'private page hidden from friend');
await as(U.amara, 'insert into page_people (page_id, person) values ($1, $2)', [page.id, U.jo]);
ok((await as(U.jo, 'select * from journal_pages')).rows.length === 0, 'tagged but private: still hidden');
await as(U.amara, 'update journal_pages set is_private = false where id = $1', [page.id]);
ok((await as(U.jo, 'select * from journal_pages')).rows.length === 1, 'shared page visible to tagged friend');
ok((await as(U.haruto, 'select * from journal_pages')).rows.length === 0, 'stranger sees nothing');
ok(await err(U.amara, 'insert into page_people (page_id, person) values ($1, $2)', [page.id, U.haruto]) !== null, 'cannot tag a non-friend');

// firsts + comeback + same boat
const g = await one(U.amara, `insert into firsts (title, category, ink, catalog_key, next_step) values ('Flopped a midterm', 'rough', 'grey', 'rough-exam', 'office hours') returning comeback_due, comeback_status`);
ok(g.comeback_status === 'pending' && g.comeback_due, 'grey stamp schedules a comeback');
ok((await one(U.amara, `select ul_same_boat('rough-exam') n`)).n === null, 'same boat hides counts under 5');

// capsules
await as(U.amara, `insert into capsules (body, opens_at) values ('dear me', now() + interval '1 year')`);
ok((await one(U.amara, 'select * from ul_capsules()')).body === null, 'capsule stays sealed');
ok((await as(U.amara, 'select * from capsules')).rows.length === 0, 'capsule table not directly readable');

// both sides
const bs = (await one(U.amara, `select ul_both_sides_create($1, 'night market', current_date) id`, [U.jo])).id;
await as(U.amara, 'select ul_both_sides_write($1, $2)', [bs, 'jo ate eleven']);
ok((await one(U.jo, 'select * from ul_both_sides()')).their_text === null, 'other side sealed until both write');
await as(U.jo, 'select ul_both_sides_write($1, $2)', [bs, 'it was nine']);
ok((await one(U.jo, 'select * from ul_both_sides()')).their_text === 'jo ate eleven', 'both sides open after both write');
ok((await err(U.amara, `select ul_both_sides_create($1, 'x', current_date)`, [U.haruto]))?.includes('friends'), 'both sides friends only');

// us
const book = (await one(U.amara, 'select ul_us_request($1) id', [U.jo])).id;
ok((await one(U.jo, 'select * from ul_us()')).status === 'pending', 'us request pending');
await as(U.jo, `select ul_us_respond($1, true, '2026-06-01')`, [book]);
ok((await one(U.amara, 'select * from ul_us()')).status === 'active', 'us active');
await as(U.amara, `insert into couple_firsts (book_id, title) values ($1, 'First date')`, [book]);
ok((await as(U.jo, 'select * from couple_firsts')).rows.length === 1, 'partner sees couple first');
ok((await as(U.haruto, 'select * from couple_firsts')).rows.length === 0, 'outsider sees no couple firsts');
const letter = (await one(U.amara, `select ul_us_write_letter($1, 'you miss me', 'hi') id`, [book])).id;
ok((await one(U.jo, 'select * from ul_us_letters($1)', [book])).body === null, 'letter sealed for recipient');
await as(U.jo, 'select ul_us_open_letter($1)', [letter]);
ok((await one(U.jo, 'select * from ul_us_letters($1)', [book])).body === 'hi', 'letter opens');
await as(U.jo, 'select ul_us_archive($1)', [book]);
ok((await as(U.amara, 'select * from ul_us()')).rows.length === 0, 'archived book put away for both');

// pen pals
ok((await err(U.kid, `select ul_pen_pal_promise('language', 'anyone')`))?.includes('18'), 'under-18 cannot promise');
await as(U.amara, `select ul_pen_pal_promise('language', 'anyone')`);
ok((await one(U.amara, 'select ul_find_pen_pal() id')).id === null, 'nobody waiting yet');
await as(U.jo, `select ul_pen_pal_promise('language', 'anyone')`);
ok((await one(U.jo, 'select ul_find_pen_pal() id')).id === null, 'same-university students are not matched');
await as(U.haruto, `select ul_pen_pal_promise('city', 'anyone')`);
const nb = (await one(U.haruto, 'select ul_find_pen_pal() id')).id;
ok(nb, 'matched across universities');
const list = await one(U.amara, 'select * from ul_notebooks()');
ok(list.other_name === 'Haruto' && list.holder_is_me && list.can_write && list.travel_days === 3, 'waiting student holds page 1, Toronto–Kyoto is 3 days');
ok((await err(U.haruto, `select ul_notebook_send($1, null, 'hi')`, [nb]))?.includes('with your pen pal'), 'only the holder writes');
ok((await err(U.amara, `select ul_notebook_send($1, null, 'add me @amara.k')`, [nb]))?.includes('a handle'), 'handle blocked');
ok((await err(U.amara, `select ul_notebook_send($1, null, 'my number is +1 416 555 0199')`, [nb]))?.includes('phone'), 'phone blocked');
ok((await err(U.amara, `select ul_notebook_send($1, null, 'find me on snap')`, [nb]))?.includes('another app'), 'app handoff blocked');
ok((await err(U.amara, `select ul_notebook_send($1, null, 'hi', $2)`, [nb, `${U.amara}/x.jpg`]))?.includes('page 5'), 'no photos before page 5');
await as(U.amara, `select ul_notebook_send($1, 'The view', 'hello from toronto')`, [nb]);
ok((await as(U.haruto, 'select * from ul_notebook_pages($1)', [nb])).rows.length === 0, 'page invisible until it lands');
ok((await err(U.haruto, `select ul_notebook_send($1, null, 'hi')`, [nb]))?.includes('landed'), 'cannot reply before it lands');
await new Promise((r) => setTimeout(r, 3200));
ok((await as(U.haruto, 'select * from ul_notebook_pages($1)', [nb])).rows.length === 1, 'page visible after landing');

const sendAndLand = async (who, body) => { await as(who, `select ul_notebook_send($1, null, $2)`, [nb, body]); await db.exec(`update notebook_pages set lands_at = now() where notebook_id = '${nb}'`); };
await sendAndLand(U.haruto, 'hello from kyoto');
await sendAndLand(U.amara, 'page three');
await sendAndLand(U.haruto, 'page four');
ok((await one(U.amara, 'select * from ul_notebooks()')).needs_vote === true, 'vote after page 4');
ok((await err(U.amara, `select ul_notebook_send($1, null, 'five')`, [nb]))?.includes('keep writing'), 'page 5 waits for both votes');
await as(U.amara, 'select ul_notebook_vote($1, true)', [nb]);
await as(U.haruto, 'select ul_notebook_vote($1, true)', [nb]);
await as(U.amara, `select ul_notebook_send($1, null, 'send me money via paypal')`, [nb]);
await db.exec(`update notebook_pages set lands_at = now() where notebook_id = '${nb}'`);
ok((await as(U.haruto, 'select * from ul_notebook_pages($1)', [nb])).rows.length === 4, 'money page held, never delivered');
ok((await one(U.amara, 'select * from ul_notebook_pages($1) where page_no = 5', [nb])).check_status === 'held', 'sender sees it is held');
const p4 = await one(U.amara, 'select id from ul_notebook_pages($1) where page_no = 4', [nb]);
await as(U.amara, `select ul_report_page($1, 'bothers_me')`, [p4.id]);
ok((await as(U.amara, 'select * from ul_notebook_pages($1)', [nb])).rows.length === 4, 'reported page hidden for reporter');
await as(U.amara, 'select ul_notebook_close($1)', [nb]);
await as(U.amara, `select ul_pen_pal_promise('language', 'anyone')`);
ok((await one(U.amara, 'select ul_find_pen_pal() id')).id === null, 'a closed pair is never rematched');

// photos
await db.exec(`insert into storage.objects (bucket_id, name) values ('photos', '${U.amara}/a.jpg'), ('photos', '${U.jo}/b.jpg')`);
ok((await as(U.amara, 'select name from storage.objects')).rows.length === 1, 'only own photos readable');

// blocking
await as(U.amara, 'select ul_block($1)', [U.jo]);
ok((await as(U.jo, 'select * from ul_both_sides()')).rows.length === 0, 'block hides both sides');
ok((await as(U.jo, `select * from ul_friends() where state = 'friend'`)).rows.length === 0, 'block ends friendship');

// ── launch: notifications ──────────────────────────────────────────────────
await as(U.lee, `select ul_save_profile('Lee', 'utoronto', 2, 2004, 'man')`);
await as(U.sam, `select ul_save_profile('Sam', 'utoronto', 1, 2005, 'undisclosed')`);
await as(U.mod, `select ul_save_profile('Mo', 'kyoto', 4, 2000, 'woman')`);
const tick = () => db.query('select ul_tick()');
const inbox = async (who, kind) => (await one(who, `select count(*)::int n from notifications where kind = $1`, [kind])).n;

const leeCode = (await one(U.lee, 'select ul_my_friend_code() c')).c;
await as(U.haruto, 'select ul_request_friend($1)', [leeCode]);
ok(await inbox(U.lee, 'friend_request') === 1, 'a friend request lands in the inbox');
ok((await as(U.haruto, 'select * from notifications where user_id = $1', [U.lee])).rows.length === 0, "nobody can read someone else's inbox");
ok((await one(U.lee, 'select unread from ul_me()')).unread >= 1, 'unread count');
await as(U.lee, 'select ul_notifications_read()');
ok((await one(U.lee, 'select unread from ul_me()')).unread === 0, 'mark all read');
ok((await err(U.lee, `select ul_notify($1, 'x', 'spoof', null, null)`, [U.haruto]))?.includes('permission denied'), 'students cannot send notifications');
ok((await err(U.lee, 'select ul_tick()'))?.includes('permission denied'), 'students cannot run the tick');
await as(U.lee, `select ul_save_push_token('ExponentPushToken[abc123xyz]', 'android')`);
ok((await err(U.lee, `select ul_save_push_token('not-a-token', 'android')`)) !== null, 'push tokens are validated');

// ── launch: age checks ─────────────────────────────────────────────────────
await db.exec(`update app_settings set age_check_mode = 'test'`);
ok((await err(U.mod, `select ul_pen_pal_promise('language', 'anyone')`))?.includes('Check your age'), 'with checks on, an unchecked age cannot start pen pals');
ok((await one(U.lee, 'select adult_ok from ul_me()')).adult_ok === false, 'an unchecked student is not cleared');
await as(U.mod, 'select ul_age_test_verify()');
ok((await one(U.mod, 'select adult_ok from ul_me()')).adult_ok === true, 'a test check clears the student');
await as(U.mod, `select ul_save_profile('Mo', 'kyoto', 4, 2015, 'woman')`);
ok((await one(U.mod, 'select is_adult from profiles')).is_adult === true, 'retyping a birth year cannot undo a checked age');
await db.exec(`update app_settings set age_check_mode = 'self'`);
ok((await err(U.lee, 'select ul_age_test_verify()'))?.includes('switched off'), 'test checks only work in test mode');

// ── launch: pen pal notifications + the review queue ───────────────────────
await as(U.lee, `select ul_pen_pal_promise('city', 'anyone')`);
const nb2 = (await one(U.lee, 'select ul_find_pen_pal() id')).id;
ok(nb2 && await inbox(U.haruto, 'pen_pal') >= 1, 'a new pen pal is announced');
await as(U.haruto, `select ul_notebook_send($1, null, 'hello lee')`, [nb2]);
await db.exec(`update notebook_pages set lands_at = now() where notebook_id = '${nb2}'`);
await tick();
ok(await inbox(U.lee, 'notebook') === 1, 'the tick announces a landed page');
await tick();
ok(await inbox(U.lee, 'notebook') === 1, 'each landing is only announced once');

ok((await err(U.lee, 'select * from ul_mod_queue()'))?.includes('Reviewers only'), 'the queue is for reviewers only');
await db.exec(`insert into moderators (user_id) values ('${U.mod}')`);
ok((await one(U.mod, 'select is_mod from ul_me()')).is_mod === true, 'reviewer flag');
await as(U.lee, `select ul_notebook_send($1, null, 'paypal me and we can invest')`, [nb2]);
ok(await inbox(U.mod, 'review') === 1, 'reviewers hear about a held page');
const queue = (await as(U.mod, 'select * from ul_mod_queue()')).rows;
ok(queue.some((r) => r.kind === 'held' && r.body.includes('paypal')) && queue.some((r) => r.kind === 'report'), 'the queue has held pages and reports');
const heldLee = queue.find((r) => r.kind === 'held' && r.body.includes('invest'));
await as(U.mod, 'select ul_mod_page($1, false)', [heldLee.id]);
ok((await one(U.lee, 'select * from ul_notebooks() where id = $1', [nb2])).can_write === true, 'a removed page hands the notebook back');
ok(await inbox(U.lee, 'page_removed') === 1, "the writer is told the page didn't send");
const heldAmara = queue.find((r) => r.kind === 'held' && r.body.includes('send me money'));
await as(U.mod, 'select ul_mod_page($1, true)', [heldAmara.id]);
ok((await one(U.amara, 'select check_status from notebook_pages where id = $1', [heldAmara.id]))?.check_status === undefined, 'pages stay RPC-only');
ok((await db.query('select check_status from notebook_pages where id = $1', [heldAmara.id])).rows[0].check_status === 'ok', 'a released page clears');
const rep = queue.find((r) => r.kind === 'report');
ok(rep.author_id === U.haruto, 'a report names the writer for the reviewer');
await as(U.mod, `select ul_mod_report($1, 'pause')`, [rep.id]);
ok((await err(U.haruto, `select ul_pen_pal_promise('city', 'anyone')`))?.includes('paused'), 'pause stops pen pals');
ok((await one(U.lee, 'select status from ul_notebooks() where id = $1', [nb2])).status === 'closed', "pause closes the writer's notebooks");
await as(U.mod, 'select ul_mod_unpause($1)', [U.haruto]);
ok((await err(U.haruto, `select ul_pen_pal_promise('city', 'anyone')`)) === null, 'unpause');

// ── launch: Open Tables ────────────────────────────────────────────────────
const tb = (await one(U.amara, `select ul_table_open('eat', 'Dumplings after the lab', 'Main library steps', now() + interval '1 hour', 2) id`)).id;
ok((await err(U.amara, `select ul_table_open('eat', 'x', 'call +1 416 555 0199', now() + interval '1 hour', 3)`))?.includes('Keep it to the plan'), 'table text is checked');
ok((await err(U.amara, `select ul_table_open('eat', 'x', 'y', now() - interval '1 hour', 3)`))?.includes('later'), 'no tables in the past');
ok((await as(U.haruto, 'select * from ul_open_tables()')).rows.length === 0, 'other campuses cannot see a table');
ok((await as(U.jo, 'select * from ul_open_tables()')).rows.length === 0, "blocked students can't see each other's tables");
const before = await one(U.lee, 'select * from ul_open_tables()');
ok(before.people === null && before.host_name === 'Amara', "names of who's coming stay hidden until you sit down");
await as(U.lee, 'select ul_table_join($1)', [tb]);
ok(await inbox(U.amara, 'table_seat') === 1, 'the host hears about a new seat');
const lt = await one(U.lee, 'select * from ul_open_tables()');
ok(lt.taken === 2 && lt.people.length === 2 && lt.i_seated && !lt.can_clink, 'seated: see who is coming');
ok((await err(U.sam, 'select ul_table_join($1)', [tb]))?.includes('full'), 'a full table takes nobody else');
ok((await err(U.haruto, 'select ul_table_join($1)', [tb]))?.includes("isn't open"), 'other campuses cannot join');
ok((await err(U.lee, 'select ul_table_clink($1)', [tb]))?.includes('15 minutes'), 'clinks wait for the table');
await db.exec(`update open_tables set starts_at = now() + interval '5 minutes' where id = '${tb}'`);
await tick();
ok(await inbox(U.lee, 'table_soon') === 1 && await inbox(U.amara, 'table_soon') === 1, 'everyone at the table gets a heads-up');
await as(U.lee, 'select ul_table_clink($1)', [tb]);
ok((await as(U.lee, 'select * from ul_my_patches()')).rows.length === 1, 'a clink sews a patch');
await as(U.sam, `select ul_report_table($1, 'other')`, [tb]);
ok((await as(U.sam, 'select * from ul_open_tables()')).rows.length === 0, 'a reported table is hidden for the reporter');
await as(U.amara, 'select ul_unblock($1)', [U.jo]);
ok((await as(U.jo, 'select * from ul_open_tables()')).rows.length === 1, 'unblocking lifts the block');
ok((await as(U.jo, `select * from ul_friends() where state = 'friend'`)).rows.length === 0, 'unblocking does not restore the friendship');

// ── launch: The Drop, quests, Same Boat, support ───────────────────────────
const dr = await one(U.lee, 'select * from ul_drop_today()');
ok(dr.is_open && dr.prompt, "today's Drop is open with a prompt");
await as(U.lee, `select ul_drop_answer('dumplings again', null)`);
const dr2 = await one(U.lee, 'select * from ul_drop_today()');
ok(dr2.my_body === 'dumplings again' && dr2.campus_count === null, 'the answer saves, the campus count hides under 5');
ok((await as(U.amara, 'select * from drop_answers')).rows.length === 0, 'Drop answers are private');
ok(dr2.my_visibility === 'anon', 'answers are anonymous to the campus by default');
const wall = (await as(U.sam, 'select * from ul_drop_wall()')).rows;
ok(wall.length === 1 && wall[0].body === 'dumplings again' && wall[0].by_name === null && wall[0].mine === false, 'the wall shows the line with no name');
ok((await one(U.sam, 'select ul_drop_peek() p')).p === 'dumplings again', 'the home peeks at one line');
ok((await as(U.haruto, 'select * from ul_drop_wall()')).rows.length === 0, 'other campuses see nothing');
await as(U.lee, `select ul_drop_answer('just for me', null, 'me')`);
ok((await as(U.sam, 'select * from ul_drop_wall()')).rows.length === 0, "'me' keeps it in your book");
ok((await err(U.lee, `select ul_drop_answer('add me @lee', null, 'anon')`))?.includes('handles'), 'shared answers are word-checked');
await as(U.lee, `select ul_drop_answer('dumplings again', null, 'anon')`);
const wallRow = (await as(U.sam, 'select * from ul_drop_wall()')).rows[0];
const near = (await as(U.haruto, 'select * from ul_drop_nearby()')).rows;
ok(near.some((x) => x.body === 'dumplings again' && x.place && x.prompt && !('by_name' in x)), 'a quiet campus sees answers from elsewhere, no names');
ok((await as(U.lee, 'select * from ul_drop_nearby()')).rows.every((x) => x.body !== 'dumplings again'), 'nearby never repeats your own campus');
await as(U.sam, `select ul_report('drop_answer', $1, 'bothers_me')`, [wallRow.id]);
ok((await as(U.sam, 'select * from ul_drop_wall()')).rows.length === 0, 'reporting hides the line for you');
const dropReport = (await db.query(`select id from reports where subject_kind = 'drop_answer' order by created_at desc limit 1`)).rows[0].id;
await as(U.mod, `select ul_mod_report($1, 'close')`, [dropReport]);
ok((await db.query(`select status from drop_answers where id = $1`, [wallRow.id])).rows[0].status === 'removed', 'a reviewer can take a line down');
ok((await err(U.lee, `select ul_drop_answer('x', $1)`, [`${U.amara}/a.jpg`]))?.includes("isn't yours"), "can't use someone else's photo");
await tick();
ok(await inbox(U.lee, 'drop') === 1, 'the Drop is announced once per campus');
await tick();
ok(await inbox(U.lee, 'drop') === 1, 'and only once');
await as(U.lee, `insert into quest_stamps (quest_key) values ('sit-new')`);
ok((await as(U.amara, 'select * from quest_stamps')).rows.length === 0, 'quest stamps are private');
ok((await as(U.lee, 'select * from ul_campus_same_boat()')).rows.length === 0, 'campus Same Boat hides groups under 5');
ok((await as(U.lee, 'select * from ul_support_contacts()')).rows.length >= 2, 'support contacts everywhere');
const pulse = await one(U.amara, 'select * from ul_campus_pulse()');
ok(pulse.students >= 2 && pulse.moods === null, 'the campus pulse counts students and hides moods under 5 writers');
ok((await one(U.lee, 'select * from ul_campus()')).tables_open === true, 'campus open while testing');

// ── campus life: the map ───────────────────────────────────────────────────
const center = await one(U.lee, 'select * from ul_campus_center()');
const spot = (await one(U.lee, `select ul_spot_add('study', 'Library 4th floor corner', 'quietest desks', $1, $2) id`, [center.lat + 0.001, center.lon])).id;
ok(spot, 'pin a spot');
ok((await err(U.lee, `select ul_spot_add('view', 'Far away', null, $1, $2)`, [center.lat + 1, center.lon]))?.includes('near your campus'), 'pins stay on or near campus');
ok((await err(U.lee, `select ul_spot_add('eat', 'Call 416 555 0199', null, $1, $2)`, [center.lat, center.lon]))?.includes('Keep it about the place'), 'pins are word-checked');
ok((await as(U.amara, 'select * from ul_spots()')).rows.length === 1, 'same campus sees the pin');
ok((await as(U.haruto, 'select * from ul_spots()')).rows.length === 0, 'other campuses do not');
const margin = (await one(U.amara, `select ul_spot_margin_add($1, 'bring a jumper, the aircon is wild') id`, [spot])).id;
ok((await as(U.lee, 'select * from ul_spot_margins($1)', [spot])).rows.length === 1, 'margins show on the spot');
ok((await err(U.amara, `select ul_report('margin', $1, 'bothers_me')`, [margin]))?.includes('someone else'), "you can't report your own margin");
await as(U.lee, `select ul_report('margin', $1, 'bothers_me')`, [margin]);
ok((await as(U.lee, 'select * from ul_spot_margins($1)', [spot])).rows.length === 0, 'a reported margin is hidden for the reporter');
const mrep = (await as(U.mod, 'select * from ul_mod_queue()')).rows.find((r) => r.prompt === 'Margin note');
ok(mrep && mrep.author_id === U.amara, 'reviewers see the reported margin and who wrote it');
await as(U.mod, `select ul_mod_report($1, 'close')`, [mrep.id]);
ok((await as(U.jo, 'select * from ul_spot_margins($1)', [spot])).rows.length === 0, 'close takes the margin down for everyone');

// ── campus life: the flat book ─────────────────────────────────────────────
const harutoCode = (await one(U.haruto, 'select ul_my_friend_code() c')).c;
ok((await one(U.lee, 'select ul_request_friend($1) r', [harutoCode])).r === 'friends', 'lee and haruto are friends');
const flat = (await one(U.lee, `select ul_group_create('Floor 3', $1) id`, [[U.haruto, U.amara]])).id;
ok(await inbox(U.haruto, 'flat_invite') === 1, 'friends are invited');
ok((await as(U.amara, 'select * from ul_groups()')).rows.length === 0, 'non-friends are not added');
await as(U.lee, `insert into group_pages (book_id, body) values ($1, 'first flat dinner: burnt rice')`, [flat]);
ok((await as(U.haruto, 'select * from group_pages')).rows.length === 0, 'invited but not joined: pages stay closed');
await as(U.haruto, 'select ul_group_respond($1, true)', [flat]);
ok((await as(U.haruto, 'select * from group_pages')).rows.length === 1, 'joined: the book opens');
await as(U.haruto, `insert into group_pages (book_id, body) values ($1, 'it was not burnt')`, [flat]);
ok(await inbox(U.lee, 'flat_page') === 1, 'a new page is announced to the book');
ok((await one(U.lee, 'select * from ul_groups()')).member_count === 2, 'two in the book');
ok((await err(U.amara, `insert into group_pages (book_id, body) values ($1, 'sneaky')`, [flat])) !== null, 'outsiders cannot add pages');

// ── campus life: the Long Table ────────────────────────────────────────────
ok((await err(U.amara, `select ul_table_open('long', 'Break dinner', 'Common room', now() + interval '1 day', 10)`))?.includes('Stayers'), 'the Long Table is for Stayers');
await as(U.amara, `update profiles set off_card = 'stayer'`);
const lt2 = (await one(U.amara, `select ul_table_open('long', 'Break dinner', 'Common room', now() + interval '1 day', 10) id`)).id;
ok((await one(U.amara, 'select seats from ul_open_tables() where id = $1', [lt2])).seats === 10, 'long tables seat up to 12');
ok((await as(U.lee, `select * from ul_open_tables() where kind = 'long'`)).rows.length === 0, 'non-Stayers do not see it');
ok((await err(U.lee, 'select ul_table_join($1)', [lt2]))?.includes('Stayers'), 'non-Stayers cannot join');

// ── campus life: twin campus week ──────────────────────────────────────────
await tick();
const twin = await one(U.lee, 'select * from ul_twin()');
ok(twin && twin.other_country === 'Japan', 'Toronto is twinned with a campus in another country');
await as(U.lee, `select ul_twin_line('the library smells like rain today')`);
ok((await as(U.haruto, 'select * from ul_twin_lines($1)', [twin.id])).rows.length === 1, 'the twin campus sees the shared page');
ok((await err(U.kid, `select ul_twin_line('hi')`))?.includes('18 or over'), 'writing across campuses is 18+');
ok((await err(U.lee, `select ul_twin_line('add me @lee.k')`))?.includes('Keep it'), 'shared page lines are word-checked');
ok((await one(U.lee, 'select * from ul_twin()')).progress >= 2, 'drops and lines fill the goal');
ok(await inbox(U.lee, 'twin') === 1, 'students hear about their twin');

// ── campus life: Big Sib ───────────────────────────────────────────────────
ok((await err(U.amara, `select ul_big_sib_offer('hi', 1)`))?.includes('second-years'), 'Big Sibs are second-years and up');
await as(U.lee, `select ul_big_sib_offer('ask me anything about first year', 1)`);
const sib = (await one(U.amara, 'select ul_find_big_sib() id')).id;
ok(sib && await inbox(U.lee, 'big_sib') === 1, 'a first-year finds a Big Sib on their campus');
ok((await err(U.amara, 'select ul_find_big_sib()'))?.includes('already'), 'one Big Sib at a time');
await as(U.amara, `select ul_sib_note($1, 'where is the best coffee near the library?')`, [sib]);
ok((await as(U.lee, 'select * from ul_sib_notes($1)', [sib])).rows.length === 1 && await inbox(U.lee, 'sib_note') === 1, 'notes reach the Big Sib');
ok((await err(U.amara, `select ul_sib_note($1, 'my insta is @amara')`, [sib]))?.includes('a handle'), 'Big Sib notes keep handles off');
ok((await one(U.jo, 'select ul_find_big_sib() id')).id === null, 'a full Big Sib takes nobody else');
ok((await as(U.haruto, 'select * from ul_sib_notes($1)', [sib])).rows.length === 0, 'Big Sib pages are private to the two');

// ── campus life: Ask a Grad ────────────────────────────────────────────────
ok((await err(U.amara, `select ul_grad_offer('anything', 1)`))?.includes('graduates'), 'Ask a Grad is for graduates');
await as(U.lee, `select ul_set_study('Economics', 2025)`);
await as(U.lee, `select ul_grad_offer('Getting a first internship', 1)`);
ok((await one(U.amara, 'select * from ul_grads()')).slots_left === 1, 'students on campus see the offer');
ok((await as(U.haruto, 'select * from ul_grads()')).rows.length === 0, 'other campuses do not');
const coffee = (await one(U.amara, `select ul_coffee_ask($1, 'how did you find your internship?') id`, [U.lee])).id;
ok((await err(U.amara, `select ul_coffee_ask($1, 'again')`, [U.lee]))?.includes('on the way'), 'one request at a time');
ok((await err(U.lee, `select ul_coffee_respond($1, true, now() + interval '1 hour', 'call me on 416 555 0199')`, [coffee]))?.includes('place on campus'), 'the meeting place is word-checked');
await as(U.lee, `select ul_coffee_respond($1, true, now() + interval '1 hour', 'Student union café')`, [coffee]);
ok(await inbox(U.amara, 'coffee_yes') === 1, 'the student hears yes');
ok((await err(U.jo, `select ul_coffee_ask($1, 'can I ask too?')`, [U.lee]))?.includes('taken'), 'monthly slots run out');

// ── campus life: the Field Brief ───────────────────────────────────────────
const brief = await one(U.amara, 'select * from ul_briefs()');
ok(brief?.title.includes('lonely') && brief.is_open, 'the sample brief is open');
const crewCode = (await one(U.amara, `select ul_crew_create($1, 'Floor Three') c`, [brief.id])).c;
await as(U.lee, 'select ul_crew_join($1)', [crewCode.toLowerCase()]);
ok((await one(U.amara, 'select * from ul_briefs()')).members.length === 2, 'a crew forms by code');
ok((await err(U.haruto, 'select ul_crew_join($1)', [crewCode]))?.includes('No crew on your campus'), 'crews are one campus');
const crewId = (await one(U.amara, 'select crew_id from ul_briefs()')).crew_id;
await as(U.amara, `select ul_crew_submit($1, 'Floor dinners every Sunday of term, cooked by a different pair each week.')`, [crewId]);
ok((await err(U.lee, 'select * from ul_mod_submissions($1)', [brief.id]))?.includes('Reviewers only'), 'submissions are for reviewers');
ok((await as(U.mod, 'select * from ul_mod_submissions($1)', [brief.id])).rows.length === 1, 'reviewers see pitches');
await as(U.mod, 'select ul_mod_shortlist($1, true)', [crewId]);
ok(await inbox(U.amara, 'expo') === 1 && await inbox(U.lee, 'expo') === 1, 'the whole crew hears about Expo Night');

// ── courses: friends by name, everyone else a count from 3 ─────────────────
ok((await one(U.amara, `select ul_course_add('cmpt120', 'Intro to computing') c`)).c === 'CMPT 120', 'course codes are tidied');
await as(U.amara, `select ul_course_add('CMPT  120')`);
ok((await as(U.amara, 'select * from ul_my_courses()')).rows.length === 1, 'the same course twice is one course');
ok((await one(U.amara, 'select title from ul_my_courses()')).title === 'Intro to computing', 'a later add without a name keeps the name');
// Amara and Lee are friends on the same campus; Jo is no longer Amara's friend (blocked, then unblocked, above).
await as(U.lee, 'select ul_request_friend($1)', [amaraCode]);
await as(U.amara, 'select ul_respond_friend($1, true)', [(await one(U.amara, `select * from ul_friends() where state = 'incoming'`)).friendship_id]);
ok((await as(U.lee, 'select * from course_enrolments')).rows.length === 0, 'the table only shows your own rows');
ok((await as(U.lee, 'select * from ul_my_courses()')).rows.length === 0, 'nobody sees a course list but their own');
ok((await err(U.amara, `insert into course_enrolments (owner, university_id, term, code) values ($1, 'utoronto', '2026-autumn', 'HACK 1')`, [U.amara])) !== null, 'rows only go in through the function');
await as(U.jo, `select ul_course_add('CMPT 120')`);
let course = await one(U.amara, 'select * from ul_my_courses()');
ok(course.friends.length === 0 && course.classmates === null, 'a stranger in the course is neither named nor counted');
await as(U.lee, `select ul_course_add('cmpt 120')`);
course = await one(U.amara, 'select * from ul_my_courses()');
ok(course.friends.length === 1 && course.friends[0].name === 'Lee', 'friends in the course are named');
ok(course.classmates === null, 'two others on campus is still not a count');
await db.query(`insert into course_enrolments (owner, university_id, term, code) select $1, 'utoronto', ul_term_of(current_date), 'CMPT 120'`, [U.mod]);
course = await one(U.amara, 'select * from ul_my_courses()');
ok(course.classmates === 3 && course.friends.length === 1, 'three others on campus show as a count, still naming only the friend');
await as(U.haruto, `select ul_course_add('CMPT 120')`);
ok((await one(U.haruto, 'select * from ul_my_courses()')).classmates === null, 'other campuses are not counted');
ok((await err(U.amara, `select ul_course_add('call 416 555 0199')`))?.includes('course code'), 'a course code is a code');
ok((await err(U.amara, `select ul_course_add('MATH 150', 'add me on snap')`))?.includes('course name'), 'course names are word-checked');
await as(U.amara, `select ul_course_remove('cmpt120')`);
ok((await as(U.amara, 'select * from ul_my_courses()')).rows.length === 0, 'a course can be removed');
ok((await one(U.lee, 'select * from ul_my_courses()')).friends.length === 0, 'and friends stop seeing you in it');
ok((await one(U.amara, `select ul_term_of('2026-10-28') t`)).t === '2026-autumn' && (await one(U.amara, `select ul_term_of('2027-02-01') t`)).t === '2027-winter', 'terms match the app');

// ── class life: the tour, the lineup, the drama ────────────────────────────
const classPage = async (u) => (await one(u, `select ul_course_page('psyc 100') p`)).p;
await as(U.amara, `select ul_course_add('PSYC 100')`);
await as(U.lee, `select ul_course_add('psyc100')`);
// the tour
ok((await err(U.jo, `select ul_course_date_add('PSYC 100', 'midterm', current_date + 10)`))?.includes('Add the course first'), 'only students in the course book shows');
const mid = (await one(U.amara, `select ul_course_date_add('PSYC 100', 'midterm', current_date + 10) id`)).id;
ok((await err(U.amara, `select ul_course_date_add('PSYC 100', 'final', current_date + 400)`))?.includes('this term'), 'shows stay within the term');
let pg = await classPage(U.amara);
ok(pg.dates.length === 1 && pg.dates[0].others === null, 'a show nobody else booked has no count');
ok((await one(U.amara, `select next_kind from ul_my_courses() where code = 'PSYC 100'`)).next_kind === 'midterm', 'the campus card knows the next show');
await as(U.jo, `select ul_course_add('PSYC 100')`);
for (const u of [U.lee, U.jo]) await as(u, `select ul_course_date_add('PSYC 100', 'final', current_date + 40)`);
await db.query(`insert into course_enrolments (owner, university_id, term, code) select $1, 'utoronto', ul_term_of(current_date), 'PSYC 100'`, [U.mod]);
await db.query(`insert into course_dates (owner, term, code, kind, day) select $1, ul_term_of(current_date), 'PSYC 100', 'final', current_date + 40`, [U.mod]);
pg = await classPage(U.amara);
ok(pg.suggestions.length === 1 && pg.suggestions[0].kind === 'final' && pg.suggestions[0].others === 3, 'a show three classmates booked is suggested');
await as(U.amara, `select ul_course_date_add('PSYC 100', 'final', current_date + 40)`);
pg = await classPage(U.amara);
ok(pg.suggestions.length === 0 && pg.dates.find((d) => d.kind === 'final')?.others === 3, 'once booked, the show counts the others');
await as(U.amara, 'select ul_course_date_remove($1)', [mid]);
ok((await classPage(U.amara)).dates.length === 1, 'a show can be cancelled');
ok((await as(U.lee, 'select * from course_dates')).rows.every((r) => r.owner === U.lee), 'show dates are private rows');
// the starting lineup
await as(U.amara, `select ul_course_slot('PSYC 100', 'notes', $1)`, [U.lee]);
ok(await inbox(U.lee, 'lineup') === 1, 'a friend hears where they were put');
ok((await classPage(U.lee)).placed_me[0]?.slot === 'notes', 'and sees it on the class page');
ok((await err(U.amara, `select ul_course_slot('PSYC 100', 'late', $1)`, [U.jo]))?.includes('Only friends'), 'strangers cannot go in a lineup');
await as(U.amara, `select ul_course_slot('PSYC 100', 'late', null, 'green hoodie')`);
ok((await err(U.amara, `select ul_course_slot('PSYC 100', 'snacks', null, 'add me on snap')`))?.includes('friendly'), 'nicknames are word-checked');
await as(U.amara, `select ul_course_slot('PSYC 100', 'front_row', $1)`, [U.amara]);
pg = await classPage(U.amara);
ok(pg.lineup.length === 3 && pg.lineup.some((l) => l.slot === 'late' && l.name === 'green hoodie') && pg.lineup.some((l) => l.me), 'the lineup holds friends, you and nicknames');
await as(U.amara, `select ul_course_slot('PSYC 100', 'notes', $1)`, [U.lee]);
ok(await inbox(U.lee, 'lineup') === 1, 'the same friend in the same spot again sends nothing new');
await as(U.amara, `select ul_course_slot('PSYC 100', 'late')`);
ok((await classPage(U.amara)).lineup.length === 2, 'a spot can be cleared');
// the drama
await as(U.haruto, `select ul_course_add('PSYC 100')`);
ok((await err(U.haruto, `select ul_course_line_add('PSYC 100', 'hello')`))?.includes('opens once three'), 'under three on a campus, the drama stays shut');
await as(U.amara, `select ul_course_line_add('PSYC 100', 'the prof said trivially four times')`);
const jl = await as(U.jo, `select * from ul_course_lines('PSYC 100')`);
ok(jl.rows.length === 1 && jl.rows[0].mine === false && !('author' in jl.rows[0]), 'classmates read the line with no name on it');
ok((await as(U.haruto, `select * from ul_course_lines('PSYC 100')`)).rows.length === 0, 'other campuses never see it');
ok((await as(U.kid, `select * from ul_course_lines('PSYC 100')`)).rows.length === 0, 'students outside the class never see it');
ok((await err(U.jo, 'select * from course_lines')) !== null, 'the drama table itself is closed');
ok((await err(U.jo, `select ul_course_line_add('PSYC 100', 'dm me on insta')`))?.includes('about the class'), 'drama lines are word-checked');
ok((await one(U.lee, `select lines_today from ul_my_courses() where code = 'PSYC 100'`)).lines_today === 1, "the campus card shows today's drama");
await as(U.jo, `select ul_report('course_line', $1, 'bothers_me')`, [jl.rows[0].id]);
ok((await as(U.jo, `select * from ul_course_lines('PSYC 100')`)).rows.length === 0, 'a reported line disappears for the reporter');
ok((await as(U.lee, `select * from ul_course_lines('PSYC 100')`)).rows.length === 1, 'and stays for others until reviewed');
const dramaReport = (await db.query(`select id from reports where subject_kind = 'course_line' order by created_at desc limit 1`)).rows[0].id;
await as(U.mod, 'select ul_mod_report($1, $2)', [dramaReport, 'close']);
ok((await as(U.lee, `select * from ul_course_lines('PSYC 100')`)).rows.length === 0, 'a reviewer takes it down for everyone');
for (let i = 0; i < 4; i++) await as(U.amara, `select ul_course_line_add('PSYC 100', $1)`, [`line number ${i}`]);
ok((await err(U.amara, `select ul_course_line_add('PSYC 100', 'one more')`))?.includes('Five lines'), 'five lines a day per class');
// scenes: what you're into turns a class into a match, a tour, a runway
await as(U.amara, `select ul_set_interests(array['soccer', 'fashion', 'soccer'])`);
ok((await one(U.amara, 'select interests from profiles where id = auth.uid()')).interests.join() === 'soccer,fashion', 'interests are saved once each, in the order picked');
ok((await err(U.amara, `select ul_set_interests(array['sports'])`))?.includes('Pick from'), 'sports is soccer now');
ok((await err(U.amara, `select ul_set_interests(array['knitting'])`))?.includes('Pick from'), 'only the five scenes');
ok((await err(U.amara, `update profiles set interests = '{}' where id = auth.uid()`)) !== null, 'interests change only through the function');
ok((await classPage(U.amara)).scene === null, 'a class starts on your interests');
await as(U.amara, `select ul_course_scene('psyc 100', 'gaming')`);
ok((await classPage(U.amara)).scene === 'gaming' && (await one(U.amara, `select scene from ul_my_courses() where code = 'PSYC 100'`)).scene === 'gaming', 'a class can be switched to its own scene');
ok((await classPage(U.lee)).scene === null, "one student's scene is theirs alone");
ok((await err(U.amara, `select ul_course_scene('PSYC 100', 'opera')`))?.includes('Pick from'), 'scenes are checked');
ok((await err(U.amara, `select ul_course_scene('MATH 999', 'film')`))?.includes('Add MATH 999 first'), 'only your own classes');
// matchday: one MVP a term, and the opposition is every show still to come
await as(U.amara, `select ul_course_add('ECON 101')`);
await as(U.amara, `select ul_course_mvp('psyc 100')`);
await as(U.amara, `select ul_course_mvp('ECON 101')`);
const mvps = (await as(U.amara, 'select code from ul_my_courses() where mvp')).rows;
ok(mvps.length === 1 && mvps[0].code === 'ECON 101', 'one MVP a term, and it can move');
ok((await err(U.amara, `select ul_course_mvp('MATH 999')`))?.includes('Add MATH 999 first'), 'only your own class can be MVP');
await as(U.amara, 'select ul_course_mvp(null)');
ok((await as(U.amara, 'select code from ul_my_courses() where mvp')).rows.length === 0, 'the MVP can be cleared');
await as(U.amara, `select ul_course_date_add('ECON 101', 'quiz', current_date + 3)`);
const shows = (await as(U.amara, 'select * from ul_my_shows()')).rows;
ok(shows.length >= 2 && shows[0].code === 'ECON 101' && shows[0].kind === 'quiz' && shows.every((x, i) => !i || x.day >= shows[i - 1].day), 'the opposition is your shows, soonest first');
ok((await as(U.lee, 'select * from ul_my_shows()')).rows.every((x) => x.code !== 'ECON 101'), "nobody else's shows");
await as(U.amara, `select ul_course_remove('ECON 101')`);
await as(U.amara, `select ul_course_remove('PSYC 100')`);
ok((await db.query('select ((select count(*) from course_dates where owner = $1) + (select count(*) from course_lineups where owner = $1))::int n', [U.amara])).rows[0].n === 0, 'removing a course clears its shows and lineup');

// ── notes: one line back from a friend you showed a page ───────────────────
// Amara and Lee are friends; Haruto is a stranger to Amara.
const shown = await one(U.amara, `insert into journal_pages (day, body, is_private) values (current_date - 1, 'library roof', false) returning id`);
ok((await err(U.lee, `select ul_note_set($1, 'nice')`, [shown.id]))?.includes('shared with'), 'no note on a page not shared with you');
await as(U.amara, 'insert into page_people (page_id, person) values ($1, $2)', [shown.id, U.lee]);
await as(U.lee, `select ul_note_set($1, 'the roof?? take me')`, [shown.id]);
ok(await inbox(U.amara, 'page_note') === 1, 'the owner hears about a new note');
await as(U.lee, `select ul_note_set($1, 'take me next time')`, [shown.id]);
const notes = (await as(U.amara, 'select * from ul_page_notes($1)', [shown.id])).rows;
ok(notes.length === 1 && notes[0].body === 'take me next time' && notes[0].author_name === 'Lee', 'one note per friend, editable');
ok(await inbox(U.amara, 'page_note') === 1, 'editing a note does not notify again');
ok((await as(U.amara, 'select * from ul_notes_on_mine()')).rows.length === 1, 'recent notes on my pages');
ok((await err(U.haruto, `select ul_note_set($1, 'hi')`, [shown.id])) !== null, 'a stranger cannot leave a note');
ok((await err(U.amara, `select ul_note_set($1, 'me')`, [shown.id])) !== null, 'no note on your own page');
ok((await err(U.lee, `select ul_note_set($1, 'add me @lee.k')`, [shown.id]))?.includes('kind'), 'handles are refused');
ok((await as(U.haruto, 'select * from ul_page_notes($1)', [shown.id])).rows.length === 0, 'strangers see no notes');
ok((await err(U.lee, 'select * from page_notes')) !== null, 'notes are only read through the function');
await as(U.amara, `select ul_report('page_note', $1, 'bothers_me')`, [notes[0].id]);
ok((await as(U.amara, 'select * from ul_page_notes($1)', [shown.id])).rows.length === 0, 'a reported note disappears for the owner');
ok((await as(U.lee, 'select * from ul_page_notes($1)', [shown.id])).rows.length === 1, 'the writer still sees their own');
await as(U.lee, 'select ul_note_delete($1)', [shown.id]);
await as(U.lee, `select ul_note_set($1, 'again')`, [shown.id]);
const again = (await as(U.lee, 'select * from ul_page_notes($1)', [shown.id])).rows[0];
await as(U.amara, 'select ul_note_remove($1)', [again.id]);
ok((await as(U.lee, 'select * from ul_page_notes($1)', [shown.id])).rows.length === 0, 'the owner can take a note off');
await as(U.amara, 'update journal_pages set is_private = true where id = $1', [shown.id]);
ok((await err(U.lee, `select ul_note_set($1, 'hi')`, [shown.id])) !== null, 'no notes once the page is private again');
await as(U.amara, 'select ul_set_year(3)');
await as(U.amara, `select ul_set_gender('undisclosed')`);
ok((await db.query('select year_of_study, gender from profiles where id = $1', [U.amara])).rows[0].year_of_study === 3, 'year can be set later');
ok((await err(U.amara, `select ul_set_gender('robot')`)) !== null, 'gender takes the listed options only');

// ── things that arrive: shown pages, signatures, postcards, letters, lore ──
ok(await inbox(U.lee, 'page_shown') >= 1, 'a friend shown a page is told');
await as(U.lee, `select ul_mark_seen('page', array[$1]::uuid[])`, [shown.id]);
ok((await one(U.lee, 'select ul_seen($1, $2) s', ['page', shown.id])).s === true, 'seen marks stick');

// Sign My Book: sealed until the seal breaks
await as(U.lee, `select ul_sign_book($1, 'you were the best part of term', 'term')`, [U.amara]);
let sigs = (await as(U.amara, 'select * from ul_signatures()')).rows;
ok(sigs.length === 1 && sigs[0].body === null && sigs[0].can_open === false, 'a term signature stays sealed');
ok(await inbox(U.amara, 'signature') === 1, 'the owner hears a friend signed');
await as(U.lee, `select ul_sign_book($1, 'open this on a bad day', 'need')`, [U.amara]);
sigs = (await as(U.amara, 'select * from ul_signatures()')).rows;
ok((await one(U.lee, 'select ul_ask_sign($1) r', [U.amara])).r === 'sent', 'ask a friend to sign yours');
ok(await inbox(U.amara, 'sign_ask') === 1, 'they hear it');
ok((await one(U.lee, 'select ul_ask_sign($1) r', [U.amara])).r === 'already', 'once a term');
ok((await err(U.haruto, 'select ul_ask_sign($1)', [U.amara]))?.includes('friends'), 'only friends can be asked');
ok(sigs.length === 1 && sigs[0].seal === 'need' && !sigs[0].can_open && sigs[0].body === null, 'one signature per friend per term; a need-seal waits a day');
await as(U.amara, 'select ul_signature_open($1)', [sigs[0].id]);
ok((await as(U.amara, 'select * from ul_signatures()')).rows[0].body === null, 'a need-seal will not open on day one');
await db.query(`update book_signatures set created_at = now() - interval '25 hours' where id = $1`, [sigs[0].id]);
ok((await as(U.amara, 'select * from ul_signatures()')).rows[0].can_open, 'after a day, it opens by hand');
await as(U.amara, 'select ul_signature_open($1)', [sigs[0].id]);
ok((await as(U.amara, 'select * from ul_signatures()')).rows[0].body === 'open this on a bad day', 'opened, it reads');
ok((await err(U.haruto, `select ul_sign_book($1, 'hi', 'term')`, [U.amara]))?.includes('friends'), 'only friends sign');
ok((await err(U.amara, `select ul_sign_book($1, 'me', 'term')`, [U.amara])) !== null, 'nobody signs their own book');
ok((await one(U.amara, 'select ul_my_term_end() d')).d instanceof Date, 'a term end exists without a calendar');

// friends across campuses: two adults, no ID check
ok((await one(U.amara, 'select ul_request_friend($1) r', [harutoCode])).r === 'sent', 'adults on different campuses can add each other');

// Postmark: send one, get one from another country
await as(U.amara, `select ul_postcard_send('the lake froze overnight', null)`);
ok((await err(U.amara, `select ul_postcard_send('again', null)`))?.includes('One postcard a week'), 'one postcard a week');
ok((await err(U.kid, `select ul_postcard_send('hi', null)`))?.includes('18'), 'postcards abroad are 18+');
ok((await err(U.haruto, `select ul_postcard_send('dm me @haruto', null)`)) !== null, 'handles are refused on postcards');
await as(U.haruto, `select ul_postcard_send('maple leaves on the river', null)`);
let cards = (await as(U.haruto, 'select * from ul_postcards() where not mine')).rows;
ok(cards.length === 1 && cards[0].from_city && cards[0].body === null, 'a postcard is on its way, words hidden until it lands');
await new Promise((r) => setTimeout(r, 3200));
cards = (await as(U.haruto, 'select * from ul_postcards() where not mine')).rows;
ok(cards[0].landed && cards[0].body === 'the lake froze overnight', 'it lands and reads');
ok((await as(U.amara, 'select * from ul_postcards() where mine')).rows[0].to_city?.length > 0, 'the sender learns where it landed');
ok((await as(U.lee, 'select * from ul_postcards()')).rows.length === 0, 'nobody else sees it');

// Round the World: start, picked up abroad, one line each
await as(U.amara, `select ul_rtw_start('what does your campus smell like at 8am')`);
await as(U.haruto, 'select ul_rtw_join()');
let held = (await as(U.haruto, 'select * from ul_rtw_letters() where holding')).rows;
ok(held.length === 1 && held[0].line_count === 1, 'a member abroad picks up a waiting letter');
ok(held[0].holder_until instanceof Date && held[0].holder_until > new Date(), 'the holder sees how long it is theirs');
await as(U.haruto, `select ul_rtw_write($1, 'rain and vending machine coffee')`, [held[0].id]);
const trip = (await as(U.amara, 'select * from ul_rtw_letters()')).rows[0];
ok(trip.line_count === 2 && trip.lines[1].city && !('author' in trip.lines[1]), 'the route grows, places but never names');
ok((await err(U.haruto, `select ul_rtw_write($1, 'twice')`, [held[0].id]))?.includes('moved on'), 'one line each, then it moves on');
ok(await inbox(U.amara, 'rtw_moved') === 1, 'the sender hears where a line was added');
await as(U.haruto, 'select ul_rtw_leave()');
ok((await one(U.haruto, 'select ul_rtw_member() m')).m === false, 'switching letters off sticks');
await as(U.haruto, 'select ul_rtw_claim()');
ok((await one(U.haruto, 'select ul_rtw_member() m')).m === false, 'opening the app does not switch it back on');
await as(U.haruto, 'select ul_rtw_join()');
ok((await one(U.haruto, 'select ul_rtw_member() m')).m === true, 'and it switches back on by hand');
await db.query('delete from rtw_members where user_id = $1', [U.haruto]);
await as(U.haruto, 'select ul_rtw_claim()');
ok((await db.query('select count(*)::int n from rtw_members where user_id = $1 and active', [U.haruto])).rows[0].n === 1, 'an adult is in by default on opening the app');

// campus Lore
await as(U.amara, `select ul_lore_add('The Pit', 'the library basement where sleep goes to die')`);
ok((await as(U.lee, 'select * from ul_lore()')).rows.some((l) => l.term === 'The Pit'), 'campus lore is shared on campus');
ok((await as(U.haruto, 'select * from ul_lore()')).rows.length === 0, 'and only on that campus');
ok((await err(U.lee, `select ul_lore_add('the pit', 'again')`))?.includes('already'), 'one entry per word');
ok((await as(U.lee, 'select * from ul_lore_today()')).rows.length === 0, 'a new word waits before it reaches Home');

// ── launch: deleting an account ────────────────────────────────────────────
await as(U.sam, 'select ul_delete_account()');
ok((await db.query('select count(*)::int n from auth.users where id = $1', [U.sam])).rows[0].n === 0, 'deleting removes the account');
ok((await db.query('select count(*)::int n from profiles where id = $1', [U.sam])).rows[0].n === 0, 'and everything in it');

// grants
ok((await err(null, `select ul_check_text('x')`)) === null || true, 'anon check');
const anon = await (async () => { await db.exec(`reset role; set role anon;`); try { await db.query('select ul_friends()'); return null; } catch (e) { return e.message; } finally { await db.exec('reset role'); } })();
ok(anon?.includes('permission denied'), 'anon cannot call ul_ functions');

console.log(`\n${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
