// Languages, UI strings and access to the built-in content.
import { gfx, fill, plural } from './util.js';

// Ordered by number of speakers worldwide; English first because it is the default.
// name: how the language calls itself; en: its English name; ai: what the AI is asked to write in.
export const LANGS = [
  { code: 'en', name: 'English', en: 'English', ai: 'English' },
  { code: 'zh', name: '简体中文', en: 'Chinese (Simplified)', ai: 'Simplified Chinese' },
  { code: 'hi', name: 'हिन्दी', en: 'Hindi', ai: 'Hindi' },
  { code: 'es', name: 'Español', en: 'Spanish', ai: 'Spanish' },
  { code: 'ar', name: 'العربية', en: 'Arabic', ai: 'Modern Standard Arabic', rtl: true },
  { code: 'fr', name: 'Français', en: 'French', ai: 'French' },
  { code: 'bn', name: 'বাংলা', en: 'Bengali', ai: 'Bengali' },
  { code: 'pt', name: 'Português', en: 'Portuguese', ai: 'Brazilian Portuguese' },
  { code: 'ru', name: 'Русский', en: 'Russian', ai: 'Russian' },
  { code: 'id', name: 'Bahasa Indonesia', en: 'Indonesian', ai: 'Indonesian' },
  { code: 'ur', name: 'اردو', en: 'Urdu', ai: 'Urdu', rtl: true },
  { code: 'de', name: 'Deutsch', en: 'German', ai: 'German' },
  { code: 'ja', name: '日本語', en: 'Japanese', ai: 'Japanese' },
  { code: 'mr', name: 'मराठी', en: 'Marathi', ai: 'Marathi' },
  { code: 'vi', name: 'Tiếng Việt', en: 'Vietnamese', ai: 'Vietnamese' },
  { code: 'tr', name: 'Türkçe', en: 'Turkish', ai: 'Turkish' },
  { code: 'he', name: 'עברית', en: 'Hebrew', ai: 'Hebrew', rtl: true },
];
const CODES = LANGS.map((l) => l.code);

let cur = 'en';
const ui = {}; const content = {};

export const hasLang = (c) => CODES.includes(c);
export const lang = () => cur;
export const langInfo = (c = cur) => LANGS.find((l) => l.code === c) || LANGS[0];
export const isRtl = () => !!langInfo().rtl;

async function loadOne(code) {
  if (!ui[code]) {
    const [u, c] = await Promise.all([import(`./data/ui/${code}.js`), import(`./data/content/${code}.js`)]);
    ui[code] = u.default; content[code] = c.default;
  }
}
export async function setLang(code) {
  if (!CODES.includes(code)) code = 'en';
  await Promise.all([loadOne('en'), loadOne(code)]);
  cur = code;
  document.documentElement.lang = code;
  document.documentElement.dir = isRtl() ? 'rtl' : 'ltr';
}
// Content of another language (used when a game was started in a different language).
export async function ensureLang(code) { if (CODES.includes(code)) await loadOne(code); }

// t('key', {n, g, name...}) — UI string with plural forms, gender templates and {params}.
export function t(key, p = {}, code = cur) {
  let s = ui[code]?.[key] ?? ui.en?.[key];
  if (s == null) return key;
  if (typeof s === 'object') s = plural(p.n ?? 0, s, code);
  return fill(gfx(s, p.g), p);
}

const C = (code) => content[code] || content.en;
const pickC = (code, path) => {
  const get = (o) => path.reduce((a, k) => (a == null ? a : a[k]), o);
  return get(C(code)) ?? get(content.en);
};

// Question text in a language, gender-resolved.
export function qText(id, g, code = cur) {
  const r = pickC(code, ['q', id]);
  if (!r) return null;
  return { text: gfx(r[0], g), opts: r[1].map((o) => gfx(o, g)), talk: r[2] ? gfx(r[2], g) : '' };
}
export const deckName = (id, code = cur) => pickC(code, ['decks', id])?.[0] || id;
export const deckAbout = (id, code = cur) => pickC(code, ['decks', id])?.[1] || '';
export const tagLabel = (tag, code = cur) => pickC(code, ['tags', tag]) || tag;
export const valueLabel = (v, code = cur) => pickC(code, ['values', v]) || v;
export const giftsFor = (tag, code = cur) => pickC(code, ['gifts', tag]) || [];
export const clueFor = (id, k, code = cur) => pickC(code, ['clues', id])?.[k] || '';
export const togetherFor = (tag, code = cur) => pickC(code, ['together', tag]) || [];
export function titleFor(tag, g, code = cur) {
  const a = pickC(code, ['titles', tag]) || [''];
  const i = g === 'm' ? 0 : g === 'f' ? 1 : 2;
  return a[Math.min(i, a.length - 1)];
}
export const aboutT = (k, p, g, code = cur) => fill(gfx(pickC(code, ['about', k]) || '', g), p);
export const reflectFor = (v, g, code = cur) => (pickC(code, ['reflect', v]) || []).map((s) => gfx(s, g));
export const stepFor = (tag, g, code = cur) => gfx(pickC(code, ['steps', tag]) || '', g);
export const clarifyList = (code = cur) => pickC(code, ['clarify']) || [];
export const angles = (code = cur) => pickC(code, ['angles']) || [];
// The same prompts for someone answering alone: "remember", not "tell".
export const soloTalk = (id, g, code = cur) => gfx(pickC(code, ['solo', id]) || '', g);
export const talkGeneric = (g, code = cur) => (pickC(code, ['talk']) || []).map((s) => gfx(s, g));
