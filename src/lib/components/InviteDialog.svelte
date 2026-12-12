<script>
  import { auth } from '$lib/stores.js';
  import { API_HOST } from '$lib/config.js';
  import X from '@lucide/svelte/icons/x';
import Copy from '@lucide/svelte/icons/copy';
import Trash2 from '@lucide/svelte/icons/trash-2';
import UserPlus from '@lucide/svelte/icons/user-plus';

  let { show = $bindable(), spaceId = undefined } = $props();

  let inviteLinks = $state([]);
  let inviteErr = $state('');
  let inviteMaxUses = $state('');
  let inviteExpiresHours = $state('');
  let inviteCopiedId = $state(null);

  let apps = $state([]);
  let addAppErr = $state('');
  let addAppSuccess = $state('');

  function inviteUrl(code) {
    if (typeof window === 'undefined') return code;
    return `${window.location.origin}/invite/${code}`;
  }

  async function loadInvites() {
    if (!spaceId) return;
    try {
      const res = await fetch(`${API_HOST}/api/invites?spaceId=${encodeURIComponent(spaceId)}`, {
        headers: { Authorization: `Bearer ${$auth.token}` }
      });
      const data = await res.json();
      if (res.ok) {
        const codes = new Map(inviteLinks.map((invite) => [invite.id, invite.code]));
        inviteLinks = (data.invites || [])
          .filter((invite) => !invite.revokedAt)
          .map((invite) => ({ ...invite, code: codes.get(invite.id) || null }));
      } else {
        inviteErr = data.error || 'Could not load invites';
      }
    } catch (e) {
      console.error('failed to load invites', e);
    }
  }

  async function loadApps() {
    try {
      const res = await fetch(`${API_HOST}/api/apps`, {
        headers: { Authorization: `Bearer ${$auth.token}` }
      });
      const data = await res.json();
      if (res.ok) apps = data.apps || [];
      else addAppErr = data.error || 'Apps are not available on this server';
    } catch (e) {
      console.error('failed to load apps', e);
    }
  }

  $effect(() => {
    if (show) {
      inviteErr = '';
      addAppErr = '';
      addAppSuccess = '';
      loadInvites();
      loadApps();
    }
  });

  async function createInvite() {
    inviteErr = '';
    const body = { spaceId };
    if (inviteMaxUses) body.maxUses = Number(inviteMaxUses);
    if (inviteExpiresHours) {
      body.expiresAt = new Date(Date.now() + Number(inviteExpiresHours) * 60 * 60 * 1000).toISOString();
    }

    try {
      const res = await fetch(`${API_HOST}/api/invites`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', Authorization: `Bearer ${$auth.token}` },
        body: JSON.stringify(body)
      });
      const data = await res.json();
      if (!res.ok) {
        inviteErr = data.error || 'Could not create invite';
        return;
      }
      inviteMaxUses = '';
      inviteExpiresHours = '';
      inviteLinks = [data.invite, ...inviteLinks.filter((invite) => invite.id !== data.invite.id)];
    } catch (e) {
      inviteErr = 'Could not reach server';
    }
  }

  async function revokeInvite(id) {
    try {
      const res = await fetch(`${API_HOST}/api/invites/${id}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${$auth.token}` }
      });
      if (!res.ok) {
        const data = await res.json();
        inviteErr = data.error || 'Could not revoke invite';
        return;
      }
      await loadInvites();
    } catch (e) {
      console.error('failed to revoke invite', e);
    }
  }

  async function copyInviteLink(inv) {
    if (!inv.code) return;
    try {
      await navigator.clipboard.writeText(inviteUrl(inv.code));
      inviteCopiedId = inv.id;
      setTimeout(() => { if (inviteCopiedId === inv.id) inviteCopiedId = null; }, 1500);
    } catch (e) {
      console.error('clipboard write failed', e);
    }
  }

  async function addAppToSpace(app) {
    addAppErr = '';
    addAppSuccess = '';
    try {
      const res = await fetch(`${API_HOST}/api/spaces/${spaceId}/members`, {
        method: 'POST',
        headers: { 'content-type': 'application/json', Authorization: `Bearer ${$auth.token}` },
        body: JSON.stringify({ username: app.username, role: 'member' })
      });
      const data = await res.json();
      if (!res.ok) {
        addAppErr = data.error || 'Could not add app to this space';
        return;
      }
      addAppSuccess = `${app.username} added to this space`;
    } catch (e) {
      addAppErr = 'Could not reach server';
    }
  }
</script>

{#if show}
  <div class="settings-backdrop" role="dialog">
    <div class="settings-modal invite-modal">
      <section class="settings-content">
        <button type="button" class="close-btn" onclick={() => show = false}>
          <X size={20} />
        </button>
        <div class="settings-inner-body">
          <h3>Invite people</h3>
          <p class="invite-subtitle">Anyone with the link can join this space.</p>

          <form class="invite-create-row" onsubmit={(e) => { e.preventDefault(); createInvite(); }}>
            <input type="number" min="1" bind:value={inviteMaxUses} placeholder="Max uses (optional)" />
            <input type="number" min="1" bind:value={inviteExpiresHours} placeholder="Expires in hours (optional)" />
            <button type="submit" class="theme-btn">Create link</button>
          </form>
          {#if inviteErr}
            <p class="err">{inviteErr}</p>
          {/if}

          <div class="invite-list">
            {#each inviteLinks as inv (inv.id)}
              <div class="invite-row">
                <span class="invite-code">{inv.code ? inviteUrl(inv.code) : 'Code unavailable. Create a new invite link'}</span>
                <span class="invite-meta">
                  {#if inv.maxUses}{inv.usesCount}/{inv.maxUses} uses{/if}{#if inv.expiresAt} | expires {new Date(inv.expiresAt).toLocaleString()}{/if}
                </span>
                <button type="button" class="theme-btn" onclick={() => copyInviteLink(inv)} disabled={!inv.code}>
                  <Copy size={14} /> {inviteCopiedId === inv.id ? 'Copied!' : 'Copy'}
                </button>
                <button type="button" class="theme-btn delete-btn icon-btn" onclick={() => revokeInvite(inv.id)}>
                  <Trash2 size={14} />
                </button>
              </div>
            {/each}
            {#if inviteLinks.length === 0}
              <p class="empty-item">No active invites</p>
            {/if}
          </div>

          <div class="invite-apps-section">
            <h4>Add a app</h4>
            <p class="invite-subtitle">You need to add the app directly.</p>
            {#if addAppErr}
              <p class="err">{addAppErr}</p>
            {/if}
            {#if addAppSuccess}
              <p class="info">{addAppSuccess}</p>
            {/if}
            <div class="app-list">
              {#each apps as app (app.id)}
                <div class="app-row">
                  <span class="app-name">{app.username}</span>
                  <button type="button" class="theme-btn" onclick={() => addAppToSpace(app)}>
                    <UserPlus size={14} /> Add to space
                  </button>
                </div>
              {/each}
              {#if apps.length === 0}
                <p class="empty-item">You haven't created any apps yet. Do that in Settings -> Developer.</p>
              {/if}
            </div>
          </div>
        </div>
      </section>
    </div>
  </div>
{/if}
