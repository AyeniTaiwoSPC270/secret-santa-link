<script lang="ts">
  import { tick } from 'svelte';
  import { getGroupOwner, removeMember, draw, type OwnerGroup, type OwnerMember } from '../lib/api';
  import { getSeat, saveSeat } from '../lib/tokens';
  import { joinUrl, organizerUrl } from '../lib/router';
  import { JOIN_TEXT, DRAWN_TEXT } from '../lib/share';
  import { LIMITS } from '../lib/validate';
  import Gone from '../components/Gone.svelte';
  import Facts from '../components/Facts.svelte';
  import CopyField from '../components/CopyField.svelte';
  import ShareBar from '../components/ShareBar.svelte';
  import ConfirmDialog from '../components/ConfirmDialog.svelte';
  import Status from '../components/Status.svelte';

  let { slug, token }: { slug: string; token: string } = $props();
  let view = $state<'loading' | 'error' | 'missing' | 'ended' | 'ready'>('loading');
  let group = $state<OwnerGroup | null>(null);
  let problem = $state(''); // from pressing something
  let offline = $state(''); // from loading; clears itself
  let latest = 0;
  let drawnTitle = $state<HTMLElement | null>(null);
  let whoTitle = $state<HTMLElement | null>(null);
  let info = $state('');
  let busy = $state(false);
  let asking = $state<'draw' | OwnerMember | null>(null);

  async function load(quiet = false): Promise<boolean> {
    const mine = ++latest; // answers can arrive out of order; only the newest counts
    try {
      const g = await getGroupOwner(slug, token);
      if (mine !== latest) return false;
      offline = '';
      if (!g) { view = getSeat(slug).organizer === token ? 'ended' : 'missing'; return false; }
      saveSeat(slug, { organizer: token });
      group = g; view = 'ready';
      return true;
    } catch (e) {
      if (mine !== latest) return false;
      offline = (e as Error).message;
      if (!quiet) view = 'error';
      return false;
    }
  }
  $effect(() => {
    load();
    const back = () => { if (document.visibilityState === 'visible') load(true); };
    document.addEventListener('visibilitychange', back);
    return () => document.removeEventListener('visibilitychange', back);
  });

  async function act(work: () => Promise<void>, done: string) {
    asking = null; busy = true; problem = ''; info = '';
    try { await work(); info = done; } catch (e) { problem = (e as Error).message; }
    await load(true);
    busy = false;
    // the button that was pressed is gone now
    await tick();
    (group?.drawn ? drawnTitle : problem ? null : whoTitle)?.focus();
  }
  // A draw is final, so ask about the list as it is now.
  async function askDraw() {
    if ((await load(true)) && !short && !group?.drawn) asking = 'draw';
  }
  function remove() {
    if (!asking || asking === 'draw') return;
    const { id, name } = asking; // act() closes the dialog, which clears `asking`
    return act(() => removeMember(slug, token, id), `${name} was removed.`);
  }
  const count = $derived(group?.members.length ?? 0);
  const short = $derived(Math.max(0, LIMITS.minMembers - count));
</script>

{#if view === 'loading'}
  <p role="status">Loading your group…</p>
{:else if view === 'error'}
  <h1>That didn't load</h1>
  <p class="lead" role="alert">{offline}</p>
  <button class="btn btn--primary" type="button" onclick={() => { view = 'loading'; load(); }}>Try again</button>
{:else if view !== 'ready' || !group}
  <Gone ended={view === 'ended'} />
{:else}
  <header class="stack">
    <p class="tag">Organizer page</p>
    <h1 class="group-name">{group.name}</h1>
  </header>
  <Status {info} error={problem || offline} />

  {#if group.drawn}
    <section class="stack">
      <h2 tabindex="-1" bind:this={drawnTitle}>Names are drawn</h2>
      <p>Everyone can now open the join link to see their own match. Nobody can see anyone else's, and that includes you.</p>
      <a class="btn btn--primary" href="#/g/{slug}">See who you got</a>
      <CopyField id="join" label="Join link" value={joinUrl(slug)} />
      <ShareBar text={DRAWN_TEXT} url={joinUrl(slug)} />
      <p class="muted">Someone dropped out? The draw can't be changed, so you'd need to <a href="#/">start a new group</a>.</p>
    </section>
  {:else}
    <section class="stack">
      <h2>Invite everyone</h2>
      <p>Each person opens this link and adds their own name.</p>
      <CopyField id="join" label="Join link" value={joinUrl(slug)} />
      <ShareBar text={JOIN_TEXT} url={joinUrl(slug)} />
    </section>
  {/if}

  <Facts amount={group.budget_amount} currency={group.budget_currency} date={group.gift_date} count={group.members.length} />

  <section class="stack-s">
    <h2 tabindex="-1" bind:this={whoTitle}>Who's in</h2>
    <ul class="people people--rows">
      {#each group.members as m (m.id)}
        <li>
          <span>{m.name}{m.is_organizer ? ' (organizer)' : ''}</span>
          {#if !m.is_organizer && !group.drawn}<button class="btn btn--small" type="button" aria-label="Remove {m.name}" disabled={busy} onclick={() => (asking = m)}>Remove</button>{/if}
        </li>
      {/each}
    </ul>
    {#if !group.drawn}<button class="linkbtn" type="button" onclick={() => load(true)}>Check for new people</button>{/if}
  </section>

  {#if !group.drawn}
    <section class="stack">
      <h2>Draw names</h2>
      <p id="draw-note">
        {#if short}You need at least {LIMITS.minMembers} people. {short} more to go.
        {:else}Wait until everyone is in. Drawing closes the group, and you can only do it once.{/if}
      </p>
      <button class="btn btn--primary" type="button" aria-describedby="draw-note" disabled={busy || short > 0} onclick={askDraw}>Draw names</button>
    </section>
  {/if}

  <section class="notice notice--private stack-s">
    <h2>Your organizer link</h2>
    <p><strong>Keep this one to yourself.</strong> Anyone with it can remove people and draw names. Save it: it's the only way back to this page from another device.</p>
    <CopyField id="own" label="Organizer link" value={organizerUrl(slug, token)} />
  </section>

  {#if asking === 'draw'}
    <ConfirmDialog title="Draw names for {count} people?" confirm="Draw now" cancel="Not yet" oncancel={() => (asking = null)} onconfirm={() => act(() => draw(slug, token, count), '')}>
      <p>This cannot be undone. Nobody can join or leave afterwards.</p>
      {#if count === 3}<p>With only 3 people, everyone can work out the whole draw from their own match. Add a 4th to keep it a surprise.</p>{/if}
    </ConfirmDialog>
  {:else if asking}
    <ConfirmDialog title="Remove {asking.name}?" confirm="Remove" cancel="Keep them" oncancel={() => (asking = null)} onconfirm={remove}>
      <p>They lose their place, and can join again with the join link until you draw.</p>
    </ConfirmDialog>
  {/if}
{/if}
