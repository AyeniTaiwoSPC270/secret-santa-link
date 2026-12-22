<script lang="ts">
  import { joinGroup } from '../lib/api';
  import { saveSeat } from '../lib/tokens';
  import { validateName, validateWishlist, LIMITS } from '../lib/validate';
  import Field from './Field.svelte';
  import Status from './Status.svelte';
  let { slug, onjoined, onrefused }: { slug: string; onjoined: (code: string) => void; onrefused: () => void } = $props();
  let name = $state('');
  let wishlist = $state('');
  let errors = $state<{ name?: string; wishlist?: string; form?: string }>({});
  let busy = $state(false);

  async function submit(e: SubmitEvent) {
    e.preventDefault();
    const [n, w] = [validateName(name), validateWishlist(wishlist)];
    errors = { name: n.ok ? undefined : n.error, wishlist: w.ok ? undefined : w.error };
    if (!n.ok || !w.ok) return;
    busy = true;
    try {
      const { memberToken, recoveryCode } = await joinGroup(slug, name, wishlist);
      saveSeat(slug, { member: memberToken });
      onjoined(recoveryCode);
    } catch (err) {
      const m = (err as Error).message;
      errors = m.startsWith('Someone with that name') ? { name: m } : { form: m };
      onrefused();
    } finally {
      busy = false;
    }
  }
</script>

<form class="stack" onsubmit={submit} novalidate>
  <Field id="name" label="Your name" hint="Use the name your friends know you by." error={errors.name} value={name} max={LIMITS.name}>
    {#snippet input(a)}<input {...a} bind:value={name} autocomplete="given-name" />{/snippet}
  </Field>
  <Field id="wishlist" label="Your wishlist (optional)" hint="Only the person who draws you will see it." error={errors.wishlist} value={wishlist} max={LIMITS.wishlist}>
    {#snippet input(a)}<textarea {...a} bind:value={wishlist}></textarea>{/snippet}
  </Field>
  <button class="btn btn--primary" type="submit" disabled={busy}>Join the group</button>
  <Status error={errors.form} />
</form>
