# Decisions made while building

The spec is `../specs/2026-12-22-secret-santa-link.md`. Where it left a choice open, or the build differs from it, this is what was done and why.

- **Tokens per device.** `members.token_hashes` holds up to five hashes, not one. Recovery issues a new token because the old one can't be read back, and with a single slot every recovery would lock out the other device.
- **The browser makes a member's token and recovery code**, and saves them before it asks to join. If the answer gets lost, a retry is the same person. With secrets made on the server, a retry left a second, unreachable person in a draw that can't be redone.
- **`draw` takes the number of people the organizer sees** and refuses if it has changed.
- **Recovery codes use bcrypt, not sha256.** Tokens are 256 random bits, so a fast hash is enough. A code has 40 bits and would fall to a fast offline search if the table leaked.
- **`recover` returns wrong-code errors instead of raising them.** Raising would roll back the count of wrong tries.
- **`purge_expired` is internal.** Only `create_group` and the daily job run it.
- **Expired groups read as gone at once**, before the purge deletes them.
- **"This group has ended" is shown only to devices that were in it.** Once a group is deleted, nothing is kept to tell an old link from a wrong one.
- **The organizer can add a wishlist when creating the group.** They are in the draw, so their Santa needs one too.
- **The organizer's device remembers the organizer link**, so losing it doesn't leave a group that can never be drawn.
- **The match is hidden behind "Open your gift"** on every visit.
- **Share texts are fixed.** Group and people names never go into a share address.
- **No Supabase client library.** The app needs one POST per call, which is 20 lines.
