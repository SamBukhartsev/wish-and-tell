// Optional Google sign-in and sync through Firebase. Turned on only when config.js has a
// Firebase config; otherwise the app works fully offline in this browser.
import { store } from './store.js';
import { debounce } from './util.js';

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
function stop() { unsubs.splice(0).forEach((u) => u()); stopChange?.(); stopChange = null; set('off'); }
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
      set('on');
    }, (e) => set('error', e)));
  }
  unsubs.push(fs.onSnapshot(fs.doc(db, 'users', uid, 'meta', 'settings'), (d) => { if (d.exists()) store.applyRemoteSettings(d.data()); }, () => {}));
  const queue = new Map();
  const flush = debounce(() => {
    for (const [key, { kind, item }] of queue) {
      const ref = kind === 'settings' ? fs.doc(db, 'users', uid, 'meta', 'settings') : fs.doc(db, 'users', uid, kind === 'game' ? 'games' : 'decks', item.id);
      fs.setDoc(ref, clean(kind === 'settings' ? { lang: item.lang || null, theme: item.theme || null, updatedAt: item.updatedAt || Date.now() } : item)).catch((e) => set('error', e));
      queue.delete(key);
    }
  }, 800);
  const write = (kind, item) => { queue.set(kind + ':' + (item.id || 's'), { kind, item }); flush(); };
  stopChange = store.onChange((kind, item) => write(kind, item));
}
