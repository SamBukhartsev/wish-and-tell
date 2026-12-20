// An editable list of wishes or gift ideas, kept with the game.
// Self mode: "my wishlist", sent to close people as a link.
// Interview mode: "my gift list", the host's shortlist to keep or discuss.
import { h, uid, svgEl, copyText, debounce, clean } from './util.js';
import { t } from './i18n.js';
import { store } from './store.js';
import { btn, iconBtn, icon, toast } from './ui.js';

export const safeUrl = (u) => { const s = clean(u, 300).trim(); return /^https?:\/\/[^\s]+$/i.test(s) ? s : ''; };
const host = (u) => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch { return u; } };

// PERSONAL is the person's own wishlist: one list for all their games, kept in settings (and synced to their account).
export const PERSONAL = Object.freeze({ personal: true });
export function getList(game) { return game.personal ? store.settings().wishlist || null : game.res?.list || null; }
export function setList(game, list) {
  if (game.personal) { store.set('wishlist', { ...list, items: list.items.map(item), at: Date.now() }); return; }
  const g = store.game(game.id) || game;
  g.res = { ...(g.res || {}), list: { ...list, at: Date.now() } };
  store.saveGame(g);
  game.res = g.res;
}
const item = (x) => ({ id: x.id || uid(6), t: clean(x.t, 120), n: clean(x.n || '', 200), u: safeUrl(x.u || ''), p: clean(x.p || '', 24) });

// Add an idea to the host's list from the envelope; returns true if it's now in the list.
export function toggleInList(game, x) {
  const L = getList(game) || { items: [] };
  const at = L.items.findIndex((i) => i.t.toLowerCase() === x.t.toLowerCase());
  if (at >= 0) L.items.splice(at, 1); else L.items.push(item(x));
  setList(game, L);
  return at < 0;
}
export const inList = (game, text) => !!getList(game)?.items.some((i) => i.t.toLowerCase() === String(text).toLowerCase());

// The editor. kind: 'self' | 'host'. initial(): items to start with when there's no list yet.
// actions(list): buttons under the list (send, share, copy...).
export function listEditor(game, { kind, id, initial = () => [], actions = () => [], extra = null, onChange = () => {} }) {
  let L = getList(game);
  if (!L) { L = { items: initial().map(item), no: '', sizes: '' }; if (L.items.length) setList(game, L); }
  const save = debounce(() => { setList(game, L); onChange(L); }, 400);
  const root = h('section.paper.stack.wl.blk', { id: id || null, 'data-tone': 'amber' });
  const open = new Set();

  function row(it, i) {
    // Grows with the text, so long ideas stay readable on a phone.
    const fit = (el) => { el.style.height = 'auto'; el.style.height = el.scrollHeight + 'px'; };
    const text = h('textarea.inp.wl-t', { rows: 1, maxlength: 120, 'aria-label': t('wl.item'), oninput: (e) => { it.t = e.target.value.replace(/\n/g, ' '); fit(e.target); save(); }, onkeydown: (e) => { if (e.key === 'Enter') { e.preventDefault(); e.target.blur(); } } }, it.t);
    requestAnimationFrame(() => fit(text));
    const more = open.has(it.id);
    const extra = more ? h('div.wl-extra',
      h('input.inp', { value: it.n, maxlength: 200, placeholder: kind === 'self' ? t('wl.note.self') : t('wl.note.host'), oninput: (e) => { it.n = e.target.value; save(); } }),
      h('input.inp', { value: it.u, maxlength: 300, type: 'url', inputmode: 'url', placeholder: t('wl.link'), oninput: (e) => { it.u = e.target.value.trim(); save(); } }),
      kind === 'host' ? h('input.inp', { value: it.p, maxlength: 24, placeholder: t('wl.price'), oninput: (e) => { it.p = e.target.value; save(); } }) : null,
      h('div.row.wl-move',
        btn(t('wl.up'), () => move(i, -1), 'ghost up', 'down', { disabled: i === 0 }),
        btn(t('wl.down'), () => move(i, 1), 'ghost', 'down', { disabled: i === L.items.length - 1 }))) : null;
    const hint = !more && (it.n || it.u || it.p) ? h('small.wl-hint', [it.p, it.n, it.u ? host(it.u) : ''].filter(Boolean).join(' · ')) : null;
    return h('li.wl-item', h('div.wl-row', h('span.wl-dot'), text,
      iconBtn('pen', t('wl.details'), () => { more ? open.delete(it.id) : open.add(it.id); paint(); }, more ? 'on' : ''),
      iconBtn('trash', t('delete'), () => { L.items.splice(i, 1); setList(game, L); onChange(L); paint(); })), hint, extra);
  }
  function move(i, d) { const j = i + d; if (j < 0 || j >= L.items.length) return; [L.items[i], L.items[j]] = [L.items[j], L.items[i]]; setList(game, L); paint(); }
  function add(v) { const s = v.trim(); if (!s) return; L.items.push(item({ t: s })); setList(game, L); onChange(L); paint(); setTimeout(() => root.querySelector('.wl-add input')?.focus(), 0); }

  function paint() {
    L = getList(game) || L;
    const newIn = h('input.inp', { maxlength: 120, placeholder: t('wl.add.ph'), enterkeyhint: 'done', onkeydown: (e) => { if (e.key === 'Enter') { e.preventDefault(); add(e.target.value); } } });
    root.replaceChildren(...[
      h('header.blk-h', h('span.blk-ic', { 'aria-hidden': 'true' }, '📝'), h('h3', kind === 'self' ? t('wl.title.self') : t('wl.title.host')), L.items.length ? h('span.blk-n', String(L.items.length)) : null),
      kind === 'self' && L.items.length ? h('p.sub.small', t('wl.d.self')) : null,
      L.items.length ? h('ul.wl-list', L.items.map(row)) : h('p.sub.small', kind === 'self' ? t('wl.empty.self') : t('wl.empty.host')),
      extra,
      h('div.wl-add', newIn, iconBtn('plus', t('wl.add'), () => add(newIn.value))),
      kind === 'self' ? h('label.field', h('span', t('wish.no')), h('textarea.inp', { maxlength: 300, placeholder: t('wish.no.ph'), oninput: (e) => { L.no = e.target.value; save(); } }, L.no || '')) : null,
      kind === 'self' ? h('label.field', h('span', t('wish.sizes')), h('input.inp', { maxlength: 120, value: L.sizes || '', placeholder: t('wish.sizes.ph'), oninput: (e) => { L.sizes = e.target.value; save(); } })) : null,
      ...(L.items.length ? actions(L) : [])].filter(Boolean));
  }
  paint();
  root.repaint = paint;
  return root;
}

// Plain text of a list, for sharing or copying.
export function listText(L, title) {
  const lines = (L.items || []).filter((i) => i.t.trim()).map((i) => `• ${i.t}${i.p ? ' — ' + i.p : ''}${i.n ? ' (' + i.n + ')' : ''}${i.u ? '\n  ' + i.u : ''}`);
  let s = title + '\n\n' + lines.join('\n');
  if (L.no) s += '\n\n' + t('wish.no') + ': ' + L.no;
  if (L.sizes) s += '\n' + t('wish.sizes') + ': ' + L.sizes;
  return s;
}
export function copyListBtn(L, title) {
  return btn(t('wl.copy'), async () => { await copyText(listText(L, title)); toast(t('copied')); }, 'soft', 'copy');
}
// Makes the wishlist link, shows it with a QR code and a preview button, and opens the share sheet.
export async function sendWishlist(L, { name, g, lang, av, tags, out, makeLink, qrSvg, shareLink, brand, holder }) {
  const items = (L.items || []).filter((i) => i.t.trim()).slice(0, 20).map((i) => ({ t: i.t.trim(), n: i.n || undefined, u: i.u || undefined }));
  // A copy on the server lets friends reserve gifts. Without a connection the link still works, just without reservations.
  let rid = L.rid || '';
  try { const S = await import('./sync.js'); if (S.syncAvailable()) { rid = await S.publishList(rid || null, items); if (holder && rid !== L.rid) setList(holder, { ...L, rid }); } } catch { /* offline */ }
  const link = await makeLink('w', { k: 'w', rid: rid || undefined, n: name, g, l: lang, av, likes: items.map((i) => i.t).slice(0, 12), items, no: (L.no || '').trim().slice(0, 300), sizes: (L.sizes || '').trim().slice(0, 120), tags: tags || {}, t: Date.now() });
  const qr = h('div.qr'); qrSvg(link).then((sv) => { if (sv) qr.append(svgEl(sv)); else qr.remove(); });
  out.replaceChildren(qr, h('div.linkbox', h('input.inp', { readonly: true, value: link, onfocus: (e) => e.target.select() })),
    btn(t('wl.preview'), () => window.open(link, '_blank', 'noopener'), 'ghost w', 'eye'));
  const r = await shareLink({ url: link, title: brand, text: t('wish.msg', { name }) });
  if (r === 'copied') toast(t('copied'));
}
export async function shareText(text, title) {
  try { if (navigator.share) { await navigator.share({ title, text }); return 'shared'; } } catch (e) { if (e?.name === 'AbortError') return 'cancelled'; }
  await copyText(text); toast(t('copied')); return 'copied';
}
void svgEl; void icon;
