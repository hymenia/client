import { request } from './api.js';
import {
  createIdentity,
  cryptoAvailable,
  deriveDmKey,
  keyIdOf,
  openMessage,
  restoreIdentity,
  safetyNumber,
  sealMessage
} from './dmCrypto.js';
import { loadKey, saveKey } from './keyVault.js';

// status is one of idle, loading, ready, locked, error
// locked means the account has a key but this device does not
export const dmKeys = $state({ status: 'idle', actorId: null, keyId: null, recoveryCode: null, error: '' });

let privateKey = null;
let backup = null;
let session = 0;
const derivedKeys = new Map();

export function clearDmKeys() {
  session += 1;
  privateKey = null;
  backup = null;
  derivedKeys.clear();
  Object.assign(dmKeys, { status: 'idle', actorId: null, keyId: null, recoveryCode: null, error: '' });
}

function unlock(actorId, keyId, record) {
  privateKey = record.privateKey;
  derivedKeys.clear();
  Object.assign(dmKeys, { status: 'ready', actorId, keyId, recoveryCode: record.recoveryCode ?? null, error: '' });
}

async function publishNewKey(token, actorId, extra = {}) {
  const identity = await createIdentity();
  await saveKey(actorId, identity.keyId, { privateKey: identity.privateKey, recoveryCode: identity.recoveryCode });
  await request('/encryption/me', {
    method: 'POST',
    token,
    body: { publicKey: identity.publicKey, backup: identity.backup, ...extra },
    fallback: 'Could not save your encryption key'
  });
}

const fetchMyKey = (token) => request('/encryption/me', { token });

// runs at startup so other people can message this account before it opens its dms
export async function initDmKeys(token) {
  const current = ++session;
  dmKeys.status = 'loading';
  dmKeys.error = '';
  try {
    if (!cryptoAvailable()) throw new Error('Encrypted messages need a secure (https) connection');
    let me = await fetchMyKey(token);
    if (!me.key) {
      const error = await publishNewKey(token, me.actorId).catch((e) => e);
      me = await fetchMyKey(token);
      if (!me.key) throw error;
    }
    const record = await loadKey(me.actorId, me.key.keyId);
    if (current !== session) return;
    backup = me.key.backup;
    if (record) unlock(me.actorId, me.key.keyId, record);
    else Object.assign(dmKeys, { status: 'locked', actorId: me.actorId, keyId: me.key.keyId });
  } catch (error) {
    if (current === session) Object.assign(dmKeys, { status: 'error', error: error.message });
  }
}

export async function restoreDmKeys(code) {
  const { actorId, keyId } = dmKeys;
  if (!backup) throw new Error('This account has no key backup');
  const record = { privateKey: await restoreIdentity(keyId, backup, code) };
  await saveKey(actorId, keyId, record);
  unlock(actorId, keyId, record);
}

export async function resetDmKeys(token, password) {
  await publishNewKey(token, dmKeys.actorId, { replace: true, password });
  await initDmKeys(token);
}

export async function confirmRecoveryCodeSaved() {
  await saveKey(dmKeys.actorId, dmKeys.keyId, { privateKey });
  dmKeys.recoveryCode = null;
}

const trustKey = (peerId) => `hymenia_dm_trust:${dmKeys.actorId}:${peerId}`;

const encryptedKey = (dmId) => `hymenia_dm_encrypted:${dmId}`;

export function plainConversation(dmId) {
  if (localStorage.getItem(encryptedKey(dmId))) throw new Error('This chat should be encrypted, so it was not opened');
  return { dmId, plain: true };
}

export async function loadConversation(token, dmId, peerId) {
  localStorage.setItem(encryptedKey(dmId), '1');
  const { keys } = await request(`/dms/${encodeURIComponent(dmId)}/keys`, { token });
  const peerKeys = keys.filter((key) => key.actorId === peerId);
  const publicKeys = {};
  for (const key of peerKeys) {
    if ((await keyIdOf(key.publicKey)) === key.keyId) publicKeys[key.keyId] = key.publicKey;
  }

  const known = Object.keys(publicKeys);
  const saved = localStorage.getItem(trustKey(peerId));
  const trusted = saved ? JSON.parse(saved) : known;
  if (!saved && known.length > 0) localStorage.setItem(trustKey(peerId), JSON.stringify(known));

  const activeKeyId = peerKeys.find((key) => key.isActive && publicKeys[key.keyId])?.keyId ?? null;
  return {
    dmId,
    peerId,
    publicKeys,
    trusted,
    activeKeyId,
    keyChanged: known.some((keyId) => !trusted.includes(keyId)),
    safetyNumber: activeKeyId && dmKeys.keyId ? await safetyNumber(dmKeys.keyId, activeKeyId) : ''
  };
}

export function trustConversation(conversation) {
  const trusted = Object.keys(conversation.publicKeys);
  localStorage.setItem(trustKey(conversation.peerId), JSON.stringify(trusted));
  return { ...conversation, trusted, keyChanged: false };
}

async function dmKey(conversation, peerKeyId) {
  const cacheKey = `${conversation.dmId}|${peerKeyId}`;
  let key = derivedKeys.get(cacheKey);
  if (!key) {
    key = await deriveDmKey(privateKey, dmKeys.keyId, conversation.publicKeys[peerKeyId], peerKeyId, conversation.dmId);
    derivedKeys.set(cacheKey, key);
  }
  return key;
}

export async function encryptForDm(conversation, messageId, payload) {
  if (dmKeys.status !== 'ready') throw new Error('Unlock your encrypted messages first');
  if (!conversation?.activeKeyId) throw new Error('This person has not set up encrypted messages yet');
  if (conversation.keyChanged) throw new Error('Check the security key change before sending');
  const box = await sealMessage(await dmKey(conversation, conversation.activeKeyId), payload, {
    dmId: conversation.dmId,
    messageId,
    authorId: dmKeys.actorId
  });
  return { v: 1, senderKey: dmKeys.keyId, recipientKey: conversation.activeKeyId, ...box };
}

const peerKeyIdOf = (message) =>
  message.userId === dmKeys.actorId ? message.encrypted?.recipientKey : message.encrypted?.senderKey;

export const usesUnknownKey = (conversation, message) =>
  !conversation?.plain && !conversation?.publicKeys[peerKeyIdOf(message)];

export async function decryptDmMessage(conversation, message) {
  if (conversation?.plain) return message;
  const fail = (decryptError) => ({ ...message, content: '', attachments: [], decryptError });
  if (dmKeys.status !== 'ready') return fail('Locked message');

  const own = message.userId === dmKeys.actorId;
  const ownKeyId = own ? message.encrypted?.senderKey : message.encrypted?.recipientKey;
  const peerKeyId = peerKeyIdOf(message);
  if (ownKeyId !== dmKeys.keyId) return fail('Encrypted with a key you no longer have');
  if (usesUnknownKey(conversation, message) || !conversation.trusted.includes(peerKeyId)) {
    return fail('Encrypted with a security key you have not accepted');
  }

  try {
    const payload = await openMessage(await dmKey(conversation, peerKeyId), message.encrypted, {
      dmId: conversation.dmId,
      messageId: message.id,
      authorId: message.userId
    });
    const file = payload.file;
    const attachments = file
      ? message.attachments.map((item) => ({ ...item, name: file.name, mimeType: file.type, encryption: file }))
      : [];
    return { ...message, content: String(payload.text ?? ''), file, attachments };
  } catch {
    return fail('Could not decrypt this message');
  }
}
