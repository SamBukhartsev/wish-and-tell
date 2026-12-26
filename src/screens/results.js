import { h, svgEl, fmtDate, uid } from '../util.js';
import { t, lang, ensureLang, tagLabel, togetherFor } from '../i18n.js';
import { store } from '../store.js';
import { topbar, icon, btn, toast, chips, sheet, statusBox, errorBox, aiWait, whenCalm } from '../ui.js';
import * as E from '../engine.js';
import { render as avatarSvg } from '../avatar.js';
import { ideaCount, hasEnvelope, setEnv, ensureAutoResults, aiResults, aiState, onAI, stopAI, autoAvatar, addMore, newGame } from '../game.js';
import { aiReady } from '../ai/index.js';
import { makeLink, packQs, shareLink, qrSvg, storyCard, shareStory, printNode, appUrl } from '../share.js';
import { go, rerender } from '../nav.js';
import { BRAND } from '../brand.js';
import { sendReply } from '../sync.js';
import { listEditor, copyListBtn, PERSONAL, getList, setList, inList, toggleInList, sendWishlist } from '../wishlist.js';
import { shareLink as shareMsg } from '../share.js';

let purify = null;
export async function safeSvg(svg) {
  purify = purify || (await import('../vendor/purify.es.mjs')).default;
  return purify.sanitize(svg, { USE_PROFILES: { svg: true, svgFilters: true }, FORBID_TAGS: ['image', 'use', 'a', 'foreignObject', 'style', 'script'], FORBID_ATTR: ['href', 'xlink:href'] });
}
export function avatarNode(game, pid, { reveal = false } = {}) {
  const av = game.res?.avatar?.[pid];
  const pic = h('div.pic');
  const svg = av?.traits ? avatarSvg(av.traits, { label: av.title }) : '';
  pic.append(svgEl(svg));
  return h('div' + (reveal ? '.reveal' : ''), pic);
}
function portraitCard(game, pid, { reveal = true, tools } = {}) {
  const p = game.players.find((x) => x.id === pid);
  const av = game.res.avatar[pid];
  const pic = avatarNode(game, pid, { reveal });
  return h('section.paper.portrait', pic, tools ? tools(pic.querySelector('.pic')) : null, h('div.name', p.name), av.title ? h('div.title', av.title) : null, av.about ? h('p.about', av.about) : null);
}
const topTags = (game, pid, n = 3) => E.top(E.profile(game, pid).tags, n).map((x) => tagLabel(x, game.lang));

async function doShareCard(game, pid, btnEl) {
  const p = game.players.find((x) => x.id === pid), av = game.res.avatar[pid];
  if (btnEl) btnEl.disabled = true;
  try {
    const svg = avatarSvg(av.traits);
    const blob = await storyCard({ svg, name: p.name, title: av.title, about: av.about, chips: topTags(game, pid), cta: t('share.cta'), lang: game.lang });
    const text = t('share.text', { name: p.name, title: av.title || p.name, url: appUrl() });
    const r = await shareStory(blob, `${BRAND.short} ${p.name}.png`.replace(/[^\p{L}\p{N} ._-]/gu, ''), text);
    if (r === 'downloaded') toast(t('share.saved'));
  } catch { toast(t('err.text')); }
  if (btnEl) btnEl.disabled = false;
}
function printGame(game, pid, extra) {
  const p = game.players.find((x) => x.id === pid), av = game.res.avatar?.[pid];
  const box = h('div', h('h1', `${BRAND.name}: ${p?.name || ''}`), h('p.muted', fmtDate(game.createdAt, lang())));
  if (av) box.append(h('div.pp', h('div.pic', svgEl(avatarSvg(av.traits))), h('h2', av.title || ''), h('p', av.about || '')));
  if (extra) box.append(extra);
  box.append(h('h2', t('res.answers')));
  game.qs.forEach((q, i) => { const a = E.answerTexts(game, i); if (a.length) box.append(h('div.pp', h('b', `${i + 1}. ${q.text}`), h('div', a.join('; ')))); });
  printNode(box, `${BRAND.short} ${p?.name || ''}`);
}

// Picture tools live right under the picture, so every tap shows its result where the eye already is.
function pictureTools(game, pid, refresh, reroll) {
  return () => h('div.row.pic-tools',
    btn(t('res.redraw'), () => reroll(pid), 'ghost', 'swap'),
    btn(t('res.share'), (e) => doShareCard(game, pid, e.currentTarget), 'lamp', 'share'));
}

export default async function results(id) {
  let game = store.game(id);
  if (!game) { go('#/'); return h('div'); }
  await ensureLang(game.lang);
  if (!game.done) { go(`#/play/${id}`); return h('div'); }
  game = ensureAutoResults(game);
  const root = h('div.screen.results');
  let first = true;
  const refresh = () => { game = store.game(id); if (game) { paint(); } };
  // The built-in portrait is already on screen; this only says what AI is doing to improve it.
  const retryAI = () => { aiResults(game, { force: true }); paint(); };
  const aiStatus = () => {
    const s = aiState(game.id, 'look');
    if (s.busy) return aiWait(t('res.ai.working'), () => aiState(game.id, 'look'), () => stopAI(game.id, 'look'));
    if (!s.error || !aiReady() || game.env === 'player') return null;
    return s.error.code === 'aborted' ? btn(t('res.ai.run'), retryAI, 'ghost w', 'spark') : errorBox(s.error, retryAI, t('res.ai.fail'));
  };

  // Next to each other, on one phone: first the portrait alone, for the person who answered; then the phone goes back.
  let ready = false;
  function handView() {
    const n = ideaCount(game);
    return [h('section.paper.stack.handback', h('div.hand-ic', { 'aria-hidden': 'true' }, ready ? '✉️' : '📱'),
      h('h2', ready ? (n ? t('hand.ready', { c: t('env.count', { n }) }) : t('res.notes')) : t('hand.q')),
      ready ? btn(t('env.open'), () => go(`#/vault/${game.id}`), 'lamp w', 'lock') : btn(t('hand.yes'), () => { game = setEnv(game, 'sealed'); ready = true; paint(); }, 'lamp w', 'check'),
      ready ? btn(t('hand.portrait'), () => { ready = false; paint(); }, 'ghost w') : null)];
  }
  const handBack = () => { game = setEnv(game, 'hand'); paint(); window.scrollTo(0, 0); };
  function interview() {
    const p = game.players[0];
    if (game.env === 'hand' || ready) return handView();
    const n = hasEnvelope(game) ? ideaCount(game) : 0;
    if (game.env === 'player') {
      return [portraitCard(game, p.id, { reveal: first, tools: pictureTools(game, p.id, refresh, reroll) }), aiStatus(),
        btn(t('hand.back'), handBack, 'lamp w', 'swap')];
    }
    return [
      // The secret envelope comes first: it's what the host was waiting for.
      hasEnvelope(game) ? h('button.envelope', { type: 'button', onclick: () => go(`#/vault/${game.id}`) },
        h('span.env-seal', { 'aria-hidden': 'true' }, '✉️'),
        h('span.env-txt', h('small', t('env.kicker')), h('b', n ? t('env.count', { n }) : t('res.notes')), h('span', t('env.d'))),
        h('span.env-tag', '🔒 ' + t('env.only'))) : null,
      portraitCard(game, p.id, { reveal: first, tools: pictureTools(game, p.id, refresh, reroll) }), aiStatus(),
      h('div.row', btn(t('res.more5'), async (e) => { e.currentTarget.disabled = true; await addMore(game, 5); go(`#/play/${game.id}`); }, 'ghost', 'plus'), btn(t('res.pdf'), () => printGame(game, p.id), 'ghost', 'print')),
    ];
  }
  function reroll(pid) {
    const g = store.game(game.id); const cur = g.res.avatar[pid];
    const n = (cur.reroll || 0) + 1; const fresh = autoAvatar(g, pid, n);
    g.res.avatar[pid] = { ...cur, traits: fresh.traits, reroll: n, showAi: false }; store.saveGame(g); refresh();
  }

  // Sent back to the asker as soon as the results open; retried by hand if the network failed.
  let sending = false, sendErr = false;
  async function pushReply() {
    if (sending || !game.remote || game.remote.sent) return;
    sending = true; sendErr = false; paint();
    try {
      await sendReply(game.remote.sid, { name: game.players[0].name, qs: game.qs, ans: game.ans });
      const g = store.game(game.id); g.remote = { ...g.remote, sent: Date.now() }; store.saveGame(g); game = g;
    } catch { sendErr = true; }
    sending = false; paint();
  }
  function remoteBanner() {
    const r = game.remote; if (r?.role !== 'player') return null;
    if (r.sent) return h('div.stack', statusBox('ok', t('ask.sent', { me: r.to })), btn(t('ask.tell', { me: r.to }), () => shareMsg({ url: appUrl(), text: t('ask.tell.msg') }), 'soft w', 'share'));
    if (sendErr) return h('div.stack', statusBox('bad', t('ask.fail')), btn(t('ask.retry'), pushReply, 'lamp w'));
    return statusBox('', t('ask.sending'));
  }
  function self() {
    const p = game.players[0], P = game.res.portrait || {};
    const sec = (title, list) => (list?.length ? h('div.kv', h('h3', title), h('ul.list', list.map((x) => h('li', x)))) : null);
    return [
      remoteBanner(),
      portraitCard(game, p.id, { reveal: first, tools: pictureTools(game, p.id, refresh, reroll) }), aiStatus(),
      h('div.row', game.remote?.role === 'player' ? null : btn(t('res.more5'), async (e) => { e.currentTarget.disabled = true; await addMore(game, 5); go(`#/play/${game.id}`); }, 'ghost', 'plus'), btn(t('res.pdf'), () => printGame(game, p.id, selfPrint(P)), 'ghost', 'print')),
      h('section.paper.stack', P.summary && P.summary.trim() !== (game.res.avatar?.[p.id]?.about || '').trim() ? h('p', { style: { fontSize: '18px' } }, P.summary) : null,
        sec(t('self.fills'), P.fills), sec(t('self.values'), P.values), sec(t('self.wants'), P.wants), sec(t('self.strengths'), P.strengths),
        sec(t('self.reflect'), P.reflect), P.step ? h('div.kv', h('h3', t('self.step')), h('p', P.step)) : null),
      // By link, the person who answers gets their portrait only: a wishlist here would hint at the surprise.
      game.remote?.role === 'player' ? null : selfList(game),
      game.remote?.role === 'player' ? h('section.paper.stack', h('h3', { style: { fontSize: '21px' } }, t('ask.try.t')), h('p.sub', t('ask.try.d')), btn(t('ask.try'), () => go('#/new/interview'), 'lamp', 'arrowNext')) : null,
    ];
  }
  const selfPrint = (P) => h('div', P.summary ? h('p', P.summary) : null, ...[['self.fills', P.fills], ['self.values', P.values], ['self.wants', P.wants], ['self.reflect', P.reflect]].filter(([, l]) => l?.length).map(([k, l]) => h('div.pp', h('h2', t(k)), h('div', l.join(' · ')))));

  function guess() {
    const s = E.guessScore(game);
    const [a, b] = game.players;
    const pa = s[a.id], pb = s[b.id];
    const ra = pa.total ? pa.right / pa.total : 0, rb = pb.total ? pb.right / pb.total : 0;
    const headline = Math.abs(ra - rb) < 0.01 ? t('guessres.tie') : ra > rb ? t('guessres.wins', { a: a.name, b: b.name, g: a.g }) : t('guessres.wins', { a: b.name, b: a.name, g: b.g });
    const misses = game.qs.map((q, i) => ({ q, a: game.ans[i], i })).filter((x) => x.a && x.a.pick != null && x.a.guess != null && x.a.pick !== x.a.guess);
    const tags = E.top(Object.entries({ ...E.profile(game, a.id).tags }).reduce((acc, [k, v]) => ({ ...acc, [k]: v + (E.profile(game, b.id).tags[k] || 0) }), { ...E.profile(game, b.id).tags }), 4);
    const together = tags.flatMap((x) => togetherFor(x, game.lang).slice(0, 2)).slice(0, 6);
    const pname = (id2) => game.players.find((x) => x.id === id2)?.name;
    return [
      h('div.score', [a, b].map((p) => h('div', h('b', `${s[p.id].right}/${s[p.id].total}`), h('span', t('guessres.of', { name: p.name, g: p.g }))))),
      h('h2.center', { style: { fontSize: '26px' } }, headline),
      h('div.duo', [a, b].map((p) => h('div.paper.portrait', { style: { padding: '14px', gap: '6px' } }, avatarNode(game, p.id, { reveal: first }), h('b', { style: { fontFamily: 'var(--serif)', fontSize: '20px' } }, p.name), h('small', { style: { color: 'var(--amber)', fontWeight: 600 } }, game.res.avatar[p.id]?.title || '')))),
      misses.length ? h('section.paper.stack', h('h3', { style: { fontSize: '21px' } }, t('guessres.talk')), h('p.sub.small', t('guessres.talk.d')),
        h('div', misses.map(({ q, a: x }) => h('div.qa', h('b', q.text), h('span', `${pname(x.subj)}: ${q.opts[x.pick]?.t}`), h('span', t('guessres.thought', { name: game.players.find((p) => p.id !== x.subj)?.name, a: q.opts[x.guess]?.t, g: game.players.find((p) => p.id !== x.subj)?.g })))))) : null,
      together.length ? h('section.paper.stack', h('h3', { style: { fontSize: '21px' } }, t('guessres.together')), h('ul.list', together.map((x) => h('li', x)))) : null,
      h('div.row', btn(t('guessres.again'), () => { const g2 = newGame({ mode: 'guess', players: [{ ...b }, { ...a }].map((p, i) => ({ ...p, id: i ? 'b' : 'a' })), deck: 'mix', length: game.qs.length }); go(`#/play/${g2.id}`); }, 'lamp'), btn(t('res.share'), () => doShareCard(game, a.id), 'soft', 'share')),
    ];
  }

  async function challenge() {
    const p = game.players[0];
    const link = await makeLink('c', { k: 'c', id: game.id, n: p.name, g: p.g, l: game.lang, q: packQs(game.qs), a: game.ans.map((x) => x?.pick ?? null), t: game.createdAt });
    const qr = h('div.qr'); qrSvg(link).then((s) => { if (s) qr.append(svgEl(s)); else qr.remove(); });
    const field = h('input.inp', { readonly: true, value: link, onfocus: (e) => e.target.select() });
    const res = (game.results || []).slice().sort((x, y) => y.at - x.at);
    return [
      h('section.paper.stack', { style: { textAlign: 'center' } }, h('h2', t('chal.ready')), h('p.sub', t('chal.text', { n: game.qs.length })), qr,
        h('div.linkbox', field), h('div.row', btn(t('chal.send'), async () => { const r = await shareLink({ url: link, title: BRAND.name, text: t('chal.msg', { name: p.name }) }); if (r === 'copied') toast(t('copied')); }, 'lamp', 'share'))),
      h('section.paper.stack', h('h3', { style: { fontSize: '21px' } }, t('chal.results')),
        res.length ? h('div', res.map((r) => { const right = r.x.filter((v, i) => v != null && v === game.ans[i]?.pick).length; return h('button.note-card', { type: 'button', style: { background: 'var(--paper-2)', color: 'var(--ink)', marginTop: '8px' }, onclick: () => compareSheet(game, r) }, icon('two'), h('div', h('b', `${r.by}: ${right}/${game.qs.length}`), h('span', { style: { color: 'var(--ink-2)' } }, fmtDate(r.at, lang())))); })) : h('p.sub', t('chal.none'))),
      portraitCard(game, p.id, { reveal: first }),
    ];
  }

  function reply() {
    const them = game.players[0], me = game.players[1];
    const right = game.ans.filter((a) => a && a.guess != null && a.guess === a.pick).length;
    const total = game.qs.length;
    return [
      h('div.score', { style: { gridTemplateColumns: '1fr' } }, h('div', h('b', `${right}/${total}`), h('span', t('replyres.of', { name: them.name })))),
      h('section.paper.stack', h('h3', { style: { fontSize: '21px' } }, t('replyres.send.title', { name: them.name })), h('p.sub', t('replyres.send.text', { name: them.name })),
        btn(t('replyres.send'), async () => {
          const link = await makeLink('r', { k: 'r', cid: game.src?.cid, n: them.name, g: them.g, by: me.name, l: game.lang, q: packQs(game.qs), a: game.ans.map((x) => x?.pick ?? null), x: game.ans.map((x) => x?.guess ?? null), t: Date.now() });
          const r = await shareLink({ url: link, title: BRAND.name, text: t('replyres.msg', { name: me.name, a: right, b: total }) }); if (r === 'copied') toast(t('copied'));
        }, 'lamp', 'share')),
      h('section.paper.stack', h('h3', { style: { fontSize: '21px' } }, t('replyres.turn')), h('p.sub', t('replyres.turn.d', { name: them.name })),
        btn(t('replyres.turn.btn'), () => { const g2 = newGame({ mode: 'challenge', players: [{ id: 'a', name: me.name, g: store.settings().me?.g || '' }], deck: 'mix', length: total }); g2.qs = game.qs.map((q) => ({ ...q, opts: q.opts.map((o) => ({ ...o })) })); store.saveGame(g2); go(`#/play/${g2.id}`); }, 'soft')),
      btn(t('replyres.secret', { name: them.name }), () => go(`#/vault/${game.id}`), 'ghost w', 'lock'),
      h('section.paper', h('h3', { style: { fontSize: '21px', marginBottom: '6px' } }, t('res.answers')), h('div', game.qs.map((q, i) => { const a = game.ans[i] || {}; const ok = a.guess === a.pick; return h('div.qa', h('b', q.text), h('span', `${them.name}: ${q.opts[a.pick]?.t || '—'}`), h('span.m.' + (ok ? 'y' : 'n'), ok ? t('guess.right') : `${t('you')}: ${q.opts[a.guess]?.t || '—'}`)); }))),
    ];
  }

  async function paint() {
    const parts = { interview, self, guess, challenge, reply }[game.mode];
    const body = parts ? await parts() : [];
    const title = { interview: game.players[0].name, self: game.remote ? game.players[0].name : t('mode.self'), guess: t('mode.guess'), challenge: t('mode.challenge'), reply: t('mode.reply') }[game.mode];
    // While the other person holds the phone, "back" leads to handing it over, not to the host's home screen.
    const held = game.mode === 'interview' && game.env === 'player';
    root.replaceChildren(topbar(title, { back: held ? handBack : '#/' }), ...body.flat().filter(Boolean), held || game.env === 'hand' ? '' : h('a.btn.link', { href: '#/', style: { justifySelf: 'center' } }, t('home')));
    first = false;
  }
  // Start before the first paint, so the page doesn't jump a moment later.
  onAI('results', game.id, () => whenCalm(root, refresh));
  aiResults(game);
  await paint();
  if (game.remote?.role === 'player' && !game.remote.sent) pushReply();
  return { node: root, title: game.players[0]?.name || '' };
}

function compareSheet(game, r) {
  sheet(() => h('div.stack', h('h2', r.by), h('div', game.qs.map((q, i) => { const mine = game.ans[i]?.pick, theirs = r.x[i]; const ok = mine === theirs; return h('div.qa', h('b', q.text), h('span', `${t('you')}: ${q.opts[mine]?.t || '—'}`), h('span.m.' + (ok ? 'y' : 'n'), ok ? t('guess.right') : `${r.by}: ${q.opts[theirs]?.t || '—'}`)); }))));
}

// Wish card: a link with what makes you happy, for the people who love you.
// The wishlist: starts from what the answers showed, then it's theirs to edit and send.
// The person's own wishlist, shared by all their games. This game adds suggestions to it.
function selfList(game) {
  const p = game.players[0];
  const prof = E.profile(game, p.id);
  // Suggestions only: nothing gets into the list until it's tapped.
  const ideas = E.selfIdeas(game, game.lang);
  // A list kept with the game by older versions moves to the personal one as it was.
  if (!getList(PERSONAL) && game.res.list?.items?.length) setList(PERSONAL, { items: game.res.list.items, no: game.res.list.no || '', sizes: game.res.list.sizes || '' });
  // Wishes added at the end of the game go straight into the list, once per game.
  const wishes = E.wishesOf(game);
  if (wishes.length && !game.res.wishAdded) {
    wishes.forEach((x) => { if (!inList(PERSONAL, x)) toggleInList(PERSONAL, { t: x }); });
    game.res.wishAdded = true; store.saveGame(game);
  }
  // "What you'd rather not get" answers go to the matching field, once per game.
  const no = E.avoidOf(game).texts;
  if (no.length && !game.res.noAdded) {
    const L = getList(PERSONAL) || { items: [], no: '', sizes: '' };
    const have = (L.no || '').toLowerCase();
    setList(PERSONAL, { ...L, no: [L.no, ...no.filter((x) => !have.includes(x.toLowerCase()))].filter(Boolean).join(', ').slice(0, 300) });
    game.res.noAdded = true; store.saveGame(game);
  }
  const out = h('div.stack');
  const tags = Object.fromEntries(E.top(prof.tags, 6).map((x) => [x, prof.tags[x]]));
  const send = (L) => sendWishlist(L, { name: p.name, g: p.g, lang: game.lang, av: game.res.avatar?.[p.id]?.traits, tags, out, makeLink, qrSvg, shareLink, brand: BRAND.name, holder: PERSONAL });
  const sugg = h('div.sugg');
  const paintSugg = () => {
    const rest = ideas.filter((x) => !inList(PERSONAL, x));
    sugg.replaceChildren(...(rest.length ? [h('small', '✨ ' + t('wl.from.game')), ...rest.map((x) => h('button.sugg-chip', { type: 'button', onclick: () => { toggleInList(PERSONAL, { t: x }); paintSugg(); ed.repaint(); } }, '+ ' + x))] : []));
  };
  const ed = listEditor(PERSONAL, { kind: 'self', extra: sugg, actions: (L) => [h('div.row', btn(t('wl.send'), () => send(L), 'lamp', 'share'), copyListBtn(L, t('wl.title.self') + ': ' + p.name)), out], onChange: () => paintSugg() });
  paintSugg();
  return ed;
}
export { uid };
