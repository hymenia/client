const encoder = new TextEncoder();
const decoder = new TextDecoder();
const CURVE = { name: 'ECDH', namedCurve: 'P-256' };

// no I, L, O or U, so a handwritten code is hard to misread
const CODE_ALPHABET = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
const CODE_LENGTH = 32;

export const cryptoAvailable = () => !!globalThis.crypto?.subtle;

function toBase64Url(bytes) {
  let binary = '';
  for (const byte of new Uint8Array(bytes)) binary += String.fromCharCode(byte);
  return btoa(binary).replaceAll('+', '-').replaceAll('/', '_').replace(/=+$/, '');
}

function fromBase64Url(value) {
  const base64 = value.replaceAll('-', '+').replaceAll('_', '/');
  return Uint8Array.from(atob(base64), (char) => char.charCodeAt(0));
}

const sha256 = (bytes) => crypto.subtle.digest('SHA-256', bytes);

export const keyIdOf = async (publicKey) => toBase64Url(await sha256(fromBase64Url(publicKey)));

async function hkdf(secret, salt, info) {
  const base = await crypto.subtle.importKey('raw', secret, 'HKDF', false, ['deriveKey']);
  return crypto.subtle.deriveKey(
    { name: 'HKDF', hash: 'SHA-256', salt: encoder.encode(salt), info: encoder.encode(info) },
    base,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt']
  );
}

async function seal(key, bytes, context) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ciphertext = await crypto.subtle.encrypt(
    { name: 'AES-GCM', iv, additionalData: encoder.encode(context) },
    key,
    bytes
  );
  return { iv: toBase64Url(iv), ciphertext: toBase64Url(ciphertext) };
}

const unseal = (key, box, context) =>
  crypto.subtle.decrypt(
    { name: 'AES-GCM', iv: fromBase64Url(box.iv), additionalData: encoder.encode(context) },
    key,
    fromBase64Url(box.ciphertext)
  );

function createRecoveryCode() {
  const random = crypto.getRandomValues(new Uint8Array(CODE_LENGTH));
  const code = Array.from(random, (byte) => CODE_ALPHABET[byte % 32]).join('');
  return code.match(/.{4}/g).join('-');
}

function normalizeCode(input) {
  const code = input.toUpperCase().replace(/[^0-9A-Z]/g, '').replace(/[IL]/g, '1').replace(/O/g, '0');
  if (code.length !== CODE_LENGTH) throw new Error('That recovery code is not complete');
  return code;
}

const backupKey = (code) => hkdf(encoder.encode(normalizeCode(code)), 'hymenia', 'hymenia-key-backup-v1');
const backupContext = (keyId) => `hymenia-key-backup-v1|${keyId}`;

const importPrivateKey = (pkcs8) => crypto.subtle.importKey('pkcs8', pkcs8, CURVE, false, ['deriveBits']);

export async function createIdentity() {
  const pair = await crypto.subtle.generateKey(CURVE, true, ['deriveBits']);
  const publicKey = toBase64Url(await crypto.subtle.exportKey('raw', pair.publicKey));
  const pkcs8 = await crypto.subtle.exportKey('pkcs8', pair.privateKey);
  const keyId = await keyIdOf(publicKey);
  const recoveryCode = createRecoveryCode();
  const backup = await seal(await backupKey(recoveryCode), pkcs8, backupContext(keyId));
  return { keyId, publicKey, privateKey: await importPrivateKey(pkcs8), recoveryCode, backup };
}

export async function restoreIdentity(keyId, backup, code) {
  const key = await backupKey(code);
  let pkcs8;
  try {
    pkcs8 = await unseal(key, backup, backupContext(keyId));
  } catch {
    throw new Error('That recovery code is not right');
  }
  return importPrivateKey(pkcs8);
}

export async function deriveDmKey(privateKey, ownKeyId, peerPublicKey, peerKeyId, dmId) {
  const peer = await crypto.subtle.importKey('raw', fromBase64Url(peerPublicKey), CURVE, false, []);
  const secret = await crypto.subtle.deriveBits({ name: 'ECDH', public: peer }, privateKey, 256);
  return hkdf(secret, dmId, `hymenia-dm-v1|${[ownKeyId, peerKeyId].sort().join('|')}`);
}

const messageContext = ({ dmId, messageId, authorId }) =>
  `hymenia-dm-v1|${dmId}|${messageId}|${authorId}`;

export const sealMessage = (key, payload, ids) =>
  seal(key, encoder.encode(JSON.stringify(payload)), messageContext(ids));

export const openMessage = async (key, box, ids) =>
  JSON.parse(decoder.decode(await unseal(key, box, messageContext(ids))));

export async function encryptFile(bytes) {
  const rawKey = crypto.getRandomValues(new Uint8Array(32));
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const key = await crypto.subtle.importKey('raw', rawKey, 'AES-GCM', false, ['encrypt']);
  const data = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, bytes);
  return { data, key: toBase64Url(rawKey), iv: toBase64Url(iv) };
}

export async function decryptFile(bytes, file) {
  const key = await crypto.subtle.importKey('raw', fromBase64Url(file.key), 'AES-GCM', false, ['decrypt']);
  return crypto.subtle.decrypt({ name: 'AES-GCM', iv: fromBase64Url(file.iv) }, key, bytes);
}

export async function safetyNumber(keyIdA, keyIdB) {
  const digest = new Uint8Array(await sha256(encoder.encode([keyIdA, keyIdB].sort().join('|'))));
  const groups = [];
  for (let i = 0; i < 30; i += 5) {
    const value = digest.slice(i, i + 5).reduce((total, byte) => total * 256 + byte, 0);
    groups.push(String(value % 100000).padStart(5, '0'));
  }
  return groups.join(' ');
}
