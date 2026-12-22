// The gift box, drawn once. Used by Logo.svelte, Gift.svelte and scripts/make-icons.mjs.
export const MARK_VIEWBOX = '0 0 64 64';
export const MARK_COLORS = { pine: '#1e6b47', ink: '#1c1814', surface: '#fffdf8', action: '#c8340f', sun: '#ffc934' } as const;

type Shape = { d: string; fill: keyof typeof MARK_COLORS; outline?: boolean };
export const MARK_STROKE = 3;
export const MARK: Record<'tile' | 'body' | 'lid', Shape[]> = {
  tile: [{ d: 'M16 0H48A16 16 0 0 1 64 16V48A16 16 0 0 1 48 64H16A16 16 0 0 1 0 48V16A16 16 0 0 1 16 0Z', fill: 'pine' }],
  body: [
    { d: 'M15 32H49V51A3 3 0 0 1 46 54H18A3 3 0 0 1 15 51Z', fill: 'surface', outline: true },
    { d: 'M27.5 32H36.5V54H27.5Z', fill: 'action', outline: true },
  ],
  lid: [
    { d: 'M32 22C22 23 14 19 16 13C18 7 29 10 32 22Z', fill: 'action', outline: true },
    { d: 'M32 22C42 23 50 19 48 13C46 7 35 10 32 22Z', fill: 'action', outline: true },
    { d: 'M14 22H50A2.5 2.5 0 0 1 52.5 24.5V31A2.5 2.5 0 0 1 50 33.5H14A2.5 2.5 0 0 1 11.5 31V24.5A2.5 2.5 0 0 1 14 22Z', fill: 'sun', outline: true },
    { d: 'M27.5 22H36.5V33.5H27.5Z', fill: 'action', outline: true },
  ],
};
