<script lang="ts">
  import { buildIcs } from '../lib/calendar';
  import { joinUrl } from '../lib/router';
  let { slug, group, date }: { slug: string; group: string; date: string } = $props();
  function download() {
    const ics = buildIcs({ slug, title: `Secret Santa: ${group}`, url: joinUrl(slug), date, now: new Date() });
    const href = URL.createObjectURL(new Blob([ics], { type: 'text/calendar;charset=utf-8' }));
    const a = document.createElement('a');
    a.href = href; a.download = 'secret-santa.ics';
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(href), 1000);
  }
</script>

<button class="btn" type="button" onclick={download}>Add to calendar</button>
