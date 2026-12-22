<script lang="ts">
  import { MARK, MARK_COLORS, MARK_STROKE } from '../lib/mark';
  let { part }: { part: keyof typeof MARK } = $props();
</script>

{#each MARK[part] as s}
  <path d={s.d} fill={MARK_COLORS[s.fill]} stroke={s.outline ? MARK_COLORS.ink : undefined} stroke-width={s.outline ? MARK_STROKE : undefined} stroke-linejoin="round" />
{/each}
