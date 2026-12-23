<script>
  import { API_BASE } from '$lib/config.js';
  import { presenceClass } from '$lib/presence.js';
  import { presenceByActor } from '$lib/stores.js';
  import ArrowLeft from '@lucide/svelte/icons/arrow-left';
  import Lock from '@lucide/svelte/icons/lock';
  import Plus from '@lucide/svelte/icons/plus';
  import X from '@lucide/svelte/icons/x';
  import { tick } from 'svelte';

  let { width, dms = [], activeId = null, dmErr = '', unreadCounts = {}, onOpen, onStart, onBack } = $props();

  let username = $state('');
  let encrypted = $state(true);
  let showNewDm = $state(false);

  function avatar(dm) {
    return `${API_BASE}/avatar/${encodeURIComponent(dm.username)}`;
  }

  async function start(e) {
    e.preventDefault();
    const name = username.trim();
    if (!name) return;
    await onStart?.(name, encrypted);
    await tick();
    if (!dmErr) {
      showNewDm = false;
      username = '';
      encrypted = true;
    }
  }
</script>

<aside class="col-chats" style:--col-width={`${width}px`}>
  <button type="button" class="mobile-back-btn" onclick={() => onBack?.()}>
    <ArrowLeft size={18} />
  </button>

  <button type="button" class="sidebar-new-btn" onclick={() => (showNewDm = true)}>
    <Plus size={16} />
    <span>New message</span>
  </button>

  {#if dmErr && !showNewDm}
    <p class="dm-err">{dmErr}</p>
  {/if}

  <ul class="dm-list">
    {#each dms as dm (dm.id)}
      <li>
        <button
          type="button"
          class="dm-item"
          class:active={dm.id === activeId}
          onclick={() => onOpen?.(dm)}
        >
          <img
            src={avatar(dm)}
            alt=""
            class={`dm-avatar ${presenceClass(dm.actorId, $presenceByActor)}`}
            title={$presenceByActor[dm.actorId]?.status || ''}
          />
          <span>{dm.displayName || dm.username}</span>
          {#if dm.encrypted}<Lock size={12} aria-label="End-to-end encrypted" />{/if}
          {#if unreadCounts[dm.id]}
            <span class="unread-badge">{unreadCounts[dm.id] > 99 ? '99+' : unreadCounts[dm.id]}</span>
          {/if}
        </button>
      </li>
    {:else}
      <li class="dm-empty">No direct messages yet</li>
    {/each}
  </ul>
</aside>

{#if showNewDm}
  <div
    class="sidebar-dialog-backdrop"
    role="presentation"
    onclick={(event) => {
      if (event.target === event.currentTarget) showNewDm = false;
    }}
  >
    <div class="sidebar-dialog" role="dialog">
      <button type="button" class="close-btn" onclick={() => (showNewDm = false)}>
        <X size={20} />
      </button>
      <h2 class="sidebar-dialog-title">New message</h2>
      <form class="create-form" onsubmit={start}>
        <input type="text" bind:value={username} placeholder="Username" autocomplete="off" />
        <button type="submit"><Plus size={16} /></button>
      </form>
      <label class="setting-toggle dm-encrypt-toggle">
        <input type="checkbox" bind:checked={encrypted} />
        End-to-end encrypted
      </label>
      <details class="dm-encrypt-info">
        <summary>What does this mean?</summary>
        <p>End-to-end encrypted means only you and the recipient can read your/their messages, not even us. If their security key changes, we'll warn you.</p>
      </details>
      {#if dmErr}
        <div class="empty-item err">{dmErr}</div>
      {/if}
    </div>
  </div>
{/if}