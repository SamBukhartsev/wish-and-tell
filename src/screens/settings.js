import { h, put } from '../util.js';
import { t, lang } from '../i18n.js';
import { changeLang } from '../lang.js';
import { store } from '../store.js';
import { topbar, icon, btn, chips, statusBox, errorText, toast, confirmSheet, langPill, safetySheet } from '../ui.js';
import { PROVIDERS, loadAI, saveAI, aiReady, modelOf, pickTiers, openrouterStart, puterSignIn, loadPuter } from '../ai/providers.js';
import { aiCheck, aiPing, aiLog } from '../ai/index.js';
import { syncAvailable, syncState, signIn, signOut, deleteAccount, onSync } from '../sync.js';
import { download } from '../share.js';
import { go, rerender } from '../nav.js';
import { BRAND } from '../brand.js';

const ORDER = ['puter', 'gemini', 'openrouter', 'openai', 'anthropic', 'groq', 'mistral', 'deepseek', 'xai', 'custom'];

export default function settings(section, query = '') {
  // Came here from a result to connect AI: offer the way straight back.
  const backTo = (() => { const b = new URLSearchParams(query || '').get('back') || ''; return /^#\/(vault|result|w|play)\//.test(b) ? b : ''; })();
  const root = h('div.screen.settings');
  let cfg = loadAI();
  let chosen = cfg.provider !== 'none' ? cfg.provider : 'gemini';
  let models = [];
  let testState = null; // {kind, text}

  function langBox() {
    return h('section.paper.set-group', h('h2', t('set.lang')), langPill(changeLang, 'on-paper'));
  }
  function themeBox() {
    return h('section.paper.set-group', h('h2', t('set.theme')),
      chips([['auto', t('set.theme.auto')], ['dark', t('set.theme.dark')], ['light', t('set.theme.light')]], store.settings().theme || 'auto', (v) => {
        store.set('theme', v || 'auto');
        document.documentElement.dataset.theme = v || 'auto';
        const dark = v === 'dark' || ((v || 'auto') === 'auto' && !matchMedia('(prefers-color-scheme: light)').matches);
        document.querySelectorAll('meta[name=theme-color]').forEach((m) => { m.setAttribute('content', dark ? '#111A2E' : '#EFE5EA'); m.removeAttribute('media'); });
      }));
  }

  function aiBox() {
    const ready = aiReady(cfg) && cfg.provider === chosen;
    const sec = h('section.paper.set-group#ai');
    const P = PROVIDERS[chosen];
    if (chosen === 'puter') loadPuter().catch(() => {}); // ready before the tap, so the sign-in window isn't blocked
    const list = h('div.prov', ORDER.map((k) => h('button.pv', { type: 'button', 'aria-pressed': String(k === chosen), onclick: () => { chosen = k; models = []; testState = null; paint(); } },
      h('b', k === 'custom' ? t('ai.custom') : PROVIDERS[k].name), PROVIDERS[k].nokey ? h('span.badge', t('ai.nokey')) : PROVIDERS[k].free ? h('span.badge', t('ai.free')) : null)));

    const key = h('input.inp', { type: 'password', autocomplete: 'off', spellcheck: 'false', placeholder: P.keyHint || t('ai.key.ph'), value: cfg.keys?.[chosen] || '', 'aria-label': t('ai.key') });
    const showKey = h('button.tool', { type: 'button', onclick: () => { key.type = key.type === 'password' ? 'text' : 'password'; } }, icon('eye'), t('ai.key.show'));
    const base = h('input.inp', { type: 'url', placeholder: 'https://…/v1', value: cfg.base || '', spellcheck: 'false' });
    // A real dropdown (datalist suggestions don't open on most phones). Filled from the key's own model list.
    const saved = (cfg.lists?.[chosen] || []);
    const current = cfg.models?.[chosen] || modelOf({ ...cfg, provider: chosen });
    const ids = [...new Set([current, ...(models.length ? models : saved).map((m) => (typeof m === 'string' ? m : m.id))].filter(Boolean))];
    const freeIds = new Set((models.length ? models : saved).filter((m) => typeof m === 'object' && m.free).map((m) => m.id));
    const model = chosen === 'custom'
      ? h('input.inp', { spellcheck: 'false', value: cfg.models?.custom || '', placeholder: t('ai.model.ph') })
      : h('select.inp', { 'aria-label': t('ai.model'), onchange: () => save() }, ids.map((id) => h('option', { value: id, selected: id === current }, id + (freeIds.has(id) ? ' · ' + t('ai.free') : ''))));
    const jsonToggle = h('input', { type: 'checkbox', checked: cfg.json !== false });

    const collect = () => {
      const c = loadAI();
      c.provider = chosen;
      if (chosen !== 'puter') c.keys = { ...c.keys, [chosen]: key.value.trim() };
      if (model.value.trim()) c.models = { ...c.models, [chosen]: model.value.trim() };
      if (chosen === 'custom') { c.base = base.value.trim(); c.json = jsonToggle.checked; }
      return c;
    };
    const save = () => { cfg = collect(); saveAI(cfg); };
    async function test(b) {
      if (chosen === 'puter') {
        // Opens Puter's sign-in window straight from this tap, then reads the models it offers.
        b.disabled = true; testState = { kind: '', text: t('ai.testing') };
        try {
          const ok = await puterSignIn();
          if (!ok) { testState = { kind: 'bad', text: t('ai.puter.cancel') }; paint(); return; }
          const c = loadAI(); c.provider = 'puter'; c.keys = { ...c.keys, puter: 'signed-in' }; saveAI(c); cfg = c;
        } catch (e) {
          // Closing the Puter window counts as "not now", not as an error.
          const loaded = !!window.puter?.auth;
          testState = loaded && !window.puter.auth.isSignedIn() ? { kind: 'bad', text: t('ai.puter.cancel') } : { kind: 'bad', text: errorText(e) + (e?.message ? ` (${String(e.message).slice(0, 140)})` : '') };
          paint(); return;
        }
      } else save();
      b.disabled = true; testState = { kind: '', text: t('ai.testing') }; paint();
      try {
        if (chosen !== 'custom') {
          // What this key can use, and which models suit quick and careful work.
          const r = await aiCheck();
          const c = loadAI();
          const tiers = pickTiers(chosen, r.list);
          const ids = r.list.map((m) => (typeof m === 'string' ? m : m.id));
          c.lists = { ...c.lists, [chosen]: r.list.slice(0, 200) };
          if (!c.models?.[chosen] || (ids.length && !ids.includes(c.models[chosen]))) c.models = { ...c.models, [chosen]: tiers.smart };
          c.fast = { ...c.fast, [chosen]: tiers.fast };
          saveAI(c); cfg = c; models = r.list;
        }
        // A key can list models and still get no answers from them, so ask both a real question.
        const main = modelOf(cfg), quick = modelOf(cfg, 'fast');
        const [m, q] = await Promise.allSettled([aiPing(lang(), main), quick !== main ? aiPing(lang(), quick) : Promise.reject(null)]);
        if (m.status === 'fulfilled') testState = { kind: 'ok', text: t('ai.test.ok', { model: main, ms: m.value.ms, hello: m.value.hello }) };
        else if (q.status === 'fulfilled') testState = { kind: 'ok', text: t('ai.test.half', { good: quick, bad: main }) + ' ' + errorText(m.reason) };
        else throw m.reason;
      } catch (e) { testState = { kind: 'bad', text: errorText(e) + (e?.message && e.code !== 'network' ? ` (${String(e.message).slice(0, 140)})` : '') }; }
      paint();
    }
    const steps = h('ol.steps', (t('ai.steps.' + chosen) || '').split('|').filter((x) => x && x !== 'ai.steps.' + chosen).map((x) => h('li', x)));
    const keyLink = P.keyUrl ? h('a.btn.ghost', { href: P.keyUrl, target: '_blank', rel: 'noopener' }, icon('key'), t('ai.getkey')) : null;
    const panel = h('div.stack',
      h('p.prov-about', h('b', chosen === 'custom' ? t('ai.custom') : P.name), ' — ', t('ai.p.' + chosen)),
      steps.children.length ? steps : null,
      chosen === 'openrouter' ? h('div.stack', btn(t('ai.or.connect'), () => { save(); openrouterStart(); }, 'lamp'), h('p.sub.small.center', t('ai.or.or'))) : null,
      chosen === 'puter' ? null : keyLink,
      chosen === 'custom' ? h('label.field', h('span', t('ai.base')), base) : null,
      chosen === 'puter' ? null : h('label.field', h('span', chosen === 'custom' ? t('ai.key.optional') : t('ai.key')), key), chosen === 'puter' ? null : h('div', showKey),
      chosen === 'puter' && !cfg.keys?.puter ? null : h('label.field', h('span', t('ai.model')), model, h('small', t('ai.model.hint'))),
      chosen === 'custom' ? h('label', { style: { display: 'flex', gap: '10px', alignItems: 'center' } }, jsonToggle, t('ai.json')) : null,
      btn(chosen === 'puter' ? (cfg.keys?.puter ? t('ai.test') : t('ai.puter.connect')) : t('ai.test'), (e) => test(e.currentTarget), 'lamp w'),
      testState ? statusBox(testState.kind, testState.text) : null,
      backTo && testState?.kind === 'ok' ? btn(t('ai.backto'), () => go(backTo), 'lamp w', 'arrowNext') : null,
    );
    put(sec, h('h2', t('set.ai')), h('p.sub', t('ai.intro')),
      ready ? statusBox('ok', t('ai.on', { name: P.name, model: modelOf(cfg) })) : statusBox('', t('ai.off')),
      ready && !P.nokey && cfg.keys?.[chosen] ? h('p.sub.small', t('ai.key.here', { k: cfg.keys[chosen].slice(-4) })) : null,
      backTo && ready && testState?.kind !== 'ok' ? btn(t('ai.backto'), () => go(backTo), 'soft w', 'arrowNext') : null,
      list, panel,
      aiReady(cfg) ? btn(t('ai.disconnect'), () => { const c = loadAI(); c.provider = 'none'; if (chosen === 'puter') { c.keys = { ...c.keys, puter: '' }; try { window.puter?.auth?.signOut(); } catch { /* not loaded */ } } saveAI(c); cfg = c; testState = null; paint(); toast(t('ai.disconnected')); }, 'ghost') : null,
      logBox(), h('p.sub.small', t('ai.privacy')));
    return sec;
  }
  // What AI was asked lately and how it went: the first place to look when something seems stuck.
  function logBox() {
    const rows = aiLog();
    if (!rows.length) return null;
    const time = (at) => new Date(at).toLocaleTimeString(lang(), { hour: '2-digit', minute: '2-digit' });
    return h('details.ai-log', h('summary', t('ai.log')), h('div', rows.map((r) => h('div.qa',
      h('b', `${r.res === 'ok' ? '✅' : r.res === 'stopped' ? '⏹️' : '⚠️'} ${t('ai.task.' + r.task)} · ${t('ai.sec', { n: (r.ms / 1000).toFixed(1) })}`),
      h('span', `${time(r.at)} · ${PROVIDERS[r.provider]?.name || r.provider} · ${r.model}`),
      r.res === 'ok' ? null : h('span', (r.res === 'stopped' ? t('ai.log.stopped') : errorText({ code: r.res })) + (r.status ? ` HTTP ${r.status}.` : '') + (r.msg ? ' ' + r.msg : ''))))));
  }

  function accountBox() {
    if (!syncAvailable()) return h('section.paper.set-group', h('h2', t('set.account')), h('p.sub', t('sync.unavailable')));
    const s = syncState();
    const box = h('section.paper.set-group', h('h2', t('set.account')));
    if (s.user) {
      put(box, h('div.account', s.user.photo ? h('img', { src: s.user.photo, alt: '', referrerpolicy: 'no-referrer' }) : icon('user'), h('div', h('b', s.user.name || s.user.email), h('div.sub.small', s.user.email))),
        statusBox(s.status === 'error' ? 'bad' : 'ok', s.status === 'error' ? t('sync.error', { e: s.error }) : t('sync.on')),
        btn(t('sync.signout'), async () => { await signOut(); paint(); }, 'ghost'), btn(t('safe.t'), safetySheet, 'ghost', 'lock'));
    } else {
      put(box, h('p.sub', t('sync.text')), s.error ? statusBox('bad', t('sync.error', { e: s.error })) : null,
        btn(s.status === 'connecting' ? t('sync.connecting') : t('sync.signin'), async (e) => { e.currentTarget.disabled = true; try { await signIn(); } catch (err) { toast(t('sync.error', { e: err.code || err.message })); } paint(); }, 'lamp', 'cloud'), btn(t('safe.t'), safetySheet, 'ghost', 'lock'));
    }
    return box;
  }

  function dataBox() {
    const file = h('input', { type: 'file', accept: 'application/json,.json', hidden: true, onchange: async (e) => {
      const f = e.target.files?.[0]; if (!f) return;
      try { const n = store.importAll(await f.text()); toast(t('data.imported', { n })); } catch { toast(t('data.import.bad')); }
    } });
    return h('section.paper.set-group', h('h2', t('set.data')), h('p.sub', t('data.text')),
      h('div.row', btn(t('data.export'), () => download(new Blob([store.exportAll()], { type: 'application/json' }), `wish-and-tell-${new Date().toISOString().slice(0, 10)}.json`), 'ghost', 'download'), btn(t('data.import'), () => file.click(), 'ghost')), file,
      btn(t('data.wipe'), async () => { if (await confirmSheet(t('data.wipe.q'), t('data.wipe.t'), t('delete'), true)) { store.wipe(); go('#/'); } }, 'ghost', 'trash'),
      syncState().user ? btn(t('acc.del'), async (e) => {
        const b = e.currentTarget;
        if (!(await confirmSheet(t('acc.del') + '?', t('acc.del.t'), t('delete'), true))) return;
        b.disabled = true;
        try { await deleteAccount(); toast(t('acc.del.done')); go('#/'); } catch (err) { b.disabled = false; toast(t('sync.error', { e: err.code || err.message })); }
      }, 'ghost', 'trash') : null);
  }
  function aboutBox() {
    return h('section.paper.set-group', h('h2', t('set.about')), h('p', t('about.text', { name: BRAND.name })),
      h('p.sub.small', t('about.privacy')),
      h('div.row', h('a.btn.ghost', { href: BRAND.repo, target: '_blank', rel: 'noopener' }, 'GitHub'), h('a.btn.ghost', { href: BRAND.repo + '/blob/main/LICENSE', target: '_blank', rel: 'noopener' }, 'MIT')),
      h('p.sub.small', `${BRAND.name} ${BRAND.version}`));
  }
  function decksBox() {
    return h('section.paper.set-group', h('h2', t('decks.title')), h('p.sub', t('decks.text')), btn(t('set.decks.open'), () => go('#/decks'), 'ghost', 'cards'));
  }
  function paint() {
    root.replaceChildren(topbar(t('settings.title')), langBox(), aiBox(), accountBox(), decksBox(), themeBox(), dataBox(), aboutBox());
  }
  paint();
  if (section === 'ai' || backTo) setTimeout(() => document.getElementById('ai')?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 80);
  const off = onSync(() => paint());
  return { node: root, cleanup: off, title: t('settings.title'), keepScroll: section === 'ai' || !!backTo };
}
