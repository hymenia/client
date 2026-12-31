<script>
  import { request } from '$lib/api.js';
  import { auth } from '$lib/stores.js';
  import ConfirmDialog from './ConfirmDialog.svelte';
  import SpaceBans from './SpaceBans.svelte';
  import Ban from '@lucide/svelte/icons/ban';
  import Plus from '@lucide/svelte/icons/plus';
  import Shield from '@lucide/svelte/icons/shield';
  import Trash2 from '@lucide/svelte/icons/trash-2';
  import X from '@lucide/svelte/icons/x';

  let { space, members = [], onClose } = $props();

  // there are the permissions that are implemented
  const PERMISSIONS = [
    ['channels.create', 'Create chats'],
    ['channels.manage', 'Manage chats and webhooks'],
    ['invites.create', 'Create invites'],
    ['invites.manage', 'Manage invites and add apps'],
    ['messages.delete', "Delete anyone's messages"],
    ['members.kick', 'Kick members and apps'],
    ['members.ban', 'Ban members and apps'],
    ['members.manage_roles', 'Give roles to members'],
    ['roles.manage', 'Create and edit roles']
  ];

  let roles = $state([]);
  let assignments = $state([]);
  let newName = $state('');
  let loading = $state(true);
  let busy = $state(false);
  let err = $state('');
  let deleting = $state(null);

  const can = (permission) => space.permissions.includes(permission);
  const canSeeRoles = can('roles.manage') || can('members.manage_roles');
  let tab = $state(canSeeRoles ? 'roles' : 'bans');

  const locked = (role) => role.isOwner || !role.permissions.every(can);
  const has = (member, role) => assignments.some((a) => a.actorId === member.id && a.roleId === role.id);

  let givable = $derived(roles.filter((role) => !role.isOwner && !role.isDefault));

  async function load() {
    const data = await request(`/roles?spaceId=${space.id}`, { token: $auth.token, fallback: 'Could not load roles' });
    roles = data.roles;
    assignments = data.assignments;
  }

  async function save(path, method, body) {
    busy = true;
    err = '';
    try {
      await request(path, { method, token: $auth.token, body });
      return true;
    } catch (e) {
      err = e.message;
      return false;
    } finally {
      await load().catch((e) => (err ||= e.message));
      busy = false;
    }
  }

  async function createRole() {
    if (await save('/roles', 'POST', { spaceId: space.id, name: newName.trim() })) newName = '';
  }

  function setPermission(role, permission, on) {
    const permissions = role.permissions.filter((item) => item !== permission);
    if (on) permissions.push(permission);
    save(`/roles/${role.id}/permissions`, 'PUT', { permissions });
  }

  if (canSeeRoles) {
    load()
      .catch((e) => (err = e.message))
      .finally(() => (loading = false));
  }
</script>

<div class="settings-backdrop" role="dialog" aria-label="Space settings">
  <div class="settings-modal">
    <aside class="settings-sidebar">
      {#if canSeeRoles}
        <button type="button" class="settings-nav-item" class:active={tab === 'roles'} onclick={() => (tab = 'roles')}><Shield size={16} /> Roles</button>
      {/if}
      {#if can('members.ban')}
        <button type="button" class="settings-nav-item" class:active={tab === 'bans'} onclick={() => (tab = 'bans')}><Ban size={16} /> Bans</button>
      {/if}
    </aside>

    <section class="settings-content">
      <button type="button" class="close-btn" aria-label="Close" onclick={onClose}><X size={20} /></button>

      {#if tab === 'bans'}
        <SpaceBans {space} />
      {:else}
        <div class="settings-inner-body space-roles">
          <h3>Roles in {space.name}</h3>
          {#if err}<p class="err">{err}</p>{/if}

          {#if loading}
            <p class="empty-item">Loading roles...</p>
          {:else}
            {#if can('roles.manage')}
              <form class="app-create-row" onsubmit={(e) => { e.preventDefault(); createRole(); }}>
                <input bind:value={newName} maxlength="40" placeholder="New role name" />
                <button type="submit" class="theme-btn" disabled={busy || !newName.trim()}><Plus size={14} /> Create role</button>
              </form>
            {/if}

            {#each roles as role (role.id)}
              <details class="role-card">
                <summary>
                  {role.name}
                  {#if role.isOwner}<span class="member-tag">can do everything</span>{/if}
                  {#if role.isDefault}<span class="member-tag">everyone has this</span>{/if}
                </summary>
                {#each PERMISSIONS as [permission, label]}
                  <label class="setting-toggle">
                    <input
                      type="checkbox"
                      checked={role.permissions.includes(permission)}
                      disabled={busy || locked(role) || !can('roles.manage') || !can(permission)}
                      onchange={(e) => setPermission(role, permission, e.currentTarget.checked)}
                    />
                    {label}
                  </label>
                {/each}
                {#if can('roles.manage') && !locked(role) && !role.isDefault}
                  <button type="button" class="theme-btn delete-btn" disabled={busy} onclick={() => (deleting = role)}>
                    <Trash2 size={14} /> Delete role
                  </button>
                {/if}
              </details>
            {/each}

            <h3>Members</h3>
            {#if givable.length === 0}
              <p class="empty-item">Create a role first, then you can give it to people here</p>
            {:else}
              {#each members as member (member.id)}
                <div class="role-member">
                  <span class="member-name">{member.display_name || member.username}</span>
                  {#if member.role === 'owner'}<span class="member-tag">owner</span>{/if}
                  {#each givable as role (role.id)}
                    <label class="role-chip" class:on={has(member, role)}>
                      <input
                        type="checkbox"
                        checked={has(member, role)}
                        disabled={busy || locked(role) || !can('members.manage_roles')}
                        onchange={(e) => save(`/roles/${role.id}/members/${member.id}`, e.currentTarget.checked ? 'PUT' : 'DELETE')}
                      />
                      {role.name}
                    </label>
                  {/each}
                </div>
              {/each}
            {/if}
          {/if}
        </div>
      {/if}
    </section>
  </div>
</div>

{#if deleting}
  {@const role = deleting}
  <ConfirmDialog
    title={`Delete ${role.name}?`}
    text="Everyone who has this role will lose it."
    button="Delete"
    onConfirm={() => save(`/roles/${role.id}`, 'DELETE')}
    onClose={() => (deleting = null)}
  />
{/if}
