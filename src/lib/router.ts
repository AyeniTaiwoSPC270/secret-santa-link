export type Route =
  | { page: 'home' }
  | { page: 'group'; slug: string }
  | { page: 'organizer'; slug: string; token: string }
  | { page: 'notfound' };

const ID = /^[A-Za-z0-9]+$/;

export function parseRoute(hash: string): Route {
  // chat apps sometimes add tracking or keep the full stop that followed a link
  const path = hash.replace(/^#/, '').replace(/[?&].*$/, '').replace(/[/.,;:!)]+$/, '');
  if (path === '') return { page: 'home' };
  const parts = path.split('/').slice(1);
  if (!parts.slice(1).every((p) => ID.test(p))) return { page: 'notfound' };
  const [kind, slug, token] = parts;
  if (kind === 'g' && parts.length === 2) return { page: 'group', slug };
  if (kind === 'o' && parts.length === 3) return { page: 'organizer', slug, token };
  return { page: 'notfound' };
}

const base = () => `${location.origin}${location.pathname}`;
export const joinUrl = (slug: string): string => `${base()}#/g/${slug}`;
export const organizerUrl = (slug: string, token: string): string => `${base()}#/o/${slug}/${token}`;
