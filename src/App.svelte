<script lang="ts">
  import { tick } from 'svelte';
  import { parseRoute } from './lib/router';
  import Logo from './components/Logo.svelte';
  import Gone from './components/Gone.svelte';
  import Home from './pages/Home.svelte';
  import Group from './pages/Group.svelte';
  import Organizer from './pages/Organizer.svelte';

  let route = $state(parseRoute(location.hash));
  const focusMain = () => document.getElementById('main')?.focus();
  $effect(() => {
    const on = async () => { route = parseRoute(location.hash); window.scrollTo(0, 0); await tick(); focusMain(); };
    window.addEventListener('hashchange', on);
    return () => window.removeEventListener('hashchange', on);
  });
</script>

<a class="skip-link" href="#main" onclick={(e) => { e.preventDefault(); focusMain(); }}>Skip to content</a>
<div class="wrap">
  <main class="stack page" id="main" tabindex="-1">
    <Logo />
    {#key route}
      {#if route.page === 'home'}<Home />
      {:else if route.page === 'group'}<Group slug={route.slug} />
      {:else if route.page === 'organizer'}<Organizer slug={route.slug} token={route.token} />
      {:else}<Gone />{/if}
    {/key}
  </main>
  <footer class="foot stack-s">
    <p>No accounts, no tracking, no emails. Everything is deleted 30 days after the gift date, or 60 days after you create the group if there's no date.</p>
    <p>Free and open source. <a href="https://github.com/AyeniTaiwoSPC270/secret-santa-link" rel="noopener">See the code</a></p>
  </footer>
</div>
