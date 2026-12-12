<script>
  import { auth, presenceByActor, selfActorId } from '$lib/stores.js';
  import { setPresence } from '$lib/presence.js';
  import ServerSwitcher from '../ServerSwitcher.svelte';

  let {
    restoreLastLocation = $bindable(true),
    enterToSend = $bindable(true)
  } = $props();

  let presenceSaving = $state(false);
  let presenceError = $state('');
  let currentPresence = $derived(
    $selfActorId ? $presenceByActor[$selfActorId]?.status ?? null : null
  );

  async function changePresence(event) {
    const status = event.currentTarget.value;
    if (status !== 'Online' && status !== 'Focus') return;

    presenceSaving = true;
    presenceError = '';
    try {
      await setPresence($auth.token, status);
    } catch (error) {
      presenceError = error.message || 'Could not update presence';
    } finally {
      presenceSaving = false;
    }
  }
</script>

<div class="general-panel">
  <h3>General</h3>
  <p>Logged in as: <strong>{$auth.user?.username}</strong></p>
  <div class="setting-block">
    <h3>Presence</h3>
    <div class="form-group">
      <label for="presence-status">Status</label>
      <select
        id="presence-status"
        class="presence-status-select"
        value={currentPresence || ''}
        onchange={changePresence}
        disabled={presenceSaving || !currentPresence}
      >
        {#if !currentPresence}
          <option value="" disabled>Loading status...</option>
        {/if}
        <option value="Online">Online</option>
        <option value="Inactive" disabled>Inactive</option>
        <option value="Offline" disabled>Offline</option>
        <option value="Focus">Focus (Do Not Disturb)</option>
      </select>
      <p class="setting-hint">Inactive is automatic after 10 minutes without activity. Offline means disconnected.</p>
      {#if presenceError}
        <p class="err">{presenceError}</p>
      {/if}
    </div>
  </div>
  <div class="setting-block">
    <h3>Startup</h3>
    <label class="setting-toggle">
      <input
        type="checkbox"
        bind:checked={restoreLastLocation}
        onchange={() => {
          localStorage.setItem('restore-last-location', String(restoreLastLocation));
          if (!restoreLastLocation) {
            localStorage.removeItem('last-space-id');
            localStorage.removeItem('last-chat-id');
          }
        }}
      />
      Reopen your last space and chat
    </label>
  </div>
  <div class="setting-block">
    <h3>Chat behavior</h3>
    <label class="setting-toggle">
      <input
        type="checkbox"
        bind:checked={enterToSend}
        onchange={() => localStorage.setItem('enter-to-send', String(enterToSend))}
      />
      Press Enter to send messages
    </label>
  </div>
  <ServerSwitcher />
</div>
