<script lang="ts">
  import { tick } from 'svelte';
  import type { Group, Reveal } from '../lib/api';
  import Gift from './Gift.svelte';
  import Facts from './Facts.svelte';
  import CalendarButton from './CalendarButton.svelte';
  let { slug, group, me, giftee }: { slug: string; group: Group; me: string; giftee: NonNullable<Reveal['giftee']> } = $props();
  let open = $state(false);
  let heading = $state<HTMLElement | null>(null);
  async function unwrap() { open = true; await tick(); heading?.focus({ preventScroll: true }); }
</script>

<section class="reveal">
  {#if !open}
    <h1 class="group-name">{me}, your match is in here</h1>
    <p>Only you can see it. Check that nobody is looking over your shoulder.</p>
  {/if}
  <Gift {open} />
  {#if open}
    <div class="nametag">
      <h1 tabindex="-1" bind:this={heading}><span class="label">You are Secret Santa for</span> <span class="nametag__name" style:display="block">{giftee.name}</span></h1>
      <div class="nametag__wish">
        {#if giftee.wishlist}<h3>Their wishlist</h3><p style:margin-inline="auto">{giftee.wishlist}</p>
        {:else}<p style:margin-inline="auto">They didn't leave a wishlist, so surprise them.</p>{/if}
      </div>
    </div>
  {:else}
    <button class="btn btn--primary" type="button" onclick={unwrap}>Open your gift</button>
  {/if}
</section>
{#if open}
  <Facts amount={group.budget_amount} currency={group.budget_currency} date={group.gift_date} />
  <p>Shh. Nobody else can see this, not even the organizer. Come back to this link any time to check it again.</p>
  {#if group.gift_date}<CalendarButton {slug} group={group.name} date={group.gift_date} />{/if}
{/if}
