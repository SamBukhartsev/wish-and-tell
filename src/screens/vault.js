import { h, copyText, fmtDate } from '../util.js';
import { t, lang, ensureLang, tagLabel } from '../i18n.js';
import { store } from '../store.js';
import { topbar, icon, btn, iconBtn, toast, errorBox, aiWait, whenCalm } from '../ui.js';
import { listEditor, toggleInList, inList, listText, shareText, copyListBtn } from '../wishlist.js';
import * as E from '../engine.js';
import { CURRENCIES, USD_RATE } from '../data/bank.js';
import { hashPin, giftsFor, giftIdeas, setEnv, aiState, onAI, stopAI } from '../game.js';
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
    // The top price is the budget when it's lower, so it's never rounded up past it.
    const a = conv(v[0]), b = Math.max(a, cur === base ? (Math.abs(nice(v[1]) - v[1]) < 1e-6 ? nice(v[1]) : Math.floor(v[1])) : conv(v[1]));
    if (a === b) return '≈ ' + f(a);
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
      if (await hashPin(pin.value.trim(), game.host.salt) === game.host.pin) { unlocked.add(game.id); paint(); autoAI(); }
      else { err.hidden = false; pin.value = ''; pin.focus(); }
    };
    pin.addEventListener('keydown', (e) => { if (e.key === 'Enter') open(); });
    return [h('section.paper.lockbox', h('div.ic', icon('lock')), h('h2', t('vault.title')), h('p.sub', t('vault.enter')), pin, err), h('div.bar', h('div', btn(t('back'), () => go(`#/result/${game.id}`), 'ghost'), btn(t('vault.open'), open, 'lamp')))];
  }

  function ideasView() {
    const ai = game.res?.gifts && !game.res.gifts.auto ? game.res.gifts : null;
    const data = giftIdeas(game);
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
    // Each block has its own emoji and colour, so the page reads at a glance.
    const card = (title, ...kids) => h('section.paper.stack', h('h3', { style: { fontSize: '21px' } }, title), ...kids);
    const blk = (id, emoji, tone, title, count, ...kids) => h('section.paper.stack.blk', { id: 'b-' + id, 'data-tone': tone },
      h('header.blk-h', h('span.blk-ic', { 'aria-hidden': 'true' }, emoji), h('h3', title), count ? h('span.blk-n', String(count)) : null), ...kids);
    // One idea per row: name and price; why and what to check fold away until tapped.
    const nope = game.res?.nope || [];
    const hiddenBox = h('div.hidden-ideas');
    const paintHidden = () => { const n = (store.game(game.id)?.res?.nope || []).length; hiddenBox.replaceChildren(...(n ? [btn(t('nope.show', { n }), () => { const g = store.game(game.id); g.res.nope = []; store.saveGame(g); game = g; paint(); }, 'ghost w', 'eye')] : [])); };
    const ideaRow = (i, extra = '') => {
      const more = [i.from ? '💬 ' + i.from : '', i.note || '', extra].filter(Boolean).join(' · ');
      if (nope.includes(i.name)) return null;
      const no = iconBtn('close', t('nope.btn'), () => { const g = store.game(game.id); g.res.nope = [...new Set([...(g.res.nope || []), i.name])]; store.saveGame(g); game = g; row.remove(); toast(t('nope.done')); paintHidden(); }, 'idea-no');
      const row = h('div.idea' + (i.wish ? '.wish' : ''), plus(i), h('b', (i.wish ? '⭐ ' : '') + i.name), h('span.price', M(i.price)), no, more ? h('small.clamp', more) : null);
      if (more) row.addEventListener('click', (e) => { if (!e.target.closest('button')) row.classList.toggle('open'); });
      return row;
    };
    const parts = [];
    // Compact header: what this is in one line, prices currency as a small switch on the side.
    sel.classList.add('cur-sel');
    parts.push(h('section.paper.stack.blk', { 'data-tone': 'amber' },
      h('header.blk-h', h('span.blk-ic', { 'aria-hidden': 'true' }, '✉️'), h('h3', isReply ? t('vault.title.reply', { name: who.name }) : t('vault.title')), sel),
      h('p.sub.small', isReply ? t('vault.reply.d', { name: who.name }) : t('vault.d')),
      cur !== base && live ? h('p.sub.small', t('vault.cur.live', { a: base, b: cur, v: live.v.toFixed(live.v < 1 ? 4 : 2), d: live.d }), ' ', h('a', { href: 'https://www.exchangerate-api.com', target: '_blank', rel: 'noopener' }, 'Rates By Exchange Rate API')) : null));
    const work = aiState(game.id, 'gifts'), failed = work.error && work.error.code !== 'aborted' && aiReady();
    if (work.busy) parts.push(aiWait(t('vault.ai.working'), () => aiState(game.id, 'gifts'), () => stopAI(game.id, 'gifts')));
    else if (failed) parts.push(errorBox(work.error, () => makeAI(true)));
    else if (!ai && aiReady()) parts.push(btn(t('vault.ai.make'), () => makeAI(false), 'lamp', 'spark'));
    else if (!ai) parts.push(h('button.note-card', { type: 'button', onclick: () => go('#/settings/ai?back=' + encodeURIComponent(location.hash)) }, icon('spark'), h('div', h('b', t('vault.noai')), h('span', t('vault.noai.d')))));
    const nav = [['concrete', '🎯', t('vault.concrete'), data.concrete?.length], ['wl', '📝', t('wl.title.host'), 1], ['set0', '🎁', data.sets?.[0]?.title, data.sets?.length], ['th0', '🧭', t('vault.general'), data.themes?.length], ['together', '🫶', t('vault.together'), data.together?.length], ['tips', '🔎', t('vault.tips'), data.tips?.length]]
      .filter((x) => x[3] && x[2]).map(([id, e, label]) => h('button.jump', { type: 'button', onclick: () => root.querySelector('#b-' + id)?.scrollIntoView({ behavior: 'smooth', block: 'start' }) }, e + ' ' + label));
    parts.push(h('nav.jumps', { 'aria-label': t('vault.title') }, nav));
    const navAt = parts.length - 1;
    if (data.portrait) parts.push(blk('portrait', '🪞', 'blue', t('vault.portrait', { name: who.name }), 0, h('p', data.portrait)));
    const ttl = t('wl.title.host') + ': ' + who.name;
    editor = listEditor(game, { kind: 'host', id: 'b-wl', actions: (L) => [h('div.row', btn(t('wl.share'), () => shareText(listText(L, ttl), ttl), 'lamp', 'share'), copyListBtn(L, ttl))], onChange: syncPlus });
    parts.push(editor);
    if (data.concrete?.length) parts.push(blk('concrete', '🎯', 'amber', t('vault.concrete'), data.concrete.length, h('div', data.concrete.map((i) => ideaRow(i)))));
    // Facts first: what they said themselves and what they marked as important. Ideas come after, and are only ideas.
    const prof = E.profile(game, who.id);
    const happy = E.top(prof.tags, 6).map((x) => tagLabel(x, game.lang));
    if (happy.length) parts.splice(navAt + 1, 0, blk('happy', '😊', 'green', t('env.happy'), 0, h('ul.chips-list', happy.map((x) => h('li', x))), h('p.sub.small', t('env.happy.d'))));
    const starred = prof.picks.filter((x) => x.star && !x.own && x.id !== 't19').map((x) => ({ q: game.qs[x.q]?.text || '', text: x.text }));
    const said = [...starred.map((o) => ({ ...o, star: true })), ...E.ownWords(game, prof)];
    if (said.length) parts.push(blk('own', '⭐', 'blue', t('env.said'), said.length, h('p.sub.small', t('env.said.d')), h('div', said.map((o) => h('div.qa', h('b', o.q), h('span', (o.star ? '⭐ ' : '') + '«' + o.text + '»'), o.star ? null : addSaid(o.text))))));
    (data.sets || []).forEach((st, k) => { const tot = (st.items || []).reduce((a2, i) => a2 + (+i.price || 0), 0); parts.push(blk('set' + k, '🎁', 'pink', st.title, 0, h('div', (st.items || []).map((i) => ideaRow(i))), tot ? h('div.total', t('vault.total') + ' ' + M(tot)) : null)); });
    if (data.themes?.length) parts.push(h('h3.vault-sec', '🧭 ' + t('vault.general')), h('p.sub.small', t('env.guess.d')));
    (data.themes || []).forEach((th, k) => parts.push(blk('th' + k, '💡', 'violet', th.title, 0, th.why ? h('p.sub.small.clamp2', th.why) : null, h('div', (th.ideas || []).map((i) => ideaRow(i))))));
    paintHidden(); parts.push(hiddenBox);
    if (data.together?.length) parts.push(blk('together', '🫶', 'green', t('vault.together'), 0, h('ul.chips-list', data.together.map((x) => h('li', x.name)))));
    const saidNo = E.avoidOf(game).texts, avoid = [...new Set([...saidNo, ...(data.avoid || [])])];
    if (avoid.length) parts.push(blk('avoid', '🚫', 'red', saidNo.length ? t('wish.no') : t('vault.avoid'), 0, h('ul.chips-list', avoid.map((x) => h('li', x)))));
    if (data.tips?.length) parts.push(blk('tips', '🔎', 'teal', t('vault.tips'), 0, h('ul.list', data.tips.map((x) => h('li', x)))));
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
  let editor = null, curM = (x) => x;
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
  // The same for an answer in their own words, as a button with a label.
  function addSaid(text) {
    const b = h('button.said-add', { type: 'button', onclick: () => { toggleInList(game, { t: text }); editor?.repaint(); syncPlus(); } });
    b.dataset.name = text; paintSaid(b);
    return b;
  }
  function paintSaid(b) { const on = inList(game, b.dataset.name); b.classList.toggle('on', on); b.setAttribute('aria-pressed', String(on)); b.textContent = on ? '✓ ' + t('wl.added') : '+ ' + t('wl.togifts'); }
  function syncPlus() { root.querySelectorAll('.said-add').forEach(paintSaid); root.querySelectorAll('.idea-add').forEach((b) => { const on = inList(game, b.dataset.name); b.classList.toggle('on', on); b.replaceChildren(icon(on ? 'check' : 'plus')); }); }
  function makeAI(force) { giftsFor(game, { force }).catch(() => { /* shown by paint() */ }); paint(); }
  // On first open only; after a failure or a stop the next try is up to the person.
  function autoAI() { const s = aiState(game.id, 'gifts'); if (aiReady() && !(game.res?.gifts && !game.res.gifts.auto) && !s.busy && !s.error) makeAI(false); }
  function paint() {
    const locked = game.mode === 'interview' && game.host?.pin && !unlocked.has(game.id);
    if (!locked && game.env && game.env !== 'open') game = setEnv(game, 'open');
    root.replaceChildren(topbar(isReply ? t('vault.title.reply', { name: who.name }) : t('vault.title'), { back: `#/result/${game.id}` }), ...(locked ? lockView() : ideasView()));
  }
  paint();
  onAI('vault', game.id, (g) => whenCalm(root, () => { if (g) { game = g; paint(); } }));
  if (game.mode !== 'interview' || !game.host?.pin || unlocked.has(game.id)) autoAI();
  return { node: root, title: t('vault.title') };
}
