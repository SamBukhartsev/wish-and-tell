// Bring-your-own-key AI providers. Every call goes straight from the browser to the provider.
// Keys are stored only in this browser (localStorage), never synced.
import { sha256, b64urlBytes, sleep } from '../util.js';
import { BRAND } from '../brand.js';

export const PROVIDERS = {
  // No key at all: the person signs in to Puter once, and Puter covers their AI use (free starter credit, "user pays").
  puter: { name: 'Puter', kind: 'puter', free: true, nokey: true, keyUrl: 'https://puter.com' },
  gemini: { name: 'Google Gemini', kind: 'gemini', free: true, keyUrl: 'https://aistudio.google.com/apikey', models: ['gemini-flash-latest', 'gemini-flash-lite-latest'], keyHint: 'AIza…' },
  openrouter: { name: 'OpenRouter', kind: 'openai', base: 'https://openrouter.ai/api/v1', oauth: true, free: true, keyUrl: 'https://openrouter.ai/settings/keys', keyHint: 'sk-or-…' },
  openai: { name: 'OpenAI', kind: 'openai', base: 'https://api.openai.com/v1', keyUrl: 'https://platform.openai.com/api-keys', keyHint: 'sk-…' },
  anthropic: { name: 'Anthropic Claude', kind: 'anthropic', base: 'https://api.anthropic.com/v1', keyUrl: 'https://console.anthropic.com/settings/keys', models: ['claude-haiku-5-5', 'claude-sonnet-5-5', 'claude-opus-5-5'], keyHint: 'sk-ant-…' },
  groq: { name: 'Groq', kind: 'openai', base: 'https://api.groq.com/openai/v1', free: true, keyUrl: 'https://console.groq.com/keys', keyHint: 'gsk_…' },
  mistral: { name: 'Mistral', kind: 'openai', base: 'https://api.mistral.ai/v1', free: true, keyUrl: 'https://console.mistral.ai/api-keys', models: ['mistral-small-latest', 'mistral-medium-latest', 'mistral-large-latest'] },
  deepseek: { name: 'DeepSeek', kind: 'openai', base: 'https://api.deepseek.com', keyUrl: 'https://platform.deepseek.com/api_keys', models: ['deepseek-chat'] },
  xai: { name: 'xAI Grok', kind: 'openai', base: 'https://api.x.ai/v1', keyUrl: 'https://console.x.ai' },
  custom: { name: 'OpenAI-compatible', kind: 'openai', custom: true },
};

export class AIError extends Error {
  constructor(code, message, extra = {}) { super(message || code); this.code = code; Object.assign(this, extra); }
}

const KEY = 'wt:ai';
export function loadAI() {
  try { return { provider: 'none', keys: {}, models: {}, base: '', ...JSON.parse(localStorage.getItem(KEY) || '{}') }; } catch { return { provider: 'none', keys: {}, models: {}, base: '' }; }
}
export function saveAI(cfg) { try { localStorage.setItem(KEY, JSON.stringify(cfg)); } catch { /* storage full or blocked */ } }
export function aiReady(cfg = loadAI()) {
  const p = PROVIDERS[cfg.provider];
  if (!p) return false;
  if (p.custom) return !!(cfg.base && cfg.models?.custom);
  return !!cfg.keys?.[cfg.provider];  // for Puter this is just a 'signed in' mark
}
// Two tiers. "smart" (the person's choice) writes the end results: portrait, ideas, decks.
// "fast" asks the in-game follow-up questions, which happen often and must be quick and cheap.
const TIERS = {
  gemini: { smart: 'gemini-pro-latest', fast: 'gemini-flash-latest' },
  anthropic: { smart: 'claude-sonnet-5-5', fast: 'claude-haiku-5-5' },
  mistral: { smart: 'mistral-medium-latest', fast: 'mistral-small-latest' },
  deepseek: { smart: 'deepseek-chat', fast: 'deepseek-chat' },
};
const PREFS = {
  gemini: { smart: [/^gemini-pro-latest$/, /^gemini-[\d.]+-pro$/, /pro/], fast: [/^gemini-flash-latest$/, /^gemini-[\d.]+-flash$/, /flash/] },
  anthropic: { smart: [/sonnet/], fast: [/haiku/] },
  openai: { smart: [/^gpt-5(\.\d+)?$/, /^gpt-5(?!.*(mini|nano))/, /^gpt-4\.1$/, /^gpt-4o$/], fast: [/^gpt-5(\.\d+)?-mini$/, /mini/] },
  groq: { smart: [/gpt-oss-120b/, /llama-4-maverick/, /llama-3\.3-70b/, /qwen/], fast: [/gpt-oss-20b/, /llama-3\.1-8b/, /instant/] },
  mistral: { smart: [/^mistral-medium-latest$/, /^mistral-large-latest$/], fast: [/^mistral-small-latest$/] },
  xai: { smart: [/^grok-4(?!.*(fast|mini))/, /^grok/], fast: [/fast|mini/] },
  deepseek: { smart: [/deepseek-chat/], fast: [/deepseek-chat/] },
  // Puter bills the person's own credit, so prefer capable but inexpensive models.
  puter: { smart: [/(^|\/)gemini-[\d.]+-flash$/, /(^|\/)gpt-5(\.\d+)?-mini$/, /claude.*haiku/], fast: [/flash-lite$/, /(^|\/)gpt-5(\.\d+)?-nano$/, /(^|\/)gemini-[\d.]+-flash$/] },
};
const idOf = (m) => (typeof m === 'string' ? m : m.id);
// Choose the smart and fast models from what this key can actually use.
export function pickTiers(provider, list) {
  const ids = list.map(idOf);
  if (provider === 'openrouter') { const m = pickFreeModel(list) || ids[0] || ''; return { smart: m, fast: m }; }
  const find = (res) => { for (const re of res || []) { const hit = ids.filter((id) => re.test(id)).sort((a, b) => b.localeCompare(a, undefined, { numeric: true }))[0]; if (hit) return hit; } return ''; };
  const smart = find(PREFS[provider]?.smart) || TIERS[provider]?.smart || ids[0] || '';
  const fast = find(PREFS[provider]?.fast) || TIERS[provider]?.fast || smart;
  return { smart, fast };
}
export function modelOf(cfg, tier = 'smart') {
  const p = PROVIDERS[cfg.provider];
  const smart = cfg.models?.[cfg.provider] || TIERS[cfg.provider]?.smart || p?.models?.[0] || '';
  if (tier === 'smart' || p?.custom) return smart;
  const list = cfg.lists?.[cfg.provider];
  const fast = cfg.fast?.[cfg.provider] || (list?.length ? pickTiers(cfg.provider, list).fast : '') || TIERS[cfg.provider]?.fast || smart;
  return fast;
}

// ——— HTTP ———
function withTimeout(signal, ms) {
  const t = AbortSignal.timeout ? AbortSignal.timeout(ms) : null;
  if (!signal) return t;
  if (!t) return signal;
  return AbortSignal.any ? AbortSignal.any([signal, t]) : signal;
}
async function http(url, init, ms = 90000) {
  let res;
  try { res = await fetch(url, { ...init, signal: withTimeout(init.signal, ms) }); }
  catch (e) {
    if (e?.name === 'AbortError' || e?.name === 'TimeoutError') throw new AIError(init.signal?.aborted ? 'aborted' : 'timeout', 'timeout');
    throw new AIError('network', String(e?.message || e)); // offline, DNS or blocked by CORS
  }
  let body = null, text = '';
  try { text = await res.text(); }
  catch (e) { throw new AIError(e?.name === 'AbortError' || e?.name === 'TimeoutError' ? (init.signal?.aborted ? 'aborted' : 'timeout') : 'network', String(e?.message || e)); }
  try { body = text ? JSON.parse(text) : null; } catch { body = null; }
  if (!res.ok) {
    const msg = body?.error?.message || body?.error?.code || body?.message || text.slice(0, 300) || res.statusText;
    const retryAfter = parseRetry(res.headers.get('retry-after'), body);
    const lower = String(msg).toLowerCase();
    let code = 'server';
    if (res.status === 401 || res.status === 403 || /api key|apikey|unauthor|invalid.*key|permission/.test(lower)) code = 'key';
    if (res.status === 429 || /quota|rate.?limit|exhausted|too many/.test(lower)) code = 'quota';
    if (res.status === 404 || /not found|does not exist|unknown model|no such model|model_not_found|is not supported/.test(lower)) code = res.status === 401 ? 'key' : 'model';
    // Google's "exceeded your current quota, check your plan and billing" (429) is a limit, not an empty balance.
    if (res.status === 402 || body?.error?.code === 'insufficient_quota' || (res.status !== 429 && /insufficient|credit|billing|balance/.test(lower))) code = 'credits';
    if (res.status === 400 && code === 'server') code = 'bad';
    if (code === 'server' && (res.status === 503 || /overload|unavailable|try again later/.test(lower))) code = 'busy';
    throw new AIError(code, msg, { status: res.status, retryAfter, body });
  }
  return body;
}
function parseRetry(h, body) {
  if (h && !isNaN(+h)) return +h;
  const d = body?.error?.details?.find?.((x) => String(x['@type'] || '').includes('RetryInfo'))?.retryDelay;
  if (d) return parseFloat(d);
  return null;
}

// ——— Request log: what was asked, of which model, how long it took and how it ended. No answers, no keys. ———
const LOG = 'wt:ailog';
export function aiLog() { try { return JSON.parse(localStorage.getItem(LOG) || '[]'); } catch { return []; } }
function logCall(cfg, model, task, t0, e) {
  let msg = e && e.code !== 'stopped' ? String(e.message || '').slice(0, 200) : '';
  const key = cfg.keys?.[cfg.provider]; if (key && key.length > 6) msg = msg.split(key).join('…');
  const row = { at: Date.now(), task: task || '', provider: cfg.provider, model, ms: Math.round(performance.now() - t0), res: e ? e.code || 'server' : 'ok', status: e?.status || 0, msg };
  try { localStorage.setItem(LOG, JSON.stringify([row, ...aiLog()].slice(0, 20))); } catch { /* storage full */ }
}

// ——— One chat call ———
// A model that just failed is tried last for a while, so the next request doesn't wait for it again.
const cooling = new Map();
const isCool = (cfg, m) => (cooling.get(cfg.provider + '|' + m) || 0) > Date.now();
const noFree = (e) => /limit:\s*0\b/.test(e.message || ''); // this model isn't in the free plan at all
function cool(cfg, model, e) {
  const ms = { quota: noFree(e) ? 36e5 : Math.min(e.retryAfter || 300, 600) * 1000, model: 36e5, credits: 6e5, bad: 6e5, timeout: 18e4, busy: 6e4, server: 3e4 }[e.code];
  if (ms) cooling.set(cfg.provider + '|' + model, Date.now() + ms);
}
// Nothing another model or another try could fix.
const FATAL = ['key', 'auth', 'none', 'blocked'];
const AGAIN = ['server', 'busy', 'empty', 'parse', 'network', 'quota'];
// The whole request, with every retry, fits into o.timeout. If the first model is slow (o.hedge ms), the second one
// starts alongside and the first good answer wins. o.parse checks the answer: a malformed one counts as a failure.
export function chat(cfg, o) {
  const total = o.timeout || 60000, end = performance.now() + total;
  const smart = modelOf(cfg, 'smart'), fast = modelOf(cfg, 'fast');
  let order = o.only ? [o.only] : [...new Set(o.tier === 'fast' ? [fast, smart] : [smart, fast])].filter(Boolean);
  if (!order.length) order = [''];
  const sorted = () => order.slice().sort((x, y) => isCool(cfg, x) - isCool(cfg, y));
  const ctl = new AbortController();
  return new Promise((resolve, reject) => {
    let queue = sorted(), live = 0, again = false, settled = false, errs = [], hedge = 0, pause = 0;
    const running = new Map(); // model → start time
    const finish = (f, v, why = 'stopped') => {
      if (settled) return;
      settled = true;
      clearTimeout(hedge); clearTimeout(pause); clearTimeout(limit); o.signal?.removeEventListener('abort', onAbort);
      running.forEach((t0, m) => { const e = new AIError(why, why); logCall(cfg, m, o.task, t0, e); if (why === 'timeout' || (f === resolve && performance.now() - t0 > 10000)) cool(cfg, m, new AIError('timeout')); });
      ctl.abort(); f(v);
    };
    const onAbort = () => finish(reject, new AIError('aborted', 'aborted'));
    const limit = setTimeout(() => finish(reject, new AIError('timeout', `no answer in ${Math.round(total / 1000)} s`, { provider: cfg.provider, model: [...running.keys()].join(', ') }), 'timeout'), total);
    if (o.signal?.aborted) { onAbort(); return; }
    o.signal?.addEventListener('abort', onAbort);
    const fire = () => {
      clearTimeout(hedge);
      if (settled || !queue.length) return;
      const model = queue.shift(), t0 = performance.now();
      live++; running.set(model, t0); o.onModel?.(model);
      const tier = model === fast && (o.tier === 'fast' || model !== smart) ? 'fast' : 'smart';
      Promise.resolve().then(() => chatWith(cfg, model, { ...o, signal: ctl.signal, timeout: total }, tier)).then((text) => (o.parse ? o.parse(text) : text)).then((v) => {
        if (settled) return;
        running.delete(model); logCall(cfg, model, o.task, t0); cooling.delete(cfg.provider + '|' + model); finish(resolve, v);
      }, (e) => {
        if (settled) return;
        live--; running.delete(model);
        if (!(e instanceof AIError)) e = new AIError('server', String(e?.message || e));
        e.model ||= model; e.provider ||= cfg.provider; errs.push([model, e]);
        logCall(cfg, model, o.task, t0, e); cool(cfg, model, e);
        if (FATAL.includes(e.code)) { finish(reject, e); return; }
        if (queue.length) { fire(); return; }
        if (live) return; // the other model is still working
        // Both failed: try again those that may recover soon, and tell the person about the failure that matters.
        const pauseOf = (x) => (!AGAIN.includes(x.code) || noFree(x) ? Infinity : x.code === 'quota' ? (x.retryAfter ? x.retryAfter * 1000 + 300 : Infinity) : 1500);
        const round = errs.splice(0).sort((x, y) => pauseOf(x[1]) - pauseOf(y[1])), wait = pauseOf(round[0][1]);
        if (!again && performance.now() + wait + 5000 < end) { again = true; queue = round.filter(([, x]) => pauseOf(x) <= wait).map(([m]) => m); pause = setTimeout(fire, wait); return; }
        finish(reject, round[0][1]);
      });
      if (o.hedge && queue.length) hedge = setTimeout(fire, o.hedge);
    };
    fire();
  });
}
async function chatWith(cfg, model, o, tier) {
  try { return await chatRaw(cfg, model, o, tier); }
  catch (e) { if (e && typeof e === 'object') { e.model = e.model || model; e.provider = e.provider || cfg.provider; } throw e; }
}
async function chatRaw(cfg, model, { system, user, json = false, maxTokens = 2600, temperature = 0.9, signal, timeout = 90000 }, tier) {
  const p = PROVIDERS[cfg.provider];
  if (!p) throw new AIError('none', 'AI is not connected');
  const key = cfg.keys?.[cfg.provider] || '';
  if (p.kind === 'gemini') return gemini(key, model, { system, user, json, temperature, signal, timeout, tier, maxTokens });
  if (p.kind === 'puter') return puterChat(model, { system, user, maxTokens, temperature, timeout, signal });
  if (p.kind === 'anthropic') return anthropic(key, model, { system, user, maxTokens, temperature, signal, timeout });
  const base = (p.custom ? cfg.base : p.base).replace(/\/+$/, '');
  return openai(base, key, model, { system, user, json: json && cfg.json !== false, temperature, signal, timeout, extra: cfg.provider === 'openrouter' ? { 'HTTP-Referer': location.origin + location.pathname, 'X-Title': BRAND.name } : {} });
}

const thinkStep = new Map();
async function gemini(key, model, o) {
  const url = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`;
  const body = (level) => JSON.stringify({
    systemInstruction: { parts: [{ text: o.system }] },
    contents: [{ role: 'user', parts: [{ text: o.user }] }],
    // Thinking costs tokens and time: as little as the model allows.
    generationConfig: { temperature: o.temperature, ...(o.json ? { responseMimeType: 'application/json' } : {}), ...(level ? { thinkingConfig: { thinkingLevel: level } } : {}), ...(o.tier === 'fast' ? { maxOutputTokens: o.maxTokens + (level === 'minimal' ? 1024 : 6144) } : {}) },
  });
  // Not every model accepts every level (newer Flash ones refuse "minimal"): step up and remember what worked.
  const steps = ['minimal', 'low', ''];
  let data;
  for (let i = thinkStep.get(model) ?? (o.tier === 'fast' ? 0 : 1); ; i++) {
    try {
      data = await http(url, { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key }, body: body(steps[i]), signal: o.signal }, o.timeout);
      if (i > 0 && o.tier === 'fast') thinkStep.set(model, i);
      break;
    } catch (e) { if (e.status === 400 && /think/i.test(e.message) && i < 2) continue; throw e; }
  }
  const c = data?.candidates?.[0];
  if (!c) throw new AIError(data?.promptFeedback?.blockReason ? 'blocked' : 'empty', data?.promptFeedback?.blockReason || 'empty');
  const text = (c.content?.parts || []).filter((x) => !x.thought && typeof x.text === 'string').map((x) => x.text).join('');
  if (!text) throw new AIError(c.finishReason === 'SAFETY' ? 'blocked' : 'empty', c.finishReason || 'empty');
  return text;
}
async function anthropic(key, model, o) {
  const data = await http('https://api.anthropic.com/v1/messages', {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-api-key': key, 'anthropic-version': '2023-06-01', 'anthropic-dangerous-direct-browser-access': 'true' },
    body: JSON.stringify({ model, max_tokens: o.maxTokens, system: o.system, messages: [{ role: 'user', content: o.user }] }),
    signal: o.signal,
  }, o.timeout);
  const text = (data?.content || []).filter((x) => x.type === 'text').map((x) => x.text).join('');
  if (!text) throw new AIError('empty', data?.stop_reason || 'empty');
  return text;
}
async function openai(base, key, model, o) {
  const headers = { 'Content-Type': 'application/json', ...(key ? { Authorization: `Bearer ${key}` } : {}), ...o.extra };
  let opts = { temperature: true, json: o.json };
  for (let attempt = 0; attempt < 3; attempt++) {
    const payload = { model, messages: [{ role: 'system', content: o.system }, { role: 'user', content: o.user }] };
    if (opts.temperature) payload.temperature = o.temperature;
    if (opts.json) payload.response_format = { type: 'json_object' };
    try {
      const data = await http(`${base}/chat/completions`, { method: 'POST', headers, body: JSON.stringify(payload), signal: o.signal }, o.timeout);
      const m = data?.choices?.[0]?.message;
      let text = Array.isArray(m?.content) ? m.content.map((x) => x.text || '').join('') : (m?.content || '');
      if (!text && data?.error) throw new AIError('server', data.error.message || 'error');
      if (!text) throw new AIError('empty', data?.choices?.[0]?.finish_reason || 'empty');
      return text;
    } catch (e) {
      // Some models refuse optional parameters: drop them and try again.
      if (e.code === 'bad' || (e.code === 'server' && e.status === 400) || (e.code === 'model' && /response_format|json|temperature/i.test(e.message))) {
        if (opts.json && /response_format|json/i.test(e.message)) { opts.json = false; continue; }
        if (opts.temperature && /temperature/i.test(e.message)) { opts.temperature = false; continue; }
      }
      throw e;
    }
  }
  throw new AIError('bad', 'request rejected');
}

// ——— Puter: loaded only when someone chooses it ———
let puterLoad = null;
export function loadPuter() {
  if (window.puter?.ai) return Promise.resolve(window.puter);
  puterLoad ||= new Promise((res, rej) => {
    setTimeout(() => { if (!window.puter) puterLoad = null; rej(new AIError('network', 'puter did not load in 12 s')); }, 12000);
    const sc = document.createElement('script'); sc.src = 'https://js.puter.com/v2/'; sc.async = true;
    sc.onload = () => (window.puter ? res(window.puter) : rej(new AIError('network', 'puter did not load')));
    sc.onerror = () => { puterLoad = null; rej(new AIError('network', 'puter did not load')); };
    document.head.append(sc);
  });
  return puterLoad;
}
// Must run from a tap: opens Puter's sign-in window.
export async function puterSignIn() {
  const P = await loadPuter();
  if (!P.auth.isSignedIn()) await P.auth.signIn();
  return P.auth.isSignedIn();
}
function puterError(e) {
  const msg = String(e?.error?.message || e?.message || e || 'error');
  const low = msg.toLowerCase();
  const code = /insufficient|credit|funds|balance|limit|quota|usage/.test(low) ? 'quota' : /sign|auth|token|login/.test(low) ? 'auth' : /model/.test(low) && /not|unknown|unsupported/.test(low) ? 'model' : /timeout|timed out/.test(low) ? 'timeout' : 'server';
  return new AIError(code, msg);
}
async function puterChat(model, o) {
  const P = await loadPuter();
  if (!P.auth.isSignedIn()) throw new AIError('auth', 'Puter: not signed in');
  const opts = { max_tokens: o.maxTokens, temperature: o.temperature };
  if (model) opts.model = model;
  let r;
  try {
    r = await Promise.race([P.ai.chat([{ role: 'system', content: o.system }, { role: 'user', content: o.user }], opts), new Promise((_, rej) => { setTimeout(() => rej(new AIError('timeout', 'timeout')), o.timeout); o.signal?.addEventListener('abort', () => rej(new AIError('aborted', 'aborted'))); })]);
  } catch (e) { throw e instanceof AIError ? e : puterError(e); }
  if (r?.error) throw puterError(r);
  const c = r?.message?.content;
  const text = Array.isArray(c) ? c.map((x) => x?.text || '').join('') : typeof c === 'string' ? c : '';
  if (!text) throw new AIError('empty', r?.finish_reason || 'empty');
  return text;
}

// ——— Model lists ———
const SKIP = /(embed|tts|audio|realtime|transcri|translat|image|imagen|veo|vision-preview|dall|whisper|moderation|search|robotics|aqa|learnlm|live|native|computer|codex|instruct|guard|rerank|ocr|speech|babbage|davinci)/i;
export async function listModels(cfg) {
  const p = PROVIDERS[cfg.provider]; const key = cfg.keys?.[cfg.provider];
  if (!p) return [];
  if (p.kind === 'puter') {
    const P = await loadPuter();
    if (!P.auth.isSignedIn()) throw new AIError('auth', 'Puter: not signed in');
    let list = [];
    try { list = await P.ai.listModels(); } catch (e) { throw puterError(e); }
    const ids = (Array.isArray(list) ? list : []).map((m) => (typeof m === 'string' ? m : m?.id || m?.name)).filter((id) => typeof id === 'string' && !SKIP.test(id));
    return [...new Set(ids)].sort((a, b) => a.localeCompare(b));
  }
  if (p.kind === 'gemini') {
    const d = await http('https://generativelanguage.googleapis.com/v1beta/models?pageSize=300', { headers: { 'x-goog-api-key': key } }, 20000);
    const ids = (d?.models || []).filter((m) => (m.supportedGenerationMethods || []).includes('generateContent')).map((m) => m.name.replace(/^models\//, '')).filter((id) => /gemini|gemma/.test(id) && !SKIP.test(id));
    return sortModels(['gemini-flash-latest', 'gemini-flash-lite-latest', ...ids]);
  }
  if (p.kind === 'anthropic') {
    const d = await http('https://api.anthropic.com/v1/models?limit=100', { headers: { 'x-api-key': key, 'anthropic-version': '2023-06-01', 'anthropic-dangerous-direct-browser-access': 'true' } }, 20000);
    return (d?.data || []).map((m) => m.id);
  }
  if (cfg.provider === 'openrouter') {
    const d = await http('https://openrouter.ai/api/v1/models', { headers: {} }, 20000);
    const all = (d?.data || []).filter((m) => !SKIP.test(m.id) && (m.architecture?.output_modalities || ['text']).includes('text'));
    const free = all.filter((m) => m.id.endsWith(':free') || (+m.pricing?.prompt === 0 && +m.pricing?.completion === 0));
    return [...free.map((m) => ({ id: m.id, free: true })), ...all.filter((m) => !free.includes(m)).map((m) => ({ id: m.id }))];
  }
  const base = (p.custom ? cfg.base : p.base).replace(/\/+$/, '');
  const d = await http(`${base}/models`, { headers: key ? { Authorization: `Bearer ${key}` } : {} }, 20000);
  let ids = (d?.data || d?.models || []).map((m) => m.id || m.name).filter(Boolean).filter((id) => !SKIP.test(id));
  if (cfg.provider === 'openai') ids = ids.filter((id) => /^(gpt|o\d|chatgpt)/.test(id));
  return sortModels(ids);
}
function sortModels(ids) {
  const uniq = [...new Set(ids)];
  const score = (id) => (/latest/.test(id) ? -3 : 0) + (/flash|mini|small|haiku|chat/.test(id) ? -2 : 0) + (/preview|exp/.test(id) ? 2 : 0);
  return uniq.sort((a, b) => score(a) - score(b) || b.localeCompare(a));
}
// A sensible free default from OpenRouter's list.
export function pickFreeModel(list) {
  const ids = list.filter((m) => m.free).map((m) => m.id);
  const prefs = [/deepseek.*(v3|chat)/i, /llama-3\.3-70b|llama-4/i, /qwen3.*(235|72|32)/i, /gemma-3-27b|gemma-4/i, /mistral-(small|medium)/i, /gpt-oss/i];
  for (const re of prefs) { const hit = ids.find((id) => re.test(id)); if (hit) return hit; }
  return ids[0] || '';
}

// ——— OpenRouter one-click connect (OAuth PKCE) ———
const VERIFIER = 'wt:or-verifier';
export async function openrouterStart() {
  const raw = new Uint8Array(32); crypto.getRandomValues(raw);
  const verifier = b64urlBytes(raw);
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier)));
  const challenge = b64urlBytes(digest);
  localStorage.setItem(VERIFIER, verifier);
  const cb = location.origin + location.pathname;
  location.href = `https://openrouter.ai/auth?callback_url=${encodeURIComponent(cb)}&code_challenge=${challenge}&code_challenge_method=S256`;
}
export async function openrouterFinish(code) {
  const verifier = localStorage.getItem(VERIFIER);
  if (!verifier) throw new AIError('bad', 'no verifier');
  const d = await http('https://openrouter.ai/api/v1/auth/keys', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ code, code_verifier: verifier, code_challenge_method: 'S256' }) }, 30000);
  localStorage.removeItem(VERIFIER);
  if (!d?.key) throw new AIError('key', 'no key returned');
  return d.key;
}
export { sha256, sleep };
