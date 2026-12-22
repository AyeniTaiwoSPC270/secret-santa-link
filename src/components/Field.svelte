<script lang="ts">
  // Label, hint, input, counter and error, wired together for screen readers.
  import type { Snippet } from 'svelte';
  import { countChars } from '../lib/validate';
  type Attrs = { id: string; 'aria-invalid': 'true' | undefined; 'aria-describedby': string | undefined };
  let { id, label, hint = '', error = '', value = '', max = 0, input }: {
    id: string; label: string; hint?: string; error?: string; value?: string; max?: number; input: Snippet<[Attrs]>;
  } = $props();
  const described = $derived([hint && `${id}-hint`, error && `${id}-err`].filter(Boolean).join(' ') || undefined);
</script>

<div class="field" data-invalid={error ? '' : undefined}>
  <label for={id}>{label}</label>
  {#if hint}<span class="field__hint" id="{id}-hint">{hint}</span>{/if}
  {@render input({ id, 'aria-invalid': error ? 'true' : undefined, 'aria-describedby': described })}
  {#if error || max}
    <div class="field__foot">
      {#if error}<span class="field__error" id="{id}-err">{error}</span>{/if}
      {#if max}<span class="field__count">{countChars(value)} / {max}</span>{/if}
    </div>
  {/if}
</div>
