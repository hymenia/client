import { get } from 'svelte/store';
import { API_HOST } from './config.js';
import { presenceByActor, selfActorId } from './stores.js';

function toPresenceMap(presences) {
  return Object.fromEntries(
    presences.map(({ actorId, status }) => [actorId, { status }])
  );
}

async function responseData(response, fallback) {
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || fallback);
  return data;
}

export async function loadPresence(token) {
  const response = await fetch(`${API_HOST}/api/presence`, {
    headers: { Authorization: `Bearer ${token}` }
  });
  const data = await responseData(response, 'Could not load presence');
  if (typeof data.actorId !== 'string' || !Array.isArray(data.presences)) {
    throw new Error('Invalid presence response');
  }
  selfActorId.set(data.actorId);
  presenceByActor.set(toPresenceMap(data.presences));
}

export async function setPresence(token, status) {
  const response = await fetch(`${API_HOST}/api/presence`, {
    method: 'PATCH',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json'
    },
    body: JSON.stringify({ status })
  });
  const data = await responseData(response, 'Could not update presence');
  if (typeof data.actorId !== 'string' || typeof data.status !== 'string') {
    throw new Error('Invalid presence response');
  }
  selfActorId.set(data.actorId);
  presenceByActor.update((current) => ({
    ...current,
    [data.actorId]: { status: data.status }
  }));
}

export function applyPresenceSnapshot(data) {
  if (!Array.isArray(data?.presences)) return;
  if (typeof data.actorId === 'string') selfActorId.set(data.actorId);
  presenceByActor.set(toPresenceMap(data.presences));
}

export function applyPresenceUpdate(data) {
  if (typeof data?.actorId !== 'string' || typeof data?.status !== 'string') return;
  presenceByActor.update((current) => ({
    ...current,
    [data.actorId]: { status: data.status }
  }));
}

export function presenceClass(actorId, presences) {
  const status = actorId ? presences?.[actorId]?.status : null;
  return status ? `presence-${status.toLowerCase()}` : '';
}

export function clearPresence() {
  presenceByActor.set({});
  selfActorId.set(null);
}

export function markSelfOffline() {
  const actorId = get(selfActorId);
  if (!actorId) return;
  presenceByActor.update((current) => ({
    ...current,
    [actorId]: { status: 'Offline' }
  }));
}
