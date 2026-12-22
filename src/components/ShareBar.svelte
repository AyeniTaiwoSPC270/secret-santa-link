<script lang="ts">
  import { whatsappUrl, xUrl, telegramUrl, shareNative, canShare } from '../lib/share';
  // `url` is always the join link: nothing private goes through here.
  let { text, url, primary = false }: { text: string; url: string; primary?: boolean } = $props();
  const native = canShare();
</script>

<div class="btn-row">
  <a class={["btn btn--wide", primary && "btn--primary"]} href={whatsappUrl(text, url)} target="_blank" rel="noopener noreferrer">Send on WhatsApp</a>
  <a class="btn" href={telegramUrl(text, url)} target="_blank" rel="noopener noreferrer">Telegram</a>
  <a class="btn" href={xUrl(text, url)} target="_blank" rel="noopener noreferrer">X</a>
  {#if native}<button class="btn btn--wide" type="button" onclick={() => shareNative(text, url)}>More ways to share</button>{/if}
</div>
