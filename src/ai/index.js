// High-level AI tasks with validation and graceful fallback to the offline engine.
import { chat, aiLog, loadAI, aiReady, AIError, PROVIDERS, modelOf, listModels } from './providers.js';
import * as PR from './prompts.js';
import { customQuestion } from '../engine.js';
import { CATALOG, sanitizeTraits } from '../avatar.js';
import { clean } from '../util.js';

export { aiLog, aiReady, loadAI, AIError };
export const aiVia = (model) => { const c = loadAI(); return [PROVIDERS[c.provider]?.name, model].filter(Boolean).join(' · '); };
export const aiName = () => { const c = loadAI(); return aiReady(c) ? `${PROVIDERS[c.provider].name} · ${modelOf(c)}` : ''; };

// Connection check without spending tokens: listing the models proves the key works and shows what it can use.
export async function aiCheck() {
  const cfg = loadAI();
  const t0 = performance.now();
  const list = await listModels(cfg);
  return { list, ms: Math.round(performance.now() - t0) };
}

// Pull the first JSON object out of a model reply.
export function parseJSON(text) {
  let s = String(text || '').trim();
  s = s.replace(/^```(?:json)?\s*/i, '').replace(/```\s*$/i, '');
  const a = s.indexOf('{'), b = s.lastIndexOf('}');
  if (a < 0 || b < a) throw new AIError('parse', 'no json');
  let body = s.slice(a, b + 1);
  try { return JSON.parse(body); } catch { /* try a light repair */ }
  body = body.replace(/,\s*([}\]])/g, '$1').replace(/[\u201C\u201D]/g, '"');
  try { return JSON.parse(body); } catch { throw new AIError('parse', 'bad json'); }
}

// One JSON task. chat() handles slow, busy and failing models within the time limit; check() rejects useless answers.
function task(name, prompt, { signal, maxTokens, temperature, tier = 'smart', timeout, hedge, check, onModel } = {}) {
  const cfg = loadAI();
  if (!aiReady(cfg)) return Promise.reject(new AIError('none', 'AI is not connected'));
  const parse = (text) => { const r = parseJSON(text); if (check && !check(r)) throw new AIError('parse', 'incomplete answer'); return r; };
  return chat(cfg, { ...prompt, task: name, json: true, maxTokens, temperature, signal, tier, timeout, hedge, parse, onModel });
}
// The portrait must appear while the person is still looking at it: the quick model first, 40 s at most.
const QUICK = { tier: 'fast', timeout: 40000, hedge: 12000 };

const OK_Q = (q) => q && typeof (q.q ?? q.text) === 'string' && Array.isArray(q.options || q.opts) && (q.options || q.opts).length >= 3;

export async function aiFollowups(game, n, lang, opts) {
  const r = await task('q', PR.followups(game, n, lang), { temperature: 0.95, maxTokens: 1200, tier: 'fast', timeout: 25000, ...opts });
  return (r.questions || []).filter(OK_Q).slice(0, n).map((q) => customQuestion(q, 'ai')).filter((q) => q.opts.length >= 3);
}
export async function aiGifts(game, lang, currency, pid, opts) {
  // The chosen model has a head start of 20 s; after that the quick one works alongside, and the first answer wins.
  const r = await task('gifts', PR.gifts(game, lang, currency, pid), { maxTokens: 5000, temperature: 0.8, timeout: 75000, hedge: 20000, check: (x) => x.themes?.length || x.concrete?.length, ...opts });
  const num = (v) => (typeof v === 'number' ? v : parseFloat(String(v).replace(/[^\d.,]/g, '').replace(',', '.')));
  return {
    currency: String(r.currency || currency).toUpperCase().slice(0, 3),
    portrait: clean(r.portrait, 600),
    concrete: (r.concrete || []).slice(0, 16).map((i) => ({ name: clean(i.name, 160), price: num(i.price), type: ['thing', 'experience', 'diy'].includes(i.type) ? i.type : 'thing', from: clean(i.from, 160), note: clean(i.note, 220) })).filter((i) => i.name),
    themes: (r.themes || []).slice(0, 8).map((t) => ({ title: clean(t.title, 80), why: clean(t.why, 240), ideas: (t.ideas || []).slice(0, 6).map((i) => ({ name: clean(i.name, 140), price: num(i.price), type: ['thing', 'experience', 'diy'].includes(i.type) ? i.type : 'thing', note: clean(i.note, 220) })) })),
    sets: (r.sets || []).slice(0, 4).map((s) => ({ title: clean(s.title, 80), items: (s.items || []).slice(0, 5).map((i) => ({ name: clean(i.name, 140), price: num(i.price) })) })),
    together: (r.together || []).slice(0, 6).map((x) => (typeof x === 'string' ? { name: clean(x, 140) } : { name: clean(x.name, 140), note: clean(x.note, 200) })),
    avoid: (r.avoid || []).slice(0, 5).map((x) => clean(x, 160)),
    tips: (r.tips || []).slice(0, 6).map((x) => clean(x, 160)),
  };
}
export async function aiCharacter(game, pid, lang, fallbackTraits, opts) {
  const r = await task('portrait', PR.character(game, pid, lang), { ...QUICK, maxTokens: 1500, temperature: 0.85, check: (x) => x.title && x.about, ...opts });
  return { traits: sanitizeTraits(r, fallbackTraits), title: clean(r.title, 60).replace(/^[«"“]|[»"”]$/g, ''), about: clean(r.about, 420), src: 'ai' };
}
export async function aiPortrait(game, lang, fallbackTraits, opts) {
  const r = await task('portrait', PR.portrait(game, lang), { ...QUICK, maxTokens: 3000, temperature: 0.8, check: (x) => x.summary && x.about && x.fills?.length, ...opts });
  const L = (a, n, m = 160) => (Array.isArray(a) ? a : []).slice(0, n).map((x) => clean(x, m)).filter(Boolean);
  return {
    portrait: { summary: clean(r.summary, 700), fills: L(r.fills, 4), values: L(r.values, 4), wants: L(r.wants, 3), strengths: L(r.strengths, 4), reflect: L(r.reflect, 3, 200), step: clean(r.step, 200), wish: L(r.wish, 6) },
    avatar: { traits: sanitizeTraits(r, fallbackTraits), title: clean(r.title, 60).replace(/^[«"“]|[»"”]$/g, ''), about: clean(r.about, 420), src: 'ai' },
  };
}
export async function aiDeck(angle, topic, used, lang, surprise, opts) {
  const r = await task('q', PR.deck(angle, topic, used, lang, surprise), { maxTokens: 4000, temperature: 1, timeout: 75000, hedge: 25000, check: (x) => (x.questions || []).filter(OK_Q).length >= 5, ...opts });
  const qs = (r.questions || []).filter(OK_Q).slice(0, 10).map((q) => customQuestion(q, 'custom')).filter((q) => q.opts.length >= 3);
  if (qs.length < 5) throw new AIError('parse', 'too few');
  return { name: clean(r.name, 60) || angle, focus: clean(r.focus, 160) || angle, qs };
}
export async function aiDraw(game, pid, style, lang, { signal } = {}) {
  const cfg = loadAI();
  if (!aiReady(cfg)) throw new AIError('none', 'AI is not connected');
  // Drawing is long SVG text, not reasoning: the fast model writes it several times quicker and within free limits.
  const parse = (text) => { const i = text.indexOf('<svg'), j = text.lastIndexOf('</svg>'); if (i < 0 || j < i) throw new AIError('parse', 'no svg'); return text.slice(i, j + 6); };
  return chat(cfg, { ...PR.drawing(game, pid, style, lang), task: 'draw', maxTokens: 7000, temperature: 0.9, signal, timeout: 120000, tier: 'fast', parse });
}
// A real question to one model: a key can list models and still be unable to use them.
export async function aiPing(lang, model) {
  const cfg = loadAI();
  const t0 = performance.now();
  const r = await chat(cfg, { ...PR.ping(lang), task: 'test', json: true, maxTokens: 300, temperature: 0.2, timeout: 25000, tier: model && model === modelOf(cfg, 'fast') ? 'fast' : 'smart', only: model || '', parse: parseJSON });
  return { ok: !!r.ok, hello: clean(r.hello, 60), ms: Math.round(performance.now() - t0) };
}
export const TRAIT_KEYS = Object.keys(CATALOG);
