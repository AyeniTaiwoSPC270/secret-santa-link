# Secret Santa link: spec and build plan (standalone handoff)

Open source (MIT), no login, global audience (no region-specific words), needed fast: ship within a day or two.
Build it as a NEW repo and a NEW Vercel project, modelled on a sibling app, "Resolution Pact" (repo AyeniTaiwoSPC270/resolution-pact, live at https://resolution-pact.vercel.app/). Read that repo for patterns: Svelte 5 + Vite + TypeScript static app, hash routing, Supabase reached only through SECURITY DEFINER RPC functions, Vitest + Testing Library, Playwright e2e, a scratch-Postgres test script (`supabase/tests/run.sh`), design tokens in `src/styles/`, `DESIGN.md`, `docs/superpowers/` specs and plans.

## 1. What it is
One person (the organizer) creates a group and shares one link. Friends open the link and join with a name (and an optional wishlist hint). When everyone is in, the organizer presses Draw. Each person then reopens the same link on the same phone and sees who they must buy a gift for, plus that person's wishlist, the budget and the gift date. Nobody, the organizer included, can see anyone else's match.

## 2. Decisions already made by the owner
- Reveal: everyone joins from the one shared link; after the draw the same link reveals their match on the same device. A recovery code covers a lost phone or cleared browser.
- Everyone joins themselves; the organizer presses Draw.
- Version 1 extras: budget + gift date (set by organizer, shown to all) and a wishlist per person (visible only to the person who drew them, after the draw).
- Not in v1: do-not-match pairs, anonymous chat, redraw, accounts, email or SMS.
- Retention: a group's data auto-deletes 30 days after the gift date.
- Separate project; share the existing Supabase org (a NEW Supabase project is simplest and safest; do not reuse Resolution Pact's database).

## 3. My calls (the owner has not decided these; change if wrong)
- Name: "Secret Santa Link" as a working title (find a nicer one if you like). Reuse Resolution Pact's look (warm paper `#f7f2e8`, ink `#1c1814`, vermilion action `#c8340f`, sun-yellow `#ffc934`, thick ink outlines, hard offset shadows, Anybody + Figtree fonts) but make the accent festive (e.g. a green second accent is fine) and draw a new logo (a gift box or a hat in the same chunky style). Keep contrast at least 4.5:1, ink on yellow at least 7:1; one filled primary button per view; meaning never by colour alone; all animation off under `prefers-reduced-motion`.
- Group size: 3 to 50 people. The organizer is automatically the first member.
- The organizer can remove a member before the draw. No changes to membership after the draw (joining closes).
- One draw only. If someone drops out after the draw, the organizer must start a new group (state this in the UI).
- Mobile-first, 390px wide. WhatsApp sharing is the main channel (Send on WhatsApp, Copy link, native share).

## 4. User flows
1. **Create**: organizer enters group name, their own name, optional budget (amount + currency), optional gift date. Result: an organizer link (private) and a join link (public). Creating also makes the organizer a member.
2. **Join**: open `/#/g/<slug>`, type a name, optional wishlist (max 140 chars). Server returns a member token (stored in localStorage for that group) and a recovery code (6 to 8 chars, shown once, "save this"). Names must be unique within a group after normalisation.
3. **Waiting room** (before draw): everyone sees the member count and names, the budget and date. Organizer (via organizer link `/#/o/<slug>/<token>`) sees members with a remove button and a Draw button, enabled at 3 or more members. Confirm dialog before Draw ("This cannot be undone").
4. **After draw**: join link for a member with a valid token shows "You are Secret Santa for **Name**", their wishlist, budget and date. Someone without a token sees "The draw is done" and an "I lost access" form taking name + recovery code.
5. **Recovery**: name + recovery code restores the member token on a new device.
6. **Expired**: after retention, the group is gone ("This group has ended").

## 5. Privacy and security requirements (the point of the product)
- Assignments live in a table that anon cannot read. The draw happens inside one SQL function; the result is never returned to the organizer or anyone else.
- A member can fetch only their own giftee through `reveal(slug, member_token)`. Wishlist of the giftee is returned there; wishlists are never returned in any other function.
- Tokens: organizer token and member tokens are random (at least 128 bits), stored only as sha256 hashes in the database. Recovery codes stored hashed too, compared in constant time, with attempt limits (for example 5 wrong tries per member per hour, then locked for that hour).
- Row level security on, no table privileges for `anon`; execute only on the public RPCs (revoke from public, grant to anon explicitly). Internal helpers not executable by anon. Set `search_path` on every SECURITY DEFINER function.
- Draw algorithm: a uniformly random single cyclic permutation (shuffle members, give each the next in the ring). This guarantees nobody draws themselves for 3+ members. Use `gen_random_uuid()` ordering or `pgcrypto` randomness, not `random()` seeded predictably. Make Draw idempotent: a second call fails with "already drawn", and two concurrent calls must not produce two draws (lock the group row).
- Input limits mirrored in the DB: group name 60, names 30, wishlist 140, budget amount 1 to 100000, currency from a fixed list, max 50 members. No links in text fields (same rule as the sibling app) so the app cannot be used for spam.
- Rate limit creation and joining per group (for example max 10 joins per minute per group) and cap group creation with a global per-minute limit inside the function (there are no accounts to rate limit by).
- Never put real people's names in logs, URLs or analytics. No analytics. No third-party scripts. A strict CSP in `vercel.json` is welcome.
- Auto-delete: a `purge_expired()` function deletes groups whose gift date + 30 days has passed (groups without a gift date expire 60 days after creation). Run it opportunistically from `create_group` and, if the `pg_cron` extension is available on the project, daily. Cascade-delete members and assignments.
- The organizer can see who is in the group but, after the draw, only that the draw is done. The organizer also cannot see the other members' wishlists.

## 5b. Data model (suggested)
- `groups(id uuid pk, slug text unique, name, budget_amount int null, budget_currency text null, gift_date date null, organizer_token_hash text, drawn_at timestamptz null, created_at, expires_at)`
- `members(id uuid pk, group_id fk on delete cascade, name, name_key (normalised, unique per group), wishlist text null, token_hash, recovery_hash, failed_recoveries int, locked_until timestamptz, joined_at)`
- `assignments(group_id fk on delete cascade, giver_id fk, receiver_id fk, primary key (group_id, giver_id), unique (group_id, receiver_id))` (no anon access)
- RPCs: `create_group`, `get_group(slug)` (public view: name, budget, date, member names, drawn flag), `join_group(slug, name, wishlist)`, `remove_member(slug, org_token, member_id)`, `draw(slug, org_token)`, `reveal(slug, member_token)`, `recover(slug, name, code)`, `get_group_owner(slug, org_token)`, `purge_expired()`.
- Name normalisation: NFKC, trim, collapse spaces, strip zero-width characters, case-fold (same as the sibling app).

## 6. Build plan (test first, one task at a time)
Use TDD: write the failing test, watch it fail, then implement. Keep migrations re-runnable.

1. **Scaffold**: Vite + Svelte 5 + TS, Vitest, Playwright, fonts, tokens (copy and adapt Resolution Pact's `src/styles`), hash router (`/`, `/g/<slug>`, `/o/<slug>/<token>`), `.env.production` with the new Supabase URL and publishable key (public by design), MIT licence, README, `vercel.json`.
2. **Database + tests**: migration `0001_init.sql` with tables, RLS, grants, functions above. `supabase/tests/run.sh` against a scratch Postgres (refuse non-scratch URLs; simulate Supabase default grants; run SQL tests). Tests must cover: privilege checks (anon cannot select any table or run helpers), draw is a single cycle (nobody draws self, everyone gives and receives exactly once, for sizes 3, 4, 7, 50), draw twice fails, concurrent draw (16 parallel calls produce exactly one draw), join closes after draw, min 3 members, name uniqueness after normalisation, token hashing (no plaintext tokens stored), reveal returns only own giftee, wrong token returns nothing (same error as not found), recovery lockout, limits, link-free text, purge deletes expired and cascades, wishlist never leaves via `get_group`.
3. **API layer** `src/lib/api.ts` with friendly error mapping (a whitelist of safe messages; everything else becomes "Something went wrong. Try again."), plus `validate.ts`, local token storage `tokens.ts` (per group, localStorage, tolerate it being unavailable).
4. **Pages**: Home (create form, how it works in 3 steps, example), Group join/waiting/revealed/recover states, Organizer page (member list, remove, Draw with confirm, links with copy buttons), "ended" and not-found states. Share bar (WhatsApp, Telegram, X, native, copy).
5. **Reveal moment**: a little gift-opening animation (CSS only, off under reduced motion), then the name large, wishlist, budget, date, an "Add to calendar" ICS (use the public link only, never any token).
6. **Logo, icons, link preview**: draw the mark once in `src/lib/mark.ts`, generate favicon, apple-touch icon, 192/512 icons and a 1200x630 `og-image.png` with a Playwright script (see the sibling repo's `scripts/make-icons.mjs`); absolute `og:image` URL for the new domain.
7. **Docs and CI**: README (what it is, privacy model in plain words, how to self-host, how to run tests), `DESIGN.md`, a copy test that bans region-specific words.
8. **Verify, review, deploy**: run all tests, build, DB tests and e2e (create, two friends join, draw, each reveals a different giftee, organizer cannot see matches). Take 390px screenshots of every state. One fresh reviewer pass on the whole branch with focus on: the privacy requirements in section 5, concurrent draw, token handling, reduced motion, contrast. Then apply the migration to the new Supabase project, push to `main`, connect Vercel (project from the git repo, turn off Vercel login protection so the public can open it), confirm the deployment is READY, then test a full flow on the live URL with a throwaway group (and let it expire or delete it).

## 7. Edge cases to handle explicitly
- Same name entered twice (reject with a clear message, suggest adding an initial).
- Organizer shares the organizer link by mistake (the organizer page is the only place with Draw/remove; keep the join link and the organizer link visually distinct, with a warning on the organizer link).
- Someone joins on two devices: second device must use recovery, not create a duplicate.
- Browser storage cleared after the draw: recovery flow.
- A member removed before the draw while viewing the waiting room: friendly message on next action.
- Draw with exactly 3 members, and with 50 members.
- Gift date in the past or very far future (accept up to 18 months ahead; reject past dates on create).
- Very long names or emoji (count code points; wrap safely at 320px).
- Clock/timezone: gift date is a plain date; show it as written, no timezone conversion.

## 8. Open questions for the owner (non-blocking; defaults above)
Final product name, whether to add do-not-match pairs in v2, and whether the organizer should be allowed to join as a "just organizing" non-participant.
