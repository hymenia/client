<script>
  import { API_BASE } from '$lib/config.js';
  import { auth } from '$lib/stores.js';
  import Bot from '@lucide/svelte/icons/bot';
  import Copy from '@lucide/svelte/icons/copy';
  import Link2 from '@lucide/svelte/icons/link-2';
  import Plus from '@lucide/svelte/icons/plus';
  import RefreshCw from '@lucide/svelte/icons/refresh-cw';
  import Trash2 from '@lucide/svelte/icons/trash-2';
  import ConfirmDialog from './ConfirmDialog.svelte';
  import WebhookSettings from './WebhookSettings.svelte';

  let apps = $state([]);
  let newAppName = $state('');
  let appErr = $state('');
  let deleting = $state(null);
  let creatingApp = $state(false);
  let newAppToken = $state(null);
  let appTokenCopied = $state(false);

  let expandedAppId = $state(null);
  let appInvitesMap = $state({});
  let appInviteErr = $state('');
  let appInviteCopiedId = $state(null);

  function appInviteUrl(code) {
    if (typeof window === 'undefined') return code;
    return `${window.location.origin}/app-invite/${code}`;
  }

  async function loadApps() {
    try {
      const res = await fetch(`${API_BASE}/apps`, {
        headers: { Authorization: `Bearer ${$auth.token}` }
      });
      if (res.ok) apps = (await res.json()).apps;
    } catch (e) {
      console.error('failed to load apps', e);
    }
  }

  async function generateApp() {
    const name = newAppName.trim();
    if (!name) return;
    appErr = '';
    creatingApp = true;
    try {
      const res = await fetch(`${API_BASE}/apps`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', Authorization: `Bearer ${$auth.token}` },
        body: JSON.stringify({ name })
      });
      const data = await res.json();
      if (!res.ok) {
        appErr = data.error || 'Could not create app';
        return;
      }
      newAppToken = { name: data.app.username, token: data.token };
      newAppName = '';
      await loadApps();
    } catch (e) {
      appErr = 'Could not reach server';
    } finally {
      creatingApp = false;
    }
  }

  async function regenerateAppToken(app) {
    appErr = '';
    try {
      const res = await fetch(`${API_BASE}/apps/${app.id}/regenerate`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${$auth.token}` }
      });
      const data = await res.json();
      if (!res.ok) {
        appErr = data.error || 'Could not regenerate token';
        return;
      }
      newAppToken = { name: app.username, token: data.token };
    } catch (e) {
      appErr = 'Could not reach server';
    }
  }

  async function deleteApp(app) {
    try {
      await fetch(`${API_BASE}/apps/${app.id}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${$auth.token}` }
      });
      if (newAppToken?.name === app.username) newAppToken = null;
      await loadApps();
    } catch (e) {
      console.error('failed to delete app', e);
    }
  }

  async function copyAppToken() {
    if (!newAppToken) return;
    try {
      await navigator.clipboard.writeText(newAppToken.token);
      appTokenCopied = true;
      setTimeout(() => { appTokenCopied = false; }, 1500);
    } catch (e) {
      console.error('clipboard write failed', e);
    }
  }

  async function loadAppInvites(appId) {
    try {
      const res = await fetch(`${API_BASE}/apps/${appId}/invites`, {
        headers: { Authorization: `Bearer ${$auth.token}` }
      });
      if (res.ok) {
        const data = await res.json();
        appInvitesMap = { ...appInvitesMap, [appId]: data.invites };
      }
    } catch (e) {
      console.error('failed to load app invites', e);
    }
  }

  function toggleAppInvites(app) {
    appInviteErr = '';
    if (expandedAppId === app.id) {
      expandedAppId = null;
      return;
    }
    expandedAppId = app.id;
    loadAppInvites(app.id);
  }

  async function createAppInvite(appId) {
    appInviteErr = '';
    try {
      const res = await fetch(`${API_BASE}/apps/${appId}/invites`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${$auth.token}` }
      });
      const data = await res.json();
      if (!res.ok) {
        appInviteErr = data.error || 'Could not create invite link';
        return;
      }
      await loadAppInvites(appId);
    } catch (e) {
      appInviteErr = 'Could not reach server';
    }
  }

  async function revokeAppInvite(appId, inviteId) {
    try {
      await fetch(`${API_BASE}/apps/${appId}/invites/${inviteId}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${$auth.token}` }
      });
      await loadAppInvites(appId);
    } catch (e) {
      console.error('failed to revoke app invite', e);
    }
  }

  async function copyAppInviteLink(invite) {
    try {
      await navigator.clipboard.writeText(appInviteUrl(invite.id));
      appInviteCopiedId = invite.id;
      setTimeout(() => { if (appInviteCopiedId === invite.id) appInviteCopiedId = null; }, 1500);
    } catch (e) {
      console.error('clipboard write failed', e);
    }
  }

  loadApps();
</script>

<div class="developer-panel">
  <h3>Apps</h3>
  <p>Create a app. You can learn how to use the Hymenia API to make your app work at <a href="https://docs.hymenia.com">docs.hymenia.com</a></p>

  <form class="app-create-row" onsubmit={(e) => { e.preventDefault(); generateApp(); }}>
    <input bind:value={newAppName} maxlength="80" placeholder="App name" />
    <button type="submit" class="theme-btn" disabled={creatingApp}>
      <Bot size={14} /> Generate app
    </button>
  </form>
  {#if appErr}
    <p class="err">{appErr}</p>
  {/if}

  {#if newAppToken}
    <div class="app-token-box">
      <p><strong>{newAppToken.name}</strong> | Copy this token now, it won't be shown again:</p>
      <div class="app-token-row">
        <code class="app-token-value">{newAppToken.token}</code>
        <button type="button" class="theme-btn" onclick={copyAppToken}>
          <Copy size={14} /> {appTokenCopied ? 'Copied!' : 'Copy'}
        </button>
      </div>
    </div>
  {/if}

  <div class="app-list">
    {#each apps as app (app.id)}
      <div class="app-row">
        <span class="app-name">{app.username}</span>
        <button type="button" class="theme-btn" onclick={() => toggleAppInvites(app)}>
          <Link2 size={14} /> Invite link
        </button>
        <button type="button" class="theme-btn" onclick={() => regenerateAppToken(app)}>
          <RefreshCw size={14} /> Regenerate token
        </button>
        <button type="button" class="theme-btn delete-btn icon-btn" aria-label={`Delete ${app.username}`} onclick={() => (deleting = app)}>
          <Trash2 size={14} />
        </button>
      </div>
      {#if expandedAppId === app.id}
        <div class="application-panel">
          <p class="invite-subtitle">Anyone with a link can add {app.username} to any space they manage.</p>
          {#if appInviteErr}
            <p class="err">{appInviteErr}</p>
          {/if}
          <button type="button" class="theme-btn" onclick={() => createAppInvite(app.id)}>
            <Plus size={14} /> Create invite link
          </button>
          <div class="invite-list">
            {#each (appInvitesMap[app.id] || []) as inv (inv.id)}
              <div class="invite-row">
                <span class="invite-code">{appInviteUrl(inv.id)}</span>
                <button type="button" class="theme-btn" onclick={() => copyAppInviteLink(inv)}>
                  <Copy size={14} /> {appInviteCopiedId === inv.id ? 'Copied!' : 'Copy'}
                </button>
                <button type="button" class="theme-btn delete-btn icon-btn" onclick={() => revokeAppInvite(app.id, inv.id)}>
                  <Trash2 size={14} />
                </button>
              </div>
            {/each}
            {#if (appInvitesMap[app.id] || []).length === 0}
              <p class="empty-item">No active invite links</p>
            {/if}
          </div>
        </div>
      {/if}
    {/each}
    {#if apps.length === 0}
      <p class="empty-item">No apps yet</p>
    {/if}
  </div>
</div>

<WebhookSettings />

{#if deleting}
  {@const app = deleting}
  <ConfirmDialog
    title={`Delete ${app.username}?`}
    text="This can't be undone."
    button="Delete"
    onConfirm={() => deleteApp(app)}
    onClose={() => (deleting = null)}
  />
{/if}
