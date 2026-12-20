// Optional Google sign-in and sync through Firebase. Turned on only when config.js has a
// Firebase config; otherwise the app works fully offline in this browser.
import { store } from './store.js';
import { debounce, clean as cleanStr } from './util.js';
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
export const syncState = () => ({ status, user: user ? { name: user.displayName || '', email: user.email || '', photo: user.photoURL || '' } : null, error: lastError });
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
  auth.onAuthStateChanged(au, (u) => { user = u; u ? start(u.uid) : stop(); });
  try { await auth.getRedirectResult(au); } catch (e) { set('error', e); }
  return fb;
}
// Load Firebase only for people who signed in before, so everyone else downloads nothing extra.
export async function initSync() {
  if (!syncAvailable()) return;
  if (localStorage.getItem('wt:signed') === '1') { set('connecting'); try { await load(); } catch (e) { set('error', e); } }
}
export async function signIn() {
  if (!syncAvailable()) throw new Error('sync not configured');
  set('connecting');
  await load();
  const p = new fb.auth.GoogleAuthProvider();
  p.setCustomParameters({ prompt: 'select_account' });
  try { await fb.auth.signInWithPopup(fb.au, p); }
  catch (e) {
    if (['auth/popup-blocked', 'auth/operation-not-supported-in-this-environment', 'auth/web-storage-unsupported'].includes(e.code)) return fb.auth.signInWithRedirect(fb.au, p);
    set(user ? 'on' : 'off', e.code === 'auth/popup-closed-by-user' || e.code === 'auth/cancelled-popup-request' ? null : e);
    if (e.code !== 'auth/popup-closed-by-user' && e.code !== 'auth/cancelled-popup-request') throw e;
  }
}
export async function signOut() {
  localStorage.removeItem('wt:signed');
  if (fb) await fb.auth.signOut(fb.au);
  stop();
}

const clean = (x) => JSON.parse(JSON.stringify(x));
function stop() { unsubs.splice(0).forEach((u) => u()); watching.forEach((u) => u()); watching.clear(); stopChange?.(); stopChange = null; set('off'); }
function start(uid) {
  stop();
  localStorage.setItem('wt:signed', '1');
  set('syncing');
  const { fs, db } = fb;
  const col = (n) => fs.collection(db, 'users', uid, n);
  const pushAll = (kind, remote) => {
    const ids = new Map(remote.map((r) => [r.id, r.updatedAt || 0]));
    const local = kind === 'game' ? store.allGames() : store.decks();
    for (const l of local) if (!ids.has(l.id) || (l.updatedAt || 0) > ids.get(l.id)) write(kind, l);
  };
  let first = { game: true, deck: true };
  for (const [kind, name] of [['game', 'games'], ['deck', 'decks']]) {
    unsubs.push(fs.onSnapshot(col(name), (snap) => {
      const remote = snap.docs.map((d) => d.data());
      store.applyRemote(kind, remote);
      if (first[kind]) { pushAll(kind, remote); first[kind] = false; }
      if (kind === 'game') watchSurveys();
      set('on');
    }, (e) => set('error', e)));
  }
  unsubs.push(fs.onSnapshot(fs.doc(db, 'users', uid, 'meta', 'settings'), (d) => { if (d.exists()) store.applyRemoteSettings(d.data()); }, () => {}));
  const queue = new Map();
  const flush = debounce(() => {
    for (const [key, { kind, item }] of queue) {
      const ref = kind === 'settings' ? fs.doc(db, 'users', uid, 'meta', 'settings') : fs.doc(db, 'users', uid, kind === 'game' ? 'games' : 'decks', item.id);
      fs.setDoc(ref, clean(kind === 'settings' ? { lang: item.lang || null, theme: item.theme || null, wishlist: item.wishlist || null, updatedAt: item.updatedAt || Date.now() } : item)).catch((e) => set('error', e));
      queue.delete(key);
    }
  }, 800);
  const write = (kind, item) => { queue.set(kind + ':' + (item.id || 's'), { kind, item }); flush(); };
  stopChange = store.onChange((kind, item) => write(kind, item));
}

// ——— Questions by link ———
// The asker (signed in) saves the questions to surveys/{id}. The person who answers needs no
// account: they read the questions and add one reply. Only the asker can read replies.
// Once the reply is in the asker's games, the survey and the reply are deleted.
export const myUid = () => user?.uid || null;
export async function createSurvey({ from, name, g, lang, qs }) {
  if (!user) throw new Error('auth');
  const { fs, db } = fb;
  const ref = fs.doc(fs.collection(db, 'surveys'));
  await fs.setDoc(ref, { owner: user.uid, status: 'open', from, name, g: g || '', lang, q: JSON.stringify(qs), at: Date.now() });
  return ref.id;
}
export async function fetchSurvey(sid) {
  await load();
  const d = await fb.fs.getDoc(fb.fs.doc(fb.db, 'surveys', sid));
  if (!d.exists()) return null;
  const x = d.data();
  let qs = []; try { qs = safeQs(JSON.parse(x.q || '[]')); } catch { /* broken */ }
  return { status: x.status, from: cleanStr(x.from, 40), name: cleanStr(x.name, 40), g: ['m', 'f'].includes(x.g) ? x.g : '', lang: cleanStr(x.lang, 5), qs };
}
export async function sendReply(sid, data) {
  await load();
  await fb.fs.addDoc(fb.fs.collection(fb.db, 'surveys', sid, 'replies'), { d: JSON.stringify(data), at: Date.now() });
}
export async function closeSurvey(sid) {
  if (!user) return;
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
      game.remote = { ...game.remote, status: 'answered', at: Date.now() };
      store.saveGame(game);
      replyListeners.forEach((f) => f(game));
      watching.get(sid)?.(); watching.delete(sid);
      closeSurvey(sid);
    }, () => { watching.delete(sid); });
    watching.set(sid, un);
  }
}
