<script module>
  import { API_HOST } from '$lib/config.js';

  const DEFAULT_SERVER_HOST = 'https://api.hymenia.com';
  const DEFAULT_SERVER_INVITE = 'Mn8D8mGeNjn0DfiYMfob7JUoF5WthFA3klkGZBqQ6Vk';

  export const suggestDefaultServer = () => localStorage.setItem('hymenia_suggest_default_server', '1');
</script>

<script>
  let { onJoin } = $props();

  let show = $state(API_HOST === DEFAULT_SERVER_HOST && localStorage.getItem('hymenia_suggest_default_server') === '1');
  let joining = $state(false);
  let err = $state('');

  function dismiss() {
    localStorage.removeItem('hymenia_suggest_default_server');
    show = false;
  }

  async function join() {
    joining = true;
    err = '';
    try {
      await onJoin(DEFAULT_SERVER_INVITE);
      dismiss();
    } catch (e) {
      err = e.message;
    } finally {
      joining = false;
    }
  }
</script>

{#if show}
  <div class="policy-banner" role="status">
    <p>
      <strong>Welcome to Hymenia!</strong>
      Consider joining Hymenia HQ, our official space, to meet people and get updates.
      {#if err}<span class="err">{err}</span>{/if}
    </p>
    <div class="banner-actions">
      <button type="button" class="theme-btn" onclick={join} disabled={joining}>{joining ? 'Joining...' : 'Join'}</button>
      <button type="button" class="theme-btn" onclick={dismiss}>No thanks</button>
    </div>
  </div>
{/if}
