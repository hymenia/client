<script>
  import { copyText } from '$lib/contextMenu.svelte.js';
  import { confirmRecoveryCodeSaved, dmKeys, initDmKeys, resetDmKeys, restoreDmKeys } from '$lib/dmKeys.svelte.js';
  import { auth } from '$lib/stores.js';
  import Lock from '@lucide/svelte/icons/lock';
  import LockOpen from '@lucide/svelte/icons/lock-open';
  import TriangleAlert from '@lucide/svelte/icons/triangle-alert';
  import Copy from '@lucide/svelte/icons/copy'

  let { conversation = null, peerName = 'This person', onUnlocked, onTrust } = $props();

  let code = $state('');
  let password = $state('');
  let resetting = $state(false);
  let showNumber = $state(false);
  let busy = $state(false);
  let error = $state('');

  async function run(action) {
    if (busy) return;
    busy = true;
    error = '';
    try {
      await action();
    } catch (e) {
      error = e.message || 'Something went wrong';
    } finally {
      busy = false;
    }
  }

  const restore = () =>
    run(async () => {
      await restoreDmKeys(code);
      code = '';
      onUnlocked?.();
    });

  const reset = () =>
    run(async () => {
      await resetDmKeys($auth.token, password);
      password = '';
      resetting = false;
      onUnlocked?.();
    });

  const retry = () =>
    run(async () => {
      await initDmKeys($auth.token);
      if (dmKeys.status === 'ready') onUnlocked?.();
    });
</script>

{#if conversation?.plain}
  <div class="dm-security dm-security-plain">
    <p><LockOpen size={12} /> Not end-to-end encrypted. The server can read these messages.</p>
  </div>
{:else if dmKeys.status === 'error'}
  <div class="dm-security dm-security-warn">
    <p>{dmKeys.error}</p>
    <button type="button" class="theme-btn" disabled={busy} onclick={retry}>Try again</button>
  </div>
{:else if dmKeys.status === 'locked'}
  <div class="dm-security">
    {#if resetting}
      <p><strong>Start over with a new key?</strong> You will not be able to read your old DMs again.</p>
      <form onsubmit={(event) => { event.preventDefault(); reset(); }}>
        <input type="password" bind:value={password} placeholder="Your password" autocomplete="current-password" />
        <button type="submit" class="theme-btn" disabled={busy || !password}>Reset</button>
        <button type="button" class="theme-btn" onclick={() => (resetting = false)}>Cancel</button>
      </form>
    {:else}
      <p><Lock size={14} /> <strong>Your DMs are locked on this device.</strong> Enter your recovery code to read them.</p>
      <form onsubmit={(event) => { event.preventDefault(); restore(); }}>
        <input bind:value={code} placeholder="Recovery code" autocomplete="off" spellcheck="false" />
        <button type="submit" class="theme-btn" disabled={busy || !code.trim()}>Unlock</button>
        <button type="button" class="theme-btn" onclick={() => (resetting = true)}>I lost my code</button>
      </form>
    {/if}
  </div>
{:else if dmKeys.status === 'ready'}
  {#if dmKeys.recoveryCode}
    <div class="dm-security">
      <p><strong>Save your recovery code.</strong> It is the only way to read your DMs on another device, or if this browser is cleared.</p>
      <code class="dm-recovery-code">{dmKeys.recoveryCode}</code>
      <div class="dm-security-actions">
        <button type="button" class="theme-btn" onclick={() => copyText(dmKeys.recoveryCode)}><Copy size={12} />Copy</button>
        <button type="button" class="theme-btn" disabled={busy} onclick={() => run(confirmRecoveryCodeSaved)}>I saved it</button>
      </div>
    </div>
  {/if}
  {#if conversation?.keyChanged}
    <div class="dm-security dm-security-warn">
      <p>
        <TriangleAlert size={14} /> <strong>{peerName}'s security key changed.</strong>
        They may have reset it, or someone could be intercepting this chat. Check with them somewhere else first.
      </p>
      {#if conversation.safetyNumber}<code>{conversation.safetyNumber}</code>{/if}
      <button type="button" class="theme-btn" onclick={() => onTrust?.()}>Accept new key</button>
    </div>
  {:else if conversation && !conversation.activeKeyId}
    <div class="dm-security">
      <p>{peerName} can't receive encrypted messages yet. They need to open Hymenia once first.</p>
    </div>
  {:else if conversation}
    <div class="dm-security dm-security-ok">
      <button type="button" class="inline-notice-link" onclick={() => (showNumber = !showNumber)}>
        <Lock size={12} /> End-to-end encrypted
      </button>
      {#if showNumber}
        <p>
          Your security number is <code>{conversation.safetyNumber}</code>. You can verify it with {peerName} to make sure your messages are encrypted.
        </p>
      {/if}
    </div>
  {/if}
{/if}
{#if error}<p class="dm-security-error" role="alert">{error}</p>{/if}
