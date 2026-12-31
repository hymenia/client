import { WS_HOST } from './config.js';

let sock = null;
let retryTimer = null;
let closed = false;

export function socketOpen() {
  return !!sock && sock.readyState === WebSocket.OPEN;
}

export function socketSend(payload) {
  if (socketOpen()) sock.send(JSON.stringify(payload));
}

export function closeSocket() {
  closed = true;
  if (retryTimer) {
    clearTimeout(retryTimer);
    retryTimer = null;
  }
  if (sock) {
    sock.close();
    sock = null;
  }
}

export function connectChatSocket(token, { onOpen, onMessage, onPresenceSnapshot, onPresenceUpdate, onSpaceRemoved, onDisconnect }) {
  if (!token) {
    closeSocket();
    return () => {};
  }
  closed = false;

  let attempt = 0;
  let lastActivitySentAt = 0;
  const activityEvents = ['pointerdown', 'pointermove', 'keydown', 'scroll', 'touchstart'];
  const recordActivity = () => {
    const now = Date.now();
    if (now - lastActivitySentAt < 30_000) return;
    lastActivitySentAt = now;
    socketSend({ type: 'activity' });
  };
  if (typeof window !== 'undefined') {
    activityEvents.forEach((event) => window.addEventListener(event, recordActivity, { passive: true }));
  }

  function open() {
    if (closed) return;
    const ws = new WebSocket(`${WS_HOST}/ws`, [token]);
    sock = ws;

    ws.onopen = () => {
      attempt = 0;
      onOpen?.();
    };
    ws.onmessage = (event) => {
      try {
        const data = JSON.parse(event.data);
        if (data?.type === 'presence.snapshot' && data.data) {
          onPresenceSnapshot?.(data.data);
        } else if (data?.type === 'presence.updated' && data.data) {
          onPresenceUpdate?.(data.data);
        } else if (data?.type === 'space.removed' && data.data) {
          onSpaceRemoved?.(data.data.spaceId);
        } else if (typeof data?.type === 'string' && data.type.startsWith('message.') && data.data) {
          onMessage?.({ ...data.data, event: data.type });
        } else if (data?.event === 'message_deleted' || (data && data.sender && (data.content || data.attachments?.length))) {
          onMessage(data);
        }
      } catch {
        console.warn('Non-JSON or invalid WS message received:', event.data);
      }
    };
    ws.onerror = () => {};

    ws.onclose = () => {
      if (closed || sock !== ws) return;
      sock = null;
      onDisconnect?.();
      const delay = Math.min(30000, 1000 * 2 ** attempt++);
      retryTimer = setTimeout(open, delay);
    };
  }

  open();

  return () => {
    closed = true;
    if (typeof window !== 'undefined') {
      activityEvents.forEach((event) => window.removeEventListener(event, recordActivity));
    }
    if (retryTimer) {
      clearTimeout(retryTimer);
      retryTimer = null;
    }
    if (sock) {
      sock.close();
      sock = null;
    }
  };
}

export function joinTextChatRooms(chats, activeChatId) {
  for (const chat of chats) {
    if (chat.type === 'text') {
      socketSend({
        action: 'join_room',
        chat_id: chat.id,
        active: String(chat.id) === String(activeChatId)
      });
    }
  }
}

export function leaveTextChatRooms(chats) {
  for (const chat of chats) {
    if (chat.type === 'text') {
      socketSend({ action: 'leave_room', chat_id: chat.id });
    }
  }
}
