<script lang="ts">
  import { getGroup, reveal, type Group, type Reveal } from '../lib/api';
  import { getSeat, settleJoin } from '../lib/tokens';
  import Gone from '../components/Gone.svelte';
  import Facts from '../components/Facts.svelte';
  import JoinForm from '../components/JoinForm.svelte';
  import RecoverForm from '../components/RecoverForm.svelte';
  import RecoveryCode from '../components/RecoveryCode.svelte';
  import RevealCard from '../components/Reveal.svelte';
  import CalendarButton from '../components/CalendarButton.svelte';

  let { slug }: { slug: string } = $props();
  let view = $state<'loading' | 'error' | 'missing' | 'ended' | 'ready'>('loading');
  let group = $state<Group | null>(null);
  let me = $state<Reveal | null>(null);
  let removed = $state(false);
  let code = $state('');
  let problem = $state('');
  let organizer = $state('');
  let latest = 0;

  async function load(quiet = false) {
    const mine = ++latest; // answers can arrive out of order; only the newest counts
    const { member, organizer: org, pending } = getSeat(slug);
    organizer = org ?? '';
    const token = member ?? pending?.token;
    try {
      const [g, r] = await Promise.all([getGroup(slug), token ? reveal(slug, token) : null]);
      if (mine !== latest) return;
      problem = '';
      if (!g) { view = member || org ? 'ended' : 'missing'; return; }
      // the join went through but its answer never arrived
      if (r && !member && pending) { settleJoin(slug, pending); code = pending.code; }
      removed = !!member && !r;
      if (removed) code = '';
      group = g; me = r; view = 'ready';
    } catch (e) {
      if (mine !== latest) return;
      problem = (e as Error).message;
      if (!quiet) view = 'error';
    }
  }
  $effect(() => {
    load();
    const back = () => { if (document.visibilityState === 'visible') load(true); };
    document.addEventListener('visibilitychange', back);
    return () => document.removeEventListener('visibilitychange', back);
  });
  const drawn = $derived(!!group?.drawn || !!me?.drawn);
</script>

{#if view === 'loading'}
  <p role="status">Loading the group…</p>
{:else if view === 'error'}
  <h1>That didn't load</h1>
  <p class="lead" role="alert">{problem}</p>
  <button class="btn btn--primary" type="button" onclick={() => { view = 'loading'; load(); }}>Try again</button>
{:else if view !== 'ready' || !group}
  <Gone ended={view === 'ended'} />
{:else}
  {#if me?.giftee}
    <p class="tag group-name">{group.name}</p>
    <RevealCard {slug} {group} me={me.me} giftee={me.giftee} />
  {:else}
    <header class="stack">
      <p class="tag">Secret Santa</p>
      <h1 class="group-name">{group.name}</h1>
    </header>
  {/if}

  {#if code}<RecoveryCode {code} focus onsaved={() => (code = '')} />{/if}

  {#if !me?.giftee}
    {#if me}
      <div class="notice notice--good">
        <h2 class="group-name">You're in, {me.me}</h2>
        <p>When the organizer draws names, open this same link in this browser to see who you're buying for.</p>
      </div>
    {:else if drawn}
      <section class="stack">
        <h2>The draw is done</h2>
        {#if removed}
          <div class="notice" role="status"><p><strong>This browser has lost its place in the group.</strong> The organizer may have removed you before the draw. Ask them. If you were in the draw, your recovery code will get you back in.</p></div>
        {:else}
          <p>Joined already? Enter your name and recovery code to see your match on this device.</p>
        {/if}
        <RecoverForm {slug} primary onback={load} />
        <p class="muted">Not in the group? It closed when names were drawn, so the organizer would need to start a new one.</p>
      </section>
    {/if}

    <Facts amount={group.budget_amount} currency={group.budget_currency} date={group.gift_date} count={group.members.length} />

    {#if !me && !drawn}
      <section class="stack">
        {#if removed}
          <div class="notice" role="status"><p><strong>You're not in this group any more.</strong> The organizer may have removed you. You can join again below, or ask them.</p></div>
        {/if}
        <h2>Add your name</h2>
        <JoinForm {slug} onjoined={(c) => { code = c; load(true); }} onrefused={() => load(true)} />
        <details>
          <summary>Already joined on another phone or browser?</summary>
          <RecoverForm {slug} onback={load} />
        </details>
      </section>
    {/if}

    <section class="stack-s">
      <h2>Who's in</h2>
      <ul class="people">{#each group.members as name}<li>{name}</li>{/each}</ul>
    </section>
    {#if me}
      <div class="btn-row">
        <button class="btn" type="button" onclick={() => load(true)}>Check for the draw</button>
        {#if group.gift_date}<CalendarButton {slug} group={group.name} date={group.gift_date} />{/if}
      </div>
    {/if}
  {/if}
  {#if problem}<p class="form__status" role="alert" data-error>{problem}</p>{/if}
  {#if organizer}<a class="link" href="#/o/{slug}/{organizer}">Go to your organizer page</a>{/if}
{/if}
