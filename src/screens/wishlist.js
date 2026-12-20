// "My wishlist": the person's own list, one for all their games, edited and sent from here.
import { h } from '../util.js';
import { t } from '../i18n.js';
import { store } from '../store.js';
import { topbar, btn } from '../ui.js';
import { listEditor, copyListBtn, PERSONAL, getList, sendWishlist } from '../wishlist.js';
import { makeLink, qrSvg, shareLink } from '../share.js';
import { BRAND } from '../brand.js';
import { go } from '../nav.js';

export default function wishlistScreen() {
  const me = store.settings().me || {};
  // The newest "know yourself" game gives the name and the little character for the shared page.
  const last = store.allGames().filter((g) => g.mode === 'self' && g.done).sort((a, b) => (b.updatedAt || 0) - (a.updatedAt || 0))[0];
  const p = last?.players[0];
  // The name friends will see on the shared page.
  const nameIn = h('input.inp', { maxlength: 40, value: me.name || p?.name || '', oninput: (e) => store.set('me', { ...(store.settings().me || {}), name: e.target.value.trim() }) });
  const out = h('div.stack');
  const send = (L) => { const name = nameIn.value.trim(); if (!name) { nameIn.focus(); nameIn.classList.add('bad'); return; } return sendWishlist(L, { name, g: p?.g || '', lang: last?.lang, av: last?.res?.avatar?.[p?.id]?.traits, tags: {}, out, makeLink, qrSvg, shareLink, brand: BRAND.name, holder: PERSONAL }); };
  const name = nameIn.value.trim();
  const ed = listEditor(PERSONAL, { kind: 'self', actions: (L) => [h('div.row', btn(t('wl.send'), () => send(L), 'lamp', 'share'), copyListBtn(L, t('wl.title.self') + (name ? ': ' + name : ''))), out] });
  const empty = !getList(PERSONAL)?.items?.length;
  return {
    node: h('div.screen.setup', topbar(t('wl.title.self')), h('section.paper', h('label.field', h('span', t('setup.name.you')), nameIn)), ed,
      empty ? h('section.paper.stack', h('p.sub', t('wl.tip')), btn(t('mode.self'), () => go('#/new/self'), 'soft w', 'mirror')) : null),
    title: t('wl.title.self'),
  };
}
