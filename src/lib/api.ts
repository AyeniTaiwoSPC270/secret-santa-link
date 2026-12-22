import type { Join } from './tokens';
import { codeKey, validateBudget, validateGiftDate, validateGroupName, validateName, validateWishlist, type Result } from './validate';

type View = { name: string; budget_amount: number | null; budget_currency: string | null; gift_date: string | null; drawn: boolean };
export type Group = View & { members: string[] };
export type OwnerMember = { id: string; name: string; is_organizer: boolean };
export type OwnerGroup = View & { members: OwnerMember[] };
export type Reveal = { me: string; drawn: boolean; giftee?: { name: string; wishlist: string | null } };
export type NewGroup = { name: string; organizer: string; wishlist: string; budget: string | number | null; currency: string; date: string };

export type RpcClient = { rpc(fn: string, args: Record<string, unknown>): PromiseLike<{ data: any; error: { message: string } | null }> };

/** Supabase's REST layer needs one POST per call, so there is no client library. */
export function webClient(url: string, key: string): RpcClient {
  const base = url.replace(/\/+$/, '');
  return {
    async rpc(fn, args) {
      const res = await fetch(`${base}/rest/v1/rpc/${fn}`, {
        method: 'POST',
        headers: { apikey: key, 'content-type': 'application/json' },
        body: JSON.stringify(args),
        signal: AbortSignal.timeout(20000),
      });
      const text = await res.text();
      let body: any = null;
      try { body = text ? JSON.parse(text) : null; } catch { /* a proxy error page, not our data */ }
      return res.ok ? { data: body, error: null } : { data: null, error: { message: String(body?.message ?? '') } };
    },
  };
}

let client: RpcClient | null = null;
export function setClient(c: RpcClient): void { client = c; }
function db(): RpcClient {
  if (!client) {
    const url = import.meta.env.VITE_SUPABASE_URL;
    const key = import.meta.env.VITE_SUPABASE_ANON_KEY;
    if (!url || !key) throw new Error('This app is not connected to a database yet.');
    client = webClient(url, key);
  }
  return client;
}

const GENERIC = 'Something went wrong. Try again.';
const OFFLINE = "Couldn't connect. Check your internet and try again.";
const NOT_FOUND = 'not found';
// Only messages written for people get through; anything else could be a database detail.
const SAFE = /^(Write your|Keep your|Choose a |Someone with that name is already in|This group is full|Too many people joining|Too many tries|Lots of groups are being made|Names have already been drawn|The group changed while you were looking|You need at least 3 people|The organizer can't be removed|That name and code don't match)/;
export const isSafe = (message: string): boolean => SAFE.test(message);

export class NotFound extends Error {}

function must<T>(r: Result<T>): T {
  if (!r.ok) throw new Error(r.error);
  return r.value;
}

async function call(fn: string, args: Record<string, unknown>): Promise<any> {
  const c = db();
  let res;
  try { res = await c.rpc(fn, args); } catch { throw new Error(OFFLINE); }
  if (!res.error) return res.data;
  const { message } = res.error;
  if (message === NOT_FOUND) throw new NotFound('This group or your place in it is gone.');
  throw new Error(isSafe(message) ? message : GENERIC);
}
async function orNull<T>(p: Promise<T>): Promise<T | null> {
  try { return (await p) ?? null; } catch (e) { if (e instanceof NotFound) return null; throw e; }
}

export async function createGroup(g: NewGroup): Promise<{ slug: string; organizerToken: string; memberToken: string; recoveryCode: string }> {
  const amount = must(validateBudget(g.budget));
  const d = await call('create_group', {
    p_name: must(validateGroupName(g.name)),
    p_organizer_name: must(validateName(g.organizer)),
    p_wishlist: must(validateWishlist(g.wishlist)),
    p_budget_amount: amount,
    p_budget_currency: amount === null ? null : g.currency,
    p_gift_date: must(validateGiftDate(g.date)),
  });
  return { slug: d.slug, organizerToken: d.organizer_token, memberToken: d.member_token, recoveryCode: d.recovery_code };
}

export const getGroup = (slug: string): Promise<Group | null> => orNull(call('get_group', { p_slug: slug }));
export const getGroupOwner = (slug: string, token: string): Promise<OwnerGroup | null> => orNull(call('get_group_owner', { p_slug: slug, p_org_token: token }));
/** Null when this device's place is gone: removed by the organizer, or the group has ended. */
export const reveal = (slug: string, token: string): Promise<Reveal | null> => orNull(call('reveal', { p_slug: slug, p_member_token: token }));

export async function joinGroup(slug: string, name: string, wishlist: string, secrets: Join): Promise<void> {
  await call('join_group', { p_slug: slug, p_name: must(validateName(name)), p_wishlist: must(validateWishlist(wishlist)), p_member_token: secrets.token, p_recovery_code: secrets.code });
}

export async function removeMember(slug: string, token: string, memberId: string): Promise<void> {
  await call('remove_member', { p_slug: slug, p_org_token: token, p_member_id: memberId });
}

export async function draw(slug: string, token: string, expected: number): Promise<void> {
  await call('draw', { p_slug: slug, p_org_token: token, p_expected: expected });
}

export async function recover(slug: string, name: string, code: string): Promise<{ memberToken: string; name: string }> {
  const d = await call('recover', { p_slug: slug, p_name: must(validateName(name)), p_code: codeKey(code) });
  if (d.error) throw new Error(isSafe(d.error) ? d.error : GENERIC);
  return { memberToken: d.member_token, name: d.name };
}
