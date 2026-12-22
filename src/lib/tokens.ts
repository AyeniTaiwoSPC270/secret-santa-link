// What this device knows about a group: the member's token, and the organizer's if they made it here.
export type Join = { token: string; code: string };
export type Seat = { member?: string; organizer?: string; pending?: Join };

const key = (slug: string) => `secret-santa:${slug}`;
const memory = new Map<string, Seat>(); // storage can be blocked (private mode, strict settings)

export function storageWorks(): boolean {
  try {
    localStorage.setItem('secret-santa-check', '1');
    localStorage.removeItem('secret-santa-check');
    return true;
  } catch {
    return false;
  }
}

export function getSeat(slug: string): Seat {
  try {
    const raw = localStorage.getItem(key(slug));
    if (raw === null) return { ...memory.get(slug) };
    const v = JSON.parse(raw);
    const seat: Seat = {};
    if (typeof v?.member === 'string') seat.member = v.member;
    if (typeof v?.organizer === 'string') seat.organizer = v.organizer;
    if (typeof v?.pending?.token === 'string' && typeof v.pending.code === 'string') seat.pending = { token: v.pending.token, code: v.pending.code };
    return seat;
  } catch {
    return { ...memory.get(slug) };
  }
}

function write(slug: string, seat: Seat): void {
  try {
    if (seat.member || seat.organizer || seat.pending) localStorage.setItem(key(slug), JSON.stringify(seat));
    else localStorage.removeItem(key(slug));
    memory.delete(slug);
  } catch {
    memory.set(slug, seat);
  }
}

export const saveSeat = (slug: string, seat: Seat): void => write(slug, { ...getSeat(slug), ...seat });

const random = (n: number) => crypto.getRandomValues(new Uint8Array(n));
const LETTERS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // 32, without the ones people mix up

/** This device's secrets for a join, saved before asking, so a lost answer can be asked for again as the same person. */
export function pendingJoin(slug: string): Join {
  const kept = getSeat(slug).pending;
  if (kept) return kept;
  const pending = {
    token: [...random(32)].map((b) => b.toString(16).padStart(2, '0')).join(''),
    code: [...random(8)].map((b) => LETTERS[b % 32]).join(''),
  };
  saveSeat(slug, { pending });
  return pending;
}

/** We're in: keep the token, forget the code. */
export function settleJoin(slug: string, { token }: { token: string }): void {
  const { pending: _, ...rest } = getSeat(slug);
  write(slug, { ...rest, member: token });
}

/** Forget one secret, or everything about the group. */
export function clearSeat(slug: string, which?: keyof Seat): void {
  const seat = which ? getSeat(slug) : {};
  if (which) delete seat[which];
  write(slug, seat);
}
