# Secret Santa Link

Draw names for Secret Santa with one shared link. Make a group, send the link, press Draw. Each person opens the same link again and sees who they're buying for. Free, no sign-up, MIT licensed.

**Try it:** https://secret-santa-link.vercel.app/

## How it works

1. The organizer makes a group, with an optional budget and gift date, and gets two links. The **join link** is for everyone. The **organizer link** is private: it's where people are removed and names are drawn.
2. Friends open the join link and add a name and an optional wishlist. Each gets a **recovery code**, shown once, for a lost phone or a cleared browser.
3. With 3 to 50 people in, the organizer presses Draw. That closes the group, and it can only happen once.
4. Everyone opens the join link again, on the same device, to see their match, that person's wishlist, the budget and the date.

If someone drops out after the draw, start a new group. A draw can't be changed.

## Privacy, in plain words

- **Nobody can look up the matches, and that includes the organizer.** The draw happens inside the database and returns nothing. The only way to read a match is to ask for your own, with the secret your browser got when you joined.
- **A wishlist is shown to one person:** whoever drew you, after the draw.
- **Anyone with the join link can see** the group name, the names in it, the budget and the date. Share it with the group, not in public.
- **Secrets are stored as hashes.** Your browser's secret, the organizer's secret and the recovery code can't be read back from the database.
- **Everything is deleted** 30 days after the gift date, or 60 days after the group was made if there's no date.
- **No accounts, emails, cookies, analytics or third-party scripts.**

What this can't protect against:

- Whoever runs the database (you, if you host it yourself) has full access to it and could read the matches there.
- With exactly 3 people, your own match tells you the whole draw, because there are only two ways it can go. With 4 or more it doesn't.
- Someone holding your unlocked phone can open your gift.
- Anyone with the join link can block one person's recovery code for an hour at a time by entering five wrong ones. The lock stops guessing, and it doesn't affect devices that are already in.

## Run it yourself

You need Node 22.18 or newer and a free [Supabase](https://supabase.com) project.

```
npm install
cp .env.example .env    # your project URL and publishable key, see supabase/README.md
npm run dev
```

To put your own copy online:

1. Set up the database: [`supabase/README.md`](supabase/README.md).
2. Put your project URL and publishable key in `.env.production`. Both are public by design.
3. Put the same URL in `vercel.json`, in `connect-src`. The browser blocks the database otherwise, and a test checks that the two match.
4. Change the `secret-santa-link.vercel.app` addresses in `index.html` to your domain, or link previews will show this site.
5. Import the repository at vercel.com/new. Any static host works too: run `npm run build`, serve `dist/`, and copy the headers from `vercel.json`.

When a release adds a file to `supabase/migrations/`, apply it to the database before you deploy the site.

Free Supabase projects pause after about a week without traffic. Restore them from the dashboard.

## Tests

- `npm test`: units and components.
- `npm run check`: types.
- `npm run test:db`: the SQL functions, including parallel draws, joins and code guesses. Needs `DATABASE_URL`, a `postgres` superuser connection to a Postgres 15+ database with "scratch" in its name. **It drops and recreates that database's `public` schema.**
- `npm run test:e2e`: whole flows in a browser, against the production build and its real security policy. Run `test:db` first, with the same `DATABASE_URL`. No Supabase project needed.

## How it's built

A static Svelte and Vite site. All data lives in Postgres and is reached only through eight SQL functions in [`supabase/migrations/`](supabase/migrations). The public role has no access to any table. Design rules are in [`DESIGN.md`](DESIGN.md), and the original spec is in [`docs/superpowers/specs/`](docs/superpowers/specs).

The logo is drawn once, in `src/lib/mark.ts`. After changing it, run `npm run icons`.

Fonts: Anybody and Figtree, SIL Open Font License (`licenses/OFL.txt`).
