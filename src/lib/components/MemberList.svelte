<script>
  import { API_BASE } from '$lib/config.js';
  import { presenceClass } from '$lib/presence.js';
  import { presenceByActor } from '$lib/stores.js';
  import X from '@lucide/svelte/icons/x';

  let { width, members = [], loading = false, error = '', onOpenProfile, onRemoveApp = null, onBack } = $props();

  const ROLE_ORDER = { owner: 0, admin: 1, member: 2 }; // will have to change latee

  let sorted = $derived(
    [...members].sort((a, b) => {
      const byRole = (ROLE_ORDER[a.role] ?? 3) - (ROLE_ORDER[b.role] ?? 3);
      if (byRole !== 0) return byRole;
      return (a.display_name || a.username).localeCompare(b.display_name || b.username);
    })
  );

  function avatar(member) {
    return `${API_BASE}/avatar/${encodeURIComponent(member.username)}`;
  }
</script>

<aside class="col-chats" style:--col-width={`${width}px`}>

  <p class="member-count">
    {members.length} member{members.length === 1 ? '' : 's'}
  </p>

  {#if error}
    <p class="dm-err">{error}</p>
  {/if}

  <ul class="dm-list">
    {#each sorted as member (member.id)}
      <li class="member-row">
        <button type="button" class="dm-item" onclick={() => onOpenProfile?.(member)}>
          <img
            src={avatar(member)}
            alt=""
            class={`dm-avatar ${presenceClass(member.actorId || member.id, $presenceByActor)}`}
            title={$presenceByActor[member.actorId || member.id]?.status || ''}
          />
          <span class="member-name">{member.display_name || member.username}</span>
          {#if member.is_bot}
            <span class="member-tag">app</span>
          {:else if member.role === 'owner' || member.role === 'admin'}
            <span class="member-tag">{member.role}</span>
          {/if}
        </button>
        {#if member.is_bot && onRemoveApp}
          <button type="button" class="member-remove" title="Remove from space" aria-label={`Remove ${member.username} from space`} onclick={() => onRemoveApp(member)}>
            <X size={14} />
          </button>
        {/if}
      </li>
    {:else}
      <li class="dm-empty">{loading ? 'Loading members...' : 'No members'}</li>
    {/each}
  </ul>
</aside>
