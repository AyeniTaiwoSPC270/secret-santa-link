<script lang="ts">
  import { copyText } from '../lib/share';
  import { storageWorks } from '../lib/tokens';
  let { code, onsaved, focus = false }: { code: string; onsaved?: () => void; focus?: boolean } = $props();
  let status = $state('');
  const pretty = $derived(code.replace(/(.{4})(?=.)/g, '$1 '));
  let title: HTMLElement;
  $effect(() => { if (focus) title.focus(); });
  const remembers = storageWorks();
</script>

<section class="sticker" aria-labelledby="code-title">
  <h2 id="code-title" tabindex="-1" bind:this={title}>Save your recovery code</h2>
  <p>You'll need it if you lose this phone, clear your browser or open the link somewhere else. We show it once.</p>
  <p class="code">{pretty}</p>
  {#if !remembers}<p><strong>This browser won't remember you after you close it.</strong> You'll need this code to come back.</p>{/if}
  <div class="btn-row">
    <button class="btn" type="button" onclick={async () => { status = (await copyText(pretty)) ? 'Code copied.' : 'Take a screenshot or write it down.'; }}>Copy code</button>
    {#if onsaved}<button class="btn" type="button" onclick={onsaved}>I've saved it</button>{/if}
  </div>
  <p class="form__status" role="status">{status}</p>
</section>
