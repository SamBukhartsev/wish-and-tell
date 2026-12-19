import { h, svgEl, fmtDate } from '../util.js';
import { t, lang } from '../i18n.js';
import { store } from '../store.js';
import { icon, iconBtn, menuSheet, confirmSheet, sheet, btn, langPill } from '../ui.js';
import { render as avatarSvg, baseFigure } from '../avatar.js';
import { aiReady } from '../ai/index.js';
import { answeredCount, guessScore } from '../engine.js';
import { go } from '../nav.js';
import { changeLang } from '../lang.js';
import { BRAND } from '../brand.js';

// Two white figures from the original logo; one keeps a little box behind its back.
export const HERO = `<svg viewBox="0 0 640 400" xmlns="http://www.w3.org/2000/svg" aria-hidden="true"><defs><radialGradient id="hw" cx=".38" cy=".3" r=".85"><stop offset="0" stop-color="#fff"/><stop offset=".65" stop-color="#eeebf1"/><stop offset="1" stop-color="#c7c3d2"/></radialGradient></defs>
<g fill="#F7B538" opacity=".9"><circle cx="90" cy="90" r="6"/><circle cx="560" cy="70" r="5"/><path d="M600 200q2 10 12 12q-10 2-12 12q-2-10-12-12q10-2 12-12z"/><path d="M48 220q2 8 10 10q-8 2-10 10q-2-8-10-10q8-2 10-10z"/></g>
<g fill="#C6B7F2" opacity=".8"><circle cx="140" cy="40" r="4"/><circle cx="520" cy="250" r="5"/><rect x="40" y="140" width="10" height="10" rx="2" transform="rotate(20 45 145)"/></g>
<g transform="translate(282 4) scale(.8)"><path d="M0 0h70a14 14 0 0 1 14 14v26a14 14 0 0 1-14 14H24l-14 14v-14H0a14 14 0 0 1-14-14V14A14 14 0 0 1 0 0z" fill="#FBF3E6"/><circle cx="18" cy="27" r="5" fill="#2A1720"/><circle cx="35" cy="27" r="5" fill="#2A1720"/><circle cx="52" cy="27" r="5" fill="#2A1720"/></g>
<ellipse cx="200" cy="384" rx="78" ry="10" fill="#000" opacity=".25"/><ellipse cx="418" cy="384" rx="78" ry="10" fill="#000" opacity=".25"/>
<g transform="translate(16 10) scale(.92)"><rect x="158" y="258" width="38" height="116" rx="19" fill="url(#hw)"/><rect x="204" y="258" width="38" height="116" rx="19" fill="url(#hw)"/><rect x="-17" y="0" width="34" height="108" rx="17" fill="url(#hw)" transform="translate(154 180) rotate(16)"/><rect x="-17" y="0" width="34" height="108" rx="17" fill="url(#hw)" transform="translate(246 180) rotate(-30)"/><path d="M150 196Q150 166 180 166H220Q250 166 250 196L246 282Q244 300 226 300H174Q156 300 154 282Z" fill="url(#hw)"/><circle cx="200" cy="100" r="64" fill="url(#hw)"/><ellipse cx="190" cy="102" rx="6" ry="8" fill="#2A1720"/><ellipse cx="226" cy="102" rx="6" ry="8" fill="#2A1720"/><path d="M196 124q14 12 28 0" fill="none" stroke="#2A1720" stroke-width="4" stroke-linecap="round"/><ellipse cx="172" cy="122" rx="9" ry="5" fill="#F49AAC" opacity=".5"/><ellipse cx="240" cy="122" rx="9" ry="5" fill="#F49AAC" opacity=".5"/></g>
<g transform="translate(236 10) scale(.92)"><g transform="translate(268 262) rotate(8)"><rect x="-26" y="-22" width="52" height="46" rx="7" fill="#F7B538"/><rect x="-5" y="-22" width="10" height="46" fill="#E0708A"/><rect x="-26" y="-4" width="52" height="9" fill="#E0708A"/><path d="M0 -22q-16-18-21-5q5 7 21 5q16-18 21-5q-5 7-21 5z" fill="#E0708A"/></g><rect x="158" y="258" width="38" height="116" rx="19" fill="url(#hw)"/><rect x="204" y="258" width="38" height="116" rx="19" fill="url(#hw)"/><rect x="-17" y="0" width="34" height="108" rx="17" fill="url(#hw)" transform="translate(154 180) rotate(30)"/><rect x="-17" y="0" width="34" height="100" rx="17" fill="url(#hw)" transform="translate(246 180) rotate(10)"/><path d="M150 196Q150 166 180 166H220Q250 166 250 196L246 282Q244 300 226 300H174Q156 300 154 282Z" fill="url(#hw)"/><circle cx="200" cy="100" r="64" fill="url(#hw)"/><ellipse cx="174" cy="102" rx="6" ry="8" fill="#2A1720"/><ellipse cx="210" cy="102" rx="6" ry="8" fill="#2A1720"/><path d="M176 122q14 14 28 2" fill="none" stroke="#2A1720" stroke-width="4" stroke-linecap="round"/><ellipse cx="160" cy="122" rx="9" ry="5" fill="#F49AAC" opacity=".5"/><ellipse cx="228" cy="122" rx="9" ry="5" fill="#F49AAC" opacity=".5"/></g>
</svg>`;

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
  if (!g.done) sub += ' · ' + t('home.progress', { a: Math.min(answeredCount(g), g.qs.length), b: g.qs.length });
  else if (g.mode === 'guess') { const s = guessScore(g); sub += ' · ' + g.players.map((p) => `${s[p.id].right}/${s[p.id].total}`).join(' · '); }
  else if (g.res?.avatar?.[g.players?.[0]?.id]?.title) sub += ' · ' + g.res.avatar[g.players[0].id].title;
  return { names, sub };
}
export const openGame = (g) => go(g.done ? `#/result/${g.id}` : `#/play/${g.id}`);

export function pickGuessKind() {
  sheet((close) => h('div.stack', h('h2', t('guess.kind.title')), h('p.sub', t('guess.kind.text')),
    h('button.mode', { type: 'button', onclick: () => { close(); go('#/new/guess'); } }, h('span.ic', { style: { background: MODE_COLORS.guess } }, icon('two')), h('b', t('guess.kind.same')), h('span', t('guess.kind.same.d'))),
    h('button.mode', { type: 'button', onclick: () => { close(); go('#/new/challenge'); } }, h('span.ic', { style: { background: '#C25B76' } }, icon('link')), h('b', t('guess.kind.link')), h('span', t('guess.kind.link.d')))));
}

export default function home() {
  const games = store.games();
  const modes = h('div.modes',
    mode('interview', () => go('#/new/interview')),
    mode('guess', pickGuessKind),
    mode('self', () => go('#/new/self')));
  const list = h('div.games', games.slice(0, 30).map((g) => {
    const { names, sub } = gameLine(g);
    return h('div', { style: { position: 'relative' } },
      h('button.gm', { type: 'button', onclick: () => openGame(g), style: { paddingInlineEnd: '56px' } }, gameThumb(g), h('b', names), h('small', sub)),
      moreBtn(g, names));
  }));
  const active = games.find((g) => !g.done && answeredCount(g) > 0 && g.mode !== 'reply');
  return {
    node: h('div.screen',
      h('header.top', langPill(changeLang), h('span.grow'), iconBtn('cards', t('decks.title'), () => go('#/decks')), iconBtn('gear', t('settings.title'), () => go('#/settings'))),
      h('section.hero', h('div.art', { html: HERO }), h('h1.word', BRAND.name), h('p.tag', t('home.tagline'))),
      active ? h('button.note-card', { type: 'button', onclick: () => openGame(active) }, icon('arrowNext', 'flip'), h('div', h('b', t('home.continue', { name: gameLine(active).names })), h('span', t('home.progress', { a: answeredCount(active), b: active.qs.length })))) : null,
      modes,
      aiReady() ? null : h('button.note-card', { type: 'button', onclick: () => go('#/settings/ai') }, icon('spark'), h('div', h('b', t('home.ai.title')), h('span', t('home.ai.text')))),
      games.length ? h('div.section-h', h('span', t('home.games'))) : null,
      games.length ? list : null,
      h('p.sub.center.small', { style: { marginTop: '8px' } }, t('home.privacy')),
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
  return h('button.mode', { type: 'button', onclick }, h('span.ic', { style: { background: MODE_COLORS[kind] } }, icon(MODE_ICON[kind])), h('b', t('mode.' + kind)), h('span', t('mode.' + kind + '.d')));
}
export { btn };
