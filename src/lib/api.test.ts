import { test, expect, vi, beforeEach } from 'vitest';
import * as api from './api';

const P = { token: 'a'.repeat(64), code: 'ABCD2345' };
const rpc = vi.fn();
beforeEach(() => { rpc.mockReset(); api.setClient({ rpc }); });
const reply = (data: unknown) => rpc.mockResolvedValue({ data, error: null });
const refuse = (message: string) => rpc.mockResolvedValue({ data: null, error: { message } });

test('createGroup cleans its input and returns the secrets', async () => {
  reply({ slug: 's', organizer_token: 'o', member_token: 'm', recovery_code: 'ABCD2345' });
  const made = await api.createGroup({ name: ' Office  party ', organizer: 'Ada', wishlist: '', budget: '20', currency: 'EUR', date: '' });
  expect(made).toEqual({ slug: 's', organizerToken: 'o', memberToken: 'm', recoveryCode: 'ABCD2345' });
  expect(rpc).toHaveBeenCalledWith('create_group', { p_name: 'Office party', p_organizer_name: 'Ada', p_wishlist: null, p_budget_amount: 20, p_budget_currency: 'EUR', p_gift_date: null });
});
test('no currency is sent without an amount', async () => {
  reply({}); await api.createGroup({ name: 'g', organizer: 'a', wishlist: '', budget: '', currency: 'EUR', date: '' });
  expect(rpc.mock.calls[0][1]).toMatchObject({ p_budget_amount: null, p_budget_currency: null });
});
test('bad input never reaches the network', async () => {
  await expect(api.joinGroup('s', '', '', P)).rejects.toThrow('Write your name.');
  expect(rpc).not.toHaveBeenCalled();
});
test('joining sends the secrets this device made', async () => {
  reply(null); await api.joinGroup('s', ' Bo ', '', P);
  expect(rpc).toHaveBeenCalledWith('join_group', { p_slug: 's', p_name: 'Bo', p_wishlist: null, p_member_token: P.token, p_recovery_code: P.code });
});
test('drawing says how many people the organizer saw', async () => {
  reply(null); await api.draw('s', 't', 7);
  expect(rpc).toHaveBeenCalledWith('draw', { p_slug: 's', p_org_token: 't', p_expected: 7 });
});
test('a missing group is null, for every way of asking', async () => {
  reply(null); expect(await api.getGroup('s')).toBeNull();
  refuse('not found');
  expect(await api.getGroupOwner('s', 't')).toBeNull();
  expect(await api.reveal('s', 't')).toBeNull();
});
test('safe messages pass through', async () => {
  for (const m of ['Someone with that name is already in. Add an initial, or use your recovery code if that\'s you.', 'This group is full. 50 people is the limit.', 'Too many people joining at once. Try again in a minute.', 'Names have already been drawn, so this group is closed.']) {
    refuse(m); await expect(api.joinGroup('s', 'Bo', '', P)).rejects.toThrow(m);
  }
  refuse('You need at least 3 people to draw.'); await expect(api.draw('s', 't', 3)).rejects.toThrow('You need at least 3 people to draw.');
});
test('anything else becomes a plain message', async () => {
  for (const m of ['duplicate key value violates unique constraint "members_name"', 'permission denied for table assignments', 'You need to see this: relation "x"', '']) {
    refuse(m); await expect(api.draw('s', 't', 3)).rejects.toThrow(/^Something went wrong\. Try again\.$/);
  }
  rpc.mockRejectedValue(new TypeError('Failed to fetch'));
  await expect(api.draw('s', 't', 3)).rejects.toThrow("Couldn't connect. Check your internet and try again.");
});
test('every message the database can raise is on the safe list', async () => {
  const { readFileSync } = await import('node:fs');
  const sql = readFileSync('supabase/migrations/0001_init.sql', 'utf8');
  const all = [...sql.matchAll(/(?:raise exception|'error',) '((?:[^']|'')+)'/g)].map((m) => m[1].replace(/''/g, "'")).filter((m) => m !== 'not found' && !/^(alphabet|bad secret)/.test(m));
  expect(all.length).toBeGreaterThan(14);
  for (const m of all) expect([m, api.isSafe(m.replace('%', 'name').replace('%', '30'))]).toEqual([m, true]);
});
test('recover reports a wrong code and cleans a right one', async () => {
  reply({ error: "That name and code don't match." });
  await expect(api.recover('s', 'Bo', 'x')).rejects.toThrow("That name and code don't match.");
  reply({ member_token: 'new', name: 'Bo' });
  expect(await api.recover('s', ' Bo ', 'ab3d-9xyz')).toEqual({ memberToken: 'new', name: 'Bo' });
  expect(rpc).toHaveBeenLastCalledWith('recover', { p_slug: 's', p_name: 'Bo', p_code: 'AB3D9XYZ' });
});
test('the web client posts to the function with the public key, and secrets stay out of the address', async () => {
  const fetch = vi.fn().mockResolvedValue(new Response('{"me":"Bo","drawn":false}', { status: 200 }));
  vi.stubGlobal('fetch', fetch);
  api.setClient(api.webClient('https://x.test/', 'pub'));
  expect(await api.reveal('slug', 'secret')).toEqual({ me: 'Bo', drawn: false });
  const [url, init] = fetch.mock.calls[0];
  expect(url).toBe('https://x.test/rest/v1/rpc/reveal');
  expect(init).toMatchObject({ method: 'POST', headers: { apikey: 'pub', 'content-type': 'application/json' }, body: '{"p_slug":"slug","p_member_token":"secret"}' });
  fetch.mockResolvedValue(new Response(null, { status: 204 })); // functions that return nothing
  await expect(api.draw('s', 't', 3)).resolves.toBeUndefined();
  fetch.mockResolvedValue(new Response('<html>bad gateway', { status: 502 }));
  await expect(api.draw('s', 't', 3)).rejects.toThrow('Something went wrong. Try again.');
  vi.unstubAllGlobals();
});
