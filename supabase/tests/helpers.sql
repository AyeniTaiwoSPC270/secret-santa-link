-- Shorthand for the tests, kept out of the public schema. Loaded by run.sh.
drop schema if exists test cascade;
create schema test;
-- joins with fresh secrets, the way the app does, and returns them
create function test.j(p_slug text, p_name text, p_wishlist text) returns json language plpgsql as $$
declare t text := encode(extensions.gen_random_bytes(32), 'hex'); c text := random_text('ABCDEFGHJKLMNPQRSTUVWXYZ23456789', 8);
begin perform join_group(p_slug, p_name, p_wishlist, t, c); return json_build_object('member_token', t, 'recovery_code', c); end $$;
-- draws for however many people are in right now
create function test.d(p_slug text, p_token text) returns void language sql as $$
  select draw(p_slug, p_token, (select count(*)::int from members m join groups g on g.id = m.group_id where g.slug = p_slug)) $$;
