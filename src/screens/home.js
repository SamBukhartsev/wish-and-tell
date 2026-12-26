import { h, svgEl, fmtDate } from '../util.js';
import { t, lang } from '../i18n.js';
import { store } from '../store.js';
import { icon, iconBtn, menuSheet, confirmSheet, sheet, btn, langPill, toast, safetySheet } from '../ui.js';
import { syncAvailable, syncState, signIn, signOut, onSync } from '../sync.js';
import { render as avatarSvg, baseFigure } from '../avatar.js';
import { aiReady } from '../ai/index.js';
import { hasEnvelope, setEnv } from '../game.js';
import { answeredCount, guessScore, bankQuestion } from '../engine.js';
import { QUESTIONS, DIRECT_IDS } from '../data/bank.js';
import { go } from '../nav.js';
import { changeLang } from '../lang.js';
import { BRAND, MARK } from '../brand.js';

// A circular postmark: the one graphic device on the home screen.
const POSTMARK = `<svg viewBox="0 0 100 100" fill="none" stroke="currentColor" aria-hidden="true"><circle cx="50" cy="50" r="30" stroke-width="2.5"/><circle cx="50" cy="50" r="23" stroke-width="1.2"/><path d="M50 37v13l9 6" stroke-width="2.5" stroke-linecap="round"/><path d="M78 30c6 4 12 4 18 0M78 42c6 4 12 4 18 0M78 54c6 4 12 4 18 0M78 66c6 4 12 4 18 0" stroke-width="2" stroke-linecap="round"/></svg>`;

// Today's question: the same for everyone on a given day, taken from the light and personal decks.
const DAILY = QUESTIONS.filter((q) => q.depth <= 2 && q.deck !== 'team' && !DIRECT_IDS.includes(q.id));
function todaysQuestion() {
  const day = Math.floor((Date.now() - new Date().getTimezoneOffset() * 60000) / 86400000);
  const q = DAILY.length ? bankQuestion(DAILY[day % DAILY.length].id, 'n', lang()) : null;
  return { text: q?.text || '', day: new Date() };
}
function hero() {
  const { text, day } = todaysQuestion();
  const [w1, w2] = BRAND.name.split('&').map((x) => x.trim());
  const mark = h('span.mark'); mark.innerHTML = MARK;
  return h('section.hero',
    h('div.masthead', h('h1.word', mark, h('span', w2 ? [w1 + ' ', h('span.amp', '&'), ' ' + w2] : BRAND.name)), h('p.tag', t('home.tagline'))),
    text ? h('figure.stamp.qotd', { style: { margin: '8px 6px 0' } }, h('div.face',
      h('span.postmark', { html: POSTMARK }),
      h('p.q', text),
      h('div.foot', h('span', fmtDate(day.getTime(), lang())), h('span.denom', '?')))) : null);
}

export const MODE_COLORS = { interview: '#9B86E8', guess: '#E0708A', self: '#4E9FD0', challenge: '#E0708A', reply: '#E0708A' };
const MODE_ICON = { interview: 'eye', guess: 'two', self: 'mirror', challenge: 'link', reply: 'link' };

export function gameThumb(g) {
  const pid = g.mode === 'reply' ? null : g.players?.[0]?.id;
  const av = pid && g.res?.avatar?.[pid];
  const wrap = h('div.thumb');
  wrap.append(svgEl(av ? avatarSvg(av.traits) : baseFigure()));
  return wrap;
}
function gameLine(g) {
  const names = g.mode === 'guess' ? g.players.map((p) => p.name).join(' & ') : g.mode === 'reply' ? t('home.reply.of', { name: g.players[0]?.name || '' }) : (g.players?.[0]?.name || t('home.noname'));
  let sub = t('mode.' + g.mode) + ' · ' + fmtDate(g.createdAt || g.updatedAt, lang());
  if (!g.done && g.remote?.role === 'host') sub += ' · ' + t('home.waiting');
  else if (!g.done) sub += ' · ' + t('home.progress', { a: Math.min(answeredCount(g), g.qs.length), b: g.qs.length });
  else if (g.mode === 'guess') { const s = guessScore(g); sub += ' · ' + g.players.map((p) => `${s[p.id].right}/${s[p.id].total}`).join(' · '); }
  else if (g.res?.avatar?.[g.players?.[0]?.id]?.title) sub += ' · ' + g.res.avatar[g.players[0].id].title;
  return { names, sub };
}
export const openGame = (g) => go(g.done ? `#/result/${g.id}` : g.remote?.role === 'host' ? `#/wait/${g.id}` : `#/play/${g.id}`);

export function pickGuessKind() {
  sheet((close) => h('div.stack', h('h2', t('guess.kind.title')), h('p.sub', t('guess.kind.text')),
    h('button.mode', { type: 'button', onclick: () => { close(); go('#/new/guess'); } }, h('span.ic', icon('two')), h('b', t('guess.kind.same')), h('span', t('guess.kind.same.d'))),
    h('button.mode', { type: 'button', onclick: () => { close(); go('#/new/challenge'); } }, h('span.ic', icon('link')), h('b', t('guess.kind.link')), h('span', t('guess.kind.link.d')))));
}

export default function home() {
  const games = store.games();
  const modes = h('div.modes',
    mode('interview', () => go('#/new/interview')),
    mode('guess', pickGuessKind),
    mode('self', () => go('#/new/self')));
  // The person's own wishlist, one tap from home.
  const wl = store.settings().wishlist?.items?.length || 0;
  const wishBtn = h('button.note-card.wl-card', { type: 'button', onclick: () => go('#/wishlist') }, h('span.blk-ic', { 'aria-hidden': 'true' }, '📝'), h('div', h('b', t('wl.title.self') + (wl ? ` · ${wl}` : '')), h('span', wl ? t('wl.home.d') : t('wl.home.empty'))));
  const list = h('div.games', games.slice(0, 30).map((g) => {
    const { names, sub } = gameLine(g);
    return h('div', h('div', { style: { position: 'relative' } },
      h('button.gm', { type: 'button', onclick: () => openGame(g), style: { paddingInlineEnd: '56px' } }, gameThumb(g), h('b', names), h('small', sub)),
      moreBtn(g, names)),
      hasEnvelope(g) && (!g.env || g.env === 'open') ? h('button.gm-gifts', { type: 'button', onclick: () => go(`#/vault/${g.id}`) }, '🎁 ' + t('home.gifts')) : null);
  }));
  const active = games.find((g) => !g.done && answeredCount(g) > 0 && g.mode !== 'reply' && !g.remote);
  // Envelopes nobody has opened yet stand first, above everything else.
  const waiting = games.filter((g) => hasEnvelope(g) && g.env && g.env !== 'open').slice(0, 3).map((g) => h('button.envelope.env-wait', { type: 'button', onclick: () => {
    if (g.env === 'sealed') { go(`#/vault/${g.id}`); return; }
    setEnv(g, 'hand'); go(`#/result/${g.id}`);
  } }, h('span.env-seal', { 'aria-hidden': 'true' }, '✉️'), h('span.env-txt', h('b', t('home.envelope', { name: g.players[0].name })), h('span', t('env.open')))));
  return {
    node: h('div.screen.home',
      h('header.top', iconBtn('gear', t('settings.title'), () => go('#/settings')), langPill(changeLang), h('span.grow'), iconBtn('cards', t('decks.title'), () => go('#/decks')), accountBtn()),
      ...waiting,
      hero(),
      active ? h('button.note-card', { type: 'button', onclick: () => openGame(active) }, icon('arrowNext', 'flip'), h('div', h('b', t('home.continue', { name: gameLine(active).names })), h('span', t('home.progress', { a: answeredCount(active), b: active.qs.length })))) : null,
      modes, wishBtn,
      aiReady() ? null : h('button.note-card', { type: 'button', onclick: () => go('#/settings/ai') }, icon('spark'), h('div', h('b', t('home.ai.title')), h('span', t('home.ai.text')))),
      games.length ? h('div.section-h', h('span', t('home.games'))) : null,
      games.length ? list : null,
      accountCard(),
    ),
    title: '',
  };
}
function moreBtn(g, names) {
  const b = iconBtn('more', t('more'), () => menuSheet(names, [
    { label: g.done ? t('open') : t('continue'), icon: 'arrowNext', run: () => openGame(g) },
    { label: t('delete'), icon: 'trash', danger: true, run: async () => { if (await confirmSheet(t('delete.q'), t('delete.t'), t('delete'), true)) { store.deleteGame(g.id); go('#/'); } } },
  ]));
  b.style.cssText = 'position:absolute;inset-inline-end:6px;top:50%;transform:translateY(-50%)';
  return b;
}
function mode(kind, onclick) {
  return h('button.mode', { type: 'button', onclick }, h('span.ic', icon(MODE_ICON[kind])), h('b', t('mode.' + kind)), h('span', t('mode.' + kind + '.d')));
}
export { btn };

// Why sign in, and what happens to the answers: the reason first, the safety details one tap away.
function accountCard() {
  if (!syncAvailable()) return null;
  const box = h('section.paper.stack.acc-card');
  const put = (el, ...kids) => el.replaceChildren(...kids);
  const paint = () => {
    const { user, status } = syncState();
    box.classList.toggle('on', !!user);
    if (user) { put(box, h('p.sub.small', '☁️ ' + t('home.acc.on')), btn(t('safe.t'), safetySheet, 'link')); return; }
    put(box, h('h3', t('home.acc.t')),
      h('ul.acc-list', [['📱', 'home.acc.1'], ['🛟', 'home.acc.2'], ['🔒', 'home.acc.3']].map(([e, k]) => h('li', h('span', { 'aria-hidden': 'true' }, e), t(k)))),
      btn(status === 'connecting' ? t('sync.connecting') : t('sync.signin'), async (e) => { e.currentTarget.disabled = true; try { await signIn(); } catch (err) { toast(t('sync.error', { e: err.code || err.message })); } paint(); }, 'lamp w', 'user'),
      btn(t('safe.t'), safetySheet, 'link'), h('p.sub.small.center', t('home.acc.no')));
  };
  paint();
  const off = onSync(() => { if (!box.isConnected) return off(); paint(); });
  return box;
}

// Top-right account button: a silhouette when signed out, the person's photo when signed in.
function accountBtn() {
  const b = h('button.ib.acct', { type: 'button' });
  const paint = () => {
    const { user, status } = syncState();
    const label = user ? (user.name || user.email) : t('sync.signin');
    b.setAttribute('aria-label', label); b.title = label;
    b.setAttribute('aria-busy', status === 'connecting' ? 'true' : 'false');
    b.replaceChildren(user?.photo ? h('img', { src: user.photo, alt: '', referrerpolicy: 'no-referrer' }) : icon('user'));
  };
  b.onclick = async () => {
    const { user } = syncState();
    if (!syncAvailable()) {
      sheet(h('div.stack', h('h2', t('set.account')), h('p.sub', t('sync.unavailable'))));
      return;
    }
    if (user) {
      sheet((close) => h('div.stack',
        h('div.account', user.photo ? h('img', { src: user.photo, alt: '', referrerpolicy: 'no-referrer' }) : icon('user'), h('div', h('b', user.name || user.email), h('div.sub.small', user.email))),
        btn(t('settings.title'), () => go('#/settings'), 'ghost w', 'gear'),
        btn(t('sync.signout'), async () => { await signOut(); close(); paint(); }, 'ghost w')));
      return;
    }
    b.disabled = true;
    try { await signIn(); } catch (err) { toast(t('sync.error', { e: err.code || err.message })); }
    b.disabled = false; paint();
  };
  paint();
  const off = onSync(() => { if (!b.isConnected) return off(); paint(); });
  return b;
}
