// Optional Google sign-in and sync through Firebase. Turned on only when config.js has a
// Firebase config; otherwise the app works fully offline in this browser.
import { store } from './store.js';
import { clean as cleanStr } from './util.js';
import { safeQs, safeAns } from './engine.js';

const V = '13.5.1';
let fb = null, user = null, status = 'off', lastError = '';
const unsubs = [];
const listeners = new Set();
let stopChange = null;

function cfg() {
  const c = window.WT_CONFIG?.firebase;
  if (!c) return null;
  if (typeof c === 'string') { try { return JSON.parse(atob(c)); } catch { return null; } }
  return c;
}
export const syncAvailable = () => !!cfg();
export const syncState = () => ({ status, user: user && !user.isAnonymous ? { name: user.displayName || '', email: user.email || '', photo: user.photoURL || '' } : null, error: lastError });
export const onSync = (f) => { listeners.add(f); return () => listeners.delete(f); };
function set(s, err) { status = s; lastError = err ? String(err.code || err.message || err) : ''; listeners.forEach((f) => f(syncState())); }

async function load() {
  if (fb) return fb;
  const base = `https://www.gstatic.com/firebasejs/${V}`;
  const [app, auth, fs] = await Promise.all([import(`${base}/firebase-app.js`), import(`${base}/firebase-auth.js`), import(`${base}/firebase-firestore.js`)]);
  const a = app.initializeApp(cfg());
  const au = auth.getAuth(a);
  const db = fs.getFirestore(a);
  fb = { auth, fs, au, db };
  // A guest (anonymous) session only sends questions and keeps wishlists: no account sync for it.
  auth.onAuthStateChanged(au, (u) => { user = u; if (!u) stop(); else if (u.isAnonymous) { localStorage.setItem('wt:anon', '1'); set('off'); watchSurveys(); } else start(u.uid); });
  try { await auth.getRedirectResult(au); } catch (e) { set('error', e); }
  return fb;
}
// Load Firebase only for people who signed in before, so everyone else downloads nothing extra.
export async function initSync() {
  if (!syncAvailable()) return;
  if (localStorage.getItem('wt:signed') === '1') { set('connecting'); try { await load(); } catch (e) { set('error', e); } }
  else if (localStorage.getItem('wt:anon') === '1') { try { await load(); } catch { /* offline */ } }
}
// A session without an account: enough to send questions by link and to keep a shared wishlist.
export async function ensureAuth() {
  if (!syncAvailable()) throw new Error('sync not configured');
  await load();
  if (fb.au.currentUser) { user = fb.au.currentUser; return user; }
  const r = await fb.auth.signInAnonymously(fb.au);
  user = r.user; localStorage.setItem('wt:anon', '1');
  return user;
}
export async function signIn() {
  if (!syncAvailable()) throw new Error('sync not configured');
  set('connecting');
  await load();
  const p = new fb.auth.GoogleAuthProvider();
  p.setCustomParameters({ prompt: 'select_account' });
  try {
    // A guest who signs in keeps what they started: their guest session becomes the Google account.
    if (fb.au.currentUser?.isAnonymous) {
      try { await fb.auth.linkWithPopup(fb.au.currentUser, p); user = fb.au.currentUser; localStorage.removeItem('wt:anon'); start(user.uid); return; }
      catch (e) { if (e.code !== 'auth/credential-already-in-use' && e.code !== 'auth/email-already-in-use') throw e; }
    }
    await fb.auth.signInWithPopup(fb.au, p);
  }
  catch (e) {
    if (['auth/popup-blocked', 'auth/operation-not-supported-in-this-environment', 'auth/web-storage-unsupported'].includes(e.code)) return fb.auth.signInWithRedirect(fb.au, p);
    set(user ? 'on' : 'off', e.code === 'auth/popup-closed-by-user' || e.code === 'auth/cancelled-popup-request' ? null : e);
    if (e.code !== 'auth/popup-closed-by-user' && e.code !== 'auth/cancelled-popup-request') throw e;
  }
}
export async function signOut() {
  localStorage.removeItem('wt:signed');
  if (flushSync) await Promise.race([flushSync(), new Promise((r) => setTimeout(r, 3000))]); // send what is still waiting
  if (fb) await fb.auth.signOut(fb.au);
  stop();
}

const clean = (x) => JSON.parse(JSON.stringify(x));
function stop() { unsubs.splice(0).forEach((u) => u()); watching.forEach((u) => u()); watching.clear(); stopChange?.(); stopChange = null; set('off'); }
// ——— Account sync, sparing with the database ———
// Every document read and written counts towards a daily limit, so:
// • reads: this device remembers how far it has synced (server time) and asks only for what changed after that.
//   Everything is read again on a new device, once a week, or when something known to be in the cloud is missing here;
// • writes: a game in progress is saved to the cloud every SOFT ms, not after every answer. Finished games, deletions
//   and anything pending when the page is hidden go out right away. Until then the answers are safe in this browser,
//   and whatever didn't make it is sent on the next visit.
const SOFT = 120000, URGENT = 1500, WEEK = 7 * 864e5, MARK = 'wt:sync';
const NAMES = { game: 'games', deck: 'decks' };
const readMark = (uid) => {
  try { const m = JSON.parse(localStorage.getItem(MARK) || 'null'); if (m?.uid === uid) return { up: {}, cur: {}, full: {}, ...m }; } catch { /* start over */ }
  return { uid, up: {}, cur: {}, full: {} };
};
let flushSync = null;
// Someone else signs in on this device: the previous person's games are safe in their account, so they leave this
// browser. Whatever hadn't reached that account stays here, but never goes into the new one.
function leaveOther(uid) {
  const kept = new Set();
  let prev = null; try { prev = JSON.parse(localStorage.getItem(MARK) || 'null'); } catch { /* none */ }
  if (!prev?.uid || prev.uid === uid) { (prev?.kept || []).forEach((id) => kept.add(id)); return kept; }
  for (const [kind, list] of [['game', store.allGames()], ['deck', store.allDecks()]]) {
    for (const x of list) {
      if (prev.up?.[x.id] == null) continue;
      if ((x.updatedAt || 0) <= prev.up[x.id]) store.forget(kind, x.id); else kept.add(x.id);
    }
  }
  store.forgetWishlist();
  try { localStorage.setItem(MARK, JSON.stringify({ uid, up: {}, cur: {}, full: {}, kept: [...kept] })); } catch { /* storage full */ }
  return kept;
}
// Everything this account keeps in the cloud: games, decks, wishlist, open question links, and the sign-in itself.
export async function deleteAccount() {
  await load();
  const u = fb.au.currentUser;
  if (!u) throw new Error('not signed in');
  const { fs, db } = fb;
  const games = store.allGames();
  const links = games.filter((g) => g.remote?.role === 'host' && g.remote.sid && !g.done).map((g) => g.remote.sid);
  const lists = [...new Set([store.settings().wishlist?.rid, ...games.map((g) => g.res?.list?.rid)].filter(Boolean))];
  stop();
  for (const sid of links) await closeSurvey(sid);
  for (const id of lists) await fs.deleteDoc(fs.doc(db, 'lists', id)).catch(() => { /* made on another account */ });
  for (const n of ['games', 'decks', 'meta']) {
    const snap = await fs.getDocs(fs.collection(db, 'users', u.uid, n));
    await Promise.all(snap.docs.map((d) => fs.deleteDoc(d.ref)));
  }
  ['wt:signed', 'wt:anon', MARK].forEach((k) => localStorage.removeItem(k));
  store.wipe();
  // Google asks to sign in again before removing an old session; the data is gone either way.
  try { await fb.auth.deleteUser(u); } catch { await fb.auth.signOut(fb.au); }
  set('off');
}
function start(uid) {
  stop();
  localStorage.setItem('wt:signed', '1');
  set('syncing');
  const { fs, db } = fb;
  const col = (n) => fs.collection(db, 'users', uid, n);
  const locals = (kind) => (kind === 'game' ? store.allGames() : store.allDecks());
  const kept = leaveOther(uid);
  const mark = readMark(uid);            // up: item id → version known to be in the cloud; cur: how far we've read
  const saveMark = () => { try { localStorage.setItem(MARK, JSON.stringify(mark)); } catch { /* storage full: a full read next time */ } };
  const seen = (id, v) => { if ((v || 0) > (mark.up[id] || 0)) mark.up[id] = v || 0; };
  const ready = { game: false, deck: false }, sending = new Map();
  let settingsDirty = false, timer = 0;

  const flush = () => {
    clearTimeout(timer); timer = 0;
    const jobs = [];
    for (const kind of ['game', 'deck']) {
      if (!ready[kind]) continue; // what the cloud has is not known yet: don't overwrite something newer
      for (const item of locals(kind)) {
        const v = item.updatedAt || 0;
        if (kept.has(item.id) || v <= (mark.up[item.id] ?? -1) || sending.get(item.id) === v) continue;
        sending.set(item.id, v);
        jobs.push(fs.setDoc(fs.doc(db, 'users', uid, NAMES[kind], item.id), { ...clean(item), syncedAt: fs.serverTimestamp() })
          .then(() => { seen(item.id, v); (mark.kind ??= {})[item.id] = kind; saveMark(); }, (e) => set('error', e))
          .finally(() => { if (sending.get(item.id) === v) sending.delete(item.id); }));
      }
    }
    if (settingsDirty) {
      settingsDirty = false;
      const x = store.settings();
      jobs.push(fs.setDoc(fs.doc(db, 'users', uid, 'meta', 'settings'), clean({ lang: x.lang || null, theme: x.theme || null, wishlist: x.wishlist || null, updatedAt: x.updatedAt || Date.now() })).catch((e) => { settingsDirty = true; set('error', e); }));
    }
    return Promise.all(jobs);
  };
  const plan = (urgent) => {
    if (urgent) { clearTimeout(timer); timer = setTimeout(flush, URGENT); }
    else if (!timer) { timer = setTimeout(flush, SOFT); }
  };

  for (const kind of ['game', 'deck']) {
    const cur = mark.cur[kind];
    const have = new Map(locals(kind).map((x) => [x.id, x.updatedAt || 0]));
    const lost = Object.keys(mark.up).some((id) => mark.kind?.[id] === kind && (have.get(id) ?? -1) < mark.up[id]);
    const full = !cur || lost || Date.now() - (mark.full[kind] || 0) > WEEK;
    const from = full ? col(NAMES[kind]) : fs.query(col(NAMES[kind]), fs.where('syncedAt', '>=', new fs.Timestamp(cur[0], cur[1])));
    unsubs.push(fs.onSnapshot(from, (snap) => {
      const items = snap.docs.map((d) => {
        const { syncedAt, ...x } = d.data();
        if (!d.metadata.hasPendingWrites) {
          seen(x.id, x.updatedAt); (mark.kind ??= {})[x.id] = kind;
          const c = mark.cur[kind];
          if (syncedAt && (!c || syncedAt.seconds > c[0] || (syncedAt.seconds === c[0] && syncedAt.nanoseconds > c[1]))) mark.cur[kind] = [syncedAt.seconds, syncedAt.nanoseconds];
        }
        return x;
      });
      store.applyRemote(kind, items);
      if (!snap.metadata.fromCache) {
        if (full && !ready[kind]) { mark.full[kind] = Date.now(); mark.cur[kind] ??= [0, 0]; }
        if (!ready[kind]) { ready[kind] = true; flush(); }
        saveMark();
      }
      if (kind === 'game') watchSurveys();
      set('on');
    }, (e) => set('error', e)));
  }
  unsubs.push(fs.onSnapshot(fs.doc(db, 'users', uid, 'meta', 'settings'), (d) => { if (d.exists()) store.applyRemoteSettings(d.data()); }, () => {}));
  const unsubStore = store.onChange((kind, item) => {
    if (kind === 'settings') settingsDirty = true;
    plan(!(kind === 'game' && !item.done && !item.deleted && !item.remote));
  });
  const onHide = () => { if (document.visibilityState === 'hidden' && timer) flush(); };
  document.addEventListener('visibilitychange', onHide);
  flushSync = flush;
  stopChange = () => { unsubStore(); clearTimeout(timer); document.removeEventListener('visibilitychange', onHide); flushSync = null; };
}

// ——— Questions by link ———
// The asker (signed in) saves the questions to surveys/{id}. The person who answers needs no
// account: they read the questions and add one reply. Only the asker can read replies.
// Once the reply is in the asker's games, the survey and the reply are deleted.
export const myUid = () => user?.uid || null;
export async function createSurvey({ from, name, g, lang, qs, surprise = true }) {
  if (!user) await ensureAuth();
  const { fs, db } = fb;
  const ref = fs.doc(fs.collection(db, 'surveys'));
  await fs.setDoc(ref, { owner: user.uid, status: 'open', from, name, g: g || '', lang, surprise: surprise !== false, q: JSON.stringify(qs), at: Date.now() });
  return ref.id;
}
export async function fetchSurvey(sid) {
  await load();
  const d = await fb.fs.getDoc(fb.fs.doc(fb.db, 'surveys', sid));
  if (!d.exists()) return null;
  const x = d.data();
  let qs = []; try { qs = safeQs(JSON.parse(x.q || '[]')); } catch { /* broken */ }
  return { status: x.status, surprise: x.surprise !== false, from: cleanStr(x.from, 40), name: cleanStr(x.name, 40), g: ['m', 'f'].includes(x.g) ? x.g : '', lang: cleanStr(x.lang, 5), qs };
}
export async function sendReply(sid, data) {
  await load();
  await fb.fs.addDoc(fb.fs.collection(fb.db, 'surveys', sid, 'replies'), { d: JSON.stringify(data), at: Date.now() });
}
export async function closeSurvey(sid) {
  if (!user) return;  // guest or account, the owner's session is needed
  const { fs, db } = fb;
  try {
    const snap = await fs.getDocs(fs.collection(db, 'surveys', sid, 'replies'));
    await Promise.all(snap.docs.map((d) => fs.deleteDoc(d.ref)));
    await fs.deleteDoc(fs.doc(db, 'surveys', sid));
  } catch { /* already gone */ }
}
const watching = new Map();
const replyListeners = new Set();
export const onReply = (f) => { replyListeners.add(f); return () => replyListeners.delete(f); };
// Listen for replies to every survey this person is waiting on.
export function watchSurveys() {
  if (!user || !fb) return;
  const { fs, db } = fb;
  for (const g of store.allGames()) {
    const sid = g.remote?.role === 'host' && !g.done ? g.remote.sid : null;
    if (!sid || watching.has(sid)) continue;
    const un = fs.onSnapshot(fs.collection(db, 'surveys', sid, 'replies'), (snap) => {
      const doc = snap.docs[0];
      if (!doc) return;
      let data; try { data = JSON.parse(doc.data().d); } catch { return; }
      const game = store.game(g.id);
      if (!game || game.done) return;
      const qs = safeQs(data.qs);
      if (qs.length) game.qs = qs;
      game.ans = safeAns(data.ans, game.qs.length);
      game.length = game.qs.length; game.pos = game.qs.length; game.done = true;
      if (game.host?.surprise !== false) game.env = 'sealed'; // the home screen shows the waiting envelope first
      game.remote = { ...game.remote, status: 'answered', at: Date.now() };
      store.saveGame(game);
      replyListeners.forEach((f) => f(game));
      watching.get(sid)?.(); watching.delete(sid);
      closeSurvey(sid);
    }, () => { watching.delete(sid); });
    watching.set(sid, un);
  }
}

// ——— Shared wishlists with reservations ———
// lists/{id}: a copy of the wishlist (only the owner writes it). lists/{id}/claims/{itemKey}: "I'm giving this".
// Friends see each other's claims; the owner's app never shows them, so the surprise holds.
export const itemKey = (text) => { let x = 2166136261; for (const c of String(text).trim().toLowerCase()) { x ^= c.codePointAt(0); x = Math.imul(x, 16777619); } return 'i' + (x >>> 0).toString(36); };
export async function publishList(id, items) {
  const u = await ensureAuth();
  const { fs, db } = fb;
  const data = { owner: u.uid, items: items.map((i) => ({ k: itemKey(i.t), t: cleanStr(i.t, 120) })).slice(0, 30), at: Date.now() };
  if (id) { try { await fs.setDoc(fs.doc(db, 'lists', id), data); return id; } catch { /* made on another account: start a new copy */ } }
  const ref = fs.doc(fs.collection(db, 'lists'));
  await fs.setDoc(ref, data);
  return ref.id;
}
export async function loadClaims(id) {
  await load();
  const { fs, db } = fb;
  const [L, snap] = await Promise.all([fs.getDoc(fs.doc(db, 'lists', id)), fs.getDocs(fs.collection(db, 'lists', id, 'claims'))]);
  if (!L.exists()) return null;
  const claims = {};
  snap.forEach((d) => { claims[d.id] = { by: d.data().by, name: cleanStr(d.data().name || '', 40) }; });
  return { owner: L.data().owner, claims, me: fb.au.currentUser?.uid || null };
}
export async function claimItem(id, key, name) {
  const u = await ensureAuth();
  await fb.fs.setDoc(fb.fs.doc(fb.db, 'lists', id, 'claims', key), { by: u.uid, name: cleanStr(name || '', 40), at: Date.now() });
  return u.uid;
}
export async function unclaimItem(id, key) {
  await ensureAuth();
  await fb.fs.deleteDoc(fb.fs.doc(fb.db, 'lists', id, 'claims', key));
}
