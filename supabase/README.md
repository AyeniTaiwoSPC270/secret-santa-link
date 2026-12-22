# Supabase setup

1. Create a project at supabase.com. Give this app its own project.
2. In the SQL editor, run each file in `supabase/migrations/` in order. Every file is safe to run twice.
3. In the project's API settings, copy the project URL and the publishable key into `.env` (local) or `.env.production` (your deployed copy) as `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY`.
4. Never put the secret or service role key anywhere in this app.

## What the public can do

The `anon` role can run these eight functions and nothing else. Tables have row level security on, no policies and no privileges.

| Function | Needs | Returns |
| --- | --- | --- |
| `create_group` | nothing | the new group's slug and its secrets, once |
| `get_group` | slug | name, budget, date, member names, whether names are drawn |
| `join_group` | slug, and a member token and recovery code made by the browser | nothing |
| `reveal` | slug, member token | your own match and their wishlist, after the draw |
| `recover` | slug, name, recovery code | a new member token for this device |
| `get_group_owner` | slug, organizer token | the same as `get_group`, plus member ids |
| `remove_member` | slug, organizer token | nothing |
| `draw` | slug, organizer token, how many people the organizer sees | nothing |

The Supabase security advisor warns that `anon` can execute `SECURITY DEFINER` functions. For these eight that is the design.

## Limits

3 to 50 people in a group, 10 joins a minute per group, 60 new groups a minute across the site, 5 wrong recovery codes an hour per person, 5 devices per person.

## Clean-up

`purge_expired()` deletes groups past their date. It runs whenever a group is created and, where the `pg_cron` extension is available, daily at 03:17 UTC. An expired group stops being readable straight away, before it is deleted.
