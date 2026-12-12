import { API_HOST } from './config.js';
import { mapServerMessage } from './messageShape.js';

async function request(path, { method = 'GET', token, body, fallback = 'Request failed' } = {}) {
  let res;
  try {
    res = await fetch(`${API_HOST}${path}`, {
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
  if (!res.ok) throw new Error(data.error || fallback);
  return data;
}

export const fetchSpaces = async (token) => {
  const data = await request('/api/spaces', { token, fallback: 'Could not load spaces' });
  return data.spaces || [];
};

export const fetchChats = async (token, spaceId) => {
  const data = await request(`/api/chats/spaces/${encodeURIComponent(spaceId)}/chats`, { token, fallback: 'Could not load chats' });
  return (data.chats || []).map((chat) => ({ ...chat, type: chat.type || 'text' }));
};

export async function fetchMessages(token, chatId, before) {
  const params = new URLSearchParams();
  if (before) {
    params.set('before', before.createdAt);
    params.set('beforeId', before.id);
  }
  const query = params.size > 0 ? `?${params}` : '';
  const data = await request(`/api/messages/chats/${encodeURIComponent(chatId)}${query}`, {
    token,
    fallback: 'Could not load messages'
  });
  return {
    messages: (data.messages || []).map(mapServerMessage),
    hasMore: !!data.hasMore
  };
}

export const createSpace = async (token, name, visibility) => {
  const data = await request('/api/spaces', {
    method: 'POST',
    token,
    body: { name, visibility },
    fallback: 'Could not create space'
  });
  return data.space;
};

export const createChat = async (token, spaceId, name, type) => {
  const data = await request(`/api/chats/spaces/${encodeURIComponent(spaceId)}/chats`, {
    method: 'POST',
    token,
    body: { name, type },
    fallback: 'Could not create chat'
  });
  return { ...data.chat, type: data.chat?.type || 'text' };
};

export const acceptInvite = (token, code) =>
  request(`/api/invites/${encodeURIComponent(code)}/accept`, { method: 'POST', token, fallback: 'Could not join with that invite' });

export const logout = (token) =>
  request('/api/auth/logout', { method: 'POST', token, fallback: 'Could not log out' });

export const deleteMessage = (token, messageId) =>
  request(`/api/messages/${encodeURIComponent(messageId)}`, { method: 'DELETE', token, fallback: 'Could not delete message' });

export const sendMessage = (token, chatId, content, replyToId) =>
  request(`/api/messages/chats/${encodeURIComponent(chatId)}`, {
    method: 'POST',
    token,
    body: { content, ...(replyToId ? { replyToId } : {}) },
    fallback: 'Could not send message'
  });

export async function uploadAttachment(token, chatId, file) {
  const res = await fetch(`${API_HOST}/api/chats/${chatId}/attachments`, {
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
