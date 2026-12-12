// Each local location has its own key. Only a label, salt and revision are listed while locked.
const storeName = 'locations';
const bytes = new TextEncoder();
function database() {
  return new Promise((resolve, reject) => {
    const open = indexedDB.open('pw-callback-desk', 1);
    open.onupgradeneeded = () => open.result.createObjectStore(storeName, { keyPath: 'id' });
    open.onerror = () =>
      reject(Error('Browser storage is unavailable. Enable site storage to use a client workspace.'));
    open.onsuccess = () => resolve(open.result);
  });
}
async function read(id) {
  const db = await database();
  return new Promise((resolve, reject) => {
    const store = db.transaction(storeName).objectStore(storeName);
    const request = id ? store.get(id) : store.getAll();
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(Error('Cannot read this browser’s saved workspaces.'));
    db.close();
  });
}
export async function locations() {
  return (await read()).map(({ id, label }) => ({ id, label }));
}
function random(count) {
  return crypto.getRandomValues(new Uint8Array(count));
}
async function derive(password, salt) {
  const key = await crypto.subtle.importKey('raw', bytes.encode(password), 'PBKDF2', false, ['deriveKey']);
  return crypto.subtle.deriveKey(
    { name: 'PBKDF2', salt, hash: 'SHA-256', iterations: 600000 },
    key,
    { name: 'AES-GCM', length: 256 },
    false,
    ['encrypt', 'decrypt']
  );
}
export async function newKey(label, password) {
  if (!crypto.subtle) throw Error('Use HTTPS or localhost to unlock secure storage.');
  const salt = random(16);
  return { id: crypto.randomUUID(), label, salt, key: await derive(password, salt), rev: 0 };
}
function encode(data) {
  let result = '';
  for (let i = 0; i < data.length; i += 16384) result += String.fromCharCode(...data.subarray(i, i + 16384));
  return btoa(result);
}
function decode(data) {
  return Uint8Array.from(atob(data), (char) => char.charCodeAt(0));
}
export async function save(session, desk) {
  const { id, key, rev, label, salt } = session;
  const iv = random(12);
  const data = await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, bytes.encode(JSON.stringify(desk)));
  const payload = {
    id,
    rev: rev + 1,
    label,
    version: 1,
    iv: encode(iv),
    salt: encode(salt),
    data: encode(new Uint8Array(data))
  };
  const db = await database();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(storeName, 'readwrite');
    const store = tx.objectStore(storeName);
    const current = store.get(id);
    let conflict = false;
    current.onsuccess = () => {
      if ((current.result?.rev ?? 0) !== rev) {
        conflict = true;
        tx.abort();
      } else store.put(payload);
    };
    tx.oncomplete = () => resolve({ ...session, rev: payload.rev });
    tx.onabort = () =>
      reject(
        Error(
          conflict
            ? 'Another tab changed this workspace. Reopen it before continuing.'
            : 'Save failed. Check available browser storage and try again.'
        )
      );
    db.close();
  });
}
export async function backup(session) {
  const data = await read(session.id);
  if (!data || data.rev !== session.rev) throw Error('Reopen this workspace before backing it up.');
  return JSON.stringify(data);
}
export async function unlock(id, password, backupText) {
  const record = backupText ? JSON.parse(backupText) : await read(id);
  try {
    if (record.version !== 1) throw Error();
    const salt = decode(record.salt);
    const key = await derive(password, salt);
    const data = await crypto.subtle.decrypt(
      { name: 'AES-GCM', iv: decode(record.iv) },
      key,
      decode(record.data)
    );
    const desk = JSON.parse(new TextDecoder().decode(data));
    if (
      desk.version !== 1 ||
      typeof desk.name !== 'string' ||
      ![desk.calls, desk.jobs, desk.edits, desk.imports].every(Array.isArray)
    )
      throw Error();
    const session = {
      key,
      salt,
      label: desk.name,
      id: backupText ? crypto.randomUUID() : id,
      rev: backupText ? 0 : record.rev
    };
    return { desk, session };
  } catch {
    throw Error('Unable to unlock. Check the passphrase and workspace file.');
  }
}
