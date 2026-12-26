// Shared UI pieces: icons, sheets, toasts, form controls.
import { aiVia } from './ai/index.js';
import { h, put, svgEl } from './util.js';
import { t, LANGS, lang, langInfo } from './i18n.js';

const P = (d, extra = '') => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"${extra}>${d}</svg>`;
export const ICONS = {
  back: P('<path d="M15 5l-7 7 7 7"/>'),
  gift: P('<rect x="3" y="8" width="18" height="4" rx="1"/><path d="M12 8v13M19 12v9H5v-9"/><path d="M7.5 8a2.5 2.5 0 1 1 0-5C10 3 12 8 12 8s2-5 4.5-5a2.5 2.5 0 1 1 0 5"/>'),
  close: P('<path d="M6 6l12 12M18 6L6 18"/>'),
  gear: P('<circle cx="12" cy="12" r="3.2"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.9l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.9-.3 1.7 1.7 0 0 0-1 1.6V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.6 1.7 1.7 0 0 0-1.9.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.9 1.7 1.7 0 0 0-1.6-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.6-1.1 1.7 1.7 0 0 0-.3-1.9l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.9.3H9a1.7 1.7 0 0 0 1-1.6V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.6 1.7 1.7 0 0 0 1.9-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.9V9a1.7 1.7 0 0 0 1.6 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.6 1z"/>'),
  more: P('<circle cx="5" cy="12" r="1.4"/><circle cx="12" cy="12" r="1.4"/><circle cx="19" cy="12" r="1.4"/>'),
  check: P('<path d="M5 12.5l4.5 4.5L19 7.5"/>', ' stroke-width="3"'),
  heart: P('<path d="M12 20s-7-4.4-9-9a4.8 4.8 0 0 1 9-3 4.8 4.8 0 0 1 9 3c-2 4.6-9 9-9 9z"/>'),
  swap: P('<path d="M4 12a8 8 0 0 1 14-5.3L20 9M20 4v5h-5M20 12a8 8 0 0 1-14 5.3L4 15M4 20v-5h5"/>'),
  skip: P('<path d="M5 5l8 7-8 7zM17 5v14"/>'),
  lock: P('<rect x="5" y="11" width="14" height="10" rx="2.5"/><path d="M8 11V8a4 4 0 0 1 8 0v3"/>'),
  share: P('<path d="M12 15V3M7.5 7.5L12 3l4.5 4.5"/><path d="M5 12v7a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-7"/>'),
  print: P('<path d="M7 9V3h10v6M7 17H5a2 2 0 0 1-2-2v-4a2 2 0 0 1 2-2h14a2 2 0 0 1 2 2v4a2 2 0 0 1-2 2h-2"/><rect x="7" y="14" width="10" height="7" rx="1"/>'),
  copy: P('<rect x="8" y="8" width="12" height="12" rx="2.5"/><path d="M16 8V6a2 2 0 0 0-2-2H6a2 2 0 0 0-2 2v8a2 2 0 0 0 2 2h2"/>'),
  spark: P('<path d="M12 3l1.8 5.2L19 10l-5.2 1.8L12 17l-1.8-5.2L5 10l5.2-1.8z"/><path d="M19 16l.8 2.2L22 19l-2.2.8L19 22l-.8-2.2L16 19l2.2-.8z"/>'),
  user: P('<circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/>'),
  two: P('<circle cx="8.5" cy="8" r="3.4"/><circle cx="16.5" cy="9" r="3"/><path d="M2.5 20a6 6 0 0 1 12 0M14 15.2A5 5 0 0 1 21.5 20"/>'),
  mirror: P('<circle cx="12" cy="10" r="6.5"/><path d="M12 16.5V21M8.5 21h7M9.5 7.5a3.5 3.5 0 0 1 3-1.5"/>'),
  eye: P('<path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>'),
  cards: P('<rect x="3" y="6" width="12" height="16" rx="2.5" transform="rotate(-8 9 14)"/><rect x="9" y="3" width="12" height="16" rx="2.5"/>'),
  link: P('<path d="M10 14a4.5 4.5 0 0 0 6.4 0l3-3a4.5 4.5 0 0 0-6.4-6.4l-1 1"/><path d="M14 10a4.5 4.5 0 0 0-6.4 0l-3 3a4.5 4.5 0 0 0 6.4 6.4l1-1"/>'),
  qr: P('<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><path d="M14 14h3v3h-3zM18 18h3v3M21 14v1"/>'),
  info: P('<circle cx="12" cy="12" r="9"/><path d="M12 11v6M12 7.5v.5"/>'),
  ok: P('<circle cx="12" cy="12" r="9"/><path d="M8 12.5l2.8 2.8L16 10"/>'),
  warn: P('<path d="M12 3l10 18H2z"/><path d="M12 10v5M12 18v.5"/>'),
  trash: P('<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/>'),
  key: P('<circle cx="8" cy="15" r="4.5"/><path d="M11.5 12L20 3.5M16 7.5l2.5 2.5M14 9.5l2 2"/>'),
  cloud: P('<path d="M7 18a4.5 4.5 0 0 1-.6-9 6 6 0 0 1 11.6 1.5A3.8 3.8 0 0 1 17.5 18z"/>'),
  globe: P('<circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18"/>'),
  pen: P('<path d="M4 20h4L19 9a2.8 2.8 0 0 0-4-4L4 16z"/>'),
  plus: P('<path d="M12 5v14M5 12h14"/>'),
  arrowNext: P('<path d="M9 5l7 7-7 7"/>'),
  download: P('<path d="M12 4v11M7.5 10.5L12 15l4.5-4.5M5 20h14"/>'),
  down: P('<path d="M6 9l6 6 6-6"/>'),
};
export const icon = (name, cls) => { const e = svgEl(ICONS[name] || ICONS.info); if (cls) e.classList.add(cls); return e; };

export function iconBtn(name, label, onclick, cls = '') {
  return h('button.ib' + (cls ? '.' + cls : ''), { type: 'button', 'aria-label': label, title: label, onclick }, icon(name));
}
export function btn(label, onclick, kind = 'lamp', ic, extra = {}) {
  return h('button.btn.' + String(kind).trim().split(/\s+/).join('.'), { type: 'button', onclick, ...extra }, ic ? icon(ic) : null, label);
}
export function topbar(title, { back = '#/', actions = [] } = {}) {
  return h('header.top', back ? iconBtn('back', t('back'), () => (typeof back === 'function' ? back() : (location.hash = back)), 'flip') : h('span', { style: { width: '46px' } }), h('div.ttl', title || ''), ...(actions.length ? actions : [h('span', { style: { width: '46px' } })]));
}

let toastT = null;
export function toast(msg, ms = 2600) {
  document.querySelector('.toast')?.remove();
  const el = h('div.toast', { role: 'status', 'aria-live': 'polite' }, h('div', msg));
  document.body.append(el);
  clearTimeout(toastT); toastT = setTimeout(() => el.remove(), ms);
}

export function sheet(content, { onClose } = {}) {
  const close = () => { if (!bg.isConnected) return; bg.remove(); document.removeEventListener('keydown', esc); window.removeEventListener('hashchange', close); onClose?.(); };
  const esc = (e) => { if (e.key === 'Escape') close(); };
  const box = h('div.sheet', { role: 'dialog', 'aria-modal': 'true' });
  const bg = h('div.sheet-bg', { onclick: (e) => { if (e.target === bg) close(); } }, box);
  put(box, typeof content === 'function' ? content(close) : content);
  document.body.append(bg);
  document.addEventListener('keydown', esc);
  window.addEventListener('hashchange', close); // a sheet belongs to the screen it was opened on
  setTimeout(() => box.querySelector('input,button')?.focus(), 30);
  return close;
}
export function confirmSheet(title, text, okLabel, danger = false) {
  return new Promise((res) => {
    let done = false;
    const close = sheet((c) => h('div.stack', h('h2', title), text ? h('p.sub', text) : null,
      h('div.row', btn(t('cancel'), () => { done = true; c(); res(false); }, 'ghost'), btn(okLabel, () => { done = true; c(); res(true); }, danger ? 'lamp' : 'lamp'))), { onClose: () => { if (!done) res(false); } });
    void close;
  });
}
export function menuSheet(title, items) {
  sheet((close) => h('div.stack', title ? h('h2', title) : null, h('div.menu', items.filter(Boolean).map((it) => h('button' + (it.danger ? '.danger' : ''), { type: 'button', onclick: () => { close(); it.run(); } }, it.icon ? icon(it.icon) : null, it.label)))));
}

// Single choice behaves like radio buttons (a second tap keeps the choice); multi choice toggles.
export function chips(list, value, onChange, { multi = false, cls = '' } = {}) {
  const box = h('div.chips' + (cls ? '.' + cls : ''), { role: multi ? 'group' : 'radiogroup' });
  let cur = value;
  const on = (v) => (multi ? cur.includes(v) : cur === v);
  const paint = () => box.querySelectorAll('.chip').forEach((b) => b.setAttribute(multi ? 'aria-pressed' : 'aria-checked', String(on(b.dataset.v))));
  for (const [v, label] of list) {
    box.append(h('button.chip', { type: 'button', role: multi ? null : 'radio', 'data-v': v, onclick: () => {
      if (multi) cur = cur.includes(v) ? cur.filter((x) => x !== v) : [...cur, v];
      else { if (cur === v) return; cur = v; }
      paint(); onChange(cur);
    } }, label));
  }
  paint();
  return box;
}
// A label element would forward taps on its text to the first button inside, so groups of chips get a div.
export function field(label, input, hint) {
  const control = input instanceof HTMLInputElement || input instanceof HTMLSelectElement || input instanceof HTMLTextAreaElement;
  return control ? h('label.field', h('span', label), input, hint ? h('small', hint) : null)
    : h('div.field', { role: 'group', 'aria-label': label }, h('span', label), input, hint ? h('small', hint) : null);
}
export const input = (props = {}) => h('input.inp', { type: 'text', autocomplete: 'off', ...props });
export function waitBox(text) { return h('div.wait', h('span.dots', h('i'), h('i'), h('i')), h('p', text)); }
export function statusBox(kind, text, extra) { return h('div.status.' + kind, icon(kind === 'ok' ? 'ok' : kind === 'bad' ? 'warn' : 'info'), h('div', text, extra || null)); }
// AI at work: which service and model, how many seconds so far, and a way to stop. state() → { t0, model }, read every second.
export function aiWait(text, state, stop) {
  const line = h('small.ai-line');
  const box = h('div.status.ai-wait', { role: 'status' }, icon('spark'), h('div', h('span', text), line), stop ? btn(t('ai.stop'), (e) => { e.currentTarget.disabled = true; stop(); }, 'ghost') : null);
  let seen = false;
  const tick = () => {
    if (box.isConnected) seen = true; else if (seen) { clearInterval(timer); return; }
    const s = state();
    line.textContent = [aiVia(s.model), s.t0 ? t('ai.sec', { n: Math.max(0, Math.round((Date.now() - s.t0) / 1000)) }).replace(' ', '\u00a0') : ''].filter(Boolean).join(' · ');
  };
  const timer = setInterval(tick, 1000); tick();
  return box;
}
// Repaint now, or once the person has finished typing.
export function whenCalm(root, fn) {
  const a = document.activeElement;
  if (a && root.contains(a) && a.matches('input,textarea,select')) a.addEventListener('blur', () => setTimeout(() => whenCalm(root, fn), 250), { once: true });
  else fn();
}
// An AI error people can act on: the plain reason, the technical details folded away, and the two ways forward.
export function errorBox(e, retry, intro) {
  const tech = [e?.provider, e?.model, e?.status ? 'HTTP ' + e.status : '', e?.code, String(e?.message || '').slice(0, 300)].filter(Boolean).join(' · ');
  const back = encodeURIComponent(location.hash || '#/');
  return h('div.err-box', { role: 'alert' },
    h('div.err-h', icon('warn'), h('p', intro ? h('b', intro + ' ') : null, errorText(e))),
    h('div.err-act', retry ? btn(t('ai.err.retry'), retry, 'ghost', 'swap') : null, btn(t('ai.err.settings'), () => { location.hash = '#/settings/ai?back=' + back; }, 'ghost', 'gear')),
    tech ? h('details', h('summary', t('ai.err.details')), h('code', tech)) : null);
}
export function errorText(e) {
  const code = e?.code || (e instanceof Error ? 'bug' : 'server');
  return t('ai.err.' + code) !== 'ai.err.' + code ? t('ai.err.' + code) : t('ai.err.server');
}

// Where the answers live and who can open them, in plain words.
export function safetySheet() {
  sheet((close) => h('div.stack', h('h2', t('safe.t')),
    h('ul.acc-list', [['🔑', 'safe.1'], ['☁️', 'safe.2'], ['👤', 'safe.3'], ['🔗', 'safe.4'], ['✨', 'safe.5'], ['🗑️', 'safe.6']].map(([e, k]) => h('li', h('span', { 'aria-hidden': 'true' }, e), t(k)))),
    btn(t('play.done'), close, 'soft w')));
}

// Language picker: a pill with the current language that opens the full list.
export function langPill(onPick, cls = '') {
  return h('button.lang-pill' + (cls ? '.' + cls : ''), { type: 'button', 'aria-haspopup': 'dialog', 'aria-label': `${t('set.lang')}: ${langInfo().name}`, onclick: () => pickLanguage(onPick) },
    icon('globe'), h('span', { lang: lang() }, langInfo().name), icon('down'));
}
export function pickLanguage(onPick) {
  sheet((close) => h('div.stack', h('h2', t('set.lang')),
    h('div.lang-list', { role: 'listbox', 'aria-label': t('set.lang') }, LANGS.map((l) => h('button.lang-row', {
      type: 'button', role: 'option', 'aria-selected': String(l.code === lang()), onclick: async () => { close(); await onPick(l.code); },
    }, h('b', { lang: l.code }, l.name), h('small', { lang: 'en', dir: 'ltr' }, l.en), l.code === lang() ? icon('check') : null)))));
}

// A coloured block with an emoji badge: used where several kinds of content follow each other.
export function block(emoji, tone, title, count, ...kids) {
  return h('section.paper.stack.blk', { 'data-tone': tone }, h('header.blk-h', h('span.blk-ic', { 'aria-hidden': 'true' }, emoji), h('h3', title), count ? h('span.blk-n', String(count)) : null), ...kids);
}
