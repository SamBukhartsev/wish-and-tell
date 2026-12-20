// Questions by link. The asker waits here for the reply; the other person answers on their own phone.
import { h, uid, svgEl, copyText } from '../util.js';
import { t, ensureLang, hasLang } from '../i18n.js';
import { adoptLang } from '../lang.js';
import { store } from '../store.js';
import { topbar, btn, statusBox, input, field, toast, confirmSheet, iconBtn, menuSheet } from '../ui.js';
import { syncState, signIn, onSync, onReply, watchSurveys, fetchSurvey, closeSurvey, myUid, ensureAuth } from '../sync.js';
import { shareLink, qrSvg, appUrl } from '../share.js';
import { baseFigure } from '../avatar.js';
import { go } from '../nav.js';

export const surveyUrl = (sid) => `${appUrl()}#/s/${sid}`;

// ——— The asker: the link to send and a live wait for the answer ———
export async function waitScreen(id) {
  const game = store.game(id);
  if (!game || !game.remote) { go('#/'); return h('div'); }
  await ensureLang(game.lang);
  if (game.done) { go(`#/result/${id}`); return h('div'); }
  const name = game.players[0].name, url = surveyUrl(game.remote.sid);
  const root = h('div.screen');
  const send = async () => {
    const r = await shareLink({ url, title: t('wait.share'), text: t('wait.msg', { me: game.remote.from || '', n: game.qs.length }) });
    if (r === 'copied') toast(t('copied'));
  };
  const qr = h('div.qr');
  qrSvg(url).then((svg) => { if (svg) qr.innerHTML = svg; }).catch(() => {});
  function paint() {
    const user = myUid();
    root.replaceChildren(
      topbar(t('mode.interview'), { actions: [iconBtn('more', t('more'), () => menuSheet(name, [
        { label: t('wait.delete'), icon: 'trash', danger: true, run: async () => { if (await confirmSheet(t('delete.q'), t('delete.t'), t('delete'), true)) { closeSurvey(game.remote.sid); store.deleteGame(game.id); go('#/'); } } },
      ]))] }),
      h('section.paper.stack.wait-card',
        h('div.fig', svgEl(baseFigure())),
        h('h2', t('wait.title', { name })),
        h('p.sub', t('wait.d', { name })),
        btn(t('wait.share'), send, 'lamp w', 'share'),
        h('div.row', btn(t('vault.copy'), async () => { await copyText(url); toast(t('copied')); }, 'ghost', 'copy')),
        qr,
        user ? statusBox('', t('wait.live', { name }), h('span.dots', { style: { marginInlineStart: '8px' } }, h('i'), h('i'), h('i')))
          : h('div.stack', statusBox('bad', t('wait.signin')), btn(t('sync.signin'), async () => { try { await signIn(); } catch { /* shown by sync */ } }, 'soft w', 'user'))),
    );
  }
  paint();
  ensureAuth().then(() => { watchSurveys(); paint(); }).catch(() => {});
  const offA = onSync(() => { watchSurveys(); paint(); });
  const offB = onReply((g) => { if (g.id === id) go(`#/result/${id}`); });
  return { node: root, cleanup: () => { offA(); offB(); }, title: t('mode.interview') };
}

// ——— The person who answers: no account needed ———
export async function askScreen(sid) {
  const mine = store.allGames().find((g) => g.remote?.role === 'player' && g.remote.sid === sid);
  if (mine) { go(mine.done ? `#/result/${mine.id}` : `#/play/${mine.id}`); return h('div'); }
  let sv = null;
  try { sv = await fetchSurvey(sid); } catch { sv = undefined; }
  if (sv?.lang && hasLang(sv.lang)) { await adoptLang(sv.lang); await ensureLang(sv.lang); }
  if (!sv || sv.status !== 'open' || !sv.qs.length) {
    return h('div.screen', topbar(''), h('section.paper.stack', h('h2', sv === undefined ? t('ask.fail') : t('ask.closed')), h('a.btn.lamp', { href: '#/' }, t('home'))));
  }
  const name = input({ maxlength: 40, value: sv.name || '' });
  const start = () => {
    const n = name.value.trim() || sv.name || t('setup.me');
    const game = { id: uid(10), v: 1, mode: 'self', lang: sv.lang, deck: 'mix', length: sv.qs.length, players: [{ id: 'a', name: n, g: sv.g, rel: 'self' }], qs: sv.qs, ans: [], pos: 0, done: false, res: {}, createdAt: Date.now(), followups: 0, remote: { role: 'player', sid, to: sv.from } };
    store.saveGame(game);
    go(`#/play/${game.id}`);
  };
  return {
    node: h('div.screen', topbar(''),
      h('section.paper.stack.wait-card',
        h('div.fig', svgEl(baseFigure())),
        h('h2', t('invite.title')),
        h('p.sub', t('ask.d', { me: sv.from, n: sv.qs.length })),
        sv.surprise === false ? null : h('div.secret', h('b', '🤫 ' + t('invite.secret')), h('span', t('invite.secret.d', { me: sv.from }))),
        field(t('ask.name'), name),
        btn(t('ask.start'), start, 'lamp w', 'arrowNext')),
      h('p.sub.small.center', t('ask.private', { me: sv.from }))),
    title: t('ask.title', { me: sv.from }),
  };
}
