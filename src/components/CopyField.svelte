<script lang="ts">
  import { copyText } from '../lib/share';
  let { id, label, value }: { id: string; label: string; value: string } = $props();
  let status = $state('');
  let box: HTMLInputElement;
  async function copy() {
    if (await copyText(value)) { status = 'Copied.'; return; }
    box.focus(); box.select(); status = 'Press and hold the link to copy it.';
  }
</script>

<div class="field">
  <label for={id}>{label}</label>
  <div class="copy">
    <input {id} readonly {value} bind:this={box} onfocus={(e) => e.currentTarget.select()} />
    <button class="btn" type="button" aria-label="Copy {label.toLowerCase()}" onclick={copy}>Copy</button>
  </div>
  <p class="form__status" role="status">{status}</p>
</div>
