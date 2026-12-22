<script lang="ts">
  import MarkPart from './MarkPart.svelte';
  let { open = false }: { open?: boolean } = $props();
</script>

<svg class="gift" data-open={open ? '' : undefined} viewBox={open ? '4 -14 56 71' : '4 6 56 51'} aria-hidden="true">
  <g class="gift__body"><MarkPart part="body" /></g>
  <g class="gift__lid"><MarkPart part="lid" /></g>
</svg>
