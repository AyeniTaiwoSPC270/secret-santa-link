<script lang="ts">
  let { error = '', info = '' }: { error?: string; info?: string } = $props();
</script>

<p class="form__status" role="status">{info}</p>
{#if error}<p class="form__status" role="alert" data-error>{error}</p>{/if}
