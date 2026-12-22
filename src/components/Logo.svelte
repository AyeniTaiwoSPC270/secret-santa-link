<script lang="ts">
  import { MARK_VIEWBOX } from '../lib/mark';
  import MarkPart from './MarkPart.svelte';
  let { size = 44 }: { size?: number } = $props();
</script>

<a class="logo" href="#/">
  <svg width={size} height={size} viewBox={MARK_VIEWBOX} aria-hidden="true">
    <MarkPart part="tile" /><MarkPart part="body" /><MarkPart part="lid" />
  </svg>
  <span class="logo__word">Secret Santa Link</span>
</a>
