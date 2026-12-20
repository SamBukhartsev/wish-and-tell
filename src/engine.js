// Game logic that works without AI: building sessions, reading answers, offline results.
import { QUESTIONS, QBY, DECKS, STARTERS, TAGS, VALUES, IDEA_META, CLUE_META, CLUE_IDS, TIER_USD, CURRENCY_HINTS, USD_RATE } from './data/bank.js';
import * as I from './i18n.js';
import { rng, shuffle, hashStr, clean } from './util.js';

export const RELS = ['partner', 'friend', 'family', 'colleague', 'other'];
const MAX_DEPTH = { partner: 3, friend: 3, family: 2, colleague: 1, other: 2, self: 3, guess: 2 };
const MIX = {
  partner: ['base', 'light', 'deep', 'couple', 'memory', 'taste', 'whatif'],
  friend: ['base', 'light', 'deep', 'memory', 'taste', 'whatif'],
  family: ['base', 'family', 'memory', 'light', 'taste', 'whatif'],
  colleague: ['team', 'light', 'whatif', 'taste', 'base'],
  other: ['base', 'light', 'memory', 'taste', 'whatif'],
  self: ['base', 'deep', 'memory', 'taste', 'light', 'whatif'],
  guess: ['base', 'light', 'taste', 'whatif', 'memory', 'couple'],
};
export const LENGTHS = [10, 15, 25];

// A question object stored inside a game: self-contained, already in the game language.
export function bankQuestion(id, g, lang) {
  const meta = QBY[id]; const tx = I.qText(id, g, lang);
  if (!meta || !tx) return null;
  return { id, deck: meta.deck, src: 'bank', text: tx.text, talk: tx.talk, opts: tx.opts.map((t, i) => ({ t, tags: meta.tags[i] || [] })) };
}
export function customQuestion(q, src = 'ai') {
  const opts = (q.opts || q.options || []).slice(0, 5).map((o) => (typeof o === 'string' ? { t: clean(o, 90), tags: [] } : { t: clean(o.t ?? o.text, 90), tags: (o.tags || []).filter((x) => TAGS.includes(x) || VALUES.includes(String(x).replace('!', ''))).map((x) => (VALUES.includes(x) ? '!' + x : x)).slice(0, 3) }));
  return { src, deck: q.deck || null, text: clean(q.text ?? q.q, 220), talk: clean(q.talk || '', 120), opts: opts.filter((o) => o.t) };
}

// Ids of bank questions this person already answered in earlier games.
export function usedIds(games, name) {
  const key = String(name || '').trim().toLowerCase();
  const s = new Set();
  if (!key) return s;
  for (const g of games) {
    if (g.deleted || !g.players?.some((p) => String(p.name || '').trim().toLowerCase() === key)) continue;
    g.qs?.forEach((q, i) => { if (q.id && g.ans?.[i]) s.add(q.id); });
  }
  return s;
}

// Pick questions for a session. Returns bank ids (or custom questions for custom decks).
export function buildSession({ mode, deck = 'mix', length = 15, rel = 'friend', used = new Set(), seed = Date.now() }) {
  const rand = rng(seed);
  const relKey = mode === 'self' ? 'self' : mode === 'guess' || mode === 'challenge' ? 'guess' : rel || 'other';
  const depthCap = MAX_DEPTH[relKey] ?? 2;
  if (deck !== 'mix') {
    const list = QUESTIONS.filter((q) => q.deck === deck);
    const fresh = shuffle(list.filter((q) => !used.has(q.id)), rand), old = shuffle(list.filter((q) => used.has(q.id)), rand);
    let ordered = [...fresh, ...old].slice(0, length).sort((a, b) => a.depth - b.depth + (rand() - 0.5) * 0.9);
    if (deck === 'base' && mode !== 'guess' && mode !== 'challenge') ordered = startersFirst(ordered, used);
    return ordered.map((q) => q.id);
  }
  const decks = MIX[relKey] || MIX.other;
  let pool = QUESTIONS.filter((q) => decks.includes(q.deck) && q.depth <= depthCap);
  if (relKey === 'colleague') pool = pool.filter((q) => q.deck !== 'base' || q.depth === 1 || ['b02', 'b03', 'b05', 'b08', 'b11'].includes(q.id));
  const fresh = pool.filter((q) => !used.has(q.id));
  const src = fresh.length >= length ? fresh : [...fresh, ...shuffle(pool.filter((q) => used.has(q.id)), rand)];
  const picked = [];
  // The original starter questions open interviews and self sessions when they are new to this person.
  if ((mode === 'interview' || mode === 'self') && relKey !== 'colleague') {
    for (const id of STARTERS) if (!used.has(id) && picked.length < Math.min(5, length - 2)) picked.push(QBY[id]);
  }
  const tagCount = {};
  const bump = (q) => q.tags.flat().forEach((t) => { tagCount[t] = (tagCount[t] || 0) + 1; });
  picked.forEach(bump);
  // Interviews always include a few "clue" questions whose answers name something concrete.
  const clues = mode === 'interview' ? shuffle(src.filter((q) => CLUE_IDS.includes(q.id) && !picked.includes(q)), rand).slice(0, length >= 25 ? 5 : length >= 15 ? 4 : 3) : [];
  const target = length - clues.length;
  const remaining = shuffle(src.filter((q) => !picked.includes(q) && !clues.includes(q)), rand);
  while (picked.length < target && remaining.length) {
    const slot = picked.length / target; // 0 … 1 across the evening
    const want = slot < 0.25 ? 1 : slot > 0.85 ? 1 : 3;
    let best = null, bestScore = -1e9;
    for (const q of remaining.slice(0, 40)) {
      const overlap = q.tags.flat().reduce((a, t) => a + (tagCount[t] || 0), 0);
      const deckRep = picked.filter((p) => p.deck === q.deck).length;
      let score = -Math.abs(q.depth - want) * 2 - overlap * 0.35 - deckRep * 0.6 + rand();
      if (mode === 'interview' && (q.deck === 'taste' || q.deck === 'base')) score += 0.8; // gift signals
      if (slot > 0.85 && (q.deck === 'whatif' || q.deck === 'taste' || q.deck === 'light')) score += 1.2; // end on a light note
      if (score > bestScore) { bestScore = score; best = q; }
    }
    remaining.splice(remaining.indexOf(best), 1);
    picked.push(best); bump(best);
  }
  // Spread the clue questions through the part after the starters.
  const head = picked.filter((q) => STARTERS.includes(q.id)).length;
  clues.forEach((q, i) => { const at = head + Math.round(((i + 1) * (picked.length - head)) / (clues.length + 1)) + i; picked.splice(Math.min(at, picked.length), 0, q); });
  return picked.map((q) => q.id);
}
function startersFirst(list, used) {
  const starters = STARTERS.map((id) => list.find((q) => q.id === id)).filter(Boolean).filter((q) => !used.has(q.id));
  return [...starters, ...list.filter((q) => !starters.includes(q))];
}

// ——— Reading answers ———
// Answer shapes: interview/self {sel:[i], own:[text], star}; guess {subj, pick, guess}; challenge {pick}
export function answerTexts(game, i) {
  const q = game.qs[i], a = game.ans[i];
  if (!q || !a || a.skip) return [];
  if (a.sel || a.own) return [...(a.sel || []).map((k) => q.opts[k]?.t).filter(Boolean), ...(a.own || [])];
  if (a.pick != null) return [q.opts[a.pick]?.t].filter(Boolean);
  return [];
}
// Interest profile of one player from their own answers.
export function profile(game, pid) {
  const tags = {}, values = {}, picks = [];
  game.qs.forEach((q, i) => {
    const a = game.ans[i]; if (!a || a.skip) return;
    let idx = [];
    if (game.mode === 'guess') { if (a.subj === pid && a.pick != null) idx = [a.pick]; else return; }
    else if (a.sel) idx = a.sel; else if (a.pick != null) idx = [a.pick];
    const w = a.star ? 2 : 1;
    idx.forEach((k) => {
      (q.opts[k]?.tags || []).forEach((t) => {
        if (t.startsWith('!')) values[t.slice(1)] = (values[t.slice(1)] || 0) + w;
        else tags[t] = (tags[t] || 0) + w;
      });
      picks.push({ q: i, k, text: q.opts[k]?.t, id: q.id, star: !!a.star });
    });
    (a.own || []).forEach((t) => picks.push({ q: i, text: t, own: true, star: !!a.star }));
  });
  return { tags, values, picks };
}
export const top = (obj, n) => Object.entries(obj).sort((a, b) => b[1] - a[1]).slice(0, n).map(([k]) => k);
export const answeredCount = (game) => game.ans.filter((a) => a && !a.skip).length;

// ——— Offline results ———
const cap = (s) => (s ? s.charAt(0).toLocaleUpperCase() + s.slice(1) : s);
export function autoTitle(prof, g, lang) {
  const t = top(prof.tags, 1)[0] || 'pe';
  return I.titleFor(t, g, lang);
}
export function autoAbout(game, prof, g, lang) {
  const tt = top(prof.tags, 2).map((t) => I.tagLabel(t, lang));
  const vv = top(prof.values, 2).map((v) => I.valueLabel(v, lang));
  const parts = [];
  if (tt.length === 2) parts.push(I.aboutT('two', { a: tt[0], b: tt[1] }, g, lang)); else if (tt.length) parts.push(I.aboutT('one', { a: tt[0] }, g, lang));
  if (vv.length === 2) parts.push(I.aboutT('values', { a: vv[0], b: vv[1] }, g, lang)); else if (vv.length) parts.push(I.aboutT('value', { a: vv[0] }, g, lang));
  const dream = dreamAnswer(game, prof);
  if (dream) parts.push(I.aboutT('dream', { a: dream.toLocaleLowerCase(lang) }, g, lang));
  return parts.join(' ');
}
function dreamAnswer(game, prof) {
  const p = prof.picks.find((x) => ['b04', 'b07', 'd03', 'b11'].includes(x.id) || (x.own && game.qs[x.q]?.id === 'b04'));
  return p?.text || '';
}

// Currency for prices: player's city/country → budget text → browser region.
export function guessCurrency(game) {
  const city = game.players?.[0]?.city || '';
  for (const [re, c] of CURRENCY_HINTS) if (re.test(city)) return c;
  const b = parseBudget(game.host?.budget || '');
  if (b.cur) return b.cur;
  const loc = (navigator.languages || [navigator.language || ''])[0] || '';
  const region = (loc.split('-')[1] || '').toUpperCase();
  const map = { CN: 'CNY', HK: 'HKD', TW: 'TWD', JP: 'JPY', IN: 'INR', BD: 'BDT', PK: 'PKR', ID: 'IDR', VN: 'VND', BR: 'BRL', MX: 'MXN', AR: 'ARS', CO: 'COP', CL: 'CLP', PE: 'PEN', SA: 'SAR', EG: 'EGP', MA: 'MAD', KR: 'KRW', IL: 'ILS', RU: 'RUB', UA: 'UAH', BY: 'BYN', KZ: 'KZT', GE: 'GEL', AM: 'AMD', TR: 'TRY', US: 'USD', GB: 'GBP', PL: 'PLN', CZ: 'CZK', CH: 'CHF', CA: 'CAD', AU: 'AUD', AE: 'AED', TH: 'THB', RS: 'RSD', DE: 'EUR', FR: 'EUR', IT: 'EUR', ES: 'EUR', AT: 'EUR', NL: 'EUR', BE: 'EUR', PT: 'EUR', FI: 'EUR', IE: 'EUR', GR: 'EUR', CY: 'EUR' };
  if (map[region]) return map[region];
  // No region in the browser language (e.g. plain "ru"): the time zone usually knows the country.
  let tz = '';
  try { tz = Intl.DateTimeFormat().resolvedOptions().timeZone || ''; } catch { /* ignore */ }
  const TZ = { 'Asia/Shanghai': 'CNY', 'Asia/Hong_Kong': 'HKD', 'Asia/Taipei': 'TWD', 'Asia/Tokyo': 'JPY', 'Asia/Kolkata': 'INR', 'Asia/Calcutta': 'INR', 'Asia/Dhaka': 'BDT', 'Asia/Karachi': 'PKR', 'Asia/Jakarta': 'IDR', 'Asia/Makassar': 'IDR', 'Asia/Ho_Chi_Minh': 'VND', 'Asia/Saigon': 'VND', 'America/Sao_Paulo': 'BRL', 'America/Mexico_City': 'MXN', 'America/Argentina/Buenos_Aires': 'ARS', 'America/Bogota': 'COP', 'America/Santiago': 'CLP', 'America/Lima': 'PEN', 'Asia/Riyadh': 'SAR', 'Africa/Cairo': 'EGP', 'Africa/Casablanca': 'MAD', 'Asia/Seoul': 'KRW', 'Asia/Jerusalem': 'ILS', 'Asia/Tel_Aviv': 'ILS', 'Europe/Moscow': 'RUB', 'Europe/Kaliningrad': 'RUB', 'Europe/Samara': 'RUB', 'Asia/Yekaterinburg': 'RUB', 'Asia/Novosibirsk': 'RUB', 'Asia/Krasnoyarsk': 'RUB', 'Asia/Irkutsk': 'RUB', 'Asia/Vladivostok': 'RUB', 'Europe/Kyiv': 'UAH', 'Europe/Kiev': 'UAH', 'Europe/Minsk': 'BYN', 'Asia/Almaty': 'KZT', 'Asia/Tbilisi': 'GEL', 'Asia/Yerevan': 'AMD', 'Europe/Istanbul': 'TRY', 'Europe/London': 'GBP', 'Europe/Warsaw': 'PLN', 'Europe/Prague': 'CZK', 'Europe/Zurich': 'CHF', 'Europe/Belgrade': 'RSD', 'Asia/Dubai': 'AED', 'Asia/Bangkok': 'THB', 'America/Toronto': 'CAD', 'America/Vancouver': 'CAD' };
  if (TZ[tz]) return TZ[tz];
  if (/^Europe\/(Berlin|Paris|Rome|Madrid|Vienna|Amsterdam|Brussels|Lisbon|Helsinki|Dublin|Athens|Nicosia|Riga|Tallinn|Vilnius|Bratislava|Ljubljana|Luxembourg|Zagreb)$/.test(tz)) return 'EUR';
  if (/^America\/(New_York|Chicago|Denver|Los_Angeles|Phoenix|Anchorage)$/.test(tz) || tz === 'Pacific/Honolulu') return 'USD';
  if (/^Australia\//.test(tz)) return 'AUD';
  // Last resort: the language itself.
  const byLang = { he: 'ILS', fr: 'EUR', de: 'EUR', ru: 'RUB', zh: 'CNY', ja: 'JPY', hi: 'INR', mr: 'INR', bn: 'BDT', ur: 'PKR', id: 'IDR', vi: 'VND', tr: 'TRY', pt: 'BRL' };
  return byLang[loc.slice(0, 2).toLowerCase()] || 'USD';
}
export function parseBudget(s) {
  s = String(s || '');
  const m = s.replace(/\s/g, '').match(/(\d+(?:[.,]\d+)?)/);
  const amount = m ? parseFloat(m[1].replace(',', '.')) : null;
  let cur = null;
  if (/₪|шек|nis|ils|ש"ח|שח|shekel/i.test(s)) cur = 'ILS';
  else if (/\$|usd|долл|dollar/i.test(s)) cur = 'USD';
  else if (/€|eur|евро/i.test(s)) cur = 'EUR';
  else if (/£|gbp|фунт/i.test(s)) cur = 'GBP';
  else if (/₽|руб|rub/i.test(s)) cur = 'RUB';
  else if (/₴|грн|uah/i.test(s)) cur = 'UAH';
  else if (/₹|rs\.?\s?\d|inr|रुपय|रुपए|rupee/i.test(s)) cur = /pkr|پاکستان/i.test(s) ? 'PKR' : 'INR';
  else if (/৳|bdt|টাকা|taka/i.test(s)) cur = 'BDT';
  else if (/روپے|pkr/i.test(s)) cur = 'PKR';
  else if (/円|jpy|yen/i.test(s)) cur = 'JPY';
  else if (/元|¥|cny|rmb|人民币|yuan/i.test(s)) cur = 'CNY';
  else if (/r\$|brl|reais|real\b/i.test(s)) cur = 'BRL';
  else if (/rp\.?\s?\d|idr|rupiah/i.test(s)) cur = 'IDR';
  else if (/₫|vnd|đồng|dong\b/i.test(s)) cur = 'VND';
  else if (/₺|try\b|lira/i.test(s)) cur = 'TRY';
  else if (/ريال|sar\b|riyal/i.test(s)) cur = 'SAR';
  else if (/جنيه|egp/i.test(s)) cur = 'EGP';
  else if (/درهم|aed|dirham/i.test(s)) cur = 'AED';
  else if (/₩|krw|원/i.test(s)) cur = 'KRW';
  else if (/mxn|peso/i.test(s)) cur = 'MXN';
  return { amount, cur };
}
// Highest price tier the budget allows (1–3), or 3 when unknown.
export function budgetTier(game, cur) {
  const b = parseBudget(game.host?.budget || '');
  if (!b.amount) return 3;
  const usd = b.amount * (USD_RATE[b.cur || cur] || 1);
  return usd < 70 ? 1 : usd < 300 ? 2 : 3;
}
const SKILL_WORDS = /рису|draw|dessin|zeichn|מצי|готов|cook|cuisin|koch|מבשל|шь|sew|cous|näh|תופר|вяж|knit|tric|strick|סורג|фото|photo|foto|צלם|муз|music|musique|musik|מוז|стол|wood|bois|holz|נגר|пишу|write|écri|schreib|כותב/i;
// Gift ideas without AI: one theme per strong interest.
export function offlineGifts(game, lang) {
  const prof = profile(game, game.players[0].id);
  const cur = game.res?.cur || guessCurrency(game);
  const maxTier = budgetTier(game, cur);
  const crafty = SKILL_WORDS.test(game.host?.skills || '');
  const tags = top(prof.tags, 4);
  const themes = tags.map((tag) => {
    const why = prof.picks.filter((p) => !p.own && (game.qs[p.q]?.opts.find((o) => o.t === p.text)?.tags || []).includes(tag)).map((p) => p.text).slice(0, 3);
    let ideas = (I.giftsFor(tag, lang)).map((name, i) => ({ name, tier: IDEA_META[tag]?.[i]?.[0] || 1, type: IDEA_META[tag]?.[i]?.[1] || 't' }))
      .filter((x) => x.tier <= maxTier || x.type === 'd');
    if (crafty) ideas.sort((a, b) => (b.type === 'd') - (a.type === 'd'));
    return { title: cap(I.tagLabel(tag, lang)), why: why.join(' · ') || '', ideas: ideas.slice(0, 4).map((x) => ({ name: x.name, price: tierPrice(x.tier, cur), type: x.type === 'x' ? 'experience' : x.type === 'd' ? 'diy' : 'thing' })) };
  });
  const together = tags.flatMap((tag) => I.togetherFor(tag, lang).slice(0, 2)).slice(0, 6).map((name) => ({ name }));
  // Concrete ideas straight from clue answers, starred first.
  const concrete = prof.picks.filter((p) => !p.own && CLUE_META[p.id]).sort((a, b) => b.star - a.star).map((p) => {
    const [tier, type] = CLUE_META[p.id][p.k] || [1, 't'];
    return { name: I.clueFor(p.id, p.k, lang), from: p.text, price: tierPrice(tier, cur), type: type === 'x' ? 'experience' : type === 'd' ? 'diy' : 'thing' };
  }).filter((x) => x.name).slice(0, 10);
  // Their own words are the most precise hints of all.
  const own = prof.picks.filter((p) => p.own).map((p) => ({ q: game.qs[p.q]?.text || '', text: p.text })).slice(0, 8);
  return { currency: cur, concrete, own, themes, together, tips: I.clarifyList(lang), auto: true };
}
// A price range, in a currency, for a tier.
function tierPrice(tier, cur) {
  const [a, b] = TIER_USD[tier] || TIER_USD[1];
  const r = USD_RATE[cur] || 1;
  const round = (v) => { const x = v / r; const p = Math.pow(10, Math.max(0, Math.floor(Math.log10(x)) - 1)); return Math.round(x / p) * p; };
  return [round(a), round(b)];
}
// Self-reflection portrait without AI.
export function offlinePortrait(game, lang) {
  const p = game.players[0], prof = profile(game, p.id);
  const fills = top(prof.tags, 3).map((t) => cap(I.tagLabel(t, lang)));
  const values = top(prof.values, 3).map((v) => cap(I.valueLabel(v, lang)));
  const vtop = top(prof.values, 2);
  const reflect = [...vtop.flatMap((v) => I.reflectFor(v, p.g, lang)), ...I.reflectFor('mn', p.g, lang)].filter((x, i, a) => a.indexOf(x) === i).slice(0, 3);
  const step = I.stepFor(top(prof.tags, 1)[0] || 'we', p.g, lang);
  const wish = prof.picks.filter((x) => x.star || ['b04', 'b08', 'b09', 'b11', 't01', 't03', 't05'].includes(x.id)).map((x) => x.text).slice(0, 6);
  return { summary: autoAbout(game, prof, p.g, lang), fills, values, reflect, step, wish, auto: true };
}
// Guess-mode score: how many of the other's answers each player guessed.
export function guessScore(game) {
  const s = {};
  game.players.forEach((p) => { s[p.id] = { right: 0, total: 0 }; });
  game.ans.forEach((a) => {
    if (!a || a.pick == null || a.guess == null) return;
    const guesser = game.players.find((p) => p.id !== a.subj)?.id;
    if (!guesser) return;
    s[guesser].total++; if (a.pick === a.guess) s[guesser].right++;
  });
  return s;
}
export function seedFor(game, pid) { return hashStr(game.id + ':' + pid); }
export const DECK_LIST = DECKS;

// Questions and answers that arrive from someone else's device: keep only the known shape.
export function safeQs(list) {
  return (Array.isArray(list) ? list : []).slice(0, 40).map((q) => {
    const c = customQuestion({ ...q, deck: DECKS.some((d) => d.id === q?.deck) ? q.deck : null }, q?.src === 'bank' ? 'bank' : 'ai');
    if (q?.src === 'bank' && QBY[q.id]) c.id = q.id;
    return c;
  }).filter((q) => q.text && q.opts.length >= 2);
}
export function safeAns(list, n) {
  return (Array.isArray(list) ? list : []).slice(0, n).map((a) => {
    if (!a || typeof a !== 'object') return null;
    if (a.skip) return { skip: true };
    return { sel: (Array.isArray(a.sel) ? a.sel : []).filter((k) => Number.isInteger(k) && k >= 0 && k < 5).slice(0, 5), own: (Array.isArray(a.own) ? a.own : []).map((x) => clean(x, 200)).filter(Boolean).slice(0, 3), star: !!a.star };
  });
}
