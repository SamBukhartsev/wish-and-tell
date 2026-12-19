import { h, put } from '../util.js';
import { t, lang } from '../i18n.js';
import { changeLang } from '../lang.js';
import { store } from '../store.js';
import { topbar, icon, btn, chips, statusBox, errorText, toast, confirmSheet, langPill } from '../ui.js';
import { PROVIDERS, loadAI, saveAI, aiReady, modelOf, listModels, pickFreeModel, openrouterStart } from '../ai/providers.js';
import { aiPing } from '../ai/index.js';
import { syncAvailable, syncState, signIn, signOut, onSync } from '../sync.js';
import { download } from '../share.js';
import { go, rerender } from '../nav.js';
import { BRAND } from '../brand.js';

const ORDER = ['gemini', 'openrouter', 'openai', 'anthropic', 'groq', 'mistral', 'deepseek', 'xai', 'custom'];

export default function settings(section) {
  const root = h('div.screen');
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
        document.querySelectorAll('meta[name=theme-color]').forEach((m) => { m.setAttribute('content', dark ? '#24131C' : '#EFE5EA'); m.removeAttribute('media'); });
      }));
  }

  function aiBox() {
    const ready = aiReady(cfg) && cfg.provider === chosen;
    const sec = h('section.paper.set-group#ai');
    const P = PROVIDERS[chosen];
    const list = h('div.prov', ORDER.map((k) => h('button.pv', { type: 'button', 'aria-pressed': String(k === chosen), onclick: () => { chosen = k; models = []; testState = null; paint(); } },
      h('b', k === 'custom' ? t('ai.custom') : PROVIDERS[k].name), PROVIDERS[k].free ? h('span.badge', t('ai.free')) : null)));

    const key = h('input.inp', { type: 'password', autocomplete: 'off', spellcheck: 'false', placeholder: P.keyHint || t('ai.key.ph'), value: cfg.keys?.[chosen] || '', 'aria-label': t('ai.key') });
    const showKey = h('button.tool', { type: 'button', onclick: () => { key.type = key.type === 'password' ? 'text' : 'password'; } }, icon('eye'), t('ai.key.show'));
    const base = h('input.inp', { type: 'url', placeholder: 'https://…/v1', value: cfg.base || '', spellcheck: 'false' });
    const listId = 'models-' + chosen;
    const model = h('input.inp', { list: listId, spellcheck: 'false', value: cfg.models?.[chosen] || (P.models?.[0] || ''), placeholder: t('ai.model.ph') });
    const dl = h('datalist', { id: listId }, (models.length ? models : (P.models || []).map((id) => ({ id }))).map((m) => h('option', { value: typeof m === 'string' ? m : m.id }, typeof m === 'object' && m.free ? t('ai.free') : '')));
    const jsonToggle = h('input', { type: 'checkbox', checked: cfg.json !== false });

    const collect = () => {
      const c = loadAI();
      c.provider = chosen;
      c.keys = { ...c.keys, [chosen]: key.value.trim() };
      c.models = { ...c.models, [chosen]: model.value.trim() };
      if (chosen === 'custom') { c.base = base.value.trim(); c.json = jsonToggle.checked; }
      return c;
    };
    const save = () => { cfg = collect(); saveAI(cfg); };
    async function loadModels(b) {
      save(); b && (b.disabled = true);
      try { models = await listModels(cfg); if (chosen === 'openrouter' && !model.value) { const m = pickFreeModel(models); if (m) { cfg.models[chosen] = m; saveAI(cfg); } } testState = { kind: 'ok', text: t('ai.models.loaded', { n: models.length }) }; }
      catch (e) { testState = { kind: 'bad', text: errorText(e) }; }
      paint();
    }
    async function test(b) {
      save(); b.disabled = true; testState = { kind: '', text: t('ai.testing') }; paint();
      try { const r = await aiPing(lang()); testState = { kind: 'ok', text: t('ai.test.ok', { model: modelOf(cfg), ms: r.ms, hello: r.hello }) }; }
      catch (e) { testState = { kind: 'bad', text: errorText(e) + (e?.message && e.code !== 'network' ? ` (${String(e.message).slice(0, 140)})` : '') }; }
      paint();
    }
    const steps = h('ol.steps', (t('ai.steps.' + chosen) || '').split('|').filter((x) => x && x !== 'ai.steps.' + chosen).map((x) => h('li', x)));
    const keyLink = P.keyUrl ? h('a.btn.ghost', { href: P.keyUrl, target: '_blank', rel: 'noopener' }, icon('key'), t('ai.getkey')) : null;
    const panel = h('div.stack',
      h('p.prov-about', h('b', chosen === 'custom' ? t('ai.custom') : P.name), ' — ', t('ai.p.' + chosen)),
      steps.children.length ? steps : null,
      chosen === 'openrouter' ? h('div.stack', btn(t('ai.or.connect'), () => { save(); openrouterStart(); }, 'lamp'), h('p.sub.small.center', t('ai.or.or'))) : null,
      keyLink,
      chosen === 'custom' ? h('label.field', h('span', t('ai.base')), base) : null,
      h('label.field', h('span', chosen === 'custom' ? t('ai.key.optional') : t('ai.key')), key), h('div', showKey),
      h('label.field', h('span', t('ai.model')), model, dl, h('small', t('ai.model.hint'))),
      chosen === 'custom' ? h('label', { style: { display: 'flex', gap: '10px', alignItems: 'center' } }, jsonToggle, t('ai.json')) : null,
      h('div.row', btn(t('ai.models'), (e) => loadModels(e.currentTarget), 'ghost'), btn(t('ai.test'), (e) => test(e.currentTarget), 'lamp')),
      testState ? statusBox(testState.kind, testState.text) : null,
    );
    put(sec, h('h2', t('set.ai')), h('p.sub', t('ai.intro')),
      ready ? statusBox('ok', t('ai.on', { name: P.name, model: modelOf(cfg) })) : statusBox('', t('ai.off')),
      list, panel,
      aiReady(cfg) ? btn(t('ai.disconnect'), () => { const c = loadAI(); c.provider = 'none'; saveAI(c); cfg = c; testState = null; paint(); toast(t('ai.disconnected')); }, 'ghost') : null,
      h('p.sub.small', t('ai.privacy')));
    return sec;
  }

  function accountBox() {
    if (!syncAvailable()) return h('section.paper.set-group', h('h2', t('set.account')), h('p.sub', t('sync.unavailable')));
    const s = syncState();
    const box = h('section.paper.set-group', h('h2', t('set.account')));
    if (s.user) {
      put(box, h('div.account', s.user.photo ? h('img', { src: s.user.photo, alt: '', referrerpolicy: 'no-referrer' }) : icon('user'), h('div', h('b', s.user.name || s.user.email), h('div.sub.small', s.user.email))),
        statusBox(s.status === 'error' ? 'bad' : 'ok', s.status === 'error' ? t('sync.error', { e: s.error }) : t('sync.on')),
        btn(t('sync.signout'), async () => { await signOut(); paint(); }, 'ghost'));
    } else {
      put(box, h('p.sub', t('sync.text')), s.error ? statusBox('bad', t('sync.error', { e: s.error })) : null,
        btn(s.status === 'connecting' ? t('sync.connecting') : t('sync.signin'), async (e) => { e.currentTarget.disabled = true; try { await signIn(); } catch (err) { toast(t('sync.error', { e: err.code || err.message })); } paint(); }, 'lamp', 'cloud'));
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
      btn(t('data.wipe'), async () => { if (await confirmSheet(t('data.wipe.q'), t('data.wipe.t'), t('delete'), true)) { store.wipe(); go('#/'); } }, 'ghost', 'trash'));
  }
  function aboutBox() {
    return h('section.paper.set-group', h('h2', t('set.about')), h('p', t('about.text', { name: BRAND.name })),
      h('p.sub.small', t('about.privacy')),
      h('div.row', h('a.btn.ghost', { href: BRAND.repo, target: '_blank', rel: 'noopener' }, 'GitHub'), h('a.btn.ghost', { href: BRAND.repo + '/blob/main/LICENSE', target: '_blank', rel: 'noopener' }, 'MIT')),
      h('p.sub.small', `${BRAND.name} ${BRAND.version}`));
  }
  function paint() {
    root.replaceChildren(topbar(t('settings.title')), langBox(), aiBox(), accountBox(), themeBox(), dataBox(), aboutBox());
  }
  paint();
  if (section === 'ai') setTimeout(() => document.getElementById('ai')?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 80);
  const off = onSync(() => paint());
  return { node: root, cleanup: off, title: t('settings.title'), keepScroll: section === 'ai' };
}
