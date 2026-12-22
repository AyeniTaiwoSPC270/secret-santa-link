-- Each block raises on failure. Run through run.sh.
create function pg_temp.err(q text) returns text language plpgsql as $$
begin execute q; return null; exception when others then return sqlerrm; end $$;
-- a group with n members (organizer plus n-1). Older join times, so the per-minute limit stays out of the way.
create function pg_temp.grp(n int, out slug text, out org text, out toks text[]) language plpgsql as $$
declare g json; i int;
begin
  g := create_group('Test group', 'Member 1', 'Hint 1', 25, 'USD', null);
  slug := g->>'slug'; org := g->>'organizer_token'; toks := array[g->>'member_token'];
  for i in 2..n loop
    toks := toks || (test.j(slug, 'Member ' || i, 'Hint ' || i)->>'member_token');
    update members set joined_at = now() - interval '10 minutes';
  end loop;
  update groups set created_at = now() - interval '10 minutes';
end $$;

-- ---------- privileges ----------
do $$ declare t text; r text; f record; allowed text[] := array['create_group','get_group','join_group','remove_member','draw','reveal','recover','get_group_owner']; begin
  foreach r in array array['anon', 'authenticated'] loop
    for t in select tablename from pg_tables where schemaname = 'public' loop
      assert not has_table_privilege(r, 'public.' || t, 'select, insert, update, delete, truncate, references, trigger'), r || ' has a privilege on ' || t;
    end loop;
    for f in select p.oid, p.proname from pg_proc p where p.pronamespace = 'public'::regnamespace loop
      assert has_function_privilege(r, f.oid, 'execute') = (r = 'anon' and f.proname = any (allowed)), r || ' execute on ' || f.proname;
    end loop;
  end loop;
  assert (select count(*) from pg_proc where pronamespace = 'public'::regnamespace and proname = any (allowed)) = 8, 'eight public functions, no overloads';
  assert not exists (select 1 from pg_class where relnamespace = 'public'::regnamespace and relkind = 'r' and not relrowsecurity), 'rls on every table';
  assert not exists (select 1 from pg_policies where schemaname = 'public'), 'no policies';
  assert not exists (select 1 from pg_proc where pronamespace = 'public'::regnamespace and not coalesce(array_to_string(proconfig, ',') like '%search_path=%', false)), 'search_path pinned on every function';
end $$;
begin; set local role anon;
do $$ declare t text; begin
  foreach t in array array['groups', 'members', 'assignments'] loop
    begin execute format('select * from %I', t); raise exception 'anon read %', t; exception when insufficient_privilege then null; end;
  end loop;
  begin perform purge_expired(); raise exception 'anon ran purge_expired'; exception when insufficient_privilege then null; end;
  perform create_group('Office', 'Ada', null, null, null, null);
end $$;
rollback;

-- ---------- create: secrets are random, long and stored only as hashes ----------
do $$ declare g json; row_text text; m members; begin
  g := create_group('  Office   party ', 'Ada', 'Blue  socks', 20, 'EUR', current_date + 3);
  assert g->>'slug' ~ '^[a-z2-9]{10}$', 'slug format';
  assert g->>'organizer_token' ~ '^[0-9a-f]{64}$' and g->>'member_token' ~ '^[0-9a-f]{64}$', 'token format';
  assert g->>'organizer_token' <> g->>'member_token', 'separate tokens';
  assert g->>'recovery_code' ~ '^[A-HJ-NP-Z2-9]{8}$', 'recovery code format';
  select * into m from members where name = 'Ada' order by joined_at desc limit 1;
  assert m.wishlist = 'Blue socks', 'wishlist is stored, spaces collapsed';
  select string_agg(x::text, ' ') into row_text from (select to_json(gr)::text x from groups gr union all select to_json(me)::text from members me) s;
  assert strpos(row_text, g->>'organizer_token') = 0, 'organizer token in plain text';
  assert strpos(row_text, g->>'member_token') = 0, 'member token in plain text';
  assert strpos(row_text, g->>'recovery_code') = 0, 'recovery code in plain text';
  assert strpos(row_text, encode(extensions.digest(g->>'recovery_code', 'sha256'), 'hex')) = 0, 'a short code needs a slow salted hash';
  assert (select name from groups where slug = g->>'slug') = 'Office party', 'group name cleaned';
end $$;

-- ---------- public view: names, budget, date, drawn; never a wishlist, id or secret ----------
do $$ declare s record; j json; o json; begin
  select * into s from pg_temp.grp(4);
  j := get_group(s.slug);
  assert (select array_agg(k order by k) from json_object_keys(j) k) = array['budget_amount','budget_currency','drawn','gift_date','members','name'], 'public keys: ' || j::text;
  assert j->>'members' = '["Member 1", "Member 2", "Member 3", "Member 4"]' and (j->>'drawn')::boolean = false, 'names in joining order: ' || (j->>'members');
  assert j::text not like '%Hint%', 'wishlist leaked by get_group';
  o := get_group_owner(s.slug, s.org);
  assert json_array_length(o->'members') = 4 and (o->'members'->0->>'is_organizer')::boolean and not (o->'members'->1->>'is_organizer')::boolean, 'owner view';
  assert o::text not like '%Hint%', 'wishlist leaked by get_group_owner';
  assert get_group('nope234567') is null, 'unknown slug is null';
  perform test.d(s.slug, s.org);
  assert (get_group(s.slug)->>'drawn')::boolean, 'drawn flag public';
  assert get_group(s.slug)::text not like '%Hint%' and get_group_owner(s.slug, s.org)::text not like '%Hint%', 'wishlist leaked after the draw';
  assert (select array_agg(k order by k) from json_object_keys(get_group_owner(s.slug, s.org)) k) = array['budget_amount','budget_currency','drawn','gift_date','members','name'], 'owner keys after draw';
  assert (select array_agg(k order by k) from json_object_keys(get_group_owner(s.slug, s.org)->'members'->0) k) = array['id','is_organizer','name'], 'owner member keys after draw';
end $$;

-- ---------- wrong secrets all look like "not found" ----------
do $$ declare s record; other record; mid uuid; q text; begin
  select * into s from pg_temp.grp(3); select * into other from pg_temp.grp(3);
  select id into mid from members where name = 'Member 2' and group_id = (select id from groups where slug = s.slug);
  foreach q in array array[
    format('select test.d(%L, %L)', s.slug, 'wrong'), format('select test.d(%L, null)', s.slug), format('select test.d(%L, %L)', s.slug, ''),
    format('select test.d(%L, %L)', s.slug, s.toks[1]), format('select test.d(%L, %L)', s.slug, other.org), format('select test.d(%L, %L)', 'nope234567', s.org),
    format('select get_group_owner(%L, %L)', s.slug, 'wrong'), format('select get_group_owner(%L, %L)', s.slug, s.toks[1]),
    format('select remove_member(%L, %L, %L)', s.slug, s.toks[1], mid), format('select remove_member(%L, %L, %L)', other.slug, other.org, mid),
    format('select reveal(%L, %L)', s.slug, 'wrong'), format('select reveal(%L, null)', s.slug), format('select reveal(%L, %L)', s.slug, ''),
    format('select reveal(%L, %L)', s.slug, s.org), format('select reveal(%L, %L)', s.slug, other.toks[1]), format('select reveal(%L, %L)', 'nope234567', s.toks[1])
  ] loop
    assert pg_temp.err(q) = 'not found', q || ' gave ' || coalesce(pg_temp.err(q), 'no error');
  end loop;
  assert (select count(*) from members where id = mid) = 1, 'nobody was removed';
end $$;

-- ---------- the draw is one ring, for every size ----------
do $$ declare s record; n int; gid uuid; cur uuid; start_id uuid; steps int; i int; r json; seen text[]; begin
  foreach n in array array[3, 4, 7, 50] loop
    select * into s from pg_temp.grp(n);
    select id into gid from groups where slug = s.slug;
    perform test.d(s.slug, s.org);
    assert (select count(*) from assignments where group_id = gid) = n, 'everyone gives once';
    assert (select count(distinct receiver_id) from assignments where group_id = gid) = n, 'everyone receives once';
    assert not exists (select 1 from assignments where group_id = gid and giver_id = receiver_id), 'nobody draws themselves';
    select giver_id into start_id from assignments where group_id = gid limit 1; cur := start_id; steps := 0;
    loop select receiver_id into cur from assignments where giver_id = cur; steps := steps + 1; exit when cur = start_id or steps > n; end loop;
    assert steps = n, format('size %s: ring length %s', n, steps);
    seen := '{}';
    for i in 1..n loop
      r := reveal(s.slug, s.toks[i]);
      assert r->>'me' = 'Member ' || i, 'reveal knows who is asking';
      assert r->'giftee'->>'name' = (select m.name from assignments a join members m on m.id = a.receiver_id join members g on g.id = a.giver_id where a.group_id = gid and g.name = 'Member ' || i), 'reveal shows the own giftee';
      assert r->'giftee'->>'wishlist' = replace(r->'giftee'->>'name', 'Member', 'Hint'), 'with that person''s wishlist';
      assert (select array_agg(k order by k) from json_object_keys(r) k) = array['drawn','giftee','me'], 'reveal returns nothing else';
      seen := seen || (r->'giftee'->>'name');
    end loop;
    assert (select count(distinct x) from unnest(seen) x) = n, 'every giftee is different';
  end loop;
end $$;

-- the ring varies: 3 people have 2 possible rings, and 60 draws should show both, close to evenly
do $$ declare s record; hits int := 0; i int; begin
  for i in 1..60 loop
    select * into s from pg_temp.grp(3); perform test.d(s.slug, s.org);
    if reveal(s.slug, s.toks[1])->'giftee'->>'name' = 'Member 2' then hits := hits + 1; end if;
  end loop;
  assert hits between 10 and 50, 'draw looks biased: ' || hits || ' of 60';
end $$;

-- ---------- before and after the draw ----------
do $$ declare s record; mid uuid; org_id uuid; r json; begin
  select * into s from pg_temp.grp(2);
  assert pg_temp.err(format('select test.d(%L, %L)', s.slug, s.org)) = 'You need at least 3 people to draw.', 'two is too few';
  r := reveal(s.slug, s.toks[2]);
  assert r->>'me' = 'Member 2' and not (r->>'drawn')::boolean and r->'giftee' is null, 'before the draw a member only sees that they are in: ' || r::text;
  s.toks := s.toks || (test.j(s.slug, 'Member 3', null)->>'member_token');
  s.toks := s.toks || (test.j(s.slug, 'Member 4', '   ')->>'member_token');
  -- remove one, who then loses access; the organizer cannot be removed
  select id into mid from members where name = 'Member 4' and group_id = (select id from groups where slug = s.slug);
  select id into org_id from members where is_organizer and group_id = (select id from groups where slug = s.slug);
  assert pg_temp.err(format('select remove_member(%L, %L, %L)', s.slug, s.org, org_id)) = 'The organizer can''t be removed.', 'organizer stays';
  perform remove_member(s.slug, s.org, mid);
  assert pg_temp.err(format('select reveal(%L, %L)', s.slug, s.toks[4])) = 'not found', 'removed member has no access';
  assert json_array_length(get_group(s.slug)->'members') = 3, 'removed from the list';
  perform test.d(s.slug, s.org);
  assert pg_temp.err(format('select test.d(%L, %L)', s.slug, s.org)) = 'Names have already been drawn.', 'one draw only';
  assert pg_temp.err(format('select test.j(%L, %L, null)', s.slug, 'Late')) = 'Names have already been drawn, so this group is closed.', 'joining closes';
  select id into mid from members where name = 'Member 2' and group_id = (select id from groups where slug = s.slug);
  assert pg_temp.err(format('select remove_member(%L, %L, %L)', s.slug, s.org, mid)) = 'Names have already been drawn.', 'membership is frozen';
end $$;

-- ---------- names are unique after normalisation ----------
do $$ declare s record; n text; taken constant text := 'Someone with that name is already in. Add an initial, or use your recovery code if that''s you.'; begin
  select * into s from pg_temp.grp(1);
  perform test.j(s.slug, 'José Ruiz', null);
  foreach n in array array['José Ruiz', 'josé ruiz', '  JOSÉ   ruiz ', E'Jose\u0301 Ruiz', E'Jo\u200Bsé Ruiz', E'José\u00A0Ruiz', 'Ｊｏｓé Ruiz', E'\u202EJosé Ruiz', E'José\u00AD Ruiz', E'Jose\u034F\u0301 Ruiz', E'José Ruiz\U000E0061', E'José\uFFF9 Ruiz'] loop
    assert pg_temp.err(format('select test.j(%L, %L, null)', s.slug, n)) = taken, 'duplicate accepted: ' || n;
  end loop;
  perform test.j(s.slug, 'José R', null);
  assert pg_temp.err(format('select test.j(%L, %L, null)', s.slug, E'\u200B\u2060\U000E0061')) = 'Write your name.', 'invisible name';
  assert pg_temp.err(format('select test.j(%L, null, null)', s.slug)) = 'Write your name.', 'null name';
end $$;

-- ---------- a join that is sent twice is one person ----------
do $$ declare s record; t text := repeat('ab', 32); gid uuid; begin
  select * into s from pg_temp.grp(2); select id into gid from groups where slug = s.slug;
  perform join_group(s.slug, 'Bo', 'Tea', t, 'ABCD2345');
  perform join_group(s.slug, 'Bo', 'Tea', t, 'ABCD2345');
  assert (select count(*) from members where group_id = gid) = 3, 'same person, same name';
  perform join_group(s.slug, 'Bo B', 'Coffee', t, 'ABCD2345');
  assert (select array_agg(name order by seq) from members where group_id = gid) = array['Member 1', 'Member 2', 'Bo B'], 'a corrected name replaces the first try';
  assert pg_temp.err(format('select join_group(%L, %L, null, %L, %L)', s.slug, 'Member 2', t, 'ABCD2345')) like 'Someone with that name%', 'taken names still refused';
  assert (select count(*) from members where group_id = gid) = 3, 'a refused retry keeps the first try';
  assert recover(s.slug, 'Bo B', 'abcd 2345')->>'member_token' is not null, 'the code works';
  assert pg_temp.err(format('select join_group(%L, %L, null, %L, %L)', s.slug, 'Org 2', s.toks[1], 'ABCD2345')) = 'not found', 'the organizer''s place cannot be replaced';
  perform test.d(s.slug, s.org);
  assert pg_temp.err(format('select join_group(%L, %L, null, %L, %L)', s.slug, 'Bo C', t, 'ABCD2345')) like 'Names have already been drawn%', 'frozen after the draw';
  assert reveal(s.slug, t)->>'me' = 'Bo B', 'and the place is kept';
end $$;
do $$ declare s record; bad text; begin
  select * into s from pg_temp.grp(1);
  foreach bad in array array['', 'short', repeat('g', 64), repeat('a', 65)] loop
    assert pg_temp.err(format('select join_group(%L, %L, null, %L, %L)', s.slug, 'Bo', bad, 'ABCD2345')) = 'bad secret', 'weak token ' || bad;
  end loop;
  assert pg_temp.err(format('select join_group(%L, %L, null, null, %L)', s.slug, 'Bo', 'ABCD2345')) = 'bad secret', 'null token';
  assert pg_temp.err(format('select join_group(%L, %L, null, %L, %L)', s.slug, 'Bo', repeat('a', 64), 'AAAA')) = 'bad secret', 'short code';
  assert pg_temp.err(format('select join_group(%L, %L, null, %L, null)', s.slug, 'Bo', repeat('a', 64))) = 'bad secret', 'null code';
end $$;

-- ---------- the draw is for the list the organizer saw ----------
do $$ declare s record; e text; begin
  select * into s from pg_temp.grp(4);
  foreach e in array array['3', '5', 'null'] loop
    assert pg_temp.err(format('select draw(%L, %L, %s)', s.slug, s.org, e)) = 'The group changed while you were looking. Check the list, then draw again.', 'expected ' || e;
  end loop;
  perform draw(s.slug, s.org, 4);
end $$;

-- ---------- limits ----------
do $$ declare s record; i int; e text; begin
  select * into s from pg_temp.grp(1);
  assert pg_temp.err(format('select create_group(%L, %L, null, null, null, null)', repeat('a', 61), 'Ada')) = 'Keep your group name to 60 characters.', 'group name 61';
  assert pg_temp.err(format('select create_group(%L, %L, null, null, null, null)', repeat('a', 60), repeat('🎁', 30))) is null, '60 and 30 emoji ok';
  assert pg_temp.err(format('select create_group(%L, %L, null, null, null, null)', 'x', repeat('🎁', 31))) = 'Keep your name to 30 characters.', 'name 31';
  assert pg_temp.err(format('select create_group(%L, %L, null, null, null, null)', ' ', 'Ada')) = 'Write your group name.', 'blank group name';
  assert pg_temp.err(format('select test.j(%L, %L, %L)', s.slug, 'Bo', repeat('w', 141))) = 'Keep your wishlist to 140 characters.', 'wishlist 141';
  assert pg_temp.err(format('select test.j(%L, %L, %L)', s.slug, 'Bo', repeat('w', 140))) is null, 'wishlist 140';
  foreach e in array array['0', '-1', '100001'] loop
    assert pg_temp.err(format('select create_group(%L, %L, null, %s, %L, null)', 'g', 'a', e, 'USD')) = 'Choose a budget from 1 to 100000.', 'budget ' || e;
  end loop;
  assert pg_temp.err('select create_group(''g'', ''a'', null, 100000, ''USD'', null)') is null, 'budget max';
  assert pg_temp.err('select create_group(''g'', ''a'', null, 5, ''XXX'', null)') = 'Choose a currency from the list.', 'unknown currency';
  assert pg_temp.err('select create_group(''g'', ''a'', null, 5, null, null)') = 'Choose a currency from the list.', 'missing currency';
  assert get_group(create_group('g', 'a', null, null, 'USD', null)->>'slug')->>'budget_currency' is null, 'currency without an amount is dropped';
  -- gift date: today is fine (and yesterday in UTC, which is still today somewhere), older is not, 18 months is the ceiling
  assert pg_temp.err(format('select create_group(''g'', ''a'', null, null, null, %L)', (now() at time zone 'UTC')::date)) is null, 'today';
  assert pg_temp.err(format('select create_group(''g'', ''a'', null, null, null, %L)', (now() at time zone 'UTC')::date - 2)) = 'Choose a gift date that hasn''t passed.', 'past';
  assert pg_temp.err(format('select create_group(''g'', ''a'', null, null, null, %L)', ((now() at time zone 'UTC')::date + interval '18 months')::date)) is null, '18 months';
  assert pg_temp.err(format('select create_group(''g'', ''a'', null, null, null, %L)', ((now() at time zone 'UTC')::date + interval '18 months')::date + 2)) = 'Choose a gift date within 18 months.', 'too far';
end $$;

-- ---------- no links anywhere ----------
do $$ declare s record; l text; begin
  select * into s from pg_temp.grp(1);
  foreach l in array array['see https://x.y', 'www.shop', 'go to shop.com now', 'bit.ly/abc', 'SHOP.COM', E'shop\u200B.com', E'sh\u00ADop.com', 'ｓｈｏｐ．ｃｏｍ', 'x.xyz', E'shop\U000E0061.com'] loop
    assert pg_temp.err(format('select test.j(%L, %L, %L)', s.slug, 'Bo', l)) = 'Write your wishlist without a link.', 'link in wishlist: ' || l;
    assert pg_temp.err(format('select test.j(%L, %L, null)', s.slug, l)) = 'Write your name without a link.', 'link in name: ' || l;
    assert pg_temp.err(format('select create_group(%L, %L, null, null, null, null)', l, 'Ada')) = 'Write your group name without a link.', 'link in group name: ' || l;
  end loop;
  assert pg_temp.err(format('select test.j(%L, %L, %L)', s.slug, 'Bo', 'Socks, size 9.5. No candles.')) is null, 'ordinary text is fine';
end $$;

-- ---------- rate limits and the member cap ----------
do $$ declare s record; i int; begin
  select * into s from pg_temp.grp(1); update members set joined_at = now() - interval '10 minutes';
  for i in 1..10 loop perform test.j(s.slug, 'Quick ' || i, null); end loop;
  assert pg_temp.err(format('select test.j(%L, %L, null)', s.slug, 'Quick 11')) = 'Too many people joining at once. Try again in a minute.', '11th join in a minute';
  update members set joined_at = now() - interval '61 seconds';
  assert pg_temp.err(format('select test.j(%L, %L, null)', s.slug, 'Quick 11')) is null, 'a minute later';
  select * into s from pg_temp.grp(50);
  assert pg_temp.err(format('select test.j(%L, %L, null)', s.slug, 'Number 51')) = 'This group is full. 50 people is the limit.', 'member 51';
end $$;
begin;
do $$ declare i int; e text; begin
  update groups set created_at = now() - interval '10 minutes';
  for i in 1..60 loop perform create_group('g', 'a', null, null, null, null); end loop;
  assert pg_temp.err('select create_group(''g'', ''a'', null, null, null, null)') = 'Lots of groups are being made right now. Try again in a minute.', '61st group in a minute';
end $$;
rollback;

-- ---------- recovery ----------
do $$ declare g json; r json; j json; i int; wrong constant text := 'That name and code don''t match.'; begin
  update groups set created_at = now() - interval '10 minutes';
  g := create_group('Recover', 'Ada', null, null, null, null);
  j := test.j(g->>'slug', 'Bo Lee', null);
  r := recover(g->>'slug', ' bo  LEE ', lower(left(j->>'recovery_code', 4)) || ' - ' || right(j->>'recovery_code', 4));
  assert r->>'member_token' ~ '^[0-9a-f]{64}$' and r->>'member_token' <> j->>'member_token', 'a fresh token: ' || r::text;
  assert reveal(g->>'slug', r->>'member_token')->>'me' = 'Bo Lee', 'the new token works';
  assert reveal(g->>'slug', j->>'member_token')->>'me' = 'Bo Lee', 'the first device still works';
  assert recover(g->>'slug', 'Bo Lee', g->>'recovery_code')->>'error' = wrong, 'another member''s code';
  assert recover(g->>'slug', 'Nobody', j->>'recovery_code')->>'error' = wrong, 'unknown name';
  assert recover(g->>'slug', 'Bo Lee', null)->>'error' = wrong and recover(g->>'slug', 'Bo Lee', '')->>'error' = wrong and recover(g->>'slug', null, null)->>'error' = wrong, 'empty input';
  assert pg_temp.err(format('select recover(%L, %L, %L)', 'nope234567', 'Bo Lee', j->>'recovery_code')) = 'not found', 'unknown group';
  -- a success clears the count, so five fresh misses are needed to lock
  perform recover(g->>'slug', 'Bo Lee', j->>'recovery_code');
  for i in 1..5 loop assert recover(g->>'slug', 'Bo Lee', 'WRONG' || i)->>'error' = wrong, 'miss ' || i; end loop;
  assert recover(g->>'slug', 'Bo Lee', j->>'recovery_code')->>'error' = 'Too many tries. Wait an hour, then try again.', 'locked, even with the right code';
  assert recover(g->>'slug', 'Ada', g->>'recovery_code')->>'member_token' is not null, 'only that member is locked';
  perform set_config('app.now', (now() + interval '61 minutes')::text, true);
  assert recover(g->>'slug', 'Bo Lee', j->>'recovery_code')->>'member_token' is not null, 'unlocks after an hour';
  -- misses more than an hour apart do not add up
  for i in 1..4 loop perform recover(g->>'slug', 'Bo Lee', 'WRONG'); end loop;
  perform set_config('app.now', (now() + interval '130 minutes')::text, true);
  perform recover(g->>'slug', 'Bo Lee', 'WRONG');
  assert recover(g->>'slug', 'Bo Lee', j->>'recovery_code')->>'member_token' is not null, 'old misses expire';
  perform set_config('app.now', '', true);
  -- devices are capped, newest kept
  for i in 1..8 loop r := recover(g->>'slug', 'Bo Lee', j->>'recovery_code'); end loop;
  assert (select cardinality(token_hashes) from members where name = 'Bo Lee' and group_id = (select id from groups where slug = g->>'slug')) = 5, 'at most five devices';
  assert reveal(g->>'slug', r->>'member_token')->>'me' = 'Bo Lee', 'newest device works';
end $$;

-- recovery works after the draw and returns the same giftee
do $$ declare s record; r json; j json; a text; begin
  select * into s from pg_temp.grp(3);
  j := test.j(s.slug, 'Dee', null); perform test.d(s.slug, s.org);
  a := reveal(s.slug, j->>'member_token')->'giftee'->>'name';
  r := recover(s.slug, 'Dee', j->>'recovery_code');
  assert reveal(s.slug, r->>'member_token')->'giftee'->>'name' = a, 'same giftee after recovery';
  assert (select array_agg(k order by k) from json_object_keys(r) k) = array['member_token','name'], 'recovery returns only access';
end $$;

-- ---------- expiry ----------
do $$ declare a record; b json; gid uuid; bid uuid; begin
  update groups set created_at = now() - interval '10 minutes';
  select * into a from pg_temp.grp(3); perform test.d(a.slug, a.org);
  b := create_group('Dated', 'Ada', null, null, null, (now() at time zone 'UTC')::date + 10);
  select id into gid from groups where slug = a.slug; select id into bid from groups where slug = b->>'slug';
  perform set_config('app.now', (now() + interval '39 days')::text, true); perform purge_expired();
  assert exists (select 1 from groups where id = gid) and exists (select 1 from groups where id = bid), 'both still here on day 39';
  perform set_config('app.now', (now() + interval '42 days')::text, true);
  -- past its date the group is gone to everyone, even before the purge has run
  assert get_group(b->>'slug') is null, 'expired group reads as gone';
  assert pg_temp.err(format('select reveal(%L, %L)', b->>'slug', b->>'member_token')) = 'not found', 'expired reveal';
  assert pg_temp.err(format('select get_group_owner(%L, %L)', b->>'slug', b->>'organizer_token')) = 'not found', 'expired owner';
  assert pg_temp.err(format('select test.j(%L, %L, null)', b->>'slug', 'Bo')) = 'not found', 'expired join';
  perform create_group('Trigger', 'Ada', null, null, null, null);
  assert not exists (select 1 from groups where id = bid), 'creating a group purges expired ones (30 days after the gift date)';
  assert not exists (select 1 from members where group_id = bid), 'members go with it';
  perform set_config('app.now', (now() + interval '61 days')::text, true); perform purge_expired();
  assert not exists (select 1 from groups where id = gid), 'undated groups go 60 days after creation';
  assert not exists (select 1 from members where group_id = gid) and not exists (select 1 from assignments where group_id = gid), 'members and assignments cascade';
  perform set_config('app.now', '', true);
end $$;

-- the test clock is ignored for API roles
begin;
do $$ begin perform set_config('app.now', '2020-01-01', true); end $$;
set local session authorization anon;
do $$ begin
  assert create_group('Clock', 'Ada', null, null, null, null)->>'slug' is not null, 'anon create';
end $$;
reset session authorization;
do $$ begin assert (select expires_at > now() from groups where name = 'Clock'), 'anon cannot move the clock'; end $$;
rollback;
delete from groups;
