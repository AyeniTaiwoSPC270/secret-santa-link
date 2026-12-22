// What this device knows about a group: the member's token, and the organizer's if they made it here.
export type Seat = { member?: string; organizer?: string };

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
    return seat;
  } catch {
    return { ...memory.get(slug) };
  }
}

function write(slug: string, seat: Seat): void {
  try {
    if (seat.member || seat.organizer) localStorage.setItem(key(slug), JSON.stringify(seat));
    else localStorage.removeItem(key(slug));
    memory.delete(slug);
  } catch {
    memory.set(slug, seat);
  }
}

export const saveSeat = (slug: string, seat: Seat): void => write(slug, { ...getSeat(slug), ...seat });

/** Forget one secret, or everything about the group. */
export function clearSeat(slug: string, which?: keyof Seat): void {
  const seat = which ? getSeat(slug) : {};
  if (which) delete seat[which];
  write(slug, seat);
}
