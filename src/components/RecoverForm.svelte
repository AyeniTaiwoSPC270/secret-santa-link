<script lang="ts">
  import { recover } from '../lib/api';
  import { focusInvalid } from '../lib/focus';
  import { settleJoin } from '../lib/tokens';
  import { validateName, codeKey } from '../lib/validate';
  import Field from './Field.svelte';
  import Status from './Status.svelte';
  let { slug, primary = false, onback }: { slug: string; primary?: boolean; onback: () => void } = $props();
  let name = $state('');
  let code = $state('');
  let errors = $state<{ name?: string; code?: string; form?: string }>({});
  let form = $state<HTMLFormElement | null>(null);
  let busy = $state(false);

  async function submit(e: SubmitEvent) {
    e.preventDefault();
    const n = validateName(name);
    errors = { name: n.ok ? undefined : n.error, code: codeKey(code) ? undefined : 'Write your recovery code.' };
    if (errors.name || errors.code) return focusInvalid(form);
    busy = true;
    try {
      const { memberToken } = await recover(slug, name, code);
      settleJoin(slug, { token: memberToken });
      onback();
    } catch (err) {
      errors = { form: (err as Error).message };
    } finally {
      busy = false;
    }
  }
</script>

<form class="stack" bind:this={form} onsubmit={submit} novalidate>
  <Field id="rec-name" label="Your name" hint="The one you joined with." error={errors.name}>
    {#snippet input(a)}<input {...a} bind:value={name} autocomplete="off" />{/snippet}
  </Field>
  <Field id="rec-code" label="Recovery code" hint="The 8 letters and numbers you saved when you joined." error={errors.code}>
    {#snippet input(a)}<input {...a} bind:value={code} autocomplete="off" autocapitalize="characters" spellcheck="false" />{/snippet}
  </Field>
  <button class={["btn", primary && "btn--primary"]} type="submit" disabled={busy}>Get back in</button>
  <Status error={errors.form} />
</form>
