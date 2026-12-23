// Everything lives in this phone's own storage. Nothing here talks to the internet.
const NAME = 'handed-down';
const STORES = ['recipes', 'cooks', 'photos', 'meta'];
let conn = null;

function open() {
  if (conn) return conn;
  conn = new Promise((ok, no) => {
    const r = indexedDB.open(NAME, 1);
    r.onupgradeneeded = () => {
      for (const s of STORES) if (!r.result.objectStoreNames.contains(s)) r.result.createObjectStore(s, s === 'meta' ? undefined : { keyPath: 'id' });
    };
    r.onsuccess = () => {
      const db = r.result;
      db.onclose = () => { conn = null; };
      db.onversionchange = () => { db.close(); conn = null; };
      ok(db);
    };
    r.onerror = () => { conn = null; no(r.error); };
    r.onblocked = () => {};
  });
  return conn;
}

/** Run work inside one transaction: it all saves, or none of it does. */
export async function tx(stores, mode, work, retry = true) {
  let db;
  let t;
  try {
    db = await open();
    t = db.transaction(stores, mode);
  } catch (e) {
    // iPhones can drop the storage connection while the app is in the background. Reconnect once.
    conn = null;
    if (retry) return tx(stores, mode, work, false);
    throw e;
  }
  return new Promise((ok, no) => {
    let out;
    t.oncomplete = () => ok(out && out.result !== undefined && out instanceof IDBRequest ? out.result : out instanceof IDBRequest ? undefined : out);
    t.onerror = () => no(t.error);
    t.onabort = () => no(t.error || new Error('Saving was interrupted'));
    try { out = work(t); } catch (e) { try { t.abort(); } catch { /* already gone */ } no(e); }
  });
}

export const all = (s) => tx([s], 'readonly', (t) => t.objectStore(s).getAll());
export const get = (s, k) => tx([s], 'readonly', (t) => t.objectStore(s).get(k));
export const keys = (s) => tx([s], 'readonly', (t) => t.objectStore(s).getAllKeys());
export const put = (s, v, k) => tx([s], 'readwrite', (t) => { k === undefined ? t.objectStore(s).put(v) : t.objectStore(s).put(v, k); });
export const del = (s, k) => tx([s], 'readwrite', (t) => { for (const x of [].concat(k)) t.objectStore(s).delete(x); });
