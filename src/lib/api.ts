import { useMutation, useQuery, useQueryClient, type QueryKey } from '@tanstack/react-query';

import { supabase, rpc, must } from '@/lib/supabase';
import { useUserId } from '@/lib/auth';

// Every read and write the screens make. Anything that touches another
// student goes through a ul_* function, which does the checks server-side.

// ── types ──────────────────────────────────────────────────────────────────
export interface University { id: string; name: string; short_name: string; city: string; country: string; country_code: string }
export interface JournalPage {
  id: string; owner: string; day: string; mood: string | null; prompt: string | null; body: string;
  song_title: string | null; song_artist: string | null; photo_path: string | null;
  high: string | null; low: string | null; funny: string | null; is_private: boolean;
  created_at: string; updated_at: string; page_people?: { person: string }[];
}
export interface First {
  id: string; catalog_key: string | null; title: string; note: string | null; category: string; ink: string;
  happened_on: string; locked: boolean; friend_id: string | null; next_step: string | null;
  comeback_due: string | null; comeback_status: 'pending' | 'turned' | 'still' | null; comeback_note: string | null; comeback_at?: string | null; created_at: string;
}
export interface FriendRow { friendship_id: string | null; other_id: string; name: string; university: string; year_of_study: number; state: 'friend' | 'sent' | 'incoming' | 'blocked'; since: string }
export interface FriendNote { owner: string; friend: string; how_we_met: string | null; met_at: string | null; inside_jokes: string[] }
export interface BothSides { id: string; other_id: string; other_name: string; title: string; happened_on: string; my_text: string | null; their_text: string | null; i_wrote: boolean; they_wrote: boolean; created_at: string }
export interface UsBook { id: string; status: 'pending' | 'active'; partner_id: string; partner_name: string; i_requested: boolean; started_on: string; created_at: string }
export interface CoupleFirst { id: string; book_id: string; added_by: string; title: string; note: string | null; happened_on: string }
export interface Letter { id: string; label: string; body: string | null; mine: boolean; opened_at: string | null; created_at: string }
export interface Capsule { id: string; title: string; body: string | null; opens_at: string; created_at: string; is_open: boolean }
export interface BreakItem { id: string; title: string; done_at: string | null; created_at: string }
export interface Promise_ { user_id: string; why: string; match_pref: string; looking: boolean }
export interface Notebook {
  id: string; status: 'active' | 'closed'; why: string; other_name: string; other_university: string; other_country: string;
  distance_km: number; travel_days: number; page_count: number; holder_is_me: boolean; can_write: boolean;
  next_lands_at: string | null; needs_vote: boolean; created_at: string;
}
export interface NotebookPage {
  id: string; page_no: number; mine: boolean; author_name: string; prompt: string | null; body: string;
  photo_path: string | null; sent_at: string; lands_at: string; landed: boolean; check_status: 'ok' | 'held' | 'removed';
}

// ── keys ───────────────────────────────────────────────────────────────────
export const K = {
  pages: ['pages'] as QueryKey,
  firsts: ['firsts'] as QueryKey,
  friends: ['friends'] as QueryKey,
  code: ['friend-code'] as QueryKey,
  notes: (id: string) => ['friend-note', id] as QueryKey,
  both: ['both-sides'] as QueryKey,
  us: ['us'] as QueryKey,
  coupleFirsts: (id: string) => ['couple-firsts', id] as QueryKey,
  letters: (id: string) => ['letters', id] as QueryKey,
  capsules: ['capsules'] as QueryKey,
  breakList: ['break-list'] as QueryKey,
  promise: ['pen-pal-promise'] as QueryKey,
  notebooks: ['notebooks'] as QueryKey,
  notebookPages: (id: string) => ['notebook-pages', id] as QueryKey,
  me: ['me'] as QueryKey,
  inbox: ['inbox'] as QueryKey,
  queue: ['mod-queue'] as QueryKey,
  campus: ['campus'] as QueryKey,
  tables: ['open-tables'] as QueryKey,
  patches: ['patches'] as QueryKey,
  drop: ['drop'] as QueryKey,
  quests: ['quests'] as QueryKey,
};

const useInvalidate = () => {
  const qc = useQueryClient();
  return (...keys: QueryKey[]) => keys.forEach((k) => void qc.invalidateQueries({ queryKey: k }));
};

// ── universities & profile ─────────────────────────────────────────────────
export const useUniversities = () =>
  useQuery({
    queryKey: ['universities'],
    staleTime: Infinity,
    queryFn: () => must<University[]>(supabase.from('universities').select('id, name, short_name, city, country, country_code').order('name')),
  });

export const useSaveProfile = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (p: { firstName: string; university: string; year: number; birthYear: number; gender: string }) =>
      rpc('ul_save_profile', { p_first_name: p.firstName, p_university: p.university, p_year: p.year, p_birth_year: p.birthYear, p_gender: p.gender }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['profile'] }),
  });
};

export const useUpdateLook = () => {
  const uid = useUserId();
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (p: { cover_color?: string; book_title?: string | null; off_card?: string | null }) =>
      must(supabase.from('profiles').update({ ...p, updated_at: new Date().toISOString() }).eq('id', uid!).select('id')),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['profile'] }),
  });
};

/** Asked later instead of at sign-up. */
export const useSetYear = () => {
  const qc = useQueryClient();
  return useMutation({ mutationFn: (year: number) => rpc('ul_set_year', { p_year: year }), onSuccess: () => qc.invalidateQueries({ queryKey: ['profile'] }) });
};
export const useSetGender = () => {
  const qc = useQueryClient();
  return useMutation({ mutationFn: (gender: string) => rpc('ul_set_gender', { p_gender: gender }), onSuccess: () => qc.invalidateQueries({ queryKey: ['profile'] }) });
};

/** Soccer, music, fashion, gaming, film, in the order picked: the first styles everything. */
export const useSetInterests = () => {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (interests: SceneId[]) => rpc('ul_set_interests', { p_interests: interests }),
    onSuccess: () => { void qc.invalidateQueries({ queryKey: ['profile'] }); void qc.invalidateQueries({ queryKey: ['courses'] }); },
  });
};

// ── journal ────────────────────────────────────────────────────────────────
export const usePages = () => {
  const uid = useUserId();
  return useQuery({
    queryKey: [...K.pages, uid],
    enabled: !!uid,
    queryFn: () =>
      must<JournalPage[]>(supabase.from('journal_pages').select('*, page_people(person)').eq('owner', uid!).order('day', { ascending: false }).limit(400)),
  });
};

/** Pages friends shared with me (I'm tagged and they made them public to the people in them). */
export const useSharedWithMe = () => {
  const uid = useUserId();
  return useQuery({
    queryKey: [...K.pages, 'shared', uid],
    enabled: !!uid,
    queryFn: () => must<JournalPage[]>(supabase.from('journal_pages').select('*').neq('owner', uid!).order('day', { ascending: false }).limit(100)),
  });
};

export type PageDraft = Omit<JournalPage, 'id' | 'owner' | 'created_at' | 'updated_at' | 'page_people'> & { people: string[] };

export const useSavePage = () => {
  const uid = useUserId();
  const inv = useInvalidate();
  return useMutation({
    mutationFn: async (d: PageDraft) => {
      const { people, ...row } = d;
      const saved = await must<JournalPage[]>(
        supabase.from('journal_pages').upsert({ ...row, owner: uid!, updated_at: new Date().toISOString() }, { onConflict: 'owner,day' }).select('id'),
      );
      const id = saved[0].id;
      await must(supabase.from('page_people').delete().eq('page_id', id).select('page_id'));
      if (people.length) await must(supabase.from('page_people').insert(people.map((person) => ({ page_id: id, person }))).select('page_id'));
      return id;
    },
    onSuccess: () => inv(K.pages),
  });
};

/** Show a page to friends: it stops being private and they are added to it. */
export const useSharePage = () => {
  const inv = useInvalidate();
  return useMutation({
    mutationFn: async (a: { id: string; people: string[] }) => {
      await must(supabase.from('journal_pages').update({ is_private: false, updated_at: new Date().toISOString() }).eq('id', a.id).select('id'));
      if (a.people.length) await must(supabase.from('page_people').upsert(a.people.map((person) => ({ page_id: a.id, person })), { onConflict: 'page_id,person', ignoreDuplicates: true }).select('page_id'));
    },
    onSuccess: (_d, a) => inv(K.pages, ['page', a.id]),
  });
};

// ── notes: one line back from a friend you showed a page ───────────────────
export interface PageNote { id: string; author: string; author_name: string; body: string; mine: boolean; created_at: string; updated_at: string }
export interface NoteOnMine { id: string; page_id: string; author: string; author_name: string; body: string; photo_path: string | null; created_at: string }

export const usePageNotes = (page: string | undefined) =>
  useQuery({ queryKey: ['notes', page], enabled: !!page, refetchInterval: 30_000, queryFn: () => rpc<PageNote[]>('ul_page_notes', { p_page: page }) });
export const useNotesOnMine = () => useQuery({ queryKey: ['notes', 'mine'], refetchInterval: 60_000, queryFn: () => rpc<NoteOnMine[]>('ul_notes_on_mine') });

export const useNoteActions = (page: string) => {
  const inv = useInvalidate();
  const done = () => inv(['notes']);
  return {
    set: useMutation({ mutationFn: (body: string) => rpc('ul_note_set', { p_page: page, p_body: body }), onSuccess: done }),
    take: useMutation({ mutationFn: () => rpc('ul_note_delete', { p_page: page }), onSuccess: done }),
    remove: useMutation({ mutationFn: (note: string) => rpc('ul_note_remove', { p_note: note }), onSuccess: done }),
  };
};

export const useDeletePage = () => {
  const inv = useInvalidate();
  return useMutation({
    mutationFn: (id: string) => must(supabase.from('journal_pages').delete().eq('id', id).select('id')),
    onSuccess: () => inv(K.pages),
  });
};

// ── firsts ─────────────────────────────────────────────────────────────────
export const useFirsts = () => {
  const uid = useUserId();
  return useQuery({
    queryKey: [...K.firsts, uid],
    enabled: !!uid,
    queryFn: () => must<First[]>(supabase.from('firsts').select('*').eq('owner', uid!).order('happened_on', { ascending: false }).order('created_at', { ascending: false })),
  });
};

export const useAddFirst = () => {
  const inv = useInvalidate();
  return useMutation({
    mutationFn: (f: Partial<First> & { title: string }) => must<First[]>(supabase.from('firsts').insert(f).select('*')).then((r) => r[0]),
    onSuccess: () => inv(K.firsts),
  });
};

export const useUpdateFirst = () => {
  const inv = useInvalidate();
  return useMutation({
    mutationFn: ({ id, ...patch }: Partial<First> & { id: string }) => must(supabase.from('firsts').update(patch).eq('id', id).select('id')),
    onSuccess: () => inv(K.firsts),
  });
};

export const useDeleteFirst = () => {
  const inv = useInvalidate();
  return useMutation({
    mutationFn: (id: string) => must(supabase.from('firsts').delete().eq('id', id).select('id')),
    onSuccess: () => inv(K.firsts),
  });
};

export const useSameBoat = (key: string | null) =>
  useQuery({ queryKey: ['same-boat', key], enabled: !!key, queryFn: () => rpc<number | null>('ul_same_boat', { p_key: key }) });

// ── friends ────────────────────────────────────────────────────────────────
export const useFriendCode = () => useQuery({ queryKey: K.code, staleTime: Infinity, queryFn: () => rpc<string>('ul_my_friend_code') });

export const useFriends = () =>
  useQuery({ queryKey: K.friends, refetchInterval: 30_000, queryFn: () => rpc<FriendRow[]>('ul_friends') });

export const useAcceptedFriends = () => {
  const q = useFriends();
  return { ...q, data: q.data?.filter((f) => f.state === 'friend') ?? [] };
};

export const useFriendActions = () => {
  const qc = useQueryClient();
  const inv = useInvalidate();
  const done = () => inv(K.friends, K.both, K.us);
  return {
    lookup: (code: string) => rpc<{ name: string; university: string; already: string | null }[]>('ul_lookup_code', { p_code: code }).then((r) => r[0] ?? null),
    request: useMutation({ mutationFn: (code: string) => rpc<'sent' | 'friends'>('ul_request_friend', { p_code: code }), onSuccess: done }),
    respond: useMutation({ mutationFn: (a: { id: string; accept: boolean }) => rpc('ul_respond_friend', { p_id: a.id, p_accept: a.accept }), onSuccess: done }),
    remove: useMutation({ mutationFn: (other: string) => rpc('ul_remove_friend', { p_other: other }), onSuccess: done }),
    block: useMutation({ mutationFn: (other: string) => rpc('ul_block', { p_other: other }), onSuccess: () => inv(K.friends, K.both, K.us, K.notebooks) }),
    resetCode: useMutation({ mutationFn: () => rpc<string>('ul_reset_friend_code'), onSuccess: (c) => qc.setQueryData(K.code, c) }),
  };
};

export const useFriendNote = (friend: string) => {
  const uid = useUserId();
  return useQuery({
    queryKey: K.notes(friend),
    enabled: !!uid,
    queryFn: async () => (await must<FriendNote[]>(supabase.from('friend_notes').select('*').eq('owner', uid!).eq('friend', friend).limit(1)))[0] ?? null,
  });
};

export const useSaveFriendNote = (friend: string) => {
  const uid = useUserId();
  const inv = useInvalidate();
  return useMutation({
    mutationFn: (n: { how_we_met?: string | null; met_at?: string | null; inside_jokes?: string[] }) =>
      must(supabase.from('friend_notes').upsert({ owner: uid!, friend, ...n, updated_at: new Date().toISOString() }).select('friend')),
    onSuccess: () => inv(K.notes(friend)),
  });
};

// ── Both sides ─────────────────────────────────────────────────────────────
export const useBothSides = () => useQuery({ queryKey: K.both, refetchInterval: 30_000, queryFn: () => rpc<BothSides[]>('ul_both_sides') });

export const useBothActions = () => {
  const inv = useInvalidate();
  return {
    create: useMutation({
      mutationFn: (a: { friend: string; title: string; day: string }) => rpc<string>('ul_both_sides_create', { p_friend: a.friend, p_title: a.title, p_day: a.day }),
      onSuccess: () => inv(K.both),
    }),
    write: useMutation({ mutationFn: (a: { id: string; text: string }) => rpc('ul_both_sides_write', { p_id: a.id, p_text: a.text }), onSuccess: () => inv(K.both) }),
  };
};

// ── Us ─────────────────────────────────────────────────────────────────────
export const useUs = () => useQuery({ queryKey: K.us, refetchInterval: 30_000, queryFn: async () => (await rpc<UsBook[]>('ul_us'))[0] ?? null });

export const useUsActions = () => {
  const inv = useInvalidate();
  return {
    request: useMutation({ mutationFn: (friend: string) => rpc<string>('ul_us_request', { p_friend: friend }), onSuccess: () => inv(K.us) }),
    respond: useMutation({
      mutationFn: (a: { id: string; accept: boolean; startedOn?: string }) => rpc('ul_us_respond', { p_id: a.id, p_accept: a.accept, p_started_on: a.startedOn ?? null }),
      onSuccess: () => inv(K.us),
    }),
    setStart: useMutation({ mutationFn: (a: { id: string; day: string }) => rpc('ul_us_set_start', { p_id: a.id, p_started_on: a.day }), onSuccess: () => inv(K.us) }),
    archive: useMutation({ mutationFn: (id: string) => rpc('ul_us_archive', { p_id: id }), onSuccess: () => inv(K.us) }),
  };
};

export const useCoupleFirsts = (book: string | undefined) =>
  useQuery({
    queryKey: K.coupleFirsts(book ?? ''),
    enabled: !!book,
    queryFn: () => must<CoupleFirst[]>(supabase.from('couple_firsts').select('*').eq('book_id', book!).order('happened_on')),
  });

export const useAddCoupleFirst = (book: string) => {
  const inv = useInvalidate();
  return useMutation({
    mutationFn: (f: { title: string; happened_on: string; note?: string }) => must(supabase.from('couple_firsts').insert({ book_id: book, ...f }).select('id')),
    onSuccess: () => inv(K.coupleFirsts(book)),
  });
};

export const useLetters = (book: string | undefined) =>
  useQuery({ queryKey: K.letters(book ?? ''), enabled: !!book, queryFn: () => rpc<Letter[]>('ul_us_letters', { p_book: book }) });

export const useLetterActions = (book: string) => {
  const inv = useInvalidate();
  return {
    write: useMutation({
      mutationFn: (a: { label: string; body: string }) => rpc<string>('ul_us_write_letter', { p_book: book, p_label: a.label, p_body: a.body }),
      onSuccess: () => inv(K.letters(book)),
    }),
    open: useMutation({ mutationFn: (id: string) => rpc('ul_us_open_letter', { p_id: id }), onSuccess: () => inv(K.letters(book)) }),
  };
};

// ── capsules & break list ──────────────────────────────────────────────────
export const useCapsules = () => useQuery({ queryKey: K.capsules, queryFn: () => rpc<Capsule[]>('ul_capsules') });

export const useAddCapsule = () => {
  const inv = useInvalidate();
  return useMutation({
    mutationFn: (c: { title: string; body: string; opens_at: string }) => must(supabase.from('capsules').insert(c).select('id')),
    onSuccess: () => inv(K.capsules),
  });
};

export const useBreakList = () => {
  const uid = useUserId();
  return useQuery({
    queryKey: [...K.breakList, uid],
    enabled: !!uid,
    queryFn: () => must<BreakItem[]>(supabase.from('break_items').select('*').eq('owner', uid!).order('created_at')),
  });
};

export const useBreakActions = () => {
  const inv = useInvalidate();
  return {
    add: useMutation({ mutationFn: (title: string) => must(supabase.from('break_items').insert({ title }).select('id')), onSuccess: () => inv(K.breakList) }),
    toggle: useMutation({
      mutationFn: (i: BreakItem) => must(supabase.from('break_items').update({ done_at: i.done_at ? null : new Date().toISOString() }).eq('id', i.id).select('id')),
      onSuccess: () => inv(K.breakList),
    }),
    remove: useMutation({ mutationFn: (id: string) => must(supabase.from('break_items').delete().eq('id', id).select('id')), onSuccess: () => inv(K.breakList) }),
  };
};

// ── the Travelling Notebook ────────────────────────────────────────────────
export const usePromise = () => {
  const uid = useUserId();
  return useQuery({
    queryKey: [...K.promise, uid],
    enabled: !!uid,
    queryFn: async () => (await must<Promise_[]>(supabase.from('pen_pal_promises').select('*').eq('user_id', uid!).limit(1)))[0] ?? null,
  });
};

export const useNotebooks = () => useQuery({ queryKey: K.notebooks, refetchInterval: 15_000, queryFn: () => rpc<Notebook[]>('ul_notebooks') });

export const useNotebookPages = (id: string) =>
  useQuery({ queryKey: K.notebookPages(id), refetchInterval: 15_000, queryFn: () => rpc<NotebookPage[]>('ul_notebook_pages', { p_notebook: id }) });

export const usePenPalActions = () => {
  const inv = useInvalidate();
  const all = () => inv(K.notebooks, K.promise);
  return {
    promise: useMutation({ mutationFn: (a: { why: string; pref: string }) => rpc('ul_pen_pal_promise', { p_why: a.why, p_pref: a.pref }), onSuccess: all }),
    find: useMutation({ mutationFn: () => rpc<string | null>('ul_find_pen_pal'), onSuccess: all }),
    send: useMutation({
      mutationFn: (a: { id: string; prompt: string | null; body: string; photo: string | null }) =>
        rpc<string>('ul_notebook_send', { p_notebook: a.id, p_prompt: a.prompt, p_body: a.body, p_photo: a.photo }),
      onSuccess: (_d, a) => inv(K.notebooks, K.notebookPages(a.id)),
    }),
    vote: useMutation({ mutationFn: (a: { id: string; keep: boolean }) => rpc('ul_notebook_vote', { p_notebook: a.id, p_keep: a.keep }), onSuccess: all }),
    close: useMutation({ mutationFn: (id: string) => rpc('ul_notebook_close', { p_notebook: id }), onSuccess: all }),
    report: useMutation({
      mutationFn: (a: { page: string; notebook: string; reason: string }) => rpc('ul_report_page', { p_page: a.page, p_reason: a.reason }),
      onSuccess: (_d, a) => inv(K.notebookPages(a.notebook)),
    }),
  };
};

// ── me: age check, reviewer, unread ────────────────────────────────────────
export interface Me { age_mode: 'self' | 'test' | 'provider'; age_status: 'self_declared' | 'pending' | 'verified' | 'failed'; is_adult: boolean; adult_ok: boolean; is_mod: boolean; pen_pals_paused: boolean; unread: number }

export const useMe = () => {
  const uid = useUserId();
  return useQuery({ queryKey: [...K.me, uid], enabled: !!uid, refetchInterval: 30_000, queryFn: async () => (await rpc<Me[]>('ul_me'))[0] ?? null });
};

export const useAgeCheck = () => {
  const inv = useInvalidate();
  return {
    testVerify: useMutation({ mutationFn: () => rpc('ul_age_test_verify'), onSuccess: () => inv(K.me, ['profile']) }),
    /** Starts the real check; resolves to the hosted check's URL. */
    start: useMutation({
      mutationFn: async (returnUrl: string | null) => {
        const { data, error } = await supabase.functions.invoke<{ url?: string; already?: boolean; error?: string }>('age-check', { body: { returnUrl } });
        if (error) {
          const body = await (error as { context?: Response }).context?.json?.().catch(() => null);
          throw new Error(body?.error ?? error.message);
        }
        return data!;
      },
      onSuccess: () => inv(K.me),
    }),
  };
};

// ── notifications ──────────────────────────────────────────────────────────
export interface Notice { id: string; kind: string; title: string; body: string | null; link: string | null; created_at: string; read_at: string | null }

export const useInbox = () => {
  const uid = useUserId();
  return useQuery({
    queryKey: [...K.inbox, uid],
    enabled: !!uid,
    refetchInterval: 30_000,
    queryFn: () => must<Notice[]>(supabase.from('notifications').select('id, kind, title, body, link, created_at, read_at').eq('user_id', uid!).order('created_at', { ascending: false }).limit(60)),
  });
};

export const useMarkRead = () => {
  const inv = useInvalidate();
  return useMutation({ mutationFn: () => rpc('ul_notifications_read'), onSuccess: () => inv(K.inbox, K.me) });
};

// ── people: unblock, delete account ────────────────────────────────────────
export const useUnblock = () => {
  const inv = useInvalidate();
  return useMutation({ mutationFn: (other: string) => rpc('ul_unblock', { p_other: other }), onSuccess: () => inv(K.friends, K.tables) });
};

/** Removes my photos, then the account and everything in it. */
export const useDeleteAccount = () => {
  const uid = useUserId();
  return useMutation({
    mutationFn: async () => {
      for (;;) {
        const { data, error } = await supabase.storage.from('photos').list(uid!, { limit: 100 });
        if (error) throw new Error(error.message);
        if (!data?.length) break;
        const { error: rmErr } = await supabase.storage.from('photos').remove(data.map((f) => `${uid}/${f.name}`));
        if (rmErr) throw new Error(rmErr.message);
      }
      await rpc('ul_delete_account');
      await supabase.auth.signOut({ scope: 'local' });
    },
  });
};

// ── the review queue ───────────────────────────────────────────────────────
export interface QueueItem {
  kind: 'held' | 'report'; id: string; created_at: string; reason: string | null; detail: string | null; prompt: string | null; body: string | null;
  author_id: string | null; author_name: string | null; author_university: string | null; author_reports: number; author_paused: boolean | null;
  notebook_id: string | null; table_id: string | null; page_id: string | null; reporter_name: string | null;
}

export const useModQueue = (enabled: boolean) =>
  useQuery({ queryKey: K.queue, enabled, refetchInterval: 20_000, queryFn: () => rpc<QueueItem[]>('ul_mod_queue') });

export const useModActions = () => {
  const inv = useInvalidate();
  return {
    page: useMutation({ mutationFn: (a: { id: string; release: boolean }) => rpc('ul_mod_page', { p_page: a.id, p_release: a.release }), onSuccess: () => inv(K.queue) }),
    report: useMutation({ mutationFn: (a: { id: string; action: 'dismiss' | 'close' | 'pause' }) => rpc('ul_mod_report', { p_report: a.id, p_action: a.action }), onSuccess: () => inv(K.queue) }),
    unpause: useMutation({ mutationFn: (user: string) => rpc('ul_mod_unpause', { p_user: user }), onSuccess: () => inv(K.queue) }),
  };
};

// ── campus ─────────────────────────────────────────────────────────────────
export interface Campus { university_id: string; name: string; short_name: string; timezone: string; tables_open: boolean; min_students: number }
export interface OpenTable {
  id: string; kind: 'study' | 'eat' | 'walk' | 'try' | 'long'; title: string; place: string; starts_at: string; seats: number; taken: number; status: 'open' | 'cancelled';
  host_name: string; i_host: boolean; i_seated: boolean; i_clinked: boolean; can_clink: boolean; people: string[] | null;
}
export interface Patch { table_id: string; kind: string; title: string; place: string; starts_at: string; clinked_at: string }
export type DropVisibility = 'me' | 'anon' | 'friends';
export interface DropToday { day: string; prompt: string; lands_at: string; is_open: boolean; my_body: string | null; my_photo: string | null; my_visibility: DropVisibility | null; campus_count: number | null }
export interface WallLine { id: string; body: string; by_name: string | null; mine: boolean; created_at: string }
export interface QuestStamp { quest_key: string; note: string | null; done_at: string }
export interface Support { id: string; name: string; detail: string | null; url: string | null; phone: string | null; on_campus: boolean }

export interface CampusPulse { students: number; wrote_today: number; joined_week: number; moods: Record<string, number> | null }
export const useCampusPulse = () => useQuery({ queryKey: ['campus-pulse'], refetchInterval: 60_000, queryFn: async () => (await rpc<CampusPulse[]>('ul_campus_pulse'))[0] ?? null });

export const useCampus = () => {
  const uid = useUserId();
  return useQuery({ queryKey: [...K.campus, uid], enabled: !!uid, queryFn: async () => (await rpc<Campus[]>('ul_campus'))[0] ?? null });
};

export const useOpenTables = () => useQuery({ queryKey: K.tables, refetchInterval: 30_000, queryFn: () => rpc<OpenTable[]>('ul_open_tables') });

export const useTableActions = () => {
  const inv = useInvalidate();
  const done = () => inv(K.tables, K.patches);
  return {
    open: useMutation({
      mutationFn: (a: { kind: string; title: string; place: string; starts: string; seats: number }) =>
        rpc<string>('ul_table_open', { p_kind: a.kind, p_title: a.title, p_place: a.place, p_starts: a.starts, p_seats: a.seats }),
      onSuccess: done,
    }),
    join: useMutation({ mutationFn: (id: string) => rpc('ul_table_join', { p_table: id }), onSuccess: done }),
    leave: useMutation({ mutationFn: (id: string) => rpc('ul_table_leave', { p_table: id }), onSuccess: done }),
    cancel: useMutation({ mutationFn: (id: string) => rpc('ul_table_cancel', { p_table: id }), onSuccess: done }),
    clink: useMutation({ mutationFn: (id: string) => rpc('ul_table_clink', { p_table: id }), onSuccess: done }),
    report: useMutation({ mutationFn: (a: { id: string; reason: string }) => rpc('ul_report_table', { p_table: a.id, p_reason: a.reason }), onSuccess: done }),
  };
};

export const usePatches = () => useQuery({ queryKey: K.patches, queryFn: () => rpc<Patch[]>('ul_my_patches') });

export const useDrop = () => useQuery({ queryKey: K.drop, refetchInterval: 60_000, queryFn: async () => (await rpc<DropToday[]>('ul_drop_today'))[0] ?? null });

export const useAnswerDrop = () => {
  const inv = useInvalidate();
  return useMutation({ mutationFn: (a: { body: string; photo: string | null; visibility: DropVisibility }) => rpc('ul_drop_answer', { p_body: a.body, p_photo: a.photo, p_visibility: a.visibility }), onSuccess: () => inv(K.drop, ['drop-wall'], ['drop-peek']) });
};
export const useDropWall = (enabled: boolean) => useQuery({ queryKey: ['drop-wall'], enabled, refetchInterval: 60_000, queryFn: () => rpc<WallLine[]>('ul_drop_wall') });
export interface NearbyLine { id: string; body: string; place: string; prompt: string; created_at: string }
export const useDropNearby = (enabled: boolean) => useQuery({ queryKey: ['drop-wall', 'nearby'], enabled, refetchInterval: 120_000, queryFn: () => rpc<NearbyLine[]>('ul_drop_nearby') });
export const useDropPeek = () => useQuery({ queryKey: ['drop-peek'], refetchInterval: 120_000, queryFn: () => rpc<string | null>('ul_drop_peek') });

export const useQuests = () => {
  const uid = useUserId();
  return useQuery({ queryKey: [...K.quests, uid], enabled: !!uid, queryFn: () => must<QuestStamp[]>(supabase.from('quest_stamps').select('quest_key, note, done_at').eq('owner', uid!)) });
};

export const useQuestActions = () => {
  const inv = useInvalidate();
  return {
    stamp: useMutation({ mutationFn: (a: { key: string; note?: string }) => must(supabase.from('quest_stamps').upsert({ quest_key: a.key, note: a.note ?? null }).select('quest_key')), onSuccess: () => inv(K.quests) }),
    unstamp: useMutation({ mutationFn: (key: string) => must(supabase.from('quest_stamps').delete().eq('quest_key', key).select('quest_key')), onSuccess: () => inv(K.quests) }),
  };
};

export const useCampusSameBoat = () => useQuery({ queryKey: ['campus-same-boat'], queryFn: () => rpc<{ catalog_key: string; n: number }[]>('ul_campus_same_boat') });

export const useSupport = () => useQuery({ queryKey: ['support'], staleTime: Infinity, queryFn: () => rpc<Support[]>('ul_support_contacts') });

// ── reporting anything (map pins, margins, notes, pages, coffees, crews) ───
export type ReportKind = 'spot' | 'margin' | 'sib_note' | 'twin_line' | 'group_page' | 'coffee' | 'crew' | 'drop_answer' | 'course_line' | 'page_note' | 'signature' | 'postcard' | 'rtw_line' | 'lore';
export const useReport = (...refresh: QueryKey[]) => {
  const inv = useInvalidate();
  return useMutation({
    mutationFn: (a: { kind: ReportKind; id: string; reason?: string }) => rpc('ul_report', { p_kind: a.kind, p_id: a.id, p_reason: a.reason ?? 'bothers_me' }),
    onSuccess: () => inv(...refresh),
  });
};

// ── programme and graduation ───────────────────────────────────────────────
export const useSetStudy = () => {
  const inv = useInvalidate();
  return useMutation({
    mutationFn: (a: { program: string | null; gradYear: number | null }) => rpc('ul_set_study', { p_program: a.program, p_grad_year: a.gradYear }),
    onSuccess: () => inv(['profile'], ['grads']),
  });
};

// ── the campus map ─────────────────────────────────────────────────────────
export type SpotKind = 'study' | 'eat' | 'quiet' | 'view' | 'hidden' | 'event';
export interface Spot { id: string; kind: SpotKind; name: string; tip: string | null; lat: number; lon: number; by_name: string; mine: boolean; margins: number; created_at: string }
export interface Margin { id: string; body: string; by_name: string; mine: boolean; created_at: string }

// ── courses: what you're taking this term ──────────────────────────────────
// Friends in a course come back by name; everyone else only as a count, from 3.
export type ShowKind = 'midterm' | 'final' | 'assignment' | 'quiz' | 'presentation' | 'other';
/** What a class looks like: from what you're into, or picked per class. */
export type SceneId = 'soccer' | 'music' | 'fashion' | 'gaming' | 'film';
export interface Course {
  code: string; title: string | null; scene: SceneId | null;
  /** Your MVP class this term: one at most. */
  mvp: boolean;
  classmates: number | null; friends: { id: string; name: string }[];
  /** The next show on your tour for this class, if you added one. */
  next_kind: ShowKind | null; next_day: string | null;
  /** Drama lines in the last day; null until the wall is open (3+ in the class). */
  lines_today: number | null;
}
export type LineupSlot = 'front_row' | 'question' | 'notes' | 'late' | 'snacks' | 'captain';
export interface CoursePage {
  code: string; title: string | null; scene: SceneId | null; classmates: number | null; friends: { id: string; name: string }[];
  wall_open: boolean; wall_needs: number;
  dates: { id: string; kind: ShowKind; title: string | null; day: string; others: number | null }[];
  suggestions: { kind: ShowKind; day: string; others: number }[];
  lineup: { slot: LineupSlot; person_id: string | null; me: boolean | null; name: string }[];
  placed_me: { by: string; slot: LineupSlot }[];
}
/** A show still to come: the opposition on your team sheet. */
export interface Show { code: string; kind: ShowKind; day: string; title: string | null }
export interface CourseLine { id: string; body: string; mine: boolean; created_at: string }
export const useMyCourses = () => useQuery({ queryKey: ['courses'], queryFn: () => rpc<Course[]>('ul_my_courses') });
export const useMyShows = () => useQuery({ queryKey: ['courses', 'shows'], queryFn: () => rpc<Show[]>('ul_my_shows') });
export const useCoursePage = (code: string) =>
  useQuery({ queryKey: ['course', code], enabled: !!code, queryFn: () => rpc<CoursePage | null>('ul_course_page', { p_code: code }) });
export const useCourseLines = (code: string, enabled: boolean) =>
  useQuery({ queryKey: ['course-lines', code], enabled: !!code && enabled, refetchInterval: 30_000, queryFn: () => rpc<CourseLine[]>('ul_course_lines', { p_code: code }) });
export const useCourseActions = () => {
  const inv = useInvalidate();
  const page = (code: string) => inv(['courses'], ['course', code]);
  return {
    add: useMutation({ mutationFn: (a: { code: string; title: string }) => rpc<string>('ul_course_add', { p_code: a.code, p_title: a.title || null }), onSuccess: () => inv(['courses']) }),
    remove: useMutation({ mutationFn: (code: string) => rpc('ul_course_remove', { p_code: code }), onSuccess: () => inv(['courses']) }),
    addDate: useMutation({
      mutationFn: (a: { code: string; kind: ShowKind; day: string; title?: string }) => rpc<string>('ul_course_date_add', { p_code: a.code, p_kind: a.kind, p_day: a.day, p_title: a.title || null }),
      onSuccess: (_d, a) => page(a.code),
    }),
    removeDate: useMutation({ mutationFn: (a: { code: string; id: string }) => rpc('ul_course_date_remove', { p_id: a.id }), onSuccess: (_d, a) => page(a.code) }),
    setSlot: useMutation({
      mutationFn: (a: { code: string; slot: LineupSlot; person?: string | null; nickname?: string | null }) =>
        rpc('ul_course_slot', { p_code: a.code, p_slot: a.slot, p_person: a.person ?? null, p_nickname: a.nickname ?? null }),
      onSuccess: (_d, a) => page(a.code),
    }),
    addLine: useMutation({ mutationFn: (a: { code: string; body: string }) => rpc('ul_course_line_add', { p_code: a.code, p_body: a.body }), onSuccess: (_d, a) => inv(['course-lines', a.code], ['courses']) }),
    setMvp: useMutation({ mutationFn: (code: string | null) => rpc('ul_course_mvp', { p_code: code }), onSuccess: () => inv(['courses']) }),
    setScene: useMutation({ mutationFn: (a: { code: string; scene: SceneId | null }) => rpc('ul_course_scene', { p_code: a.code, p_scene: a.scene }), onSuccess: (_d, a) => page(a.code) }),
  };
};
export const LINEUP: { slot: LineupSlot; role: string; color: string }[] = [
  { slot: 'front_row', role: 'Front-row legend', color: '#FFD83D' },
  { slot: 'question', role: 'The 2:59 question', color: '#FF4F8B' },
  { slot: 'notes', role: 'Note saviour', color: '#2EC99A' },
  { slot: 'late', role: 'Always late', color: '#FF7A2F' },
  { slot: 'snacks', role: 'Snack dealer', color: '#9B6BFF' },
  { slot: 'captain', role: 'Group chat captain', color: '#7FD6FF' },
];
export const SHOW_LABEL: Record<ShowKind, string> = { midterm: 'Midterm', final: 'Final', assignment: 'Deadline', quiz: 'Quiz', presentation: 'Presentation', other: 'Show' };
/** One line about who else is in a course. */
export const courseLine = (c: Course): string => {
  const n = c.friends.map((f) => f.name);
  if (n.length === 1) return `${n[0]} is in it`;
  if (n.length === 2) return `${n[0]} and ${n[1]}`;
  if (n.length > 2) return `${n[0]}, ${n[1]} +${n.length - 2}`;
  if (c.classmates) return `${c.classmates} others here`;
  return 'just you so far';
};

export const useCampusCenter = () =>
  useQuery({ queryKey: ['campus-center'], staleTime: Infinity, queryFn: async () => (await rpc<{ lat: number; lon: number; name: string }[]>('ul_campus_center'))[0] ?? null });
export const useSpots = () => useQuery({ queryKey: ['spots'], refetchInterval: 60_000, queryFn: () => rpc<Spot[]>('ul_spots') });
export const useMargins = (spot: string | null) =>
  useQuery({ queryKey: ['margins', spot], enabled: !!spot, queryFn: () => rpc<Margin[]>('ul_spot_margins', { p_spot: spot }) });

export const useSpotActions = () => {
  const inv = useInvalidate();
  return {
    add: useMutation({
      mutationFn: (a: { kind: SpotKind; name: string; tip: string; lat: number; lon: number }) =>
        rpc<string>('ul_spot_add', { p_kind: a.kind, p_name: a.name, p_tip: a.tip, p_lat: a.lat, p_lon: a.lon }),
      onSuccess: () => inv(['spots']),
    }),
    remove: useMutation({ mutationFn: (id: string) => rpc('ul_spot_remove', { p_spot: id }), onSuccess: () => inv(['spots']) }),
    margin: useMutation({
      mutationFn: (a: { spot: string; body: string }) => rpc<string>('ul_spot_margin_add', { p_spot: a.spot, p_body: a.body }),
      onSuccess: (_d, a) => inv(['margins', a.spot], ['spots']),
    }),
    removeMargin: useMutation({ mutationFn: (a: { id: string; spot: string }) => rpc('ul_margin_remove', { p_margin: a.id }), onSuccess: (_d, a) => inv(['margins', a.spot], ['spots']) }),
  };
};

// ── flat books ─────────────────────────────────────────────────────────────
export interface FlatBook { id: string; title: string; cover_color: string; my_status: 'invited' | 'member'; members: string[]; member_count: number; page_count: number; last_page_at: string | null; invited_by_name: string | null }
export interface FlatPage { id: string; book_id: string; author: string; day: string; body: string; photo_path: string | null; created_at: string }
export interface FlatMember { user_id: string; name: string; status: 'invited' | 'member'; is_me: boolean }

export const useFlats = () => useQuery({ queryKey: ['flats'], refetchInterval: 60_000, queryFn: () => rpc<FlatBook[]>('ul_groups') });
export const useFlatPages = (book: string) =>
  useQuery({ queryKey: ['flat-pages', book], queryFn: () => must<FlatPage[]>(supabase.from('group_pages').select('*').eq('book_id', book).order('day', { ascending: false }).order('created_at', { ascending: false })) });
export const useFlatMembers = (book: string) => useQuery({ queryKey: ['flat-members', book], queryFn: () => rpc<FlatMember[]>('ul_group_members', { p_book: book }) });

export const useFlatActions = () => {
  const inv = useInvalidate();
  return {
    create: useMutation({
      mutationFn: (a: { title: string; friends: string[]; cover: string }) => rpc<string>('ul_group_create', { p_title: a.title, p_friends: a.friends, p_cover: a.cover }),
      onSuccess: () => inv(['flats']),
    }),
    invite: useMutation({ mutationFn: (a: { book: string; friend: string }) => rpc('ul_group_invite', { p_book: a.book, p_friend: a.friend }), onSuccess: (_d, a) => inv(['flat-members', a.book], ['flats']) }),
    respond: useMutation({ mutationFn: (a: { book: string; accept: boolean }) => rpc('ul_group_respond', { p_book: a.book, p_accept: a.accept }), onSuccess: () => inv(['flats']) }),
    leave: useMutation({ mutationFn: (book: string) => rpc('ul_group_leave', { p_book: book }), onSuccess: () => inv(['flats']) }),
    addPage: useMutation({
      mutationFn: (a: { book: string; body: string; photo: string | null }) => must(supabase.from('group_pages').insert({ book_id: a.book, body: a.body, photo_path: a.photo }).select('id')),
      onSuccess: (_d, a) => inv(['flat-pages', a.book], ['flats']),
    }),
    removePage: useMutation({ mutationFn: (a: { id: string; book: string }) => must(supabase.from('group_pages').delete().eq('id', a.id).select('id')), onSuccess: (_d, a) => inv(['flat-pages', a.book]) }),
  };
};

// ── the Long Table ─────────────────────────────────────────────────────────
export const useLongTable = () =>
  useQuery({ queryKey: ['long-table'], queryFn: async () => (await rpc<{ i_am_stayer: boolean; stayers: number | null }[]>('ul_long_table'))[0] ?? null });

// ── twin campus week ───────────────────────────────────────────────────────
export interface Twin { id: string; week_start: string; other_name: string; other_short: string; other_city: string; other_country: string; other_country_code: string; goal: number; progress: number; prompt: string; my_line: string | null; can_write: boolean }
export interface TwinLine { id: string; body: string; by_name: string; campus: string; mine: boolean; created_at: string }

export const useTwin = () => useQuery({ queryKey: ['twin'], refetchInterval: 60_000, queryFn: async () => (await rpc<Twin[]>('ul_twin'))[0] ?? null });
export const useTwinLines = (id: string | undefined) =>
  useQuery({ queryKey: ['twin-lines', id], enabled: !!id, refetchInterval: 60_000, queryFn: () => rpc<TwinLine[]>('ul_twin_lines', { p_twin: id }) });
export const useTwinLine = () => {
  const inv = useInvalidate();
  return useMutation({ mutationFn: (body: string) => rpc('ul_twin_line', { p_body: body }), onSuccess: () => inv(['twin'], ['twin-lines']) });
};

// ── Big Sib ────────────────────────────────────────────────────────────────
export interface SibPair { id: string; role: 'big' | 'little'; other_id: string; other_name: string; other_year: number; other_program: string | null; status: 'active' | 'ended'; created_at: string; note_count: number; offer_note: string | null }
export interface SibNote { id: string; body: string; mine: boolean; by_name: string; created_at: string }
export interface SibOffer { user_id: string; note: string | null; capacity: number; active: boolean }

export const useSibs = () => useQuery({ queryKey: ['sibs'], refetchInterval: 60_000, queryFn: () => rpc<SibPair[]>('ul_sibs') });
export const useSibOffer = () => {
  const uid = useUserId();
  return useQuery({ queryKey: ['sib-offer', uid], enabled: !!uid, queryFn: async () => (await must<SibOffer[]>(supabase.from('big_sib_offers').select('*').eq('user_id', uid!).limit(1)))[0] ?? null });
};
export const useSibNotes = (pair: string) => useQuery({ queryKey: ['sib-notes', pair], refetchInterval: 30_000, queryFn: () => rpc<SibNote[]>('ul_sib_notes', { p_pair: pair }) });

export const useSibActions = () => {
  const inv = useInvalidate();
  return {
    offer: useMutation({ mutationFn: (a: { note: string; capacity: number }) => rpc('ul_big_sib_offer', { p_note: a.note, p_capacity: a.capacity }), onSuccess: () => inv(['sib-offer']) }),
    stop: useMutation({ mutationFn: () => rpc('ul_big_sib_stop'), onSuccess: () => inv(['sib-offer']) }),
    find: useMutation({ mutationFn: () => rpc<string | null>('ul_find_big_sib'), onSuccess: () => inv(['sibs']) }),
    note: useMutation({ mutationFn: (a: { pair: string; body: string }) => rpc('ul_sib_note', { p_pair: a.pair, p_body: a.body }), onSuccess: (_d, a) => inv(['sib-notes', a.pair], ['sibs']) }),
    end: useMutation({ mutationFn: (pair: string) => rpc('ul_sib_end', { p_pair: pair }), onSuccess: () => inv(['sibs']) }),
  };
};

// ── Ask a Grad ─────────────────────────────────────────────────────────────
export interface Grad { user_id: string; name: string; program: string | null; grad_year: number; topic: string; slots_left: number; my_request: string | null }
export interface Coffee { id: string; role: 'grad' | 'student'; other_id: string; other_name: string; other_program: string | null; other_year: number; note: string; status: 'pending' | 'accepted' | 'declined' | 'done' | 'cancelled'; meet_at: string | null; place: string | null; created_at: string }
export interface GradOffer { user_id: string; topic: string; slots: number; active: boolean }

export const useGrads = () => useQuery({ queryKey: ['grads'], queryFn: () => rpc<Grad[]>('ul_grads') });
export const useCoffees = () => useQuery({ queryKey: ['coffees'], refetchInterval: 60_000, queryFn: () => rpc<Coffee[]>('ul_coffees') });
export const useGradOffer = () => {
  const uid = useUserId();
  return useQuery({ queryKey: ['grad-offer', uid], enabled: !!uid, queryFn: async () => (await must<GradOffer[]>(supabase.from('grad_offers').select('*').eq('user_id', uid!).limit(1)))[0] ?? null });
};

export const useGradActions = () => {
  const inv = useInvalidate();
  const all = () => inv(['grads'], ['coffees'], ['grad-offer']);
  return {
    offer: useMutation({ mutationFn: (a: { topic: string; slots: number }) => rpc('ul_grad_offer', { p_topic: a.topic, p_slots: a.slots }), onSuccess: all }),
    stop: useMutation({ mutationFn: () => rpc('ul_grad_offer_stop'), onSuccess: all }),
    ask: useMutation({ mutationFn: (a: { grad: string; note: string }) => rpc<string>('ul_coffee_ask', { p_grad: a.grad, p_note: a.note }), onSuccess: all }),
    respond: useMutation({
      mutationFn: (a: { id: string; accept: boolean; meetAt?: string; place?: string }) =>
        rpc('ul_coffee_respond', { p_id: a.id, p_accept: a.accept, p_meet_at: a.meetAt ?? null, p_place: a.place ?? null }),
      onSuccess: all,
    }),
    cancel: useMutation({ mutationFn: (id: string) => rpc('ul_coffee_cancel', { p_id: id }), onSuccess: all }),
    done: useMutation({ mutationFn: (id: string) => rpc('ul_coffee_done', { p_id: id }), onSuccess: all }),
  };
};

// ── the Field Brief ────────────────────────────────────────────────────────
export interface Brief {
  id: string; org_name: string; title: string; body: string; due_at: string; expo_at: string; is_open: boolean;
  crew_id: string | null; crew_name: string | null; crew_code: string | null; members: string[] | null; pitch: string | null; photo_path: string | null;
  submitted_at: string | null; shortlisted: boolean; crews_count: number;
}
export interface Submission { crew_id: string; crew_name: string; university: string; members: number; pitch: string; photo_path: string | null; updated_at: string; shortlisted: boolean }

export const useBriefs = () => useQuery({ queryKey: ['briefs'], refetchInterval: 60_000, queryFn: () => rpc<Brief[]>('ul_briefs') });
export const useBriefActions = () => {
  const inv = useInvalidate();
  return {
    create: useMutation({ mutationFn: (a: { brief: string; name: string }) => rpc<string>('ul_crew_create', { p_brief: a.brief, p_name: a.name }), onSuccess: () => inv(['briefs']) }),
    join: useMutation({ mutationFn: (code: string) => rpc<string>('ul_crew_join', { p_code: code }), onSuccess: () => inv(['briefs']) }),
    leave: useMutation({ mutationFn: (crew: string) => rpc('ul_crew_leave', { p_crew: crew }), onSuccess: () => inv(['briefs']) }),
    submit: useMutation({
      mutationFn: (a: { crew: string; pitch: string; photo: string | null }) => rpc('ul_crew_submit', { p_crew: a.crew, p_pitch: a.pitch, p_photo: a.photo }),
      onSuccess: () => inv(['briefs']),
    }),
  };
};
export const useSubmissions = (brief: string | null) =>
  useQuery({ queryKey: ['submissions', brief], enabled: !!brief, queryFn: () => rpc<Submission[]>('ul_mod_submissions', { p_brief: brief }) });
export const useModBriefActions = () => {
  const inv = useInvalidate();
  return {
    create: useMutation({
      mutationFn: (a: { org: string; title: string; body: string; due: string; expo: string }) =>
        rpc<string>('ul_mod_brief_create', { p_org: a.org, p_title: a.title, p_body: a.body, p_due: a.due, p_expo: a.expo }),
      onSuccess: () => inv(['briefs']),
    }),
    shortlist: useMutation({ mutationFn: (a: { crew: string; on: boolean }) => rpc('ul_mod_shortlist', { p_crew: a.crew, p_on: a.on }), onSuccess: () => inv(['submissions']) }),
  };
};

// ── seen marks: "new" means new ────────────────────────────────────────────
export type SeenKind = 'page' | 'note' | 'postcard' | 'letter' | 'signature';
export const useMarkSeen = () => {
  const inv = useInvalidate();
  return useMutation({ mutationFn: (a: { kind: SeenKind; ids: string[] }) => rpc('ul_mark_seen', { p_kind: a.kind, p_ids: a.ids }), onSuccess: () => inv(['seen']) });
};
export const useSeenSet = (kind: SeenKind) => {
  const uid = useUserId();
  return useQuery({
    queryKey: ['seen', kind, uid],
    enabled: !!uid,
    queryFn: async () => new Set((await must<{ item_id: string }[]>(supabase.from('seen_items').select('item_id').eq('user_id', uid!).eq('kind', kind).limit(1000))).map((x) => x.item_id)),
  });
};

// ── term end: when sealed things open ──────────────────────────────────────
export const useTermEnd = () => useQuery({ queryKey: ['term-end'], queryFn: () => rpc<string>('ul_my_term_end') });
export const useSetTermEnd = () => {
  const inv = useInvalidate();
  return useMutation({ mutationFn: (day: string) => rpc('ul_set_term_end', { p_day: day }), onSuccess: () => inv(['term-end'], ['signatures']) });
};

// ── Sign My Book, with Open When seals ─────────────────────────────────────
export type Seal = 'term' | 'exam' | 'next_term' | 'need';
export interface Signature { id: string; signer: string; signer_name: string; seal: Seal; opens_on: string | null; can_open: boolean; opened: boolean; body: string | null; created_at: string }
export const useSignatures = () => useQuery({ queryKey: ['signatures'], refetchInterval: 60_000, queryFn: () => rpc<Signature[]>('ul_signatures') });
export const useMySignature = (owner: string | undefined) =>
  useQuery({ queryKey: ['signatures', 'mine', owner], enabled: !!owner, queryFn: async () => (await rpc<{ body: string; seal: Seal; opens_on: string | null; opened: boolean }[]>('ul_my_signature', { p_owner: owner }))[0] ?? null });
export const useAskSign = () => useMutation({ mutationFn: (friend: string) => rpc<'sent' | 'already' | 'signed'>('ul_ask_sign', { p_friend: friend }) });
export const useSignatureActions = () => {
  const inv = useInvalidate();
  return {
    sign: useMutation({ mutationFn: (a: { owner: string; body: string; seal: Seal }) => rpc('ul_sign_book', { p_owner: a.owner, p_body: a.body, p_seal: a.seal }), onSuccess: () => inv(['signatures']) }),
    unsign: useMutation({ mutationFn: (owner: string) => rpc('ul_unsign_book', { p_owner: owner }), onSuccess: () => inv(['signatures']) }),
    open: useMutation({ mutationFn: (id: string) => rpc('ul_signature_open', { p_id: id }), onSuccess: () => inv(['signatures']) }),
  };
};

// ── Postmark ───────────────────────────────────────────────────────────────
export interface Postcard {
  id: string; mine: boolean; from_city: string; from_country: string; from_cc: string; to_city: string | null;
  body: string | null; photo_path: string | null; lands_at: string | null; landed: boolean; opened: boolean; sent_at: string;
}
export const usePostcards = () => useQuery({ queryKey: ['postcards'], refetchInterval: 60_000, queryFn: () => rpc<Postcard[]>('ul_postcards') });
export const usePostcardActions = () => {
  const inv = useInvalidate();
  return {
    send: useMutation({ mutationFn: (a: { body: string; photo: string | null }) => rpc('ul_postcard_send', { p_body: a.body, p_photo: a.photo }), onSuccess: () => inv(['postcards']) }),
    open: useMutation({ mutationFn: (id: string) => rpc('ul_postcard_open', { p_id: id }), onSuccess: () => inv(['postcards']) }),
  };
};

// ── Round the World ────────────────────────────────────────────────────────
export interface RtwLine { id: string; n: number; city: string; country: string; cc: string; lat: number; lon: number; body: string | null; mine: boolean }
export interface RtwLetter { id: string; status: 'travelling' | 'home'; role: 'origin' | 'holder' | 'writer'; holding: boolean; origin_city: string; now_city: string | null; line_count: number; lines: RtwLine[]; created_at: string; finished_at: string | null; holder_until: string | null }
export const useRtwLetters = () => {
  const uid = useUserId();
  return useQuery({
    queryKey: ['rtw', uid],
    enabled: !!uid,
    refetchInterval: 60_000,
    // Opening the app is when a waiting letter gets picked up.
    queryFn: async () => { await rpc('ul_rtw_claim').catch(() => null); return rpc<RtwLetter[]>('ul_rtw_letters'); },
  });
};
export const useRtwMember = () => useQuery({ queryKey: ['rtw', 'member'], queryFn: () => rpc<boolean>('ul_rtw_member') });
export const useRtwActions = () => {
  const inv = useInvalidate();
  return {
    start: useMutation({ mutationFn: (body: string) => rpc('ul_rtw_start', { p_body: body }), onSuccess: () => inv(['rtw']) }),
    join: useMutation({ mutationFn: () => rpc('ul_rtw_join'), onSuccess: () => inv(['rtw']) }),
    leave: useMutation({ mutationFn: () => rpc('ul_rtw_leave'), onSuccess: () => inv(['rtw']) }),
    write: useMutation({ mutationFn: (a: { id: string; body: string }) => rpc('ul_rtw_write', { p_letter: a.id, p_body: a.body }), onSuccess: () => inv(['rtw']) }),
  };
};

// ── campus Lore ────────────────────────────────────────────────────────────
export interface LoreEntry { id: string; term: string; meaning: string; mine?: boolean; created_at?: string }
export const useLore = () => useQuery({ queryKey: ['lore'], queryFn: () => rpc<LoreEntry[]>('ul_lore') });
export const useLoreToday = () => useQuery({ queryKey: ['lore', 'today'], staleTime: 60 * 60_000, queryFn: async () => (await rpc<LoreEntry[]>('ul_lore_today'))[0] ?? null });
export const useAddLore = () => {
  const inv = useInvalidate();
  return useMutation({ mutationFn: (a: { term: string; meaning: string }) => rpc('ul_lore_add', { p_term: a.term, p_meaning: a.meaning }), onSuccess: () => inv(['lore']) });
};
