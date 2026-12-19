// localStorage that never throws: falls back to memory when storage is blocked
// (locked-down lab PCs, private modes) or full. Callers can check store.persistent.
const mem = new Map();
let persistent = true;
try {
  const k = "__sunopaper_probe";
  window.localStorage.setItem(k, "1");
  window.localStorage.removeItem(k);
} catch { persistent = false; }

export const store = {
  get persistent() { return persistent; },
  get(key) {
    if (persistent) { try { return window.localStorage.getItem(key); } catch { /* fall through */ } }
    return mem.has(key) ? mem.get(key) : null;
  },
  set(key, value) {
    mem.set(key, value);
    if (!persistent) return false;
    try { window.localStorage.setItem(key, value); return true; } catch { return false; }
  },
  remove(key) {
    mem.delete(key);
    if (persistent) { try { window.localStorage.removeItem(key); } catch { /* ignore */ } }
  },
  json(key, fallback) {
    try { const v = this.get(key); return v ? JSON.parse(v) : fallback; } catch { return fallback; }
  },
};

export function hash(text) {
  let h = 5381;
  for (let i = 0; i < text.length; i++) h = ((h << 5) + h + text.charCodeAt(i)) | 0;
  return (h >>> 0).toString(36);
}
