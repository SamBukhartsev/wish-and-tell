// Opening links from friends: a challenge to guess, a result coming back, a wish card.
import { h, put, svgEl, clean, uid } from '../util.js';
import { t, ensureLang, tagLabel, togetherFor, lang, hasLang } from '../i18n.js';
import { adoptLang } from '../lang.js';
import { store } from '../store.js';
import { topbar, btn, errorBox, aiWait, icon, toast, block } from '../ui.js';
import { safeUrl } from '../wishlist.js';
import { syncAvailable, loadClaims, claimItem, unclaimItem, itemKey } from '../sync.js';
import { readLink, unpackQs } from '../share.js';
import { bankQuestion, offlineGifts, top, guessCurrency } from '../engine.js';
import { traitsFromProfile, sanitizeTraits, render as avatarSvg } from '../avatar.js';
import { aiReady, aiGifts } from '../ai/index.js';
import { go } from '../nav.js';
import { BRAND } from '../brand.js';
import { TAGS } from '../data/bank.js';

const bad = (msg) => h('div.screen', topbar(''), h('section.paper.stack', h('h2', t('link.bad')), h('p.sub', msg || t('link.bad.d')), h('a.btn.lamp', { href: '#/' }, t('home'))));

export async function openChallenge(payload) {
  let x;
  try { x = await readLink(payload); if (x.k !== 'c') throw new Error('kind'); } catch { return bad(); }
  const l = hasLang(x.l) ? x.l : 'en';
  await adoptLang(l);
  await ensureLang(l);
  const existing = store.games().find((g) => g.mode === 'reply' && g.src?.cid === x.id);
  if (existing) { go(existing.done ? `#/result/${existing.id}` : `#/play/${existing.id}`); return h('div'); }
  const qs = unpackQs(x.q, (id) => bankQuestion(id, clean(x.g, 1), l));
  const picks = (Array.isArray(x.a) ? x.a : []).slice(0, qs.length);
  if (!qs.length || picks.length !== qs.length) return bad();
  const game = {
    id: uid(10), v: 1, mode: 'reply', lang: l, deck: 'mix', length: qs.length,
    players: [{ id: 'c', name: clean(x.n, 40) || '?', g: ['m', 'f'].includes(x.g) ? x.g : '' }, { id: 'm', name: '' }],
    qs, ans: picks.map((p) => ({ pick: Number.isInteger(p) ? p : 0 })), pos: 0, done: false, res: {}, src: { cid: clean(x.id, 20) }, createdAt: Date.now(),
  };
  store.saveGame(game);
  go(`#/play/${game.id}`);
  return h('div');
}

export async function openResult(payload) {
  let x;
  try { x = await readLink(payload); if (x.k !== 'r') throw new Error('kind'); } catch { return bad(); }
  const own = store.game(x.cid);
  const entry = { by: clean(x.by, 40) || '?', x: (x.x || []).map((v) => (Number.isInteger(v) ? v : null)), at: x.t || Date.now() };
  if (own && own.mode === 'challenge') {
    own.results = (own.results || []).filter((r) => !(r.by === entry.by && r.at === entry.at));
    own.results.push(entry); store.saveGame(own);
    go(`#/result/${own.id}`); return h('div');
  }
  // The challenge was made on another device: keep a copy here.
  const l = hasLang(x.l) ? x.l : 'en';
  await adoptLang(l);
  await ensureLang(l);
  const qs = unpackQs(x.q, (id) => bankQuestion(id, clean(x.g, 1), l));
  if (!qs.length) return bad();
  const game = { id: clean(x.cid, 20) || uid(10), v: 1, mode: 'challenge', lang: l, deck: 'mix', length: qs.length, players: [{ id: 'a', name: clean(x.n, 40), g: x.g || '' }], qs, ans: (x.a || []).map((p) => ({ pick: Number.isInteger(p) ? p : 0 })), pos: qs.length, done: true, res: {}, results: [entry], createdAt: x.t || Date.now() };
  store.saveGame(game);
  go(`#/result/${game.id}`);
  return h('div');
}

const hostOf = (u) => { try { return new URL(u).hostname.replace(/^www\./, ''); } catch { return ''; } };
export async function openWish(payload) {
  let x;
  try { x = await readLink(payload); if (x.k !== 'w') throw new Error('kind'); } catch { return bad(); }
  if (hasLang(x.l)) await adoptLang(x.l);
  const name = clean(x.n, 40) || '?';
  const items = (Array.isArray(x.items) ? x.items : []).slice(0, 20).map((i) => ({ t: clean(i?.t, 120), n: clean(i?.n || '', 200), u: safeUrl(i?.u || '') })).filter((i) => i.t);
  const likes = items.length ? items.map((i) => i.t).slice(0, 12) : (Array.isArray(x.likes) ? x.likes : []).slice(0, 12).map((s) => clean(s, 120)).filter(Boolean);
  const tags = Object.fromEntries(Object.entries(x.tags || {}).filter(([k, v]) => TAGS.includes(k) && Number.isFinite(+v)).slice(0, 6).map(([k, v]) => [k, +v]));
  const prof = { tags, values: {}, picks: likes.map((text) => ({ text })) };
  const traits = x.av && typeof x.av === 'object' ? sanitizeTraits(x.av, traitsFromProfile(prof, name, x.g)) : traitsFromProfile(prof, name, x.g);
  const root = h('div.screen');
  // A tiny game-like object so the offline engine and the AI prompt can read it.
  const pseudo = { id: 'w', mode: 'self', lang: lang(), players: [{ id: 'a', name, g: x.g }], host: {}, res: {}, qs: [{ text: t('wish.likes'), opts: likes.map((tt) => ({ t: tt, tags: [] })) }], ans: [{ sel: likes.map((_, i) => i) }] };
  const fake = { ...pseudo, qs: [...pseudo.qs, ...Object.keys(tags).map((tg) => ({ text: tagLabel(tg), opts: [{ t: tagLabel(tg), tags: [tg] }] }))], ans: [...pseudo.ans, ...Object.keys(tags).map(() => ({ sel: [0] }))] };
  const ideas = h('div.stack');
  const showIdeas = (data) => {
    const row = (i) => { const r = h('div.idea', h('b', i.name), i.note ? h('small.clamp', i.note) : null); if (i.note) r.addEventListener('click', () => r.classList.toggle('open')); return r; };
    ideas.replaceChildren(...(data.concrete?.length ? [block('🎯', 'amber', t('vault.concrete'), data.concrete.length, h('div', data.concrete.map(row)))] : []), ...(data.themes || []).map((th) => block('💡', 'violet', th.title, 0, h('div', (th.ideas || []).map(row)))));
  };
  showIdeas(offlineGifts(fake, lang()));
  const ideasHead = ideas.childElementCount || aiReady() ? h('h3.vault-sec', '🎁 ' + t('wish.ideas')) : null;
  const together = top(tags, 3).flatMap((tg) => togetherFor(tg).slice(0, 2));
  // The list, and — when the list was shared with reservations — "I'll give this" for friends.
  // The owner never sees who gives what: their own app hides the claims.
  const rid = typeof x.rid === 'string' && /^\w{10,40}$/.test(x.rid) ? x.rid : '';
  const wlList = h('ul.list.wl-view');
  let C = null, busyKey = '';
  const whoBox = h('input.inp', { maxlength: 40, value: store.settings().me?.name || '', placeholder: t('claim.name.ph'), 'aria-label': t('claim.name') });
  const claimHead = h('div.claim-head');
  function paintList() {
    const canClaim = rid && C && C.owner !== C.me;
    claimHead.replaceChildren(...(canClaim ? [h('p.sub.small', '🎁 ' + t('claim.d', { name })), h('label.field', h('span', t('claim.name')), whoBox)] : []));
    wlList.replaceChildren(...items.map((i) => {
      const k = itemKey(i.t), c = C?.claims?.[k];
      let act = null;
      if (canClaim) {
        if (c && c.by === C.me) act = h('div.claim.mine', h('span', '✅ ' + t('claim.mine')), btn(t('claim.undo'), () => toggle(k, false), 'ghost', null, { disabled: busyKey === k }));
        else if (c) act = h('div.claim.taken', '🎁 ' + (c.name ? t('claim.taken.by', { who: c.name }) : t('claim.taken')));
        else act = btn(t('claim.btn'), () => toggle(k, true), 'soft', 'gift', { disabled: busyKey === k });
      }
      return h('li', h('b', i.t), i.n ? h('small', i.n) : null, i.u ? h('a', { href: i.u, target: '_blank', rel: 'noopener noreferrer nofollow' }, icon('link'), hostOf(i.u)) : null, act);
    }));
  }
  async function toggle(k, on) {
    busyKey = k; paintList();
    try {
      if (on) { const who = whoBox.value.trim(); if (who) store.set('me', { ...(store.settings().me || {}), name: who }); await claimItem(rid, k, who); }
      else await unclaimItem(rid, k);
      C = await loadClaims(rid); toast(on ? t('claim.done') : t('claim.undone'));
    } catch { toast(t('claim.fail')); }
    busyKey = ''; paintList();
  }
  paintList();
  if (rid && syncAvailable()) loadClaims(rid).then((r) => { C = r; paintList(); }).catch(() => {});
  put(root, topbar(t('wish.view.title', { name, g: x.g }), { back: '#/' }),
    h('section.paper.portrait', h('div.pic', svgEl(avatarSvg(traits))), h('div.name', name), h('p.about', t('wish.view.d', { name, g: x.g }))),
    items.length ? block('📝', 'amber', t('wl.title.self'), items.length, claimHead, wlList)
      : likes.length ? block('💛', 'pink', t('wish.likes'), 0, h('ul.chips-list', likes.map((s) => h('li', s)))) : null,
    x.no ? block('🚫', 'red', t('wish.no'), 0, h('p', clean(x.no, 300))) : null,
    x.sizes ? block('📏', 'teal', t('wish.sizes'), 0, h('p', clean(x.sizes, 120))) : null,
    ideasHead,
    ideas,
    aiReady() ? (() => {
      // Progress and errors show right here, under the button that started them.
      const box = h('div.stack.ai-box');
      const note = h('div');
      const run = async (b) => {
        b.disabled = true;
        const ctl = new AbortController(), st = { t0: Date.now(), model: '' };
        note.replaceChildren(aiWait(t('wish.ai.wait'), () => st, () => ctl.abort()));
        try {
          const g = await aiGifts(fake, lang(), guessCurrency(fake), 'a', { signal: ctl.signal, onModel: (m) => { st.model = m; } });
          showIdeas(g); box.remove();
          ideas.scrollIntoView({ behavior: 'smooth', block: 'start' });
          toast(t('wish.ai.done'));
        } catch (err) { note.replaceChildren(...(err.code === 'aborted' ? [] : [errorBox(err, () => run(b))])); b.disabled = false; }
      };
      const b = btn(t('vault.ai.make'), (e) => run(e.currentTarget), 'lamp', 'spark');
      box.append(b, note);
      return box;
    })() : h('button.note-card', { type: 'button', onclick: () => go('#/settings/ai?back=' + encodeURIComponent(location.hash)) }, icon('spark'), h('div', h('b', t('vault.noai')), h('span', t('vault.noai.d')))),
    together.length ? block('🫶', 'green', t('vault.together'), 0, h('ul.chips-list', together.map((s) => h('li', s)))) : null,
    h('a.btn.ghost', { href: '#/' }, t('wish.try', { app: BRAND.name })));
  void icon;
  return { node: root, title: name };
}
