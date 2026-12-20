import { h, copyText, fmtDate } from '../util.js';
import { t, lang, ensureLang } from '../i18n.js';
import { store } from '../store.js';
import { topbar, icon, btn, iconBtn, toast, statusBox, errorBox, waitBox } from '../ui.js';
import { listEditor, toggleInList, inList, listText, shareText, copyListBtn } from '../wishlist.js';
import * as E from '../engine.js';
import { CURRENCIES, USD_RATE } from '../data/bank.js';
import { hashPin, giftsFor, offlineGiftsFor, aiBusy } from '../game.js';
import { aiReady } from '../ai/index.js';
import { printNode } from '../share.js';
import { go } from '../nav.js';
import { BRAND } from '../brand.js';

const unlocked = new Set();
const RATE_URL = 'https://open.er-api.com/v6/latest/';

// Converted prices are rounded to numbers a person would say out loud: 55, 180, 1 200.
const nice = (x) => { const a = Math.abs(x); const step = a < 20 ? 1 : a < 100 ? 5 : a < 1000 ? 10 : a < 10000 ? 100 : 10 ** (Math.floor(Math.log10(a)) - 1); return Math.max(step, Math.round(x / step) * step); };
function money(v, cur, base, rates, L) {
  const conv = (x) => nice(x * rate(base, cur, rates));
  let nf;
  try { nf = new Intl.NumberFormat(L, { style: 'currency', currency: cur, maximumFractionDigits: 0 }); } catch { nf = null; }
  const f = (x) => (nf ? nf.format(x) : Math.round(x) + ' ' + cur);
  if (Array.isArray(v)) {
    const [a, b] = [conv(v[0]), conv(v[1])];
    if (nf?.formatRange && a < b) { try { return '≈ ' + nf.formatRange(a, b); } catch { /* fall through */ } }
    return `≈ ${f(a)} – ${f(b)}`;
  }
  const n = typeof v === 'number' ? v : parseFloat(v);
  return isFinite(n) && n > 0 ? '≈ ' + f(conv(n)) : ''; // handmade ideas often cost nothing
}
function rate(base, cur, rates) {
  if (base === cur) return 1;
  const live = rates?.[base + '>' + cur];
  if (live) return live.v;
  return (USD_RATE[base] || 1) / (USD_RATE[cur] || 1);
}
async function liveRate(base, cur) {
  try {
    const r = await fetch(RATE_URL + base, { signal: AbortSignal.timeout?.(8000) });
    const d = await r.json();
    const v = d?.rates?.[cur];
    if (d?.result === 'success' && v) return { v, d: (d.time_last_update_utc || '').slice(5, 16) };
  } catch { /* offline or blocked: keep the approximate table */ }
  return null;
}

export default async function vault(id) {
  let game = store.game(id);
  if (!game) { go('#/'); return h('div'); }
  await ensureLang(game.lang);
  const root = h('div.screen.vault');
  const L = lang();
  const isReply = game.mode === 'reply';
  const who = isReply ? game.players[0] : game.players[0];

  function lockView() {
    const pin = h('input.inp.pin', { type: 'password', inputmode: 'numeric', maxlength: 8, autocomplete: 'off', 'aria-label': t('vault.pin') });
    const err = h('p.err-t', { hidden: true }, t('vault.wrong'));
    const open = async () => {
      if (await hashPin(pin.value.trim(), game.host.salt) === game.host.pin) { unlocked.add(game.id); paint(); if (aiReady() && !(game.res?.gifts && !game.res.gifts.auto) && !aiBusy(game.id)) makeAI(false); }
      else { err.hidden = false; pin.value = ''; pin.focus(); }
    };
    pin.addEventListener('keydown', (e) => { if (e.key === 'Enter') open(); });
    return [h('section.paper.lockbox', h('div.ic', icon('lock')), h('h2', t('vault.title')), h('p.sub', t('vault.enter')), pin, err), h('div.bar', h('div', btn(t('back'), () => go(`#/result/${game.id}`), 'ghost'), btn(t('vault.open'), open, 'lamp')))];
  }

  function ideasView() {
    const ai = game.res?.gifts && !game.res.gifts.auto ? game.res.gifts : null;
    const data = ai || offlineGiftsFor(game);
    const base = data.currency || E.guessCurrency(game);
    const cur = game.res?.cur || base;
    const rates = game.res?.rates || {};
    const M = (v) => money(v, cur, base, rates, L); curM = M;
    const sel = h('select.inp', { 'aria-label': t('vault.currency'), onchange: async (e) => {
      const c = e.target.value; const g = store.game(game.id); g.res.cur = c; g.res.rates = g.res.rates || {};
      if (c !== base && !g.res.rates[base + '>' + c]) { const r = await liveRate(base, c); if (r) g.res.rates[base + '>' + c] = r; }
      store.saveGame(g); game = g; paint();
    } }, [...new Set([base, ...CURRENCIES])].map((c) => h('option', { value: c, selected: c === cur }, c)));
    const live = rates[base + '>' + cur];
    const typeLabel = (x) => (x ? t('vault.type.' + x) : '');
    const card = (title, ...kids) => h('section.paper.stack', h('h3', { style: { fontSize: '21px' } }, title), ...kids);
    const parts = [];
    parts.push(h('section.paper.stack', h('h2', isReply ? t('vault.title.reply', { name: who.name }) : t('vault.title')), h('p.sub', isReply ? t('vault.reply.d', { name: who.name }) : t('vault.d')),
      h('label.field', h('span', t('vault.currency')), sel), h('p.sub.small', cur === base ? t('vault.cur.local') : live ? [t('vault.cur.live', { a: base, b: cur, v: live.v.toFixed(live.v < 1 ? 4 : 2), d: live.d }), ' ', h('a', { href: 'https://www.exchangerate-api.com', target: '_blank', rel: 'noopener' }, 'Rates By Exchange Rate API')] : t('vault.cur.approx'))));
    if (aiBusy(game.id) || busy) parts.push(statusBox('', t('vault.ai.working'), h('span.dots', { style: { marginInlineStart: '8px' } }, h('i'), h('i'), h('i'))));
    else if (!ai && aiReady()) parts.push(btn(t('vault.ai.make'), () => makeAI(false), 'lamp', 'spark'));
    else if (!ai) parts.push(h('button.note-card', { type: 'button', onclick: () => go('#/settings/ai?back=' + encodeURIComponent(location.hash)) }, icon('spark'), h('div', h('b', t('vault.noai')), h('span', t('vault.noai.d')))));
    if (errMsg) parts.push(errorBox(errMsg, () => makeAI(true)));
    if (data.portrait) parts.push(card(t('vault.portrait', { name: who.name }), h('p', data.portrait)));
    const ttl = t('wl.title.host') + ': ' + who.name;
    editor = listEditor(game, { kind: 'host', actions: (L) => [h('div.row', btn(t('wl.share'), () => shareText(listText(L, ttl), ttl), 'lamp', 'share'), copyListBtn(L, ttl))], onChange: syncPlus });
    parts.push(editor);
    if (data.concrete?.length) parts.push(card(t('vault.concrete'), h('p.sub.small', t('vault.concrete.d')), h('div', data.concrete.map((i) => h('div.idea', plus(i), h('b', i.name, i.type ? h('span.ty', typeLabel(i.type)) : null), h('span.price', M(i.price)), (i.from || i.note) ? h('small', [i.from ? t('vault.from', { a: i.from }) : '', i.from && i.note ? ' · ' : '', i.note || '']) : null)))));
    if (data.own?.length) parts.push(card(t('vault.own'), h('p.sub.small', t('vault.own.d')), h('div', data.own.map((o) => h('div.qa', h('b', o.q), h('span', '«' + o.text + '»'))))));
    (data.sets || []).forEach((s) => { const tot = (s.items || []).reduce((a, i) => a + (+i.price || 0), 0); parts.push(card(s.title, h('div', (s.items || []).map((i) => h('div.idea', plus(i), h('b', i.name), h('span.price', M(i.price))))), tot ? h('div.total', t('vault.total') + ' ' + M(tot)) : null)); });
    if (data.themes?.length) parts.push(h('h3.vault-sec', t('vault.general')));
    (data.themes || []).forEach((th) => parts.push(card(th.title, th.why ? h('p.sub.small', th.why) : null, h('div', (th.ideas || []).map((i) => h('div.idea', plus(i), h('b', i.name, i.type ? h('span.ty', typeLabel(i.type)) : null), h('span.price', M(i.price)), i.note ? h('small', i.note) : null))))));
    if (data.together?.length) parts.push(card(t('vault.together'), h('ul.list', data.together.map((x) => h('li', x.name + (x.note ? ` — ${x.note}` : ''))))));
    if (data.avoid?.length) parts.push(card(t('vault.avoid'), h('ul.list', data.avoid.map((x) => h('li', x)))));
    if (data.tips?.length) parts.push(card(t('vault.tips'), h('ul.list', data.tips.map((x) => h('li', x)))));
    parts.push(h('p.sub.small.center', t('vault.prices')));
    const answers = h('details.paper', h('summary', { style: { cursor: 'pointer', fontWeight: 600, minHeight: '40px' } }, t('res.answers')), h('div', game.qs.map((q, i) => { const a = E.answerTexts(game, i); return a.length ? h('div.qa', h('b', q.text), h('span', a.join('; '))) : null; })));
    parts.push(answers);
    parts.push(h('div.row', btn(t('vault.pdf'), () => printIdeas(data, M), 'soft', 'print'), btn(t('vault.copy'), async () => { await copyText(ideasText(data, M)); toast(t('copied')); }, 'soft', 'copy')));
    if (ai && aiReady()) parts.push(btn(t('vault.ai.again'), () => makeAI(true), 'ghost'));
    return parts;
  }
  function ideasText(d, M) {
    let s = '';
    if (d.portrait) s += d.portrait + '\n\n';
    if (d.concrete?.length) s += t('vault.concrete') + '\n' + d.concrete.map((i) => `- ${i.name} ${M(i.price)}${i.from ? ' (' + i.from + ')' : ''}`).join('\n') + '\n\n';
    (d.sets || []).forEach((x) => { s += x.title + '\n' + (x.items || []).map((i) => `- ${i.name} ${M(i.price)}`).join('\n') + '\n\n'; });
    (d.themes || []).forEach((x) => { s += x.title + '\n' + (x.ideas || []).map((i) => `- ${i.name} ${M(i.price)}${i.note ? ': ' + i.note : ''}`).join('\n') + '\n\n'; });
    if (d.together?.length) s += t('vault.together') + '\n' + d.together.map((x) => '- ' + x.name).join('\n') + '\n\n';
    s += t('res.answers') + '\n' + game.qs.map((q, i) => { const a = E.answerTexts(game, i); return a.length ? `${i + 1}. ${q.text} — ${a.join('; ')}` : ''; }).filter(Boolean).join('\n');
    return s;
  }
  function printIdeas(d, M) {
    const box = h('div', h('h1', `${t('vault.title')}: ${who.name}`), h('p.muted', fmtDate(game.createdAt, L)));
    if (d.portrait) box.append(h('p', d.portrait));
    if (d.concrete?.length) box.append(h('div.pp', h('h2', t('vault.concrete')), ...d.concrete.map((i) => h('div', `• ${i.name} — ${M(i.price)}${i.from ? ' · ' + i.from : ''}`))));
    (d.sets || []).forEach((x) => box.append(h('div.pp', h('h2', x.title), ...(x.items || []).map((i) => h('div', `• ${i.name} — ${M(i.price)}`)))));
    (d.themes || []).forEach((x) => box.append(h('div.pp', h('h2', x.title), ...(x.ideas || []).map((i) => h('div', `• ${i.name} — ${M(i.price)}${i.note ? ' · ' + i.note : ''}`)))));
    if (d.together?.length) box.append(h('div.pp', h('h2', t('vault.together')), ...d.together.map((x) => h('div', '• ' + x.name))));
    box.append(h('h2', t('res.answers')), ...game.qs.map((q, i) => { const a = E.answerTexts(game, i); return a.length ? h('div.pp', h('b', `${i + 1}. ${q.text}`), h('div', a.join('; '))) : null; }).filter(Boolean));
    printNode(box, `${BRAND.short} ${who.name}`);
  }
  let busy = false, errMsg = '', editor = null, curM = (x) => x;
  // A small button on every idea: put it in (or take it out of) the host's own list.
  function plus(i) {
    const b = iconBtn(inList(game, i.name) ? 'check' : 'plus', t('wl.addthis'), () => {
      const now = toggleInList(game, { t: i.name, n: i.note || '', p: i.price ? curM(i.price) : '' });
      b.replaceChildren(icon(now ? 'check' : 'plus')); b.classList.toggle('on', now);
      editor?.repaint();
    }, 'idea-add');
    b.classList.toggle('on', inList(game, i.name));
    b.dataset.name = i.name;
    return b;
  }
  function syncPlus() { root.querySelectorAll('.idea-add').forEach((b) => { const on = inList(game, b.dataset.name); b.classList.toggle('on', on); b.replaceChildren(icon(on ? 'check' : 'plus')); }); }
  async function makeAI(force) {
    busy = true; errMsg = ''; paint();
    try { await giftsFor(game, { force }); } catch (e) { errMsg = e; }
    busy = false; game = store.game(game.id); paint();
  }
  function paint() {
    const locked = game.mode === 'interview' && game.host?.pin && !unlocked.has(game.id);
    root.replaceChildren(topbar(isReply ? t('vault.title.reply', { name: who.name }) : t('vault.title'), { back: `#/result/${game.id}` }), ...(locked ? lockView() : ideasView()));
  }
  paint();
  // Start AI ideas on first open if they are not there yet.
  if (aiReady() && !(game.res?.gifts && !game.res.gifts.auto) && !aiBusy(game.id) && (game.mode !== 'interview' || unlocked.has(game.id))) makeAI(false);
  void waitBox;
  return { node: root, title: t('vault.title') };
}
