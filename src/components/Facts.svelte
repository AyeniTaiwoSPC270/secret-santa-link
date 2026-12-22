<script lang="ts">
  import { formatBudget } from '../lib/budget';
  import { formatDate, daysUntil } from '../lib/dates';
  let { amount, currency, date, count = 0 }: { amount: number | null; currency: string | null; date: string | null; count?: number } = $props();
  const days = $derived(date ? daysUntil(date) : 0);
</script>

{#if count || amount || date}
  <dl class="tiles">
    {#if count}<div class="tile"><dt>In the group</dt><dd>{count} {count === 1 ? 'person' : 'people'}</dd></div>{/if}
    {#if amount && currency}<div class="tile"><dt>Budget</dt><dd>{formatBudget(amount, currency)}</dd></div>{/if}
    {#if date}
      <div class="tile tile--date"><dt>Gift date</dt><dd>{formatDate(date)}{#if days >= 0}<small>{days === 0 ? 'Today' : days === 1 ? 'Tomorrow' : `In ${days} days`}</small>{/if}</dd></div>
    {/if}
  </dl>
{/if}
