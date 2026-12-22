<script lang="ts">
  import { tick } from 'svelte';
  import { createGroup } from '../lib/api';
  import { CURRENCIES, guessCurrency } from '../lib/budget';
  import { addMonths, toDateString } from '../lib/dates';
  import { focusInvalid } from '../lib/focus';
  import { joinUrl, organizerUrl } from '../lib/router';
  import { JOIN_TEXT } from '../lib/share';
  import { saveSeat } from '../lib/tokens';
  import { LIMITS, validateBudget, validateGiftDate, validateGroupName, validateName, validateWishlist } from '../lib/validate';
  import CopyField from '../components/CopyField.svelte';
  import Field from '../components/Field.svelte';
  import RecoveryCode from '../components/RecoveryCode.svelte';
  import ShareBar from '../components/ShareBar.svelte';
  import Status from '../components/Status.svelte';

  let f = $state({ name: '', organizer: '', wishlist: '', budget: null as number | null, currency: guessCurrency(navigator.language), date: '' });
  let errors = $state<Partial<Record<'name' | 'organizer' | 'wishlist' | 'budget' | 'date' | 'form', string>>>({});
  let busy = $state(false);
  let made = $state<{ slug: string; organizerToken: string; recoveryCode: string } | null>(null);
  let form = $state<HTMLFormElement | null>(null);
  let budgetBox = $state<HTMLInputElement | null>(null);
  let dateBox = $state<HTMLInputElement | null>(null);
  const today = toDateString(new Date());
  const latest = toDateString(addMonths(new Date(), LIMITS.monthsAhead));

  async function submit(e: SubmitEvent) {
    e.preventDefault();
    const checks = {
      name: validateGroupName(f.name), organizer: validateName(f.organizer), wishlist: validateWishlist(f.wishlist),
      // a half-typed number or date reads as empty, but the browser knows
      budget: validateBudget(budgetBox?.validity.badInput ? 'x' : f.budget), date: validateGiftDate(dateBox?.validity.badInput ? 'x' : f.date),
    };
    errors = Object.fromEntries(Object.entries(checks).flatMap(([k, r]) => (r.ok ? [] : [[k, r.error]])));
    if (Object.keys(errors).length) {
      return focusInvalid(form);
    }
    busy = true;
    try {
      const g = await createGroup({ ...f });
      saveSeat(g.slug, { member: g.memberToken, organizer: g.organizerToken });
      made = g;
      window.scrollTo(0, 0);
      await tick();
      document.getElementById('main')?.focus({ preventScroll: true });
    } catch (err) {
      errors = { form: (err as Error).message };
    } finally {
      busy = false;
    }
  }
</script>

{#if made}
  <header class="stack">
    <p class="tag">Your group is ready</p>
    <h1>Now send the link to everyone</h1>
    <p class="lead">They open it and add their own name. You're already in.</p>
  </header>
  <section class="stack">
    <CopyField id="join" label="Join link" value={joinUrl(made.slug)} />
    <ShareBar primary text={JOIN_TEXT} url={joinUrl(made.slug)} />
  </section>
  <RecoveryCode code={made.recoveryCode} />
  <section class="notice notice--private stack-s">
    <h2>Your organizer link</h2>
    <p><strong>Save this one and keep it to yourself.</strong> You'll use it to draw names, and anyone with it can remove people and draw.</p>
    <CopyField id="own" label="Organizer link" value={organizerUrl(made.slug, made.organizerToken)} />
    <a class="link" href="#/o/{made.slug}/{made.organizerToken}">Go to your organizer page</a>
  </section>
{:else}
  <header class="stack">
    <h1>Secret Santa with <span class="mark">one link</span></h1>
    <p class="lead">Make a group, send the link, draw names. Everyone sees only their own match. Even you can't peek.</p>
  </header>

  <form class="stack" bind:this={form} onsubmit={submit} novalidate>
    <Field id="group" label="Group name" error={errors.name} value={f.name} max={LIMITS.groupName}>
      {#snippet input(a)}<input {...a} bind:value={f.name} autocomplete="off" />{/snippet}
    </Field>
    <Field id="name" label="Your name" hint="You're in the draw too." error={errors.organizer} value={f.organizer} max={LIMITS.name}>
      {#snippet input(a)}<input {...a} bind:value={f.organizer} autocomplete="given-name" />{/snippet}
    </Field>
    <Field id="wishlist" label="Your wishlist (optional)" hint="Only the person who draws you will see it." error={errors.wishlist} value={f.wishlist} max={LIMITS.wishlist}>
      {#snippet input(a)}<textarea {...a} bind:value={f.wishlist}></textarea>{/snippet}
    </Field>
    <div class="field-pair">
      <Field id="budget" label="Budget (optional)" error={errors.budget}>
        {#snippet input(a)}<input {...a} type="number" inputmode="numeric" min="1" max={LIMITS.budget} step="1" bind:value={f.budget} bind:this={budgetBox} />{/snippet}
      </Field>
      <Field id="currency" label="Currency">
        {#snippet input(a)}<select {...a} bind:value={f.currency}>{#each CURRENCIES as c}<option>{c}</option>{/each}</select>{/snippet}
      </Field>
    </div>
    <Field id="date" label="Gift date (optional)" error={errors.date}>
      {#snippet input(a)}<input {...a} type="date" min={today} max={latest} bind:value={f.date} bind:this={dateBox} />{/snippet}
    </Field>
    <button class="btn btn--primary" type="submit" disabled={busy}>Create the group</button>
    <Status error={errors.form} />
  </form>

  <section class="stack" aria-labelledby="how">
    <h2 id="how">How it works</h2>
    <ol class="steps">
      <li><span class="steps__n" aria-hidden="true">1</span><div><h3>Send one link</h3><p>Friends open it and add their name and a wishlist. No sign-up.</p></div></li>
      <li><span class="steps__n" aria-hidden="true">2</span><div><h3>Draw names</h3><p>When everyone's in, press Draw. It takes 3 to 50 people, and you draw once.</p></div></li>
      <li><span class="steps__n" aria-hidden="true">3</span><div><h3>Open the link again</h3><p>Each person sees who they're buying for, and nobody else's match.</p></div></li>
    </ol>
  </section>

  <section class="sticker example" aria-label="Example of a match">
    <p class="tag">Example</p>
    <p><span class="muted">You are Secret Santa for</span></p>
    <h2>Sam</h2>
    <p>Wishlist: good coffee, warm socks, nothing scented.</p>
  </section>
{/if}
