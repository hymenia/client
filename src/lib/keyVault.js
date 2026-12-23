function openVault() {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open('hymenia-dm-keys', 1);
    request.onupgradeneeded = () => request.result.createObjectStore('keys');
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

async function run(mode, action) {
  const db = await openVault();
  return new Promise((resolve, reject) => {
    const transaction = db.transaction('keys', mode);
    const request = action(transaction.objectStore('keys'));
    transaction.oncomplete = () => resolve(request.result);
    transaction.onabort = () => reject(transaction.error);
    db.close();
  });
}

export const loadKey = (actorId, keyId) => run('readonly', (store) => store.get(`${actorId}:${keyId}`));
export const saveKey = (actorId, keyId, record) =>
  run('readwrite', (store) => store.put(record, `${actorId}:${keyId}`));
