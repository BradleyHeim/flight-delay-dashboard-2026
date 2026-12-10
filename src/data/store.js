import { decodeDay, decodeOutcomes, gunzipIfNeeded, base64ToBuffer } from './decode.js';

// All data paths are relative so the same build works as a Claude artifact,
// on GitHub Pages (project sub-path) and on Hugging Face static Spaces.
const BASE = './data/';
let metaPromise = null;
const dayCache = new Map(); // date -> Promise<flight[]>
const MAX_CACHED_DAYS = 12;

export function loadMeta() {
  if (!metaPromise) {
    metaPromise = fetch(BASE + 'meta.json').then((r) => {
      if (!r.ok) throw new Error(`meta.json: HTTP ${r.status}`);
      return r.json();
    });
  }
  return metaPromise;
}

export function loadDay(date, meta) {
  if (dayCache.has(date)) {
    const p = dayCache.get(date);
    dayCache.delete(date); // refresh LRU position
    dayCache.set(date, p);
    return p;
  }
  const p = fetch(`${BASE}days/${date}.txt`)
    .then((r) => {
      if (!r.ok) throw new Error(`days/${date}.txt: HTTP ${r.status}`);
      return r.text();
    })
    .then((t) => gunzipIfNeeded(base64ToBuffer(t)))
    .then((buf) => decodeDay(buf, meta));
  p.catch(() => dayCache.delete(date));
  dayCache.set(date, p);
  while (dayCache.size > MAX_CACHED_DAYS) dayCache.delete(dayCache.keys().next().value);
  return p;
}

export function prefetch(date, meta) {
  if (date && !dayCache.has(date)) loadDay(date, meta).catch(() => {});
}

// Actual outcomes live in separate files and are fetched ONLY when a viewer reveals the
// after-the-fact check on a flight. The board, KPIs, map and exports never load them.
const outcomeCache = new Map(); // date -> Promise<Map(flight_id -> minutes)>
export function loadOutcomes(date) {
  if (!outcomeCache.has(date)) {
    const p = fetch(`${BASE}outcomes/${date}.txt`)
      .then((r) => { if (!r.ok) throw new Error(`outcomes/${date}.txt: HTTP ${r.status}`); return r.text(); })
      .then((t) => gunzipIfNeeded(base64ToBuffer(t)))
      .then(decodeOutcomes);
    p.catch(() => outcomeCache.delete(date));
    outcomeCache.set(date, p);
  }
  return outcomeCache.get(date);
}
