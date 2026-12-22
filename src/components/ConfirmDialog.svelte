<script lang="ts">
  import type { Snippet } from 'svelte';
  let { title, confirm, cancel, onconfirm, oncancel, children }: {
    title: string; confirm: string; cancel: string; onconfirm: () => void; oncancel: () => void; children: Snippet;
  } = $props();
  let el: HTMLDialogElement;
  $effect(() => { if (typeof el.showModal === 'function') el.showModal(); else el.setAttribute('open', ''); });
</script>

<dialog class="dialog" bind:this={el} aria-labelledby="dialog-title" oncancel={(e) => { e.preventDefault(); oncancel(); }}>
  <div class="stack">
    <h2 id="dialog-title">{title}</h2>
    {@render children()}
    <div class="btn-row">
      <!-- the safe choice comes first, so it gets the focus -->
      <button class="btn" type="button" onclick={oncancel}>{cancel}</button>
      <button class="btn btn--primary" type="button" onclick={onconfirm}>{confirm}</button>
    </div>
  </div>
</dialog>
