-- Secret Santa Link schema. All access goes through the public functions at the bottom;
-- anon and authenticated have no direct table access. Safe to run more than once.
create schema if not exists extensions;
create extension if not exists pgcrypto with schema extensions;

-- ---------- tables ----------

create table if not exists groups (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique,
  name text not null check (char_length(name) between 1 and 60),
  budget_amount integer check (budget_amount between 1 and 100000),
  budget_currency text,
  gift_date date,
  organizer_token_hash text not null,
  drawn_at timestamptz,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null,
  constraint groups_budget_pair check ((budget_amount is null) = (budget_currency is null))
);
create index if not exists groups_created_idx on groups (created_at);
create index if not exists groups_expires_idx on groups (expires_at);

create table if not exists members (
  id uuid primary key default gen_random_uuid(),
  seq bigint generated always as identity, -- joining order
  group_id uuid not null references groups (id) on delete cascade,
  name text not null check (char_length(name) between 1 and 30),
  name_key text not null,
  is_organizer boolean not null default false,
  wishlist text check (char_length(wishlist) between 1 and 140),
  token_hashes text[] not null, -- one per device, newest last, at most 5
  recovery_hash text not null,  -- bcrypt: the code is short, so a fast hash would not protect it
  failed_recoveries integer not null default 0,
  first_failed_at timestamptz,
  locked_until timestamptz,
  joined_at timestamptz not null default now(),
  unique (group_id, name_key),
  unique (group_id, id)
);

-- Who gives to whom. Nothing but reveal() reads this table.
create table if not exists assignments (
  group_id uuid not null references groups (id) on delete cascade,
  giver_id uuid not null,
  receiver_id uuid not null,
  primary key (group_id, giver_id),
  unique (group_id, receiver_id),
  check (giver_id <> receiver_id),
  foreign key (group_id, giver_id) references members (group_id, id) on delete cascade,
  foreign key (group_id, receiver_id) references members (group_id, id) on delete cascade
);

alter table groups enable row level security;
alter table members enable row level security;
alter table assignments enable row level security;
revoke all on groups, members, assignments from public, anon, authenticated;

-- ---------- helpers (not callable by API roles) ----------

-- The clock. The app.now override is honoured only for the postgres session (tests);
-- API roles always get the real time.
create or replace function current_ts() returns timestamptz language sql stable
set search_path = public, extensions, pg_temp as $$
  select case when session_user = 'postgres'
    then coalesce(nullif(current_setting('app.now', true), '')::timestamptz, now())
    else now() end
$$;

create or replace function sha256_hex(p text) returns text language sql immutable
set search_path = public, extensions, pg_temp as $$
  select encode(digest(coalesce(p, ''), 'sha256'), 'hex')
$$;

-- Compares under a one-time key, so timing says nothing about how much of the value matched.
create or replace function same_secret(a text, b text) returns boolean language plpgsql volatile
set search_path = public, extensions, pg_temp as $$
declare k bytea := gen_random_bytes(32);
begin
  return coalesce(hmac(convert_to(a, 'UTF8'), k, 'sha256') = hmac(convert_to(b, 'UTF8'), k, 'sha256'), false);
end $$;

-- p_len characters from a 32-letter alphabet, 5 random bits each.
create or replace function random_text(p_alphabet text, p_len int) returns text language plpgsql volatile
set search_path = public, extensions, pg_temp as $$
declare v_bytes bytea := gen_random_bytes(p_len); v text := '';
begin
  if length(p_alphabet) <> 32 then raise exception 'alphabet must have 32 letters'; end if;
  for i in 0..p_len - 1 loop v := v || substr(p_alphabet, (get_byte(v_bytes, i) % 32) + 1, 1); end loop;
  return v;
end $$;

-- What a reader sees: compatibility forms unified, invisible characters gone, spaces collapsed.
-- Used to compare names and to look for links. Mirrors visible() in src/lib/validate.ts.
create or replace function visible_text(p text) returns text language sql immutable
set search_path = public, extensions, pg_temp as $$
  select btrim(regexp_replace(
    normalize(regexp_replace(normalize(coalesce(p, ''), NFKC),
      '[\u00ad\u034f\u061c\u115f\u1160\u17b4\u17b5\u180b-\u180f\u200b-\u200f\u202a-\u202e\u2060-\u206f\u2800\u3164\ufe00-\ufe0f\ufeff\uffa0\ufff9-\ufffb\U0001d173-\U0001d17a\U000e0000-\U000e0fff]', '', 'g'), NFKC),
    '[\s\u0001-\u0020\u007f-\u00a0\u1680\u2000-\u200a\u2028\u2029\u202f\u205f\u3000]+', ' ', 'g'))
$$;

-- Mirrors clean() in src/lib/validate.ts: collapse whitespace, drop control and text-direction
-- characters, 1..max characters, no links.
create or replace function clean_text(p text, p_max int, p_label text) returns text language plpgsql immutable
set search_path = public, extensions, pg_temp as $$
declare v text; v_seen text;
begin
  v := regexp_replace(normalize(coalesce(p, ''), NFC), '[\u061c\u200e\u200f\u202a-\u202e\u2066-\u2069]', '', 'g');
  v := btrim(regexp_replace(v, '[\s\u0001-\u0020\u007f-\u00a0\u1680\u2000-\u200a\u2028\u2029\u202f\u205f\u3000]+', ' ', 'g'));
  v_seen := visible_text(v);
  if v_seen = '' then raise exception 'Write your %.', p_label; end if;
  if char_length(v) > p_max then raise exception 'Keep your % to % characters.', p_label, p_max; end if;
  if v_seen ~* '(https?://|www\.|[[:alnum:]-]\.(com|net|org|io|co|ng|ly|me|app|xyz|link|info|biz|dev|gl|be|tv|to|ai|uk|us|ca|de|fr|so|shop|store|site|online|gg)(?![[:alnum:]]))' then
    raise exception 'Write your % without a link.', p_label;
  end if;
  return v;
end $$;

-- A group that exists and has not expired. p_lock takes the row lock that puts joining,
-- removing and drawing in single file.
create or replace function live_group(p_slug text, p_lock boolean) returns groups language plpgsql
security definer set search_path = public, extensions, pg_temp as $$
declare g groups;
begin
  if p_lock then
    select * into g from groups where slug = p_slug and expires_at > current_ts() for update;
  else
    select * into g from groups where slug = p_slug and expires_at > current_ts();
  end if;
  if not found then raise exception 'not found'; end if;
  return g;
end $$;

create or replace function owned_group(p_slug text, p_org_token text, p_lock boolean) returns groups language plpgsql
security definer set search_path = public, extensions, pg_temp as $$
declare g groups := live_group(p_slug, p_lock);
begin
  if not same_secret(g.organizer_token_hash, sha256_hex(p_org_token)) then raise exception 'not found'; end if;
  return g;
end $$;

-- The caller holds the group lock. Only hashes of the two secrets are kept.
create or replace function add_member(p_group uuid, p_name text, p_wishlist text, p_organizer boolean, p_token text, p_code text) returns void language plpgsql
security definer set search_path = public, extensions, pg_temp as $$
declare v_key text := lower(visible_text(p_name));
begin
  -- checked by hand: a unique-violation error would write the name to the database log
  if exists (select 1 from members where group_id = p_group and name_key = v_key) then
    raise exception 'Someone with that name is already in. Add an initial, or use your recovery code if that''s you.';
  end if;
  insert into members (group_id, name, name_key, is_organizer, wishlist, token_hashes, recovery_hash, joined_at)
    values (p_group, p_name, v_key, p_organizer, p_wishlist, array[sha256_hex(p_token)], crypt(p_code, gen_salt('bf', 8)), current_ts());
end $$;

-- Deletes groups past their date, members and assignments with them. Skips rows in use.
create or replace function purge_expired() returns integer language plpgsql
security definer set search_path = public, extensions, pg_temp as $$
declare n integer;
begin
  delete from groups where id in (
    select id from groups where expires_at <= current_ts() order by expires_at limit 500 for update skip locked);
  get diagnostics n = row_count;
  return n;
end $$;

-- ---------- public functions ----------

create or replace function create_group(p_name text, p_organizer_name text, p_wishlist text, p_budget_amount int, p_budget_currency text, p_gift_date date)
returns json language plpgsql
security definer set search_path = public, extensions, pg_temp as $$
declare
  v_today date := (current_ts() at time zone 'UTC')::date;
  v_slug text; v_token text := encode(gen_random_bytes(32), 'hex'); v_id uuid;
  v_member text := encode(gen_random_bytes(32), 'hex');
  v_code text := random_text('ABCDEFGHJKLMNPQRSTUVWXYZ23456789', 8);
begin
  p_name := clean_text(p_name, 60, 'group name');
  p_organizer_name := clean_text(p_organizer_name, 30, 'name');
  p_wishlist := case when visible_text(p_wishlist) = '' then null else clean_text(p_wishlist, 140, 'wishlist') end;
  if p_budget_amount is null then
    p_budget_currency := null;
  else
    if p_budget_amount not between 1 and 100000 then raise exception 'Choose a budget from 1 to 100000.'; end if;
    -- keep in step with CURRENCIES in src/lib/budget.ts
    if p_budget_currency is null or p_budget_currency not in (
      'USD','EUR','GBP','CAD','AUD','NZD','CHF','SEK','NOK','DKK','PLN','CZK','TRY','BRL','MXN','ZAR','NGN','GHS','KES','EGP','AED','SAR','INR','PKR','PHP','SGD','MYR','HKD','JPY','CNY'
    ) then raise exception 'Choose a currency from the list.'; end if;
  end if;
  -- one day of slack each way: it can still be yesterday, or already tomorrow, where the organizer is
  if p_gift_date < v_today - 1 then raise exception 'Choose a gift date that hasn''t passed.'; end if;
  if p_gift_date > (v_today + interval '18 months')::date + 1 then raise exception 'Choose a gift date within 18 months.'; end if;

  -- There are no accounts to limit by, so new groups share one per-minute limit, counted in single file.
  perform pg_advisory_xact_lock(727401);
  if (select count(*) from groups where created_at > current_ts() - interval '60 seconds') >= 60 then
    raise exception 'Lots of groups are being made right now. Try again in a minute.';
  end if;
  loop
    v_slug := random_text('abcdefghijkmnpqrstuvwxyz23456789', 10);
    exit when not exists (select 1 from groups where slug = v_slug);
  end loop;
  insert into groups (slug, name, budget_amount, budget_currency, gift_date, organizer_token_hash, created_at, expires_at)
    values (v_slug, p_name, p_budget_amount, p_budget_currency, p_gift_date, sha256_hex(v_token), current_ts(),
      case when p_gift_date is null then current_ts() + interval '60 days' else (p_gift_date + 31)::timestamp at time zone 'UTC' end)
    returning id into v_id;
  perform add_member(v_id, p_organizer_name, p_wishlist, true, v_member, v_code);
  perform purge_expired();
  return json_build_object('slug', v_slug, 'organizer_token', v_token, 'member_token', v_member, 'recovery_code', v_code);
end $$;

-- What anyone with the join link can see. Never a wishlist, never a match.
create or replace function get_group(p_slug text) returns json language sql stable
security definer set search_path = public, extensions, pg_temp as $$
  select json_build_object(
    'name', g.name, 'budget_amount', g.budget_amount, 'budget_currency', g.budget_currency,
    'gift_date', g.gift_date, 'drawn', g.drawn_at is not null,
    'members', (select coalesce(json_agg(m.name order by m.seq), '[]'::json) from members m where m.group_id = g.id))
  from groups g where g.slug = p_slug and g.expires_at > current_ts()
$$;

-- The same, plus the ids the remove button needs. The organizer sees no wishlist and no match either.
create or replace function get_group_owner(p_slug text, p_org_token text) returns json language plpgsql
security definer set search_path = public, extensions, pg_temp as $$
declare g groups := owned_group(p_slug, p_org_token, false);
begin
  return json_build_object(
    'name', g.name, 'budget_amount', g.budget_amount, 'budget_currency', g.budget_currency,
    'gift_date', g.gift_date, 'drawn', g.drawn_at is not null,
    'members', (select coalesce(json_agg(json_build_object('id', m.id, 'name', m.name, 'is_organizer', m.is_organizer) order by m.seq), '[]'::json)
      from members m where m.group_id = g.id));
end $$;

-- The browser makes the two secrets and keeps them before it asks. If the answer gets lost, asking
-- again with the same token replaces the first try instead of leaving a second person in the draw.
create or replace function join_group(p_slug text, p_name text, p_wishlist text, p_member_token text, p_recovery_code text) returns void language plpgsql
security definer set search_path = public, extensions, pg_temp as $$
declare g groups := live_group(p_slug, true);
begin
  if g.drawn_at is not null then raise exception 'Names have already been drawn, so this group is closed.'; end if;
  if (p_member_token ~ '^[0-9a-f]{64}$' and p_recovery_code ~ '^[A-HJ-NP-Z2-9]{8}$') is not true then raise exception 'bad secret'; end if;
  p_name := clean_text(p_name, 30, 'name');
  p_wishlist := case when visible_text(p_wishlist) = '' then null else clean_text(p_wishlist, 140, 'wishlist') end;
  if exists (select 1 from members where group_id = g.id and is_organizer and sha256_hex(p_member_token) = any (token_hashes)) then
    raise exception 'not found';
  end if;
  delete from members where group_id = g.id and sha256_hex(p_member_token) = any (token_hashes); -- comes back if anything below fails
  if (select count(*) from members where group_id = g.id) >= 50 then
    raise exception 'This group is full. 50 people is the limit.';
  end if;
  if (select count(*) from members where group_id = g.id and not is_organizer and joined_at > current_ts() - interval '60 seconds') >= 10 then
    raise exception 'Too many people joining at once. Try again in a minute.';
  end if;
  perform add_member(g.id, p_name, p_wishlist, false, p_member_token, p_recovery_code);
end $$;

create or replace function remove_member(p_slug text, p_org_token text, p_member_id uuid) returns void language plpgsql
security definer set search_path = public, extensions, pg_temp as $$
declare g groups := owned_group(p_slug, p_org_token, true); v_organizer boolean;
begin
  if g.drawn_at is not null then raise exception 'Names have already been drawn.'; end if;
  select is_organizer into v_organizer from members where id = p_member_id and group_id = g.id;
  if not found then raise exception 'not found'; end if;
  if v_organizer then raise exception 'The organizer can''t be removed.'; end if;
  delete from members where id = p_member_id;
end $$;

-- Shuffles everyone into one ring; each person gives to the next. One ring means nobody can
-- draw themselves. gen_random_uuid() is cryptographically random. Returns nothing on purpose.
-- p_expected is how many people the organizer was looking at: a draw can't be undone, so it
-- must not include someone they haven't seen.
create or replace function draw(p_slug text, p_org_token text, p_expected int) returns void language plpgsql
security definer set search_path = public, extensions, pg_temp as $$
declare g groups := owned_group(p_slug, p_org_token, true); -- the row lock makes a second draw wait, then fail below
  v_count int;
begin
  if g.drawn_at is not null then raise exception 'Names have already been drawn.'; end if;
  select count(*) into v_count from members where group_id = g.id;
  if v_count < 3 then raise exception 'You need at least 3 people to draw.'; end if;
  if p_expected is distinct from v_count then
    raise exception 'The group changed while you were looking. Check the list, then draw again.';
  end if;
  with ring as materialized (
    select id, row_number() over (order by gen_random_uuid()) as pos, count(*) over () as n
    from members where group_id = g.id
  )
  insert into assignments (group_id, giver_id, receiver_id)
    select g.id, a.id, b.id from ring a join ring b on b.pos = a.pos % a.n + 1;
  update groups set drawn_at = current_ts() where id = g.id;
end $$;

-- The only way to a match, and only to your own.
create or replace function reveal(p_slug text, p_member_token text) returns json language plpgsql
security definer set search_path = public, extensions, pg_temp as $$
declare g groups := live_group(p_slug, false); v_id uuid; v_name text; v_giftee json;
begin
  select id, name into v_id, v_name from members where group_id = g.id and sha256_hex(p_member_token) = any (token_hashes);
  if not found then raise exception 'not found'; end if;
  if g.drawn_at is null then return json_build_object('me', v_name, 'drawn', false); end if;
  select json_build_object('name', m.name, 'wishlist', m.wishlist) into v_giftee
    from assignments a join members m on m.id = a.receiver_id where a.group_id = g.id and a.giver_id = v_id;
  return json_build_object('me', v_name, 'drawn', true, 'giftee', v_giftee);
end $$;

-- Gives this device its own token. A wrong code comes back as {error}, not an exception:
-- an exception would roll back the count of wrong tries.
create or replace function recover(p_slug text, p_name text, p_code text) returns json language plpgsql
security definer set search_path = public, extensions, pg_temp as $$
declare
  g groups := live_group(p_slug, false); m members; v_token text;
  v_code text := upper(regexp_replace(coalesce(p_code, ''), '[^A-Za-z0-9]', '', 'g'));
begin
  select * into m from members where group_id = g.id and name_key = lower(visible_text(p_name)) for update;
  if not found then return json_build_object('error', 'That name and code don''t match.'); end if;
  if m.locked_until > current_ts() then
    return json_build_object('error', 'Too many tries. Wait an hour, then try again.');
  end if;
  if same_secret(m.recovery_hash, crypt(v_code, m.recovery_hash)) then
    v_token := encode(gen_random_bytes(32), 'hex');
    update members set failed_recoveries = 0, first_failed_at = null, locked_until = null,
      token_hashes = (token_hashes || sha256_hex(v_token))[greatest(cardinality(token_hashes) - 3, 1):]
      where id = m.id;
    return json_build_object('member_token', v_token, 'name', m.name);
  end if;
  if m.first_failed_at is null or m.first_failed_at <= current_ts() - interval '1 hour' then
    m.failed_recoveries := 0; m.first_failed_at := current_ts();
  end if;
  update members set failed_recoveries = m.failed_recoveries + 1, first_failed_at = m.first_failed_at,
    locked_until = case when m.failed_recoveries + 1 >= 5 then current_ts() + interval '1 hour' end
    where id = m.id;
  return json_build_object('error', 'That name and code don''t match.');
end $$;

-- ---------- permissions ----------
revoke execute on function current_ts(), sha256_hex(text), same_secret(text, text), random_text(text, int), visible_text(text),
  clean_text(text, int, text), live_group(text, boolean), owned_group(text, text, boolean),
  add_member(uuid, text, text, boolean, text, text), purge_expired() from public, anon, authenticated;
revoke execute on function create_group(text, text, text, int, text, date), get_group(text), get_group_owner(text, text),
  join_group(text, text, text, text, text), remove_member(text, text, uuid), draw(text, text, int), reveal(text, text), recover(text, text, text)
  from public, anon, authenticated;
grant execute on function create_group(text, text, text, int, text, date), get_group(text), get_group_owner(text, text),
  join_group(text, text, text, text, text), remove_member(text, text, uuid), draw(text, text, int), reveal(text, text), recover(text, text, text)
  to anon;

-- ---------- daily clean-up, where pg_cron exists (create_group also cleans up as it goes) ----------
do $$ begin
  if exists (select 1 from pg_available_extensions where name = 'pg_cron') then
    create extension if not exists pg_cron;
    perform cron.schedule('purge-expired-groups', '17 3 * * *', 'select public.purge_expired()');
  end if;
exception when others then
  raise warning 'daily clean-up was not scheduled: %', sqlerrm;
end $$;
