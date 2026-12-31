<script>
  import { goto } from '$app/navigation';
  import {
      acceptInvite,
      createChat,
      createSpace,
      deleteMessage,
      editDmMessage,
      editMessage,
      fetchChats,
      fetchMembers,
      fetchMessages,
      fetchSpaces,
      logout as logoutRequest,
      request,
      sendDmMessage,
      sendMessage,
      uploadAttachment,
      uploadDmAttachment
  } from '$lib/api.js';
  import {
      closeSocket,
      connectChatSocket,
      joinTextChatRooms,
      leaveTextChatRooms,
      socketSend
  } from '$lib/chatSocket.js';
  import AdminPanel from '$lib/components/AdminPanel.svelte';
  import Chatbar from '$lib/components/Chatbar.svelte';
  import ChatList from '$lib/components/ChatList.svelte';
  import DmSecurity from '$lib/components/DmSecurity.svelte';
  import DmList from '$lib/components/DmList.svelte';
  import HomePage from '$lib/components/HomePage.svelte';
  import InviteDialog from '$lib/components/InviteDialog.svelte';
  import MemberList from '$lib/components/MemberList.svelte';
  import DefaultServerBanner from '$lib/components/DefaultServerBanner.svelte';
  import PolicyBanner from '$lib/components/PolicyBanner.svelte';
  import ProfileDialog from '$lib/components/ProfileDialog.svelte';
  import SpaceSettingsModal from '$lib/components/SpaceSettingsModal.svelte';
  import ConfirmDialog from '$lib/components/ConfirmDialog.svelte';
  import ReportDialog from '$lib/components/ReportDialog.svelte';
  import SettingsModal from '$lib/components/SettingsModal.svelte';
  import SpaceList from '$lib/components/SpaceList.svelte';
  import VoiceBar from '$lib/components/VoiceBar.svelte';
  import { API_BASE } from '$lib/config.js';
  import { encryptFile } from '$lib/dmCrypto.js';
  import {
      clearDmKeys,
      decryptDmMessage,
      dmKeys,
      encryptForDm,
      initDmKeys,
      loadConversation,
      plainConversation,
      trustConversation,
      usesUnknownKey
  } from '$lib/dmKeys.svelte.js';
  import { fetchDms, openDm } from '$lib/dms.js';
  import { mapServerMessage } from '$lib/messageShape.js';
  import {
    applyPresenceSnapshot,
    applyPresenceUpdate,
    clearPresence,
    loadPresence,
    markSelfOffline
  } from '$lib/presence.js';
  import { fetchProfile } from '$lib/profile.js';
  import {
      columns,
      onPointerMove,
      onPointerUp,
      restoreColumnWidths,
      startResize
  } from '$lib/resize.svelte.js';
  import { auth, chats as chatsStore, messages as msgs, spaces as spacesStore } from '$lib/stores.js';
  import {
      loadAppearancePrefs,
      setTheme as storeTheme
  } from '$lib/theme.js';
  import AppWindow from '@lucide/svelte/icons/app-window';
  import ArrowLeft from '@lucide/svelte/icons/arrow-left';
  import SettingsIcon from '@lucide/svelte/icons/settings';
  import Shield from '@lucide/svelte/icons/shield';
  import UserPlus from '@lucide/svelte/icons/user-plus';
  import { onMount, tick } from 'svelte';

  let txt = $state('');
  let box = $state(null);
  // svelte-ignore non_reactive_update
  let voiceBar;
  let members = $state([]);
  let membersLoading = $state(false);
  let membersErr = $state('');
  let showMembers = $state(true);
  let selectedSpaceId = $state(null);
  let selectedChatId = $state(null);
  let selectedIsDm = $state(false);
  let hasOlder = $state(false);
  let loadingOlder = $state(false);
  let spaceSelectionRequest = 0;
  let chatSelectionRequest = 0;
  let reporting = $state(null);
  let removing = $state(null);
  let olderMessagesRequest = 0;
  let unreadCounts = $state({});
  let newSpaceName = $state('');
  let newSpaceVisibility = $state('private');
  let newChatName = $state('');
  let newChatType = $state('text');
  let createErr = $state('');
  let showSettings = $state(false);
  let theme = $state('light');
  let mobileView = $state('spaces');
  let restoreLastLocation = $state(true);
  let enterToSend = $state(true);

  let avatarVersion = $state(0);

  let showSpaceSettings = $state(false);
  let selectedSpace = $derived($spacesStore.find((s) => s.id === selectedSpaceId));
  const can = (permission) => selectedSpace?.permissions?.includes(permission) ?? false;
  let instanceAdmin = $derived($auth.user?.global_roles?.includes('admin') ?? false);

  let replyingTo = $state(null);

  let voiceChatId = $state(null);

  let showInvite = $state(false);
  let showProfile = $state(false);
  let showAdmin = $state(false);
  let profileUsername = $state('');

  let joinCode = $state('');
  let joinErr = $state('');
  let joinSuccess = $state('');
  let chatError = $state('');

  let dmMode = $state(false);
  let dms = $state([]);
  let dmErr = $state('');
  let conversation = $state.raw(null);
  let dmEvents = Promise.resolve();
  let activeDm = $derived(selectedIsDm ? dms.find((dm) => dm.id === selectedChatId) : null);
  let dmBlockedReason = $derived.by(() => {
    if (!selectedIsDm) return '';
    if (activeDm?.isActive === false) return 'This account no longer exists';
    if (activeDm?.encrypted === false) return conversation ? '' : 'Loading...';
    if (dmKeys.status === 'locked') return 'Unlock your DMs to send messages';
    if (dmKeys.status !== 'ready' || !conversation) return 'Setting up encryption...';
    if (conversation.keyChanged) return 'Check the security key change first';
    if (!conversation.activeKeyId) return 'You can\'t send messages to this user yet';
    return '';
  });
  let dmUnread = $derived(dms.reduce((total, dm) => total + (unreadCounts[dm.id] || 0), 0));

  function handleSpaceClick(spaceId) {
    selectSpace(spaceId);
    mobileView = 'chats';
  }

  function handleChatClick(chat) {
    if (chat.type === 'voice') {
      voiceBar?.join(chat);
      return;
    }
    selectChat(chat);
    mobileView = 'chat';
  }

  function backToSpaces() {
    mobileView = 'spaces';
  }

  function backToChats() {
    mobileView = 'chats';
  }

  async function removeMember({ member, ban, spaceId }) {
    membersErr = '';
    try {
      await request(`/members/${spaceId}/${ban ? 'bans/' : ''}${member.id}`, { method: ban ? 'PUT' : 'DELETE', token: $auth.token });
      if (spaceId === selectedSpaceId) members = members.filter((item) => item.id !== member.id);
    } catch (e) {
      membersErr = e.message;
    }
  }

  // someone kicked or banned us
  function handleSpaceRemoved(spaceId) {
    spacesStore.update((spaces) => spaces.filter((space) => space.id !== spaceId));
    if (selectedSpaceId !== spaceId) return;

    if ($chatsStore.some((chat) => chat.id === voiceChatId)) voiceBar?.leave();
    showInvite = false;
    showSpaceSettings = false;
    removing = null;
    mobileView = 'spaces';
    if ($spacesStore.length > 0) {
      selectSpace($spacesStore[0].id);
      return;
    }
    spaceSelectionRequest += 1;
    chatSelectionRequest += 1;
    selectedSpaceId = null;
    selectedChatId = null;
    chatsStore.set([]);
    msgs.set([]);
  }

  function openProfile(username) {
    if (!username) return;
    profileUsername = username;
    showProfile = true;
  }

  async function joinSpace(code) {
    const data = await acceptInvite($auth.token, code);
    await loadSpaces();
    if (data.spaceId) selectSpace(data.spaceId);
    return data;
  }

  async function joinViaCode() {
    joinErr = '';
    joinSuccess = '';
    const raw = joinCode.trim();
    if (!raw) return;
    if ($auth.user && $auth.user.email_verified === false) {
      joinErr = 'Please verify your email address to join a space';
      return;
    }
    // a full invite link works too
    const code = raw.includes('/invite/') ? raw.split('/invite/').pop().split(/[?#]/)[0] : raw;

    try {
      const data = await joinSpace(code);
      joinCode = '';
      // the server only returns the space id, so the name comes from the refreshed list
      const name = $spacesStore.find((space) => space.id === data.spaceId)?.name ?? 'the space';
      joinSuccess = data.alreadyMember ? `You're already in ${name}` : `Joined ${name}!`;
    } catch (e) {
      joinErr = e.message;
    }
  }

  function openSettings() {
    showSettings = true;
  }

  function editOwnProfile() {
    showProfile = false;
    openSettings();
  }

  function closeSettings() {
    showSettings = false;
  }

  function avatarSrc(username, bustCache = false) {
    if (!username) return '';
    const base = `${API_BASE}/avatar/${encodeURIComponent(username)}`;
    return bustCache ? `${base}?v=${avatarVersion}` : base;
  }

  function toggleTheme(newTheme) {
    theme = storeTheme(newTheme);
  }

  async function scroll() {
    await tick();
    if (box) {
      box.scrollTop = box.scrollHeight;
    }
  }

  async function loadSpaces() {
    if (!$auth.token) return;
    try {
      const data = await fetchSpaces($auth.token);
      spacesStore.set(data);
      if (data.length > 0 && !selectedSpaceId) {
        const savedSpaceId = restoreLastLocation && typeof localStorage !== 'undefined'
          ? localStorage.getItem('last-space-id')
          : null;
        const savedSpace = data.find((space) => String(space.id) === savedSpaceId) || data[0];
        const savedChatId = savedSpaceId && String(savedSpace.id) === savedSpaceId && typeof localStorage !== 'undefined'
          ? localStorage.getItem('last-chat-id')
          : null;
        selectSpace(savedSpace.id, savedChatId);
      }
    } catch (e) {
      console.error('failed to fetch spaces', e);
    }
  }

  async function selectSpace(spaceId, preferredChatId = null) {
    const requestId = ++spaceSelectionRequest;
    chatSelectionRequest += 1;
    olderMessagesRequest += 1;
    leaveTextChatRooms($chatsStore);
    dmMode = false;
    selectedSpaceId = spaceId;
    selectedChatId = null;
    selectedIsDm = false;
    hasOlder = false;
    loadingOlder = false;
    chatsStore.set([]);
    msgs.set([]);
    replyingTo = null;
    if (restoreLastLocation && typeof localStorage !== 'undefined') {
      localStorage.setItem('last-space-id', String(spaceId));
    }
    if (!$auth.token) return;
    try {
      const data = await fetchChats($auth.token, spaceId);
      if (requestId !== spaceSelectionRequest || String(selectedSpaceId) !== String(spaceId)) return;
      chatsStore.set(data);
      const preferredChat = preferredChatId
        ? data.find((chat) => String(chat.id) === String(preferredChatId) && chat.type === 'text')
        : null;
      const firstText = preferredChat || data.find((chat) => chat.type === 'text');
      if (firstText) {
        selectChat(firstText);
      }
      joinTextChatRooms(data, selectedChatId);
    } catch (e) {
      if (requestId === spaceSelectionRequest) {
        console.error('failed to fetch chats for space', e);
      }
    }
  }

  function clearUnread(chatId) {
    if (!unreadCounts[chatId]) return;
    const next = { ...unreadCounts };
    delete next[chatId];
    unreadCounts = next;
  }

  function incrementUnread(chatId) {
    unreadCounts = {
      ...unreadCounts,
      [chatId]: (unreadCounts[chatId] || 0) + 1
    };
  }

  async function selectChat(chat) {
    if (chat.type !== 'text' && chat.type !== 'dm') return;

    const requestId = ++chatSelectionRequest;
    olderMessagesRequest += 1;
    loadingOlder = false;
    hasOlder = false;
    selectedChatId = chat.id;
    selectedIsDm = chat.type === 'dm';
    clearUnread(chat.id);
    if (!selectedIsDm && restoreLastLocation && typeof localStorage !== 'undefined') {
      localStorage.setItem('last-chat-id', String(chat.id));
    }
    replyingTo = null;
    conversation = null;
    chatError = '';

    msgs.set([]);
    try {
      if (chat.type === 'dm') {
        const loaded = await loadDmConversation(chat.id);
        if (requestId !== chatSelectionRequest) return;
        conversation = loaded;
      }
      // flip it so newest is at the bottom of the page
      const data = await fetchMessages($auth.token, chat.id, undefined, chat.type === 'dm');
      if (requestId !== chatSelectionRequest || String(selectedChatId) !== String(chat.id)) return;
      const page = chat.type === 'dm' ? await decryptPage(data.messages) : data.messages;
      if (requestId !== chatSelectionRequest) return;
      hasOlder = data.hasMore;
      const loadedIds = new Set(page.map((message) => message.id));
      msgs.update((live) => [
        ...page.slice().reverse(),
        ...live.filter((message) => !loadedIds.has(message.id))
      ]);
      scroll();
    } catch (e) {
      if (requestId === chatSelectionRequest) {
        console.error('failed to load message history', e);
        chatError = e.message;
      }
    }

    if (requestId === chatSelectionRequest && String(selectedChatId) === String(chat.id)) {
      socketSend({ action: 'join_room', chat_id: chat.id });
    }
  }

  function nearBottom() {
    if (!box) return true;
    return box.scrollHeight - box.scrollTop - box.clientHeight < 80;
  }

  async function loadOlder() {
    if (loadingOlder || !hasOlder || !selectedChatId) return;
    const oldest = $msgs[0];
    if (!oldest?.createdAt || !oldest?.id) return;
    const requestId = ++olderMessagesRequest;
    const chatId = selectedChatId;
    loadingOlder = true;
    try {
      const data = await fetchMessages($auth.token, chatId, {
        createdAt: oldest.createdAt,
        id: oldest.id
      }, selectedIsDm);
      const page = selectedIsDm ? await decryptPage(data.messages) : data.messages;
      if (
        requestId !== olderMessagesRequest ||
        String(selectedChatId) !== String(chatId) ||
        String($msgs[0]?.id) !== String(oldest.id)
      ) return;
      hasOlder = data.hasMore;
      const older = page.slice().reverse();
      if (older.length > 0) {
        const prevHeight = box?.scrollHeight || 0;
        const prevTop = box?.scrollTop || 0;
        msgs.update((m) => [...older, ...m]);
        await tick();
        if (requestId === olderMessagesRequest && String(selectedChatId) === String(chatId) && box) {
          box.scrollTop = prevTop + (box.scrollHeight - prevHeight);
        }
      }
    } catch (e) {
      if (requestId === olderMessagesRequest) {
        console.error('failed to load older messages', e);
      }
    } finally {
      if (requestId === olderMessagesRequest) loadingOlder = false;
    }
  }

  async function handleCreateSpace() {
    const name = newSpaceName.trim();
    if (!name) return;
    createErr = '';
    if ($auth.user && $auth.user.email_verified === false) {
      createErr = 'Please verify your email address to create a space';
      return;
    }

    try {
      const data = await createSpace($auth.token, name, newSpaceVisibility);
      newSpaceName = '';
      await loadSpaces();
      selectSpace(data.id);
    } catch (e) {
      createErr = e.message;
    }
  }

  async function handleCreateChat() {
    const name = newChatName.trim();
    if (!name || !selectedSpaceId) return;
    createErr = '';

    try {
      const data = await createChat($auth.token, selectedSpaceId, name, newChatType);
      newChatName = '';
      await selectSpace(selectedSpaceId);
      if (data.type === 'text') {
        selectChat(data);
      }
    } catch (e) {
      createErr = e.message;
    }
  }

  // dm functions

  async function loadDms() {
    if (!$auth.token) return;
    try {
      dms = await fetchDms($auth.token);
    } catch (e) {
      dmErr = e.message;
    }
  }

  // the peer comes from the dm list, which a push from a new contact may have outdated
  async function loadDmConversation(dmId) {
    if (!dms.some((dm) => dm.id === dmId)) await loadDms();
    const dm = dms.find((item) => item.id === dmId);
    if (!dm) throw new Error('Direct message not found');
    return dm.encrypted ? loadConversation($auth.token, dmId, dm.actorId) : plainConversation(dmId);
  }

  const decryptPage = (page) => Promise.all(page.map((message) => decryptDmMessage(conversation, message)));

  function reloadDm() {
    if (selectedIsDm && selectedChatId) selectChat({ id: selectedChatId, type: 'dm' });
  }

  function acceptNewKey() {
    conversation = trustConversation(conversation);
    reloadDm();
  }

  function queueDm(action) {
    dmEvents = dmEvents.then(action).catch((e) => console.error('failed to handle dm event', e));
  }

  async function handleDmEvent(data) {
    const isOpen = () => String(data.chatId) === String(selectedChatId);
    if (!isOpen() || !conversation) return;
    let message = mapServerMessage(data);
    if (usesUnknownKey(conversation, message)) {
      const refreshed = await loadDmConversation(data.chatId);
      if (!isOpen()) return;
      conversation = refreshed;
    }
    message = await decryptDmMessage(conversation, message);
    if (!isOpen()) return;
    if (data.event === 'message.updated') {
      msgs.update((items) => items.map((item) => (item.id === message.id ? message : item)));
    } else {
      appendMessage(message);
    }
  }

  function appendMessage(message) {
    const stick = nearBottom();
    msgs.update((items) => (items.some((item) => item.id === message.id) ? items : [...items, message]));
    if (stick) scroll();
  }

  async function sendToDm(target, id, payload, send) {
    if (target?.plain) return send({ content: payload.text });
    const encrypted = await encryptForDm(target, id, payload);
    try {
      return await send({ id, encrypted });
    } catch (error) {
      if (error.code === 'KEY_CHANGED') {
        await initDmKeys($auth.token);
        reloadDm();
      }
      throw error;
    }
  }

  function openDmMode() {
    if (!dmMode) {
      // close the open chat, and drop any load still in flight for it,
      // otherwise the composer would keep posting to the old channel
      spaceSelectionRequest += 1;
      chatSelectionRequest += 1;
      olderMessagesRequest += 1;
      leaveTextChatRooms($chatsStore);
      selectedChatId = null;
      hasOlder = false;
      loadingOlder = false;
      replyingTo = null;
      msgs.set([]);
    }
    dmMode = true;
    dmErr = '';
    selectedSpaceId = null;
    mobileView = 'chats';
    loadDms();
  }

  async function startDm(username, encrypted) {
    dmErr = '';
    try {
      const data = await openDm($auth.token, username, encrypted);
      await loadDms();
      selectDm({ id: data.id, type: 'dm' });
    } catch (e) {
      dmErr = e.message;
    }
  }

  function selectDm(dm) {
    selectedSpaceId = null;
    mobileView = 'chat';
    selectChat({ id: dm.id, type: 'dm' });
  }

  async function handleAttach(file) {
    if (!selectedChatId || !file) return;
    if ($auth.user && $auth.user.email_verified === false) {
      throw new Error('Please verify your email address to send attachments');
    }
    const target = conversation;
    if (!selectedIsDm || target?.plain) {
      await uploadAttachment($auth.token, selectedChatId, file, selectedIsDm);
      return;
    }
    const id = crypto.randomUUID();
    const { data, key, iv } = await encryptFile(await file.arrayBuffer());
    const sealedFile = { name: file.name.slice(0, 255), type: file.type || 'application/octet-stream', key, iv };
    await sendToDm(target, id, { text: '', file: sealedFile }, ({ encrypted }) =>
      uploadDmAttachment($auth.token, target.dmId, id, encrypted, data)
    );
  }

  onMount(async () => {
    if (!$auth.token) {
      return;
    }
    const prefs = loadAppearancePrefs();
    restoreLastLocation = prefs.restoreLastLocation;
    enterToSend = prefs.enterToSend;
    restoreColumnWidths(prefs);
    if (prefs.theme) {
      theme = storeTheme(prefs.theme);
    }

    loadPresence($auth.token).catch((error) => console.error('failed to load presence', error));
    const profile = await fetchProfile($auth.token);
    if (profile) {
      auth.update((current) => ({ ...current, user: { ...current.user, ...profile } }));
    }
    loadSpaces();
    initDmKeys($auth.token).then(reloadDm);
    loadDms();
  });

  $effect(() => {
    return connectChatSocket($auth.token, {
      onOpen: () => joinTextChatRooms($chatsStore, selectedChatId),
      onPresenceSnapshot: applyPresenceSnapshot,
      onPresenceUpdate: applyPresenceUpdate,
      onSpaceRemoved: handleSpaceRemoved,
      onDisconnect: markSelfOffline,
      onError: (err) => {
        chatError = err;
      },
      onMessage: (data) => {
        const chatId = data.chatId ?? data.chat_id;
        if (data.event === 'message.deleted' || data.event === 'message_deleted') {
          queueDm(() => {
            if (String(chatId) === String(selectedChatId)) markMessageDeleted(data.id);
          });
          return;
        }
        if (data.isDm && data.event === 'message.updated') {
          queueDm(() => handleDmEvent(data));
          return;
        }
        if (data.event === 'message.updated' || data.event === 'message_edited') {
          if (String(chatId) === String(selectedChatId)) {
            applyMessageEdit(data.id, data.content, data.editedAt ?? data.edited_at);
          }
          return;
        }
        if (data.event === 'reaction_update') {
          if (String(data.chat_id) === String(selectedChatId)) {
            applyReactionUpdate(data.message_id, data.emoji, data.user_id, data.added, data.reactions);
          }
          return;
        }
        // refresh the list so new conversations appear and active ones move up
        if (data.isDm) loadDms();
        if (chatId && String(chatId) !== String(selectedChatId)) {
          incrementUnread(chatId);
          return;
        }
        if (data.isDm) {
          queueDm(() => handleDmEvent(data));
          return;
        }
        appendMessage(mapServerMessage(data));
      }
    });
  });

  $effect(() => {
    selectedChatId;
    chatError = '';
  });

  function markMessageDeleted(messageId) {
    const id = String(messageId);
    msgs.update((items) =>
      items
        .filter((message) => String(message.id) !== id)
        .map((message) =>
          message.replyTo && String(message.replyTo.id) === id
            ? {
                ...message,
                replyTo: { ...message.replyTo, content: '', deletedAt: new Date().toISOString() }
              }
            : message
        )
    );
    if (replyingTo && String(replyingTo.id) === id) replyingTo = null;
  }

  async function deleteChatMessage(message) {
    await deleteMessage($auth.token, message.id, selectedIsDm);
    markMessageDeleted(message.id);
  }

  function applyMessageEdit(messageId, content, editedAt) {
    const id = String(messageId);
    msgs.update((items) =>
      items.map((m) => {
        let next = m;
        if (String(m.id) === id) {
          next = { ...next, content, editedAt };
        }
        if (m.replyTo && String(m.replyTo.id) === id) {
          next = { ...next, replyTo: { ...m.replyTo, content, editedAt } };
        }
        return next;
      })
    );
  }

  async function editChatMessage(message, content) {
    if (selectedIsDm) {
      const { message: saved } = await sendToDm(conversation, message.id, { text: content, file: message.file }, (body) =>
        editDmMessage($auth.token, message.id, body)
      );
      applyMessageEdit(message.id, content, saved.editedAt);
      return;
    }
    const data = await editMessage($auth.token, message.id, content);
    applyMessageEdit(message.id, data.message?.content, data.message?.editedAt);
  }

  function applyReactionUpdate(messageId, emoji, actorId, added, reactions) {
    const myId = String($auth.user?.id);
    msgs.update((items) =>
      items.map((m) => {
        if (String(m.id) !== String(messageId)) return m;
        const previousMine = new Map((m.reactions ?? []).map((r) => [r.emoji, r.me]));
        return {
          ...m,
          reactions: (reactions ?? []).map((r) => ({
            emoji: r.emoji,
            count: r.count,
            me: r.emoji === emoji && String(actorId) === myId
              ? !!added
              : (previousMine.get(r.emoji) ?? false)
          }))
        };
      })
    );
  }

  async function toggleReaction(message, emoji) {
    const current = $msgs.find((m) => String(m.id) === String(message.id)) ?? message;
    const mine = (current.reactions ?? []).some((r) => r.emoji === emoji && r.me);
    try {
      const res = await fetch(
        `${API_BASE}/messages/${message.id}/reactions/${encodeURIComponent(emoji)}`,
        {
          method: mine ? 'DELETE' : 'PUT',
          headers: { Authorization: `Bearer ${$auth.token}` }
        }
      );
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        chatError = data.error || 'Could not update reaction';
        return;
      }
      applyReactionUpdate(message.id, emoji, $auth.user?.id, data.added, data.reactions);
    } catch (e) {
      chatError = 'Could not reach server';
    }
  }

  function reportChatMessage(message) {
    reporting = { type: 'message', id: message.id, label: message.content };
  }

  async function send() {
    if (!txt || !selectedChatId) return;
    if ($auth.user && $auth.user.email_verified === false) {
      chatError = 'Please verify your email address to send messages';
      return;
    }
    chatError = '';
    const payload = { content: txt };
    if (replyingTo) {
      payload.reply_to_id = replyingTo.id;
    }
    try {
      if (selectedIsDm) {
        const text = txt.trim();
        // checked here because the server cannot see how long the text is
        if (text.length > 4000) throw new Error('Messages are limited to 4000 characters');
        const target = conversation;
        await sendToDm(target, crypto.randomUUID(), { text }, (body) => sendDmMessage($auth.token, target.dmId, body));
      } else {
        await sendMessage($auth.token, selectedChatId, payload.content, payload.reply_to_id);
      }
      txt = '';
      replyingTo = null;
    } catch (e) {
      chatError = e.message;
    }
  }

  async function logout() {
    try {
      await logoutRequest($auth.token);
    } catch (e) {
      console.error('failed to invalidate server session during logout', e);
    }
    clearPresence();
    clearDmKeys();
    conversation = null;
    spaceSelectionRequest += 1;
    chatSelectionRequest += 1;
    olderMessagesRequest += 1;
    voiceBar?.leave();
    closeSocket();
    auth.set({ user: null, token: null });
    spacesStore.set([]);
    chatsStore.set([]);
    msgs.set([]);
    selectedSpaceId = null;
    selectedChatId = null;
    selectedIsDm = false;
    dmMode = false;
    dms = [];
    goto('/login');
  }

  // load the member list whenever the selected space changes
  $effect(() => {
    const id = selectedSpaceId;
    members = [];
    membersErr = '';
    if (!id || !$auth.token) return;

    let stale = false;
    membersLoading = true;
    fetchMembers($auth.token, id)
      .then((list) => {
        if (!stale) members = list;
      })
      .catch((e) => {
        if (!stale) membersErr = e.message;
      })
      .finally(() => {
        if (!stale) membersLoading = false;
      });
    return () => (stale = true);
  });
</script>

<svelte:window onpointermove={onPointerMove} onpointerup={onPointerUp} />

{#if $auth.token}
  <PolicyBanner onOpenSettings={openSettings} />
  <DefaultServerBanner onJoin={joinSpace} />
  <div class="app-layout" class:resizing={columns.resizing} data-mobile-view={mobileView}>
    <SpaceList
      width={columns.spacesWidth}
      {selectedSpaceId}
      {createErr}
      {joinErr}
      {joinSuccess}
      onSpaceClick={handleSpaceClick}
      onDmClick={openDmMode}
      onCreateSpace={handleCreateSpace}
      onJoin={joinViaCode}
      onSpaceJoined={async (space) => {
        await loadSpaces();
        handleSpaceClick(space.id);
      }}
      dmActive={dmMode}
      {dmUnread}
      bind:newSpaceName
      bind:newSpaceVisibility
      bind:joinCode
      emailVerified={$auth.user?.email_verified ?? true}
    />

    <div class="col-divider" role="separator" onpointerdown={startResize('spaces')}></div>

    {#if dmMode}
      <DmList
        width={columns.chatsWidth}
        {dms}
        activeId={selectedChatId}
        {dmErr}
        {unreadCounts}
        onOpen={selectDm}
        onStart={startDm}
        onBack={backToSpaces}
      />
    {:else}
      <ChatList
        width={columns.chatsWidth}
        {selectedChatId}
        {voiceChatId}
        {unreadCounts}
        canCreateChats={can('channels.create')}
        spaceSelected={!!selectedSpaceId}
        {createErr}
        onChatClick={handleChatClick}
        onCreateChat={handleCreateChat}
        onBack={backToSpaces}
        bind:newChatName
        bind:newChatType
      />
    {/if}

    <div class="col-divider" role="separator" onpointerdown={startResize('chats')}></div>

    <main class="col-chat">
      <div class="bar">
        <button type="button" class="mobile-back-btn" onclick={backToChats}>
          <ArrowLeft size={18} />
        </button>
        <div class="bar-user">
          {#if $auth.user?.email_verified === false}
            <span class="inline-notice">
              Your email isn't verified
              <button type="button" class="inline-notice-link" onclick={openSettings}>Re-send email</button>
            </span>
          {/if}
        </div>
        <div class="bar-actions">
          {#if can('invites.create')}
            <button type="button" class="theme-btn" onclick={() => showInvite = true}><UserPlus size={16} /> Invite</button>
          {/if}
          {#if can('roles.manage') || can('members.manage_roles') || can('members.ban')}
            <button type="button" class="theme-btn" onclick={() => showSpaceSettings = true}><Shield size={16} /> Manage</button>
          {/if}
          {#if instanceAdmin}
            <button type="button" class="theme-btn" onclick={() => showAdmin = true}><AppWindow size={16} /> Admin</button>
          {/if}
          <button type="button" class="theme-btn" onclick={openSettings}><SettingsIcon size={16} /> Settings</button>
        </div>
      </div>

      <VoiceBar bind:this={voiceBar} bind:voiceChatId />

      {#if dmMode}
        <DmSecurity
          {conversation}
          peerName={activeDm?.displayName || activeDm?.username}
          onUnlocked={reloadDm}
          onTrust={acceptNewKey}
        />
      {/if}

      <Chatbar
        msgs={$msgs}
        bind:txt
        bind:replyingTo
        bind:box
        chatId={selectedChatId}
        {hasOlder}
        {loadingOlder}
        {avatarVersion}
        {enterToSend}
        onSend={send}
        onAttach={handleAttach}
        onLoadOlder={loadOlder}
        onProfileClick={openProfile}
        currentUsername={$auth.user?.username}
        canDeleteAny={can('messages.delete')}
        onDelete={deleteChatMessage}
        onEdit={editChatMessage}
        canReply={!selectedIsDm}
        disabledReason={dmBlockedReason}
        onReport={selectedIsDm ? undefined : reportChatMessage}
        onReact={selectedIsDm ? undefined : toggleReaction}
        emailVerified={$auth.user?.email_verified ?? true}
        {chatError}
      />
    </main>

    {#if selectedSpaceId && !dmMode && showMembers}
      <MemberList
        width={190}
        {members}
        loading={membersLoading}
        error={membersErr}
        onOpenProfile={(member) => openProfile(member.username)}
        currentUsername={$auth.user?.username}
        onKick={can('members.kick') ? (member) => (removing = { member, ban: false, spaceId: selectedSpaceId }) : null}
        onBan={can('members.ban') ? (member) => (removing = { member, ban: true, spaceId: selectedSpaceId }) : null}
        onBack={() => (showMembers = false)}
      />
    {/if}
  </div>

  <InviteDialog bind:show={showInvite} spaceId={selectedSpaceId} />
  {#if showSpaceSettings && selectedSpace}
    <SpaceSettingsModal space={selectedSpace} {members} onClose={() => (showSpaceSettings = false)} />
  {/if}
  <AdminPanel bind:show={showAdmin} />
  <ProfileDialog bind:show={showProfile} username={profileUsername} {avatarVersion} onEditProfile={editOwnProfile} />

  {#if removing}
    {@const target = removing}
    <ConfirmDialog
      title={`${target.ban ? 'Ban' : 'Kick'} ${target.member.username}?`}
      text={target.ban ? "They can't come back until someone unbans them." : 'They can come back with an invite.'}
      button={target.ban ? 'Ban' : 'Kick'}
      onConfirm={() => removeMember(target)}
      onClose={() => (removing = null)}
    />
  {/if}
  {#if reporting}
    <ReportDialog
      targetType={reporting.type}
      targetId={reporting.id}
      label={reporting.label}
      onClose={() => (reporting = null)}
    />
  {/if}

  <SettingsModal
    bind:show={showSettings}
    onClose={closeSettings}
    onLogout={logout}
    {theme}
    onToggleTheme={toggleTheme}
    onAvatarChanged={() => (avatarVersion += 1)}
    {avatarVersion}
    bind:restoreLastLocation
    bind:enterToSend
  />
{:else}
  <HomePage />
{/if}