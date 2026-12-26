// Local data: games, custom decks, settings. Everything lives in this browser;
// when the person signs in with Google, sync.js mirrors it to their account.
import { debounce } from './util.js';

const KEY = 'wt:data';
const blank = () => ({ v: 1, games: {}, decks: {}, settings: {} });
let S = load();
const subs = new Set();
const changeSubs = new Set();

function load() {
  try { const x = JSON.parse(localStorage.getItem(KEY) || 'null'); if (x && x.games) return { ...blank(), ...x }; } catch { /* corrupted: start fresh */ }
  return blank();
}
const persist = debounce(() => {
  try { localStorage.setItem(KEY, JSON.stringify(S)); }
  catch {
    // Storage full: drop AI drawings from the oldest games, then try once more.
    const old = Object.values(S.games).sort((a, b) => a.updatedAt - b.updatedAt);
    for (const g of old) { for (const a of Object.values(g.res?.avatar || {})) delete a.svg; }
    try { localStorage.setItem(KEY, JSON.stringify(S)); } catch { /* give up quietly */ }
  }
}, 120);
function emit(kind, item) { persist(); subs.forEach((f) => f()); changeSubs.forEach((f) => f(kind, item)); }

export const store = {
  // games
  games: () => Object.values(S.games).filter((g) => !g.deleted).sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0)),
  allGames: () => Object.values(S.games),
  game: (id) => (S.games[id] && !S.games[id].deleted ? S.games[id] : null),
  saveGame(g) { g.updatedAt = Date.now(); S.games[g.id] = g; emit('game', g); return g; },
  deleteGame(id) { const g = S.games[id]; if (!g) return; S.games[id] = { id, deleted: true, updatedAt: Date.now() }; emit('game', S.games[id]); },
  // custom decks
  allDecks: () => Object.values(S.decks),
  decks: () => Object.values(S.decks).filter((d) => !d.deleted).sort((a, b) => (b.createdAt || 0) - (a.createdAt || 0)),
  deck: (id) => (S.decks[id] && !S.decks[id].deleted ? S.decks[id] : null),
  saveDeck(d) { d.updatedAt = Date.now(); S.decks[d.id] = d; emit('deck', d); return d; },
  deleteDeck(id) { if (!S.decks[id]) return; S.decks[id] = { id, deleted: true, updatedAt: Date.now() }; emit('deck', S.decks[id]); },
  // Drop an item from this device only (no deletion mark, nothing sent to the cloud).
  forget(kind, id) { delete (kind === 'game' ? S.games : S.decks)[id]; persist(); },
  forgetWishlist() { delete S.settings.wishlist; S.settings.updatedAt = 0; persist(); },
  // settings
  settings: () => S.settings,
  set(k, v) { S.settings[k] = v; S.settings.updatedAt = Date.now(); emit('settings', S.settings); },
  // events
  subscribe(f) { subs.add(f); return () => subs.delete(f); },
  onChange(f) { changeSubs.add(f); return () => changeSubs.delete(f); },
  // sync: newer wins, applied without echoing back
  applyRemote(kind, items) {
    let changed = false;
    const bucket = kind === 'game' ? S.games : S.decks;
    for (const r of items) {
      if (!r?.id) continue;
      const l = bucket[r.id];
      if (!l || (r.updatedAt || 0) > (l.updatedAt || 0)) { bucket[r.id] = r; changed = true; }
    }
    if (changed) { persist(); subs.forEach((f) => f()); }
    return changed;
  },
  applyRemoteSettings(r) {
    if (r && (r.updatedAt || 0) > (S.settings.updatedAt || 0)) { S.settings = { ...S.settings, ...r }; persist(); subs.forEach((f) => f()); return true; }
    return false;
  },
  // backup
  exportAll: () => JSON.stringify({ app: 'wish-and-tell', exportedAt: new Date().toISOString(), ...S }, null, 1),
  importAll(json) {
    const x = JSON.parse(json);
    if (!x || typeof x.games !== 'object') throw new Error('bad file');
    let n = 0;
    for (const g of Object.values(x.games)) if (g?.id && (!S.games[g.id] || (g.updatedAt || 0) > (S.games[g.id].updatedAt || 0))) { S.games[g.id] = g; n++; changeSubs.forEach((f) => f('game', g)); }
    for (const d of Object.values(x.decks || {})) if (d?.id && !S.decks[d.id]) { S.decks[d.id] = d; changeSubs.forEach((f) => f('deck', d)); }
    persist(); subs.forEach((f) => f());
    return n;
  },
  wipe() { S = blank(); try { localStorage.removeItem(KEY); } catch { /* ignore */ } subs.forEach((f) => f()); },
};
