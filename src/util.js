// Small helpers shared by every module. No dependencies.

export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

// h('div.card#id', {onclick, attrs...}, ...children) — tiny DOM builder.
// Strings are always inserted as text, never as HTML.
export function h(tag, props, ...kids) {
  if (props == null || typeof props !== 'object' || props instanceof Node || Array.isArray(props)) {
    if (props != null) kids.unshift(props);
    props = {};
  }
  tag = String(tag).trim().replace(/\s+/g, '.').replace(/\.{2,}/g, '.').replace(/[.#]+$/, '');
  const m = /^([a-z0-9-]*)((?:[.#][\w-]+)*)$/i.exec(tag) || [];
  const el = document.createElement(m[1] || 'div');
  (m[2] || '').replace(/([.#])([\w-]+)/g, (_, k, v) => {
    if (k === '.') el.classList.add(v); else el.id = v;
  });
  for (const [k, v] of Object.entries(props)) {
    if (v == null || v === false) continue;
    if (k.startsWith('on') && typeof v === 'function') el.addEventListener(k.slice(2).toLowerCase(), v);
    else if (k === 'class') el.className += (el.className ? ' ' : '') + v;
    else if (k === 'style' && typeof v === 'object') for (const [sk, sv] of Object.entries(v)) { if (sv == null) continue; if (sk.startsWith('--')) el.style.setProperty(sk, sv); else el.style[sk] = sv; }
    else if (k === 'html') el.innerHTML = v; // only for trusted, app-authored markup (icons, sanitized svg)
    else if (k === 'value') el.value = v;
    else if (k === 'checked') el.checked = !!v;
    else if (v === true) el.setAttribute(k, '');
    else el.setAttribute(k, v);
  }
  append(el, kids);
  return el;
}
function append(el, kids) {
  for (const k of kids.flat(Infinity)) {
    if (k == null || k === false) continue;
    el.append(k instanceof Node ? k : document.createTextNode(String(k)));
  }
}
// Appends children, skipping null/false and flattening arrays (unlike the native append).
export const put = (el, ...kids) => { append(el, kids); return el; };
export const svgEl = (markup) => { const t = document.createElement('template'); t.innerHTML = markup.trim(); return t.content.firstElementChild; };

export const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
export const uid = (n = 10) => {
  const a = new Uint8Array(n); crypto.getRandomValues(a);
  return [...a].map((b) => 'abcdefghijkmnpqrstuvwxyz23456789'[b % 32]).join('');
};
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export function debounce(fn, ms) { let t; return (...a) => { clearTimeout(t); t = setTimeout(() => fn(...a), ms); }; }

// Deterministic random from a string seed (mulberry32 on a string hash).
export function hashStr(s) { let h = 2166136261; for (let i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
export function rng(seed) {
  let a = typeof seed === 'number' ? seed : hashStr(String(seed));
  return () => { a |= 0; a = (a + 0x6D2B79F5) | 0; let t = Math.imul(a ^ (a >>> 15), 1 | a); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
}
export function shuffle(arr, rand = Math.random) { const a = arr.slice(); for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(rand() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; } return a; }
export const pick = (arr, rand = Math.random) => arr[Math.floor(rand() * arr.length)];

// Gender templates: "{мог|могла|мог(ла)}" → by gender m / f / anything else.
export function gfx(text, gender) {
  if (!text || text.indexOf('{') < 0) return text || '';
  const i = gender === 'm' ? 0 : gender === 'f' ? 1 : 2;
  return text.replace(/\{([^{}]*\|[^{}]*)\}/g, (_, body) => { const p = body.split('|'); return p[i] ?? p[p.length - 1] ?? ''; });
}
// "{name}" style params
export const fill = (s, p = {}) => String(s ?? '').replace(/\{(\w+)\}/g, (m, k) => (p[k] != null ? p[k] : m));

// Russian / Hebrew / generic plural pickers: forms = [one, few, many]
export function plural(n, forms, lang) {
  if (forms && typeof forms === 'object' && !Array.isArray(forms)) {
    let cat = 'other';
    try { cat = new Intl.PluralRules(lang).select(n); } catch { /* old browser */ }
    return forms[cat] ?? forms.other ?? Object.values(forms)[0];
  }
  if (!Array.isArray(forms)) return forms;
  if (lang === 'ru') { const a = Math.abs(n) % 100, b = a % 10; if (a > 10 && a < 20) return forms[2]; if (b > 1 && b < 5) return forms[1]; if (b === 1) return forms[0]; return forms[2]; }
  return n === 1 ? forms[0] : (forms[2] ?? forms[1] ?? forms[0]);
}

// base64url + compression for share links
const b64 = (bytes) => { let s = ''; bytes.forEach((b) => { s += String.fromCharCode(b); }); return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, ''); };
const unb64 = (str) => { const s = atob(str.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((str.length + 3) % 4)); const a = new Uint8Array(s.length); for (let i = 0; i < s.length; i++) a[i] = s.charCodeAt(i); return a; };
export async function pack(obj) {
  const raw = new TextEncoder().encode(JSON.stringify(obj));
  if (typeof CompressionStream === 'function') {
    try {
      const cs = new Blob([raw]).stream().pipeThrough(new CompressionStream('deflate-raw'));
      const z = new Uint8Array(await new Response(cs).arrayBuffer());
      return 'z' + b64(z);
    } catch { /* fall through */ }
  }
  return 'j' + b64(raw);
}
export async function unpack(str) {
  if (!str || str.length > 60000) throw new Error('bad payload');
  const kind = str[0], bytes = unb64(str.slice(1));
  let raw = bytes;
  if (kind === 'z') {
    const ds = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('deflate-raw'));
    raw = new Uint8Array(await new Response(ds).arrayBuffer());
  } else if (kind !== 'j') throw new Error('bad payload');
  if (raw.length > 400000) throw new Error('too big');
  return JSON.parse(new TextDecoder().decode(raw));
}
export async function sha256(text) {
  const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return [...new Uint8Array(d)].map((b) => b.toString(16).padStart(2, '0')).join('');
}
export function b64urlBytes(bytes) { return b64(bytes); }

// Keep user/AI text short and printable before it reaches the UI or storage.
export function clean(s, max = 400) {
  return String(s ?? '').replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '').replace(/\s+/g, ' ').trim().slice(0, max);
}
export const fmtDate = (ts, lang) => { try { return new Date(ts).toLocaleDateString(lang, { day: 'numeric', month: 'short', year: 'numeric' }); } catch { return new Date(ts).toISOString().slice(0, 10); } };

export function copyText(text) {
  if (navigator.clipboard?.writeText) return navigator.clipboard.writeText(text);
  const ta = h('textarea', { style: { position: 'fixed', opacity: '0' } }); ta.value = text; document.body.append(ta); ta.select();
  try { document.execCommand('copy'); } finally { ta.remove(); }
  return Promise.resolve();
}
export const isTouch = () => matchMedia('(pointer: coarse)').matches;
