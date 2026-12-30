<script>
  import { onMount } from 'svelte';
  import { page } from '$app/stores';
  import { goto } from '$app/navigation';
  import { auth } from '$lib/stores.js';
  import { fetchSpaces, request } from '$lib/api.js';

  let code = $derived($page.params.code);

  let loading = $state(true);
  let notFound = $state(false);
  let app = $state(null);
  let manageableSpaces = $state([]);
  let selectedSpaceId = $state('');
  let submitting = $state(false);
  let err = $state('');
  let success = $state(null);

  async function loadInvite() {
    try {
      app = (await request(`/apps/invites/${encodeURIComponent(code)}`, { token: $auth.token })).app;
    } catch (e) {
      if (e.message === 'Invite not found') notFound = true;
      else err = e.message;
      loading = false;
      return;
    }

    try {
      const spaces = await fetchSpaces($auth.token);
      manageableSpaces = spaces.filter((s) => s.permissions.includes('invites.manage'));
      selectedSpaceId = manageableSpaces[0]?.id ?? '';
    } catch (e) {
      err = e.message;
    } finally {
      loading = false;
    }
  }

  async function acceptInvite() {
    err = '';
    submitting = true;
    try {
      await request(`/apps/invites/${encodeURIComponent(code)}/spaces/${selectedSpaceId}`, {
        method: 'PUT',
        token: $auth.token
      });
      success = manageableSpaces.find((s) => s.id === selectedSpaceId).name;
    } catch (e) {
      err = e.message;
    } finally {
      submitting = false;
    }
  }

  onMount(() => {
    if (!$auth.token) {
      goto(`/login?redirect=${encodeURIComponent(`/app-invite/${code}`)}`);
      return;
    }
    loadInvite();
  });
</script>

<div class="invite-page">
  <div class="invite-card">
    <img src="/wordmark.svg" alt="Wordmark" />
    {#if loading}
      <p>Loading invite...</p>
    {:else if notFound}
      <div class="setting-block">
        <h3>Invite not found</h3>
        <p>This app invite link doesn't exist or has been revoked.</p>
      </div>
      <button type="button" class="theme-btn" onclick={() => goto('/')}>Back to app</button>
    {:else if success}
      <div class="setting-block">
        <h3>Done!</h3>
        <p class="success"><strong>{app.username}</strong> was added to <strong>{success}</strong>.</p>
      </div>
      <button type="button" class="theme-btn" onclick={() => goto('/')}>Back to app</button>
    {:else if !app}
      <p class="error">{err}</p>
      <button type="button" class="theme-btn" onclick={() => goto('/')}>Back to app</button>
    {:else}
      <div class="setting-block">
        <h3>Add an app</h3>
        <p><strong>{app.username}</strong> wants to join one of your spaces.</p>
      </div>

      {#if manageableSpaces.length === 0}
        <p class="empty-item">You don't manage any spaces yet, so there's nowhere to add this app. Create a space first.</p>
        <button type="button" class="theme-btn" onclick={() => goto('/')}>Back to app</button>
      {:else}
        <div class="form-group">
          <label for="space-select">Choose a space</label>
          <div class="invite-create-row">
            <select id="space-select" bind:value={selectedSpaceId}>
              {#each manageableSpaces as space}
                <option value={space.id}>{space.name}</option>
              {/each}
            </select>
          </div>
        </div>

        {#if err}
          <p class="error">{err}</p>
        {/if}

        <button type="button" class="theme-btn" onclick={acceptInvite} disabled={submitting}>
          {submitting ? 'Adding...' : `Add ${app.username} to this space`}
        </button>
      {/if}
    {/if}
  </div>
</div>
