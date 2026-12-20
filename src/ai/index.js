// High-level AI tasks with validation and graceful fallback to the offline engine.
import { chat, loadAI, aiReady, AIError, PROVIDERS, modelOf, listModels } from './providers.js';
import * as PR from './prompts.js';
import { customQuestion } from '../engine.js';
import { CATALOG, sanitizeTraits } from '../avatar.js';
import { clean, sleep } from '../util.js';

export { aiReady, loadAI, AIError };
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

// One JSON task with a single, polite retry on short rate limits.
async function task(prompt, { signal, maxTokens, temperature, interactive = true, onWait, tier = 'smart', timeout } = {}) {
  const cfg = loadAI();
  if (!aiReady(cfg)) throw new AIError('none', 'AI is not connected');
  const run = () => chat(cfg, { ...prompt, json: true, maxTokens, temperature, signal, tier, ...(timeout ? { timeout } : {}) });
  try { return parseJSON(await run()); }
  catch (e) {
    if (e.code === 'quota' && interactive && e.retryAfter && e.retryAfter <= 25) {
      onWait?.(Math.ceil(e.retryAfter));
      await sleep(e.retryAfter * 1000 + 300);
      return parseJSON(await run());
    }
    if (e.code === 'parse') return parseJSON(await run()); // one more try for a clean reply
    throw e;
  }
}

const OK_Q = (q) => q && typeof (q.q ?? q.text) === 'string' && Array.isArray(q.options || q.opts) && (q.options || q.opts).length >= 3;

export async function aiFollowups(game, n, lang, opts) {
  const r = await task(PR.followups(game, n, lang), { ...opts, interactive: false, temperature: 0.95, maxTokens: 1200, tier: 'fast' });
  return (r.questions || []).filter(OK_Q).slice(0, n).map((q) => customQuestion(q, 'ai')).filter((q) => q.opts.length >= 3);
}
export async function aiGifts(game, lang, currency, pid, opts) {
  // The chosen model gets 75 s; if it's slower than that, the quick model finishes the job.
  const r = await task(PR.gifts(game, lang, currency, pid), { ...opts, maxTokens: 5000, temperature: 0.8, timeout: 75000 });
  if (!Array.isArray(r.themes) && !Array.isArray(r.concrete)) throw new AIError('parse', 'no themes');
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
  const r = await task(PR.character(game, pid, lang), { ...opts, temperature: 0.85 });
  return { traits: sanitizeTraits(r, fallbackTraits), title: clean(r.title, 60).replace(/^[«"“]|[»"”]$/g, ''), about: clean(r.about, 420), src: 'ai' };
}
export async function aiPortrait(game, lang, fallbackTraits, opts) {
  const r = await task(PR.portrait(game, lang), { ...opts, maxTokens: 3000, temperature: 0.8 });
  const L = (a, n, m = 160) => (Array.isArray(a) ? a : []).slice(0, n).map((x) => clean(x, m)).filter(Boolean);
  return {
    portrait: { summary: clean(r.summary, 700), fills: L(r.fills, 4), values: L(r.values, 4), wants: L(r.wants, 3), strengths: L(r.strengths, 4), reflect: L(r.reflect, 3, 200), step: clean(r.step, 200), wish: L(r.wish, 6) },
    avatar: { traits: sanitizeTraits(r, fallbackTraits), title: clean(r.title, 60).replace(/^[«"“]|[»"”]$/g, ''), about: clean(r.about, 420), src: 'ai' },
  };
}
export async function aiDeck(angle, topic, used, lang, surprise, opts) {
  const r = await task(PR.deck(angle, topic, used, lang, surprise), { ...opts, maxTokens: 4000, temperature: 1 });
  const qs = (r.questions || []).filter(OK_Q).slice(0, 10).map((q) => customQuestion(q, 'custom')).filter((q) => q.opts.length >= 3);
  if (qs.length < 5) throw new AIError('parse', 'too few');
  return { name: clean(r.name, 60) || angle, focus: clean(r.focus, 160) || angle, qs };
}
export async function aiDraw(game, pid, style, lang, { signal } = {}) {
  const cfg = loadAI();
  if (!aiReady(cfg)) throw new AIError('none', 'AI is not connected');
  // Drawing is long SVG text, not reasoning: the fast model writes it several times quicker and within free limits.
  const text = await chat(cfg, { ...PR.drawing(game, pid, style, lang), maxTokens: 7000, temperature: 0.9, signal, timeout: 120000, tier: 'fast' });
  const i = text.indexOf('<svg'), j = text.lastIndexOf('</svg>');
  if (i < 0 || j < i) throw new AIError('parse', 'no svg');
  return text.slice(i, j + 6);
}
export async function aiPing(lang) {
  const cfg = loadAI();
  const t0 = performance.now();
  const r = parseJSON(await chat(cfg, { ...PR.ping(lang), json: true, maxTokens: 200, temperature: 0.2, timeout: 45000, tier: 'fast' }));
  return { ok: !!r.ok, hello: clean(r.hello, 60), ms: Math.round(performance.now() - t0) };
}
export const TRAIT_KEYS = Object.keys(CATALOG);
