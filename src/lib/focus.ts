import { tick } from 'svelte';

/** After a refused form: go to the first field with an error, which reads the error out. */
export async function focusInvalid(form: HTMLElement | null): Promise<void> {
  await tick();
  form?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus();
}
