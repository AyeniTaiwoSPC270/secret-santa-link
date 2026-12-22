<script lang="ts">
  let { ended = false }: { ended?: boolean } = $props();
</script>

{#if ended}
  <h1>This group has ended</h1>
  <p class="lead">Groups and everything in them are deleted 30 days after the gift date, or after 60 days if there wasn't one. Hope the gifts landed well.</p>
{:else}
  <h1>We can't find this group</h1>
  <p class="lead">Check that you copied the whole link. If the gift date was a while ago, the group may have ended.</p>
{/if}
<a class="btn btn--primary" href="#/">Start a new group</a>
