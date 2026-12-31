<script>
  import { fetchChats, fetchSpaces, request } from '$lib/api.js';
  import { auth } from '$lib/stores.js';
  import Copy from '@lucide/svelte/icons/copy';
  import Plus from '@lucide/svelte/icons/plus';
  import Trash2 from '@lucide/svelte/icons/trash-2';
  import ConfirmDialog from './ConfirmDialog.svelte';

  let spaces = $state([]);
  let chatId = $state('');
  let webhooks = $state(null);
  let name = $state('');
  let created = $state(null);
  let copied = $state(false);
  let busy = $state(false);
  let err = $state('');
  let deleting = $state(null);

  const token = $auth.token;

  async function loadSpaces() {
    try {
      const list = await fetchSpaces(token);
      spaces = await Promise.all(list.map(async (space) => ({
        ...space,
        chats: (await fetchChats(token, space.id)).filter((chat) => chat.type === 'text')
      })));
    } catch (e) {
      err = e.message;
    }
  }

  async function loadWebhooks() {
    const id = chatId;
    webhooks = null;
    created = null;
    err = '';
    if (!id) return;
    try {
      const data = await request(`/webhooks?chatId=${encodeURIComponent(id)}`, { token });
      // another chat may have been picked while this loaded
      if (id === chatId) webhooks = data.webhooks;
    } catch (e) {
      if (id === chatId) err = e.message;
    }
  }

  async function create() {
    err = '';
    busy = true;
    try {
      const data = await request('/webhooks', { method: 'POST', token, body: { chatId, name: name.trim() } });
      webhooks = [...webhooks, data.webhook];
      created = { id: data.webhook.id, name: data.webhook.name, url: data.url };
      name = '';
    } catch (e) {
      err = e.message;
    } finally {
      busy = false;
    }
  }

  async function remove(webhook) {
    err = '';
    try {
      await request(`/webhooks/${webhook.id}`, { method: 'DELETE', token });
      webhooks = webhooks.filter((item) => item.id !== webhook.id);
      if (created?.id === webhook.id) created = null;
    } catch (e) {
      err = e.message;
    }
  }

  async function copyUrl() {
    try {
      await navigator.clipboard.writeText(created.url);
      copied = true;
      setTimeout(() => { copied = false; }, 1500);
    } catch {
      err = 'Could not copy webhook URL';
    }
  }

  loadSpaces();
</script>

<div class="developer-panel webhook-settings">
  <h3>Webhooks</h3>
  <p>A webhook lets another service post messages in a chat. Anyone with its URL can use it, so keep it secret like you would with an app token.</p>

  <form class="webhook-create-form" onsubmit={(e) => { e.preventDefault(); create(); }}>
    <select bind:value={chatId} onchange={loadWebhooks} disabled={busy} aria-label="Chat">
      <option value="">Choose a chat</option>
      {#each spaces as space (space.id)}
        <optgroup label={space.name}>
          {#each space.chats as chat (chat.id)}
            <option value={chat.id}>#{chat.name}</option>
          {/each}
        </optgroup>
      {/each}
    </select>
    {#if webhooks}
      <input bind:value={name} maxlength="80" placeholder="Webhook name" />
      <button type="submit" class="theme-btn" disabled={busy || !name.trim()}><Plus size={14} /> Create webhook</button>
    {/if}
  </form>

  {#if err}
    <p class="err">{err}</p>
  {/if}

  {#if created}
    <div class="app-token-box">
      <p><strong>{created.name}</strong> | Copy this URL now, it won't be shown again:</p>
      <div class="app-token-row">
        <code class="app-token-value">{created.url}</code>
        <button type="button" class="theme-btn" onclick={copyUrl}>
          <Copy size={14} /> {copied ? 'Copied!' : 'Copy URL'}
        </button>
      </div>
    </div>
  {/if}

  {#if webhooks}
    <div class="app-list">
      {#each webhooks as webhook (webhook.id)}
        <div class="app-row">
          <span class="app-name">{webhook.name}</span>
          <button type="button" class="theme-btn delete-btn icon-btn" aria-label={`Delete ${webhook.name}`} onclick={() => (deleting = webhook)}>
            <Trash2 size={14} />
          </button>
        </div>
      {:else}
        <p class="empty-item">No webhooks in this chat yet</p>
      {/each}
    </div>
  {/if}
</div>

{#if deleting}
  {@const webhook = deleting}
  <ConfirmDialog
    title={`Delete ${webhook.name}?`}
    text="Its URL will stop working. This can't be undone."
    button="Delete"
    onConfirm={() => remove(webhook)}
    onClose={() => (deleting = null)}
  />
{/if}
