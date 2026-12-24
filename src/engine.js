// Game logic that works without AI: building sessions, reading answers, offline results.
import { QUESTIONS, QBY, DECKS, STARTERS, TAGS, VALUES, IDEA_META, CLUE_META, CLUE_IDS, DIRECT_IDS, IDEA_AVOID, CLUE_AVOID, SELF_SKIP, TIER_USD, CURRENCY_HINTS, USD_RATE } from './data/bank.js';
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
  // Interviews and self sessions end with a few direct questions; short top-ups ("5 more", "another one") don't.
  const direct = (mode === 'interview' || mode === 'self') && length >= 10 ? DIRECT_IDS : [];
  const withDirect = (ids) => (direct.length ? [...ids.slice(0, -1), ...direct, ...ids.slice(-1)] : ids);
  if (deck !== 'mix') {
    const list = QUESTIONS.filter((q) => q.deck === deck && !DIRECT_IDS.includes(q.id));
    const fresh = shuffle(list.filter((q) => !used.has(q.id)), rand), old = shuffle(list.filter((q) => used.has(q.id)), rand);
    let ordered = [...fresh, ...old].slice(0, length - direct.length).sort((a, b) => a.depth - b.depth + (rand() - 0.5) * 0.9);
    if (deck === 'base' && mode !== 'guess' && mode !== 'challenge') ordered = startersFirst(ordered, used);
    return withDirect(ordered.map((q) => q.id));
  }
  const decks = MIX[relKey] || MIX.other;
  let pool = QUESTIONS.filter((q) => decks.includes(q.deck) && q.depth <= depthCap && !DIRECT_IDS.includes(q.id));
  if (relKey === 'colleague') pool = pool.filter((q) => q.deck !== 'base' || q.depth === 1 || ['b02', 'b03', 'b05', 'b08', 'b11'].includes(q.id));
  const fresh = pool.filter((q) => !used.has(q.id));
  const src = fresh.length >= length ? fresh : [...fresh, ...shuffle(pool.filter((q) => used.has(q.id)), rand)];
  const picked = [];
  const nClues = mode === 'interview' || (mode === 'self' && length >= 10) ? (length >= 25 ? 5 : length >= 15 ? 4 : length >= 10 ? 2 : Math.min(3, length)) : 0;
  const target = length - direct.length - nClues;
  // The original starter questions open interviews and self sessions when they are new to this person.
  if ((mode === 'interview' || mode === 'self') && relKey !== 'colleague') {
    for (const id of STARTERS) if (!used.has(id) && picked.length < Math.min(5, direct.length ? target - 1 : length - 2)) picked.push(QBY[id]);
  }
  const tagCount = {};
  const bump = (q) => q.tags.flat().forEach((t) => { tagCount[t] = (tagCount[t] || 0) + 1; });
  picked.forEach(bump);
  // Interviews and self sessions always include a few "clue" questions whose answers name something concrete.
  const clues = nClues ? shuffle(src.filter((q) => CLUE_IDS.includes(q.id) && !picked.includes(q)), rand).slice(0, nClues) : [];
  const remaining = shuffle(src.filter((q) => !picked.includes(q) && !clues.includes(q)), rand);
  while (picked.length < length - direct.length - clues.length && remaining.length) {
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
  return withDirect(picked.map((q) => q.id));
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
// Interests behind the person's own words. The word stems come from the built-in answers and ideas, which already
// have tags, so this works in every language; a short list covers common wishes in Russian and English.
const COMMON = [
  ['tr', /поезд|путеш|самол|отпуск|билет[а-я]* (?:в|на) [А-ЯЁ]|чемодан|мор[ея]|trip|travel|flight|vacation|suitcase/i], ['mu', /гитар|пианин|скрипк|синтез|пластинк|винил|концерт|guitar|piano|vinyl|concert|ukulele/i],
  ['te', /гаджет|телефон|айфон|ноутбук|планшет|наушник|часы apple|смарт|iphone|ipad|macbook|laptop|headphone|airpods|smartwatch|drone|дрон/i], ['cr', /камер|объектив|фотоаппарат|краск|рисова|керамик|глин|вышив|вязан|camera|\blens|paint|pottery|knit|craft/i],
  ['sp', /велосипед|самокат|кроссов|спортзал|абонемент в зал|лыж|сноуборд|ракетк|bike|bicycle|scooter|sneakers|\bgym\b|\bski|snowboard|racket/i], ['fo', /кофе|вино|ресторан|ужин|кухн|шоколад|coffee|\bwine|restaurant|dinner|cooking|chocolate/i],
  ['ho', /плед|свеч|ламп|посуд|кресл|постель|ваз[аыу]|blanket|candle|\blamp|armchair|bedding|\bvase/i], ['bo', /книг|роман\b|\bbooks?\b|kindle|novel/i], ['ga', /playstation|xbox|nintendo|приставк|настолк|настольн[а-я]+ игр|\blego|лего|board game|console/i],
  ['we', /массаж|\bспа\b|выспат|отдых|massage|\bspa\b|\brest\b|sleep/i], ['st', /плать|куртк|сумк|украшен|кольц|серьг|духи|парфюм|dress|jacket|handbag|jewel|\bring\b|earring|perfume/i], ['le', /курс|язык|научит|course|language|\blearn/i],
  ['an', /собак|щен|кошк|кот[её]н|\bdog|puppy|\bcat\b|kitten/i], ['ad', /парашют|дайвинг|сёрф|серфинг|skydiv|diving|surf|paraglid/i], ['fa', /с семь|с родител|с детьми|with (?:my )?(?:family|parents|kids)/i], ['fi', /кино|фильм|сериал|проектор|cinema|movie|projector/i], ['na', /палатк|поход|растени|цвет(?:ы|ок)|\btent|hiking|camping|\bplants?\b|flowers/i],
];
const TAG_VALUE = { tr: 'fr', ad: 'fr', na: 'fr', fa: 'cl', pe: 'cl', me: 'cl', an: 'cu', le: 'gr', ca: 'gr', bo: 'gr', sp: 'gr', we: 'cu', ho: 'se', fo: 'jo', mu: 'jo', ga: 'jo', fi: 'jo', st: 'jo' };
const stems = {};
const words = (s) => (String(s).toLowerCase().match(/[\p{L}\p{M}]+/gu) || []).filter((x) => x.length > 3).map((x) => x.slice(0, 5));
function stemMap(lang) {
  if (stems[lang]) return stems[lang];
  const m = {};
  const put = (text, tags) => new Set(words(text)).forEach((x) => { m[x] ??= {}; tags.forEach((tg) => { m[x][tg] = (m[x][tg] || 0) + 1; }); });
  QUESTIONS.forEach((q) => I.qText(q.id, '', lang)?.opts.forEach((o, k) => put(o, (q.tags[k] || []).filter((x) => !x.startsWith('!')))));
  TAGS.forEach((tg) => { put(I.tagLabel(tg, lang), [tg, tg]); I.giftsFor(tg, lang).forEach((x) => put(x, [tg])); });
  return (stems[lang] = m);
}
export function wordTags(text, lang) {
  const found = new Set(COMMON.filter(([, re]) => re.test(text)).map(([tg]) => tg));
  // Only words that clearly belong to one or two interests count; "good" or "new" appear everywhere and are ignored.
  if (!found.size) words(text).forEach((x) => { const e = Object.entries(stemMap(lang)[x] || {}); if (e.length <= 2) e.filter(([, n]) => e.length === 1 || n > 1).forEach(([tg]) => found.add(tg)); });
  const tags = [...found].slice(0, 3);
  return { tags, values: [...new Set(tags.map((x) => TAG_VALUE[x]).filter(Boolean))] };
}
// What the person added at the very end, in the "add your wishes" step.
export function wishesOf(game) {
  const i = game.qs.findIndex((q) => q.id === 'wish');
  return i >= 0 ? (game.ans[i]?.own || []) : [];
}
const wishIdeas = (game) => { const q = game.qs.find((x) => x.id === 'wish'); return wishesOf(game).map((name) => ({ name, from: q.text, price: null, type: 'thing', wish: true })); };
// Put the wishes first. An idea that repeats a wish gives it its price and isn't listed twice.
function withWishes(game, concrete, themes) {
  const key = (x) => String(x).trim().toLowerCase();
  const all = [...concrete, ...themes.flatMap((x) => x.ideas)];
  const wishes = wishIdeas(game).map((w) => ({ ...w, price: all.find((i) => key(i.name) === key(w.name))?.price ?? null }));
  const has = new Set(wishes.map((w) => key(w.name))), rest = (i) => !has.has(key(i.name));
  return { concrete: [...wishes, ...concrete.filter(rest)], themes: themes.map((x) => ({ ...x, ideas: x.ideas.filter(rest) })).filter((x) => x.ideas.length) };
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
    (a.own || []).forEach((t) => {
      picks.push({ q: i, text: t, own: true, star: !!a.star });
      if (q.id === 't19') return; // what not to give says nothing about interests
      const m = wordTags(t, game.lang);
      m.tags.forEach((x) => { tags[x] = (tags[x] || 0) + w; });
      if (q.id === 'wish') m.values.forEach((x) => { values[x] = (values[x] || 0) + 1; });
    });
  });
  return { tags, values, picks };
}
export const top = (obj, n) => Object.entries(obj).sort((a, b) => b[1] - a[1]).slice(0, n).map(([k]) => k);
export const answeredCount = (game) => game.ans.filter((a) => a && !a.skip).length;

// ——— Offline results ———
const cap1 = (s) => (s ? s.charAt(0).toLocaleUpperCase() + s.slice(1) : s);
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
const DIGITS = [0x660, 0x6f0, 0x966, 0x9e6]; // Arabic, Persian/Urdu, Devanagari and Bengali zeros
export function parseBudget(s) {
  s = String(s || '').replace(/[\u0660-\u0669\u06f0-\u06f9\u0966-\u096f\u09e6-\u09ef]/g, (c) => { const n = c.charCodeAt(0); return String(n - DIGITS.filter((z) => z <= n).pop()); });
  // "1 000", "1,000" and "1.000" are a thousand; "200–300" means up to 300; "5k" / "5 тыс" is five thousand.
  const flat = s.replace(/(\d)[\s\u00a0\u202f](?=\d{3}(?!\d))/g, '$1').replace(/(\d)[.,](?=\d{3}(?!\d))/g, '$1');
  const m = flat.match(/(\d+(?:[.,]\d+)?)(?:\s*[-–—]\s*(\d+(?:[.,]\d+)?))?\s*(k(?![a-z])|к(?![а-я])|тыс)?/i);
  const amount = m ? parseFloat((m[2] || m[1]).replace(',', '.')) * (m[3] ? 1000 : 1) : null;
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
// The budget as an amount in the given currency, or 0 when there is none.
export function budgetCap(game, cur) {
  const b = parseBudget(game.host?.budget || '');
  if (!b.amount) return 0;
  const own = b.cur || guessCurrency(game);
  return own === cur ? b.amount : (b.amount * (USD_RATE[own] || 1)) / (USD_RATE[cur] || 1);
}
// Fit a price range into the budget: null when even the lowest price is above it.
export function fitPrice(price, cap) {
  if (!cap || !Array.isArray(price)) return price;
  return price[0] > cap ? null : [price[0], Math.min(price[1], cap)];
}
// What the person asked not to be given: the options they picked and their own words.
export function avoidOf(game) {
  const i = game.qs.findIndex((q) => q.id === 't19'), a = i >= 0 ? game.ans[i] : null;
  if (!a || a.skip) return { cats: [], own: [], texts: [] };
  return { cats: a.sel || [], own: a.own || [], texts: answerTexts(game, i) };
}
// Does an idea's name mention something from their own "don't give me" words? Compares word stems.
function mentions(name, own) {
  const n = String(name).toLowerCase();
  return own.some((x) => { const w = String(x).toLowerCase().match(/[\p{L}\p{M}]+/gu) || []; return w.some((v) => (/[\u3040-\u30ff\u4e00-\u9fff]/.test(v) ? v.length > 1 && n.includes(v) : v.length > 3 && n.includes(v.slice(0, Math.max(4, v.length - 2))))); });
}
// The kind of gift they remember best (t18) moves up: handmade, an experience, or a thing.
function favouriteType(game) {
  const i = game.qs.findIndex((q) => q.id === 't18');
  return ['d', 'x', 't'][(game.ans[i]?.sel || []).find((k) => k < 3)] || '';
}
// Ready-made ideas from AI, held to the same rules: nothing over the budget, nothing they asked not to get.
export function tidyGifts(game, d) {
  if (d.auto) return d;
  const cap = budgetCap(game, d.currency || guessCurrency(game)), { own } = avoidOf(game);
  const ok = (i) => !(cap && parseFloat(i.price) > cap) && !mentions(i.name, own);
  return { ...d, ...withWishes(game, (d.concrete || []).filter(ok), (d.themes || []).map((x) => ({ ...x, ideas: (x.ideas || []).filter(ok) }))), sets: (d.sets || []).map((x) => ({ ...x, items: (x.items || []).filter(ok) })).filter((x) => x.items.length) };
}
const SKILL_WORDS = /рису|draw|dessin|zeichn|מצי|готов|cook|cuisin|koch|מבשל|шь|sew|cous|näh|תופר|вяж|knit|tric|strick|סורג|фото|photo|foto|צלם|муз|music|musique|musik|מוז|стол|wood|bois|holz|נגר|пишу|write|écri|schreib|כותב/i;
// Gift ideas without AI: one theme per strong interest.
export function offlineGifts(game, lang) {
  const prof = profile(game, game.players[0].id);
  const cur = game.res?.cur || guessCurrency(game);
  const cap = budgetCap(game, cur), avoid = avoidOf(game), fav = favouriteType(game);
  const crafty = SKILL_WORDS.test(game.host?.skills || '');
  const kind = (type) => (type === 'x' ? 'experience' : type === 'd' ? 'diy' : 'thing');
  // Handmade ideas stay whatever the budget: their price is left out when even the lowest one is above it.
  const priced = (x) => { const price = fitPrice(tierPrice(x.tier, cur), cap); return price || x.type === 'd' ? { ...x, price } : null; };
  const wanted = (x) => x && x.name && !avoid.cats.includes(x.avoid) && !mentions(x.name, avoid.own);
  const tags = top(prof.tags, 4);
  const themes = tags.map((tag) => {
    const why = prof.picks.filter((p) => !p.own && (game.qs[p.q]?.opts.find((o) => o.t === p.text)?.tags || []).includes(tag)).map((p) => p.text).slice(0, 3);
    const ideas = I.giftsFor(tag, lang).map((name, i) => ({ name, tier: IDEA_META[tag]?.[i]?.[0] || 1, type: IDEA_META[tag]?.[i]?.[1] || 't', avoid: IDEA_AVOID[tag]?.[i] })).map(priced).filter(wanted);
    if (fav) ideas.sort((a, b) => (b.type === fav) - (a.type === fav));
    if (crafty) ideas.sort((a, b) => (b.type === 'd') - (a.type === 'd'));
    return { title: cap1(I.tagLabel(tag, lang)), why: why.join(' · ') || '', ideas: ideas.slice(0, 4).map((x) => ({ name: x.name, price: x.price, type: kind(x.type) })) };
  }).filter((x) => x.ideas.length);
  const together = tags.flatMap((tag) => I.togetherFor(tag, lang).slice(0, 2)).slice(0, 6).map((name) => ({ name }));
  // Concrete ideas straight from clue answers, starred first.
  const concrete = prof.picks.filter((p) => !p.own && CLUE_META[p.id]).sort((a, b) => b.star - a.star).map((p) => {
    const [tier, type] = CLUE_META[p.id][p.k] || [1, 't'];
    return priced({ name: I.clueFor(p.id, p.k, lang), from: p.text, tier, type, avoid: CLUE_AVOID[p.id]?.[p.k] });
  }).filter(wanted).slice(0, 10).map((x) => ({ name: x.name, from: x.from, price: x.price, type: kind(x.type) }));
  // Their own words are the most precise hints of all.
  const own = ownWords(game, prof).slice(0, 8);
  return { currency: cur, ...withWishes(game, concrete, themes), own, together, avoid: avoid.texts, tips: I.clarifyList(lang), auto: true };
}
// Answers in the person's own words, except the ones about what not to give.
export const ownWords = (game, prof) => prof.picks.filter((p) => p.own && !['t19', 'wish'].includes(game.qs[p.q]?.id)).sort((a, b) => b.star - a.star).map((p) => ({ q: game.qs[p.q]?.text || '', text: p.text, id: game.qs[p.q]?.id }));
// Suggestions for the person's own wishlist: their own words first, then concrete ideas. Never plain interests or answers.
export function selfIdeas(game, lang, { own: withOwn = true, max = 8 } = {}) {
  const prof = profile(game, game.players[0].id), avoid = avoidOf(game);
  const ok = (name, cat) => name && !avoid.cats.includes(cat) && !mentions(name, avoid.own);
  const own = withOwn ? ownWords(game, prof).filter((x) => x.id !== 't18').map((x) => x.text) : [];
  const ai = game.res?.portrait && !game.res.portrait.auto ? game.res.portrait.wish || [] : [];
  // The options of these two questions already name a thing; the other clue texts lose their notes for the giver.
  const clue = (p) => (['t11', 't15'].includes(p.id) ? p.text : I.clueFor(p.id, p.k, lang).replace(/\s*[(（][^)）]*[)）]/g, ''));
  const concrete = prof.picks.filter((p) => !p.own && CLUE_IDS.includes(p.id) && !SELF_SKIP[p.id]?.includes(p.k)).sort((a, b) => b.star - a.star)
    .filter((p) => ok(p.text, CLUE_AVOID[p.id]?.[p.k])).map(clue);
  const byTag = top(prof.tags, 4).map((tag) => I.giftsFor(tag, lang).filter((name, i) => IDEA_META[tag]?.[i]?.[1] !== 'd' && !SELF_SKIP[tag]?.includes(i) && ok(name, IDEA_AVOID[tag]?.[i])));
  const mixed = [0, 1].flatMap((i) => byTag.map((l) => l[i])).filter(Boolean);
  const seen = new Set();
  return [...own, ...ai, ...concrete, ...mixed].filter((x) => ok(x)).map((x) => cap1(x.trim())).filter((x) => { const k = x.toLowerCase(); return x && !seen.has(k) && seen.add(k); }).slice(0, max);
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
  const fills = top(prof.tags, 3).map((t) => cap1(I.tagLabel(t, lang)));
  const values = top(prof.values, 3).map((v) => cap1(I.valueLabel(v, lang)));
  const vtop = top(prof.values, 2);
  const reflect = [...vtop.flatMap((v) => I.reflectFor(v, p.g, lang)), ...I.reflectFor('mn', p.g, lang)].filter((x, i, a) => a.indexOf(x) === i).slice(0, 3);
  const step = I.stepFor(top(prof.tags, 1)[0] || 'we', p.g, lang);
  return { summary: autoAbout(game, prof, p.g, lang), fills, values, reflect, step, auto: true };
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
    if (q?.id === 'wish') return { id: 'wish', src: 'wish', deck: null, text: clean(q.text, 220), talk: '', opts: [] };
    const c = customQuestion({ ...q, deck: DECKS.some((d) => d.id === q?.deck) ? q.deck : null }, q?.src === 'bank' ? 'bank' : 'ai');
    if (q?.src === 'bank' && QBY[q.id]) c.id = q.id;
    return c;
  }).filter((q) => q.text && (q.opts.length >= 2 || q.id === 'wish'));
}
export function safeAns(list, n) {
  return (Array.isArray(list) ? list : []).slice(0, n).map((a) => {
    if (!a || typeof a !== 'object') return null;
    if (a.skip) return { skip: true };
    return { sel: (Array.isArray(a.sel) ? a.sel : []).filter((k) => Number.isInteger(k) && k >= 0 && k < 5).slice(0, 5), own: (Array.isArray(a.own) ? a.own : []).map((x) => clean(x, 200)).filter(Boolean).slice(0, 10), star: !!a.star };
  });
}
