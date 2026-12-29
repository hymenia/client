<script>
  import { browser } from '$app/environment';
  import { onNavigate } from '$app/navigation';
  import '@fontsource/adwaita-sans';
  import './styles/app.css';
  import { applyTokens } from '$lib/tokens.js';
  import { loadAppearancePrefs, setTheme } from '$lib/theme.js';
  import { onMount } from 'svelte';

  let { children = undefined } = $props();

  if (browser) {
    applyTokens();
  }

  // a page's title stays after leaving it, so reset it before the next page sets its own
  onNavigate(() => {
    document.title = 'Hymenia';
  });

  onMount(() => {
    setTheme(loadAppearancePrefs().theme || 'light');
  });
</script>

{@render children()}