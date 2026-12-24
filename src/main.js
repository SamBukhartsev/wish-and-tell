// App shell: language, theme, router, OpenRouter sign-in return, offline support.
import { setLang, t, hasLang } from './i18n.js';
import { store } from './store.js';
import { initSync } from './sync.js';
import { openrouterFinish, loadAI, saveAI, listModels, pickFreeModel } from './ai/providers.js';
import { toast } from './ui.js';
import { h } from './util.js';
import { setRender } from './nav.js';
import { BRAND } from './brand.js';
import home from './screens/home.js';
import setup from './screens/setup.js';
import play from './screens/play.js';
import results from './screens/results.js';
import vault from './screens/vault.js';
import decks from './screens/decks.js';
import settings from './screens/settings.js';
import { openChallenge, openResult, openWish } from './screens/incoming.js';
import { waitScreen, askScreen } from './screens/remote.js';
import wishlistScreen from './screens/wishlist.js';
import { onReply } from './sync.js';

const app = document.getElementById('app');
const routes = [
  [/^#?\/?$/, home],
  [/^#\/new\/(interview|self|guess|challenge)(?:\?(.*))?$/, setup],
  [/^#\/play\/(\w+)$/, play],
  [/^#\/result\/(\w+)$/, results],
  [/^#\/vault\/(\w+)$/, vault],
  [/^#\/decks$/, decks],
  [/^#\/settings(?:\/(\w+))?(?:\?(.*))?$/, settings],
  [/^#\/c\/([\w-]+)$/, openChallenge],
  [/^#\/r\/([\w-]+)$/, openResult],
  [/^#\/w\/([\w-]+)$/, openWish],
  [/^#\/wait\/(\w+)$/, waitScreen],
  [/^#\/wishlist$/, wishlistScreen],
  [/^#\/s\/(\w+)$/, askScreen],
];
let cleanup = null, seq = 0;
export async function render() {
  const my = ++seq;
  const hash = location.hash || '#/';
  for (const [re, fn] of routes) {
    const m = hash.match(re);
    if (!m) continue;
    try { cleanup?.(); } catch { /* ignore */ }
    cleanup = null;
    let out;
    try { out = await fn(...m.slice(1)); }
    catch (e) { console.error(e); out = h('div.screen', h('div.paper', h('h2', t('err.title')), h('p.sub', t('err.text')), h('a.btn.lamp', { href: '#/' }, t('home')))); }
    if (my !== seq) return; // a newer navigation won
    const node = out?.node || out;
    cleanup = out?.cleanup || null;
    app.replaceChildren(node);
    if (!out?.keepScroll) window.scrollTo(0, 0);
    document.title = out?.title ? `${out.title} · ${BRAND.name}` : BRAND.name;
    return;
  }
  location.replace('#/');
}

export function applyTheme(v = store.settings().theme || 'auto') {
  document.documentElement.dataset.theme = v;
  const dark = v === 'dark' || (v === 'auto' && !matchMedia('(prefers-color-scheme: light)').matches);
  document.querySelectorAll('meta[name=theme-color]').forEach((m) => { m.setAttribute('content', dark ? '#111A2E' : '#EFE5EA'); m.removeAttribute('media'); });
}

async function finishOpenRouter() {
  const q = new URLSearchParams(location.search);
  const code = q.get('code');
  if (!code || !localStorage.getItem('wt:or-verifier')) return;
  history.replaceState(null, '', location.pathname + '#/settings/ai');
  try {
    const key = await openrouterFinish(code);
    const cfg = loadAI();
    cfg.provider = 'openrouter'; cfg.keys = { ...cfg.keys, openrouter: key };
    try { const list = await listModels(cfg); const m = pickFreeModel(list); if (m && !cfg.models?.openrouter) cfg.models = { ...cfg.models, openrouter: m }; } catch { /* keep default */ }
    saveAI(cfg);
    toast(t('ai.or.connected'));
  } catch { toast(t('ai.or.failed'), 4000); }
}

async function boot() {
  // Until the person picks one: the browser's language if we have it, otherwise English.
  const guess = (navigator.languages || [navigator.language || '']).map((l) => String(l).toLowerCase().split('-')[0]).find((c) => hasLang(c));
  await setLang(store.settings().lang || guess || 'en');
  applyTheme();
  matchMedia('(prefers-color-scheme: light)').addEventListener?.('change', () => applyTheme());
  await finishOpenRouter();
  setRender(render);
  window.addEventListener('hashchange', render);
  await render();
  initSync();
  onReply((g) => toast(t('wait.got', { name: g.players[0]?.name || '' }), 5000));
  if ('serviceWorker' in navigator && location.protocol === 'https:') {
    // The page opens from the offline cache, so right after an update it still shows the old version. When the new one
    // is in place, reload: at once if the page has just been opened and nothing is under way, otherwise on the way home.
    const hadOld = !!navigator.serviceWorker.controller;
    let touched = false;
    for (const ev of ['pointerdown', 'keydown']) addEventListener(ev, () => { touched = true; }, { once: true, capture: true });
    const busy = () => /^#\/(play|result|vault)/.test(location.hash);
    navigator.serviceWorker.addEventListener('controllerchange', () => {
      if (!hadOld) return;
      if (!touched && !busy()) { location.reload(); return; }
      addEventListener('hashchange', () => { if (/^#?\/?$/.test(location.hash)) location.reload(); });
    });
    navigator.serviceWorker.register('./sw.js').catch(() => {});
  }
}
boot();
