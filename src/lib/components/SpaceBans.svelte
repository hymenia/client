<script>
  import { request } from '$lib/api.js';
  import { auth } from '$lib/stores.js';

  let { space } = $props();

  let bans = $state([]);
  let loading = $state(true);
  let busy = $state(false);
  let err = $state('');

  async function load() {
    try {
      bans = (await request(`/members/${space.id}/bans`, { token: $auth.token, fallback: 'Could not load bans' })).bans;
    } catch (e) {
      err = e.message;
    } finally {
      loading = false;
    }
  }

  async function unban(person) {
    busy = true;
    err = '';
    try {
      await request(`/members/${space.id}/bans/${person.id}`, { method: 'DELETE', token: $auth.token });
      bans = bans.filter((item) => item.id !== person.id);
    } catch (e) {
      err = e.message;
    } finally {
      busy = false;
    }
  }

  load();
</script>

<div class="settings-inner-body space-bans">
  <h3>Banned from {space.name}</h3>
  {#if err}<p class="err">{err}</p>{/if}

  {#each bans as person (person.id)}
    <div class="role-member">
      <span class="member-name">{person.display_name || person.username}</span>
      <button type="button" class="theme-btn" disabled={busy} onclick={() => unban(person)}>Unban</button>
    </div>
  {:else}
    <p class="empty-item">{loading ? 'Loading bans...' : 'Nobody is banned'}</p>
  {/each}
</div>
