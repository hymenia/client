import { API_BASE } from './config.js';
import { mapServerMessage } from './messageShape.js';

export async function request(path, { method = 'GET', token, body, fallback = 'Request failed' } = {}) {
  let res;
  try {
    res = await fetch(`${API_BASE}${path}`, {
      method,
      headers: {
        ...(body !== undefined ? { 'content-type': 'application/json' } : {}),
        ...(token ? { Authorization: `Bearer ${token}` } : {})
      },
      body: body !== undefined ? JSON.stringify(body) : undefined
    });
  } catch {
    // only when theres NOTHING
    throw new Error('Could not reach server');
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw Object.assign(new Error(data.error || fallback), { code: data.code });
  return data;
}

export const fetchSpaces = async (token) => {
  const data = await request('/spaces', { token, fallback: 'Could not load spaces' });
  return data.spaces || [];
};

export const fetchMembers = async (token, spaceId) =>
  (await request(`/spaces/${encodeURIComponent(spaceId)}/members`, { token, fallback: 'Could not load members' })).members;

export const fetchChats = async (token, spaceId) => {
  const data = await request(`/chats/spaces/${encodeURIComponent(spaceId)}/chats`, { token, fallback: 'Could not load chats' });
  return (data.chats || []).map((chat) => ({ ...chat, type: chat.type || 'text' }));
};

// dms and space chats have separate endpoints but share the same message format
const messagesPath = (chatId, isDm) =>
  isDm ? `/dms/${encodeURIComponent(chatId)}/messages` : `/messages/chats/${encodeURIComponent(chatId)}`;

const messagePath = (messageId, isDm) =>
  `${isDm ? '/dms/messages' : '/messages'}/${encodeURIComponent(messageId)}`;

export async function fetchMessages(token, chatId, before, isDm = false) {
  const params = new URLSearchParams();
  if (before) {
    params.set('before', before.createdAt);
    params.set('beforeId', before.id);
  }
  const query = params.size > 0 ? `?${params}` : '';
  const data = await request(`${messagesPath(chatId, isDm)}${query}`, {
    token,
    fallback: 'Could not load messages'
  });
  return {
    messages: (data.messages || []).map(mapServerMessage),
    hasMore: !!data.hasMore
  };
}

export const createSpace = async (token, name, visibility) => {
  const data = await request('/spaces', {
    method: 'POST',
    token,
    body: { name, visibility },
    fallback: 'Could not create space'
  });
  return data.space;
};

export const createChat = async (token, spaceId, name, type) => {
  const data = await request(`/chats/spaces/${encodeURIComponent(spaceId)}/chats`, {
    method: 'POST',
    token,
    body: { name, type },
    fallback: 'Could not create chat'
  });
  return { ...data.chat, type: data.chat?.type || 'text' };
};

export const acceptInvite = (token, code) =>
  request(`/invites/${encodeURIComponent(code)}/accept`, { method: 'POST', token, fallback: 'Could not join with that invite' });

export const logout = (token) =>
  request('/auth/logout', { method: 'POST', token, fallback: 'Could not log out' });

export const editMessage = (token, messageId, content) =>
  request(messagePath(messageId, false), {
    method: 'PATCH',
    token,
    body: { content },
    fallback: 'Could not edit message'
  });

export const deleteMessage = (token, messageId, isDm = false) =>
  request(messagePath(messageId, isDm), { method: 'DELETE', token, fallback: 'Could not delete message' });

export const sendDmMessage = (token, dmId, body) =>
  request(messagesPath(dmId, true), {
    method: 'POST',
    token,
    body,
    fallback: 'Could not send message'
  });

export const editDmMessage = (token, messageId, body) =>
  request(messagePath(messageId, true), {
    method: 'PATCH',
    token,
    body,
    fallback: 'Could not edit message'
  });

export const sendMessage = (token, chatId, content, replyToId) =>
  request(messagesPath(chatId, false), {
    method: 'POST',
    token,
    body: { content, ...(replyToId ? { replyToId } : {}) },
    fallback: 'Could not send message'
  });

export async function uploadDmAttachment(token, dmId, id, encrypted, data) {
  const res = await fetch(`${API_BASE}/dms/${encodeURIComponent(dmId)}/attachments`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/octet-stream',
      'X-Message-Id': id,
      'X-Encrypted-Payload': JSON.stringify(encrypted)
    },
    body: data
  });
  const result = await res.json().catch(() => ({}));
  if (!res.ok) throw Object.assign(new Error(result.error || 'Could not upload attachment'), { code: result.code });
}

export async function uploadAttachment(token, chatId, file, isDm = false) {
  const res = await fetch(`${API_BASE}/${isDm ? 'dms' : 'chats'}/${encodeURIComponent(chatId)}/attachments`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/octet-stream',
      'X-File-Name': encodeURIComponent(file.name),
      'X-File-Type': file.type || 'application/octet-stream'
    },
    body: file
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'Could not upload attachment');
}
