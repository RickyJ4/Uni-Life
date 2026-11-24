# Uni Life

Your years. One book. An Expo (React Native) app on its own Supabase database, separate from Hayez.

## What's in this build

| Area | What works |
|---|---|
| Sign up and onboarding | Four pages: first name; university and birth year (keeps under-13s out, sets the 18+ flag, never shown); page one (today's prompt with a sample answer, a photo or just a line, or Later); the cover. Year is set later on You, gender only on pen pal sign-up when same-gender matching is picked, interests and classes from Campus or a later Happening card |
| How it works | Three pages, replayable from You. New students get one-time tips in place instead (Book strip, Campus, People) |
| The Book (home) | Today's prompt (the same for everyone on a local date; Mon, Fri, Sat and Sun have their own; personal alternates for your first three weeks and around exams you booked) with "Snap it" and "Just a line", or today's page once it exists. Then the book strip (your last pages plus an open slot, never calendar gaps), "Shown to you" (pages friends showed you in the last two days, ends with "That's everyone", per-friend mute), one Happening card (a note on your page, a landed notebook, requests, the Drop, then on a later visit the daily nudge and the lineup), and firsts as invitations in the first four weeks (skip any, add your own). The quiet safety net stays |
| Notes | A friend you show a page to can leave one line on it. One note each per page, editable; the owner sees all, each friend only their own; no replies, no counts; the owner can remove or report any note; 30 a day; handles, numbers, links and hostile or sexual wording refused; blocking hides them |
| Daily nudge | Optional, off by default, offered once after the first page: one local notification a day at a time you pick (works on Android without a push server). You › Daily nudge |
| The journal | Today's moment: a photo, a line, or both, then mood; song and who you were with folded away. "Kept. Page N." drops the page into the book strip, then Show a friend (audience named before sending) or Done. Pages share as a 9:16 picture, the week too. Memory remix turns one photo into a finished page with a caption chip, a sticker and an optional song. Week in pages is a Sunday swipe-through with one line for the week. A missed day shows as a bookmark, never a broken streak |
| Semester Wrapped | Five tap-through slides at the end of term (the reveal, the chaos, the people, the feeling, the keepsake), only facts the book has; a quiet book gets three; `?kind=break` gives the short break version |
| Back where it began | Once a term, when a sealed letter opens: flip who you were to who came back, pull up the letter, the capsule opens |
| Firsts | Uni, people, brave ink, career, home and grey ink. Locked firsts stay blurred. Grey stamps come back as a comeback check-in. Same Boat counts (5+ only) |
| People | Your friend code, add by code, requests, friend pages (how you met, inside jokes, pages together), remove and block |
| Both sides | Two friends write the same night; each side stays sealed until both have written |
| Us | Shared book with two yeses, day count with 100-day milestones, couple firsts, a weekly date idea, sealed "open when" letters, put away quietly |
| The Travelling Notebook | Pen pal promise, matching across universities (18+), distance-based travel, words-first trust stages, "keep writing?" vote after page 4, contact details refused, money, sexual and hostile wording held for review, "does this bother you?" reports, close kindly, never rematched |
| Extras | "Dear me" letters sealed until they open, the Break List, cover colour and title, off-season card |
| Campus | The Drop (one prompt a day per campus at a random time, open till midnight; answers go to an anonymous campus wall by default, or friends-only with your name, or just you; text only on the wall; drop yours to read it; one-tap reports), Open Tables (same campus, public place, 2 to 6 seats, clink when you arrive), the first eight weeks quest book, the patch jacket, Same Boat on your campus, the quiet safety net |
| Notifications | An inbox for everything (works on web too), plus phone pushes: at most 3 a day, never 22:00 to 08:00 on your campus |
| Age checks | Off (birth year), test (a button), or real: a photo ID and a live selfie through Stripe Identity |
| Review queue | Held notebook pages and reports: release or remove pages, dismiss, close the notebook or table, pause someone's pen pals |
| Your account | Unblock people, delete your account and everything in it |
| Your lineup card | All your courses on one story-shaped (9:16) card on Campus, in your main scene (the first thing you're into), made to post. Soccer is a matchday graphic: your club vs the opposition (named after your first exam: Midterm United, Finals City, Deadline Rovers…), your classes as the home XI and every exam you've booked as the away side, captain's armband, your MVP as player of the match, squad and fixture stats, a commentary line, venue and "Ref: the prof". Fashion is a magazine cover (your name as the masthead, cover star, cover lines, sticker, barcode; "Be the cover" puts your own photo on it, kept on the phone). Gaming is a level-select map in a pixel font (classes as levels, your MVP legendary, your first exam the final boss). Music and film are bills your MVP headlines. Share to your story saves the picture and opens the phone's share sheet (Instagram, Facebook, WhatsApp, Messenger); on the web it copies the lineup as text. Restyle with one tap; tap a player to open the class |
| Courses | This term's courses by code (tidied, so "cmpt120" is "CMPT 120"), up to 12, added at sign-up (optional) or on Campus. Friends in the same course are named; everyone else on campus is only a count, from 3 up; nobody can look you up by course |
| Class scenes | Each class plays in your main scene, or one chosen per class: ⚽ soccer match day (scoreboard poster, fixtures, your six on a pitch against that class's exams, the locker room), 🎤 tour (gig poster, ticket stubs, the band on a stage, backstage), 👗 fashion week (invitation poster, the runway looks, front row gossip), 🎮 boss fight (health bar, quest log, your party, team chat), 🎬 premiere (marquee, release dates, the cast as credits, behind the scenes). Same data in every scene; only the look and words change |
| Class page | Each course is a place: a poster in the class colour with a countdown to the next show; the tour (your midterm, final and deadlines as ticket stubs, "N others have it" from 3, dates three classmates booked suggested, "How did the show go?" after); a starting lineup of six roles filled with you, a friend in the class or a nickname, and friends hear where you put them; the drama, an anonymous wall per class on your campus that opens at 3 students, word-checked, five lines a day, hold to report, reviewers take lines down |
| Campus map | Hidden spots pinned on a real map (MapTiler tiles with a key; OpenStreetMap on web without one), drag to pan, tap to pin, margin notes on each, report in one tap |
| Flat book | A shared book for up to 12 friends; anyone adds pages; reads like a yearbook |
| Long Table | Big tables (up to 12) for students who drew the Stayer card |
| Twin campus week | Every Monday campuses pair up (other countries first) and fill one page towards a shared goal; writing is 18+ |
| Big Sib | Upper-years matched with a first-year on their campus, with a private notes page |
| Ask a Grad | Graduates offer 1–4 coffees a month on campus; students ask, grads pick a time and place |
| Field Brief | A brief from an organization; crews of up to 5 per campus pitch; reviewers shortlist for Expo Night |

All safety rules are enforced in the database (`supabase/migrations`), not just the app.

## Settings (one row in `app_settings`)

| Setting | Testing | Launch |
|---|---|---|
| `seconds_per_day` | 60 | 86400 |
| `comeback_days` | 2 | 14 |
| `age_check_mode` | `test` | `provider` |
| `require_uni_email` | false | true |
| `push_daily_cap` | 3 | 3 |
| `campus_min_students` | 0 | about 30 |

Reviewers are rows in `moderators`: `insert into moderators (user_id) select id from auth.users where email = 'you@example.com';`

## Real age checks (Stripe Identity)

1. In Stripe, turn on Identity and make a restricted key with Identity write access.
2. `npx supabase secrets set STRIPE_SECRET_KEY=rk_live_...`
3. Add a webhook endpoint at `https://YOUR-PROJECT-REF.supabase.co/functions/v1/age-check-webhook` for `identity.verification_session.verified`, `.requires_input` and `.canceled`, then `npx supabase secrets set STRIPE_WEBHOOK_SECRET=whsec_...`
4. `update app_settings set age_check_mode = 'provider';`

The functions live in `supabase/functions` (deploy with `npx supabase functions deploy age-check --use-api` and `npx supabase functions deploy age-check-webhook --use-api --no-verify-jwt`). Only the date of birth is read; Stripe keeps the images.

## Phone pushes

The database sends pushes through Expo's push service every minute (pg_cron + pg_net). The app needs an Expo project id once: `npx eas init`. Expo Go on Android can't receive pushes, so use a development build there (`npx eas build --profile development --platform android`). iPhone Expo Go works. Without push, everything still lands in the inbox.

## 1. Set up the database

You need a Supabase project.

**Option A: the CLI (from this folder)**

```bash
npx supabase login
npx supabase init          # only the first time; say no to the VS Code prompts
npx supabase link --project-ref YOUR-PROJECT-REF
npx supabase db push
```

**Option B: the SQL Editor**

Paste and run `supabase/migrations/20261022000001_init.sql`, then `20261022000002_universities.sql`.

Then, in the Supabase dashboard:

- **Authentication → Sign In / Providers → Email**: turn off "Confirm email" while testing, so new accounts work straight away.
- **Make pen pals testable in minutes.** Run this in the SQL Editor so one "day" of notebook travel (and a comeback's two weeks) takes a minute:

  ```sql
  update app_settings set seconds_per_day = 60, comeback_days = 2;
  ```

  Set it back with `seconds_per_day = 86400, comeback_days = 14` for real use.

## 2. Connect the app

Create `.env.local` in this folder (it's git-ignored):

```
EXPO_PUBLIC_SUPABASE_URL=https://YOUR-PROJECT-REF.supabase.co
EXPO_PUBLIC_SUPABASE_ANON_KEY=your-anon-or-publishable-key
```

Both are under Project Settings → API. Never put the service_role key here.

For the campus map on phones, add a free MapTiler key (cloud.maptiler.com → Account → API keys). It is a public client key, like the publishable one:

```
EXPO_PUBLIC_MAPTILER_KEY=your-maptiler-key
```

Without it, the web build still shows OpenStreetMap tiles, and phones show a plain map ground with the pins.

## 3. Run it

```bash
npm install
npx expo start -c
```

- Press **w** to open it in your browser.
- Or scan the QR code with **Expo Go** on your phone (same Wi-Fi).

## 4. A test run with two people

Use two browsers (or a normal and a private window) so you can be two students at once.

1. **Student A**: sign up, pick University of Toronto, born 2005.
2. **Student B**: sign up, pick Kyoto University, born 2005.
3. **Friends**: on A's People tab copy the code; on B's People tab look it up and add. Accept on A.
4. **Journal**: on A, press the yellow **+**, write a page, tag B, turn off "Private page". B sees it under "Shared with you" on the Book tab.
5. **Both sides**: on A, open B's friend page, start "Both sides". Write A's side; B's stays sealed until B writes theirs.
6. **Us**: on A, "Start a book together". B accepts from the People tab. Add a first, write an "open when" letter, open it on B.
7. **Pen pals**: on both, People › the pen pal card, make the promise. The second one to look gets matched. The one who was waiting writes page 1.
   - Try writing `add me @amara` or a phone number: it's refused.
   - Try `send me money on paypal`: it sends, but is held and never lands.
   - With `seconds_per_day = 60`, Toronto to Kyoto takes 3 minutes. After page 4 you both get "keep writing?". Photos open from page 5.
8. **Firsts**: add a grey ink first with a next step. With `comeback_days = 2` and `seconds_per_day = 60`, the comeback check-in shows up after 2 minutes.

To approve a held notebook page (you're the reviewer for now):

```sql
update notebook_pages set check_status = 'ok' where check_status = 'held';
select * from reports order by created_at desc;
```

## 5. Building for phones

Nothing here is tied to a store account. To ship your own build:

1. Pick your own app ID and set it in `app.json` (`ios.bundleIdentifier` and `android.package`, now `com.example.unilife`).
2. `npx eas-cli login`, then `npx eas-cli init` to make an Expo project (it adds the project ID to `app.json`).
3. Build: `npx eas-cli build -p ios --profile production` or `-p android`. The first iOS run signs you in to your Apple developer account in your own terminal.
4. Upload the iOS build to TestFlight with `npx eas-cli submit -p ios`; upload the Android `.aab` to Play Console by hand the first time.

`eas.json` carries the public Supabase URL and publishable key for builds (`.env.local` is never uploaded). Add `EXPO_PUBLIC_MAPTILER_KEY` to its `env` if phones should show map tiles. Android pushes need Firebase (`google-services.json` plus an FCM key on EAS). The logo kit is in `brand/`.

## Checks

```bash
npm run typecheck   # TypeScript
npm run test:db     # 218 database tests in an in-memory Postgres (PGlite): RLS, friends, Both sides, Us, notebooks, safety rules, notifications, age checks, review queue, Open Tables, the Drop, courses, class life, scenes, deleting an account
```

## Not built yet

- Face age estimate without an ID (Stripe Identity needs an ID plus a selfie; Yoti could add estimation).
- Campus support contacts per university: only the worldwide ones are seeded. Add checked ones with `insert into support_contacts (university_id, name, detail, url, phone) values (...)`.
- Map tiles come from MapTiler with `EXPO_PUBLIC_MAPTILER_KEY`. Keyless servers refuse apps: OpenStreetMap answers phones with a 403 "Access blocked" picture and CARTO stamps "API key required" on its tiles. MapTiler's free plan is for testing; move to a paid plan before launch.
- Grad status and course are self-declared on the You page.
- The prompt and first-moment photos are bundled in `assets/covers` (Unsplash photos via Lorem Picsum, free licence), see `src/lib/covers.ts`. Nothing loads them from a third party at runtime.
- University email enforcement is off for testing: `update app_settings set require_uni_email = true;` turns it on.
