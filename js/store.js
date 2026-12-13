// Saved photo pairs, kept only on this phone (IndexedDB "then-now-db": the address is shared with other apps, so the name has our prefix).
let dbp;
function db() {
  dbp ??= new Promise((res, rej) => {
    const r = indexedDB.open('then-now-db', 1);
    r.onupgradeneeded = () => r.result.createObjectStore('pairs', { keyPath: 'id', autoIncrement: true });
    r.onsuccess = () => res(r.result);
    r.onerror = () => rej(r.error);
  });
  return dbp;
}
function run(mode, fn) {
  return db().then(d => new Promise((res, rej) => {
    const t = d.transaction('pairs', mode), q = fn(t.objectStore('pairs'));
    t.oncomplete = () => res(q.result);
    t.onerror = () => rej(t.error);
  }));
}
// pair: {photoId, created (ms), blob (JPEG of the new photo, already aligned to the old one)}
export const savePair = pair => run('readwrite', s => s.add(pair));
export const listPairs = () => run('readonly', s => s.getAll());
export const getPair = id => run('readonly', s => s.get(id));
// Ask Chrome to keep our storage (it may still say no; "Save image" is the real backup).
export const keepStorage = () => navigator.storage?.persist?.().catch(() => false);
