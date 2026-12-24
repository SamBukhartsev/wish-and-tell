import { h, svgEl, clean } from '../util.js';
import { t, deckName, talkGeneric, soloTalk, ensureLang } from '../i18n.js';
import { store } from '../store.js';
import { topbar, iconBtn, icon, btn, menuSheet, toast, input } from '../ui.js';
import { DECKS } from '../data/bank.js';
import * as E from '../engine.js';
import { maybeFollowup, hasEnvelope } from '../game.js';
import { baseFigure } from '../avatar.js';
import { go } from '../nav.js';

const MIN = 5;
const deckColor = (q) => DECKS.find((d) => d.id === q.deck)?.color || '#B9A6F5';

function opt(text, { pressed = false, single = false, onclick, cls = '', badges = [] } = {}) {
  return h('button.opt' + (single ? '.single' : '') + (cls ? '.' + cls : ''), { type: 'button', 'aria-pressed': String(pressed), onclick },
    h('span.box', icon('check')), h('span', text), ...badges.map((b) => h('span.who' + (b.g ? '.g' : ''), b.t)));
}

export default async function play(id) {
  const game = store.game(id);
  if (!game) { go('#/'); return h('div'); }
  await ensureLang(game.lang);
  if (game.done) { go(`#/result/${id}`); return h('div'); }
  if (game.remote?.role === 'host') { go(`#/wait/${id}`); return h('div'); }
  const root = h('div.screen.play');
  const S = { sel: [], own: [], star: false, pick: null, loadedPos: -1, draft: '' };
  // Alone (for yourself or by link) there is nobody to tell: prompts invite to think and remember instead.
  const solo = game.mode === 'self', g0 = game.players[0]?.g;
  const talks = talkGeneric(g0, game.lang).map((x, i) => (solo && i === 1 ? soloTalk('any', g0, game.lang) : x));
  const save = () => store.saveGame(game);
  const p = (pid) => game.players.find((x) => x.id === pid);

  function loadPos() {
    if (S.loadedPos === game.pos) return;
    S.loadedPos = game.pos;
    const a = game.ans[game.pos] || {};
    S.sel = (a.sel || []).slice(); S.own = (a.own || []).slice(); S.star = !!a.star;
    S.pick = game.mode === 'reply' ? (a.guess ?? null) : (a.pick ?? null);
    S.draft = '';
  }
  // The last step before the results (or before the answers are sent): the person adds wishes of their own.
  const finish = () => {
    if (['interview', 'self'].includes(game.mode) && !game.wished) { S.wish = true; S.loadedPos = -1; save(); paint(); window.scrollTo(0, 0); return; }
    done();
  };
  const done = () => { game.done = true; if (hasEnvelope(game)) game.env = 'player'; game.pos = Math.min(game.pos, game.qs.length); save(); go(`#/result/${game.id}`); };
  const head = (title) => topbar(title, { back: '#/', actions: [iconBtn('more', t('more'), menu)] });
  const progress = () => {
    const n = game.qs.length, i = Math.min(game.pos, n - 1);
    return h('div.progress', h('span', t('play.count', { a: i + 1, b: n })), h('div.track', h('i', { style: { width: `${(game.pos / n) * 100}%` } })));
  };
  function wishView() {
    const list = S.wishes ??= [];
    const inp = input({ maxlength: 90, placeholder: t('last.ph'), 'aria-label': t('last.ph') });
    const add = (v) => { const x = clean(v, 90); if (x && list.length < 10 && !list.some((y) => y.toLowerCase() === x.toLowerCase())) list.push(x); };
    const addTyped = () => { if (!inp.value.trim()) return; add(inp.value); paint(); root.querySelector('.own input')?.focus(); };
    inp.addEventListener('keydown', (e) => { if (e.key === 'Enter') addTyped(); });
    const ideas = E.selfIdeas(game, game.lang, { own: false, max: 14 }).filter((x) => !list.includes(x)).slice(0, 5);
    const commit = () => {
      add(inp.value);
      if (list.length) { game.qs.push({ id: 'wish', src: 'wish', deck: null, text: t('last.q'), talk: '', opts: [] }); game.ans[game.qs.length - 1] = { sel: [], own: list.slice(), star: true }; game.pos = game.qs.length; }
      game.wished = 1; done();
    };
    return [h('article.paper.qcard.wish-step', h('div.wish-ic', { 'aria-hidden': 'true' }, '✨'), h('h2.qtext', t('last.q')), h('p.hint', t('last.d')),
      list.length ? h('div.opts', list.map((v) => opt(v, { pressed: true, onclick: () => { S.wishes = list.filter((x) => x !== v); paint(); } }))) : null,
      h('div.own', inp, h('button', { type: 'button', onclick: addTyped, 'aria-label': t('play.own.add') }, icon('plus'))),
      ideas.length ? h('div.sugg', ideas.map((x) => h('button.sugg-chip', { type: 'button', onclick: () => { add(x); paint(); } }, '+ ' + x))) : null),
    h('div.bar', h('div', btn(t('play.back'), () => { S.wish = false; game.pos = Math.max(0, Math.min(game.pos, game.qs.length) - 1); S.loadedPos = -1; save(); paint(); }, 'ghost'),
      btn(game.remote ? t('last.send') : t('play.done'), commit, 'lamp')))];
  }
  function menu() {
    const answered = E.answeredCount(game);
    menuSheet(t('play.menu'), [
      ['interview', 'self'].includes(game.mode) && answered >= MIN && !S.wish ? { label: t('play.finish'), icon: 'check', run: finish } : null,
      ['interview', 'self'].includes(game.mode) && !S.wish ? { label: t('play.swap'), icon: 'swap', run: swap } : null,
      { label: t('play.pause'), icon: 'back', run: () => go('#/') },
    ]);
  }
  function swap() {
    const used = new Set([...game.qs.map((q) => q.id).filter(Boolean), ...E.usedIds(store.games(), game.players[0].name)]);
    const ids = E.buildSession({ mode: game.mode, deck: 'mix', length: 1, rel: game.players[0].rel, used, seed: Date.now() });
    const q = ids[0] && E.bankQuestion(ids[0], game.mode === 'guess' ? game.players[game.pos % 2]?.g : game.players[0].g, game.lang);
    if (!q) { toast(t('play.swap.none')); return; }
    game.qs[game.pos] = q; game.ans[game.pos] = undefined; S.loadedPos = -1; save(); paint();
  }

  // ——— interview / self: several answers, own answer, "important" mark ———
  function multiCard() {
    const q = game.qs[game.pos];
    const ownIn = input({ maxlength: 90, placeholder: t('play.own.ph'), 'aria-label': t('play.own.ph') });
    ownIn.value = S.draft || '';
    const next = btn(game.pos >= game.qs.length - 1 && game.wished ? t('play.done') : t('play.next'), () => commit(), 'lamp');
    const sync = () => { next.disabled = !(S.sel.length || S.own.length || ownIn.value.trim()); };
    const addOwn = () => { const v = clean(ownIn.value, 90); if (v && !S.own.includes(v)) S.own.push(v); ownIn.value = ''; S.draft = ''; paint(); };
    ownIn.addEventListener('keydown', (e) => { if (e.key === 'Enter') addOwn(); });
    ownIn.addEventListener('input', () => { S.draft = ownIn.value; sync(); });
    const commit = () => {
      const v = clean(ownIn.value, 90); if (v && !S.own.includes(v)) S.own.push(v);
      if (!S.sel.length && !S.own.length) return;
      game.ans[game.pos] = { sel: S.sel.slice(), own: S.own.slice(), star: S.star };
      game.pos++; save();
      maybeFollowup(game, () => { /* the new question shows up when its turn comes */ });
      if (game.pos >= game.qs.length) finish(); else { S.loadedPos = -1; paint(); }
    };
    const talk = (solo && q.id && soloTalk(q.id, g0, game.lang)) || q.talk || talks[game.pos % talks.length];
    const card = h('div.deckstack', h('article.paper.qcard', { 'aria-live': 'polite' },
      h('div.qmeta', { style: { '--c': deckColor(q) } }, h('span.dot'), h('span', q.deck ? (DECKS.some((d) => d.id === q.deck) ? deckName(q.deck, game.lang) : (store.deck(q.deck)?.name || '')) : ''),
        q.src === 'ai' ? h('span.badge', icon('spark'), t('play.followup')) : null),
      h('h2.qtext', q.text),
      h('p.hint', t('play.multi')),
      h('div.opts', q.opts.map((o, k) => opt(o.t, { pressed: S.sel.includes(k), onclick: () => { S.sel = S.sel.includes(k) ? S.sel.filter((x) => x !== k) : [...S.sel, k]; paint(); } })),
        S.own.map((v) => opt(v, { pressed: true, onclick: () => { S.own = S.own.filter((x) => x !== v); paint(); } }))),
      h('div.own', ownIn, h('button', { type: 'button', onclick: addOwn, 'aria-label': t('play.own.add') }, icon('plus'))),
      h('div.qtools',
        h('button.tool', { type: 'button', 'aria-pressed': String(S.star), onclick: () => { S.star = !S.star; paint(); } }, icon('heart'), t('play.star')),
        h('button.tool', { type: 'button', onclick: swap }, icon('swap'), t('play.other')),
        h('button.tool', { type: 'button', onclick: () => { game.ans[game.pos] = { skip: true }; game.pos++; save(); if (game.pos >= game.qs.length) finish(); else { S.loadedPos = -1; paint(); } } }, icon('skip', 'flip'), t('play.skip'))),
      talk ? h('p.talk', (solo ? t('play.think', { g: g0 }) : t('play.talk')) + ' ' + talk) : null));
    sync();
    return [progress(), card, h('div.bar', h('div', btn(t('play.back'), () => { if (game.pos > 0) { game.pos--; S.loadedPos = -1; save(); paint(); } }, 'ghost', null, { disabled: game.pos === 0 }), next))];
  }

  // ——— challenge: answer about yourself, one choice ———
  function singleCard({ title, note, onPick, picked, marks, footer, nextLabel, onNext }) {
    const q = game.qs[game.pos];
    return h('div.deckstack', h('article.paper.qcard',
      h('div.qmeta', { style: { '--c': deckColor(q) } }, h('span.dot'), h('span', title || '')),
      note ? h('p.hint', { style: { marginTop: 0 } }, note) : null,
      h('h2.qtext', q.text),
      h('div.opts', q.opts.map((o, k) => opt(o.t, { single: true, pressed: picked === k, cls: marks?.[k]?.cls || '', badges: marks?.[k]?.badges || [], onclick: onPick ? () => onPick(k) : undefined }))),
      footer || null));
  }
  function challengeView() {
    const card = singleCard({ title: t('play.aboutyou'), note: t('play.honest'), picked: S.pick, onPick: (k) => { S.pick = k; paint(); } });
    const next = btn(game.pos >= game.qs.length - 1 ? t('play.done') : t('play.next'), () => {
      if (S.pick == null) return;
      game.ans[game.pos] = { pick: S.pick }; game.pos++; save();
      if (game.pos >= game.qs.length) finish(); else { S.loadedPos = -1; paint(); }
    }, 'lamp', null, { disabled: S.pick == null });
    return [progress(), card, h('div.bar', h('div', btn(t('play.back'), () => { if (game.pos > 0) { game.pos--; S.loadedPos = -1; save(); paint(); } }, 'ghost', null, { disabled: game.pos === 0 }), next))];
  }

  // ——— reply: guess a friend's answers from a link ———
  function replyView() {
    const them = game.players[0], me = game.players[1];
    if (!me.name) {
      const nm = input({ maxlength: 40, placeholder: t('reply.yourname.ph') });
      if (store.settings().me?.name) nm.value = store.settings().me.name;
      const goOn = () => { const v = clean(nm.value, 40); if (!v) { nm.classList.add('err'); nm.focus(); return; } me.name = v; store.set('me', { ...(store.settings().me || {}), name: v }); save(); paint(); };
      nm.addEventListener('keydown', (e) => { if (e.key === 'Enter') goOn(); });
      return [h('div.paper.stack', { style: { textAlign: 'center' } },
        h('div', { style: { width: '120px', margin: '0 auto' }, html: baseFigure() }),
        h('h2', t('reply.title', { name: them.name, g: them.g })), h('p.sub', t('reply.text', { name: them.name, n: game.qs.length, g: them.g })),
        h('label.field', { style: { textAlign: 'start' } }, h('span', t('reply.yourname')), nm)),
      h('div.bar', h('div', btn(t('reply.start'), goOn, 'lamp')))];
    }
    const a = game.ans[game.pos] || {};
    const revealed = a.guess != null;
    const marks = {};
    if (revealed) {
      marks[a.pick] = { cls: 'right', badges: [{ t: them.name }] };
      if (a.guess !== a.pick) marks[a.guess] = { cls: 'wrong', badges: [{ t: t('you'), g: true }] };
      else marks[a.pick].badges.push({ t: t('you'), g: true });
    }
    const card = singleCard({
      title: t('reply.q', { name: them.name }), note: revealed ? null : t('guess.how', { name: them.name, g: them.g }),
      picked: revealed ? null : S.pick, marks,
      onPick: revealed ? null : (k) => { a.guess = k; game.ans[game.pos] = { ...game.ans[game.pos], guess: k }; save(); paint(); },
      footer: revealed ? h('p.talk', { style: { fontStyle: 'normal', fontFamily: 'var(--sans)', fontWeight: 600, color: a.guess === a.pick ? 'var(--sage-ink)' : 'var(--rose-ink)' } }, a.guess === a.pick ? t('guess.right') : t('guess.miss', { name: them.name })) : null,
    });
    const next = btn(game.pos >= game.qs.length - 1 ? t('play.results') : t('play.next'), () => { game.pos++; save(); if (game.pos >= game.qs.length) finish(); else { S.loadedPos = -1; paint(); } }, 'lamp', null, { disabled: !revealed });
    return [progress(), card, h('div.bar', h('div', next))];
  }

  // ——— guess: two people, one phone ———
  function guessView() {
    const i = game.pos;
    const subj = game.players[i % 2], guesser = game.players[(i + 1) % 2];
    const a = game.ans[i] || (game.ans[i] = { subj: subj.id });
    const stage = game.stage || 'handoff';
    const setStage = (st) => { game.stage = st; save(); S.loadedPos = -1; paint(); };
    if (stage === 'handoff') {
      return [progress(), h('div.pass', h('div.art', { html: baseFigure() }), h('p', t('guess.handoff.pre')), h('div.who', subj.name), h('p', t('guess.handoff.text', { name: guesser.name, g: guesser.g })), btn(t('guess.handoff.btn', { name: subj.name }), () => setStage('answer'), 'lamp'))];
    }
    if (stage === 'answer') {
      const card = singleCard({ title: t('guess.answering', { name: subj.name }), note: t('play.honest'), picked: a.pick ?? null, onPick: (k) => { a.pick = k; save(); paint(); } });
      return [progress(), card, h('div.bar', h('div', btn(t('guess.hide'), () => setStage('pass'), 'lamp', null, { disabled: a.pick == null })))];
    }
    if (stage === 'pass') {
      return [progress(), h('div.pass', h('div.art', { html: baseFigure() }), h('p', t('guess.pass.pre')), h('div.who', guesser.name), h('p', t('guess.pass.text', { name: subj.name, g: subj.g })), btn(t('guess.handoff.btn', { name: guesser.name }), () => setStage('guess'), 'lamp'))];
    }
    if (stage === 'guess') {
      const card = singleCard({ title: t('reply.q', { name: subj.name }), note: t('guess.how', { name: subj.name, g: subj.g }), picked: a.guess ?? null, onPick: (k) => { a.guess = k; save(); paint(); } });
      return [progress(), card, h('div.bar', h('div', btn(t('guess.reveal'), () => setStage('reveal'), 'lamp', null, { disabled: a.guess == null })))];
    }
    // reveal
    const right = a.pick === a.guess;
    const marks = { [a.pick]: { cls: 'right', badges: [{ t: subj.name }] } };
    if (!right) marks[a.guess] = { cls: 'wrong', badges: [{ t: guesser.name, g: true }] }; else marks[a.pick].badges.push({ t: guesser.name, g: true });
    const q = game.qs[i];
    const talk = q.talk || talks[i % talks.length];
    const card = singleCard({ title: t('reply.q', { name: subj.name }), marks, footer: h('div.stack', h('p', { style: { fontWeight: 700, color: right ? 'var(--sage-ink)' : 'var(--rose-ink)' } }, right ? t('guess.right.name', { name: guesser.name, g: guesser.g }) : t('guess.miss.name', { name: guesser.name, g: guesser.g })), talk ? h('p.talk', t('play.talk.both') + ' ' + talk) : null) });
    const next = btn(i >= game.qs.length - 1 ? t('play.results') : t('play.next'), () => { game.pos++; game.stage = 'handoff'; save(); if (game.pos >= game.qs.length) finish(); else { S.loadedPos = -1; paint(); } }, 'lamp');
    return [progress(), card, h('div.bar', h('div', next))];
  }

  const answeredAny = () => game.ans.some((a) => a && (a.sel?.length || a.own?.length || a.skip));
  // Before the first question: a small invitation for the person answering, with an honest word about the surprise.
  function inviteView() {
    return [h('section.paper.stack.invite',
      h('div.art', { html: baseFigure() }),
      h('h2', t('invite.title')),
      h('p', t('invite.text', { n: game.qs.length })),
      btn(t('invite.go'), () => { game.intro = 1; save(); paint(); }, 'lamp w', 'arrowNext')),
      game.host?.surprise === false ? '' : h('p.sub.small.center', t('invite.secret'))];
  }
  function paint() {
    loadPos();
    const titles = { interview: game.players[0].name, self: t('mode.self'), challenge: t('mode.challenge'), reply: t('mode.reply'), guess: game.players.map((x) => x.name).join(' & ') };
    let body;
    if (game.mode === 'guess') body = guessView();
    else if (game.mode === 'challenge') body = challengeView();
    else if (game.mode === 'reply') body = replyView();
    else if (game.mode === 'interview' && !game.intro && game.pos === 0 && !answeredAny()) body = inviteView();
    else if (S.wish || game.pos >= game.qs.length) { S.wish = true; body = wishView(); }
    else body = multiCard();
    root.replaceChildren(head(titles[game.mode] || ''), ...body);
  }
  paint();
  void p; void svgEl;
  return { node: root, title: game.players[0]?.name || '' };
}
