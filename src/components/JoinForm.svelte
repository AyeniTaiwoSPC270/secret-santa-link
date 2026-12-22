<script lang="ts">
  import { joinGroup } from '../lib/api';
  import { focusInvalid } from '../lib/focus';
  import { clearSeat, pendingJoin, settleJoin } from '../lib/tokens';
  import { validateName, validateWishlist, LIMITS } from '../lib/validate';
  import Field from './Field.svelte';
  import Status from './Status.svelte';
  let { slug, onjoined, onrefused }: { slug: string; onjoined: (code: string) => void; onrefused: () => void } = $props();
  let name = $state('');
  let wishlist = $state('');
  let errors = $state<{ name?: string; wishlist?: string; form?: string }>({});
  let form = $state<HTMLFormElement | null>(null);
  let busy = $state(false);

  async function submit(e: SubmitEvent) {
    e.preventDefault();
    const [n, w] = [validateName(name), validateWishlist(wishlist)];
    errors = { name: n.ok ? undefined : n.error, wishlist: w.ok ? undefined : w.error };
    if (!n.ok || !w.ok) return focusInvalid(form);
    busy = true;
    try {
      clearSeat(slug, 'member'); // this form only shows when the old place is gone
      const mine = pendingJoin(slug);
      await joinGroup(slug, name, wishlist, mine);
      settleJoin(slug, mine);
      onjoined(mine.code);
    } catch (err) {
      const m = (err as Error).message;
      errors = m.startsWith('Someone with that name') ? { name: m } : { form: m };
      if (errors.name) focusInvalid(form);
      onrefused();
    } finally {
      busy = false;
    }
  }
</script>

<form class="stack" bind:this={form} onsubmit={submit} novalidate>
  <Field id="name" label="Your name" hint="Use the name your friends know you by." error={errors.name} value={name} max={LIMITS.name}>
    {#snippet input(a)}<input {...a} bind:value={name} autocomplete="given-name" />{/snippet}
  </Field>
  <Field id="wishlist" label="Your wishlist (optional)" hint="Only the person who draws you will see it." error={errors.wishlist} value={wishlist} max={LIMITS.wishlist}>
    {#snippet input(a)}<textarea {...a} bind:value={wishlist}></textarea>{/snippet}
  </Field>
  <button class="btn btn--primary" type="submit" disabled={busy}>Join the group</button>
  <Status error={errors.form} />
</form>
