import { h, uid } from '../util.js';
import { t, deckName, deckAbout } from '../i18n.js';
import { store } from '../store.js';
import { topbar, chips, field, input, btn, toast } from '../ui.js';
import { DECKS } from '../data/bank.js';
import { RELS, LENGTHS } from '../engine.js';
import { newGame, hashPin } from '../game.js';
import { aiReady } from '../ai/index.js';
import { go } from '../nav.js';
import { syncAvailable, syncState, ensureAuth, createSurvey } from '../sync.js';

const GUESS_DECKS = ['mix', 'base', 'light', 'taste', 'whatif', 'memory', 'couple'];

export default function setup(mode, query = '') {
  const params = new URLSearchParams(query || '');
  const st = store.settings();
  const me = st.me || {};
  const s = { surprise: true, how: 'near', deck: params.get('deck') || 'mix', length: mode === 'challenge' || mode === 'guess' ? 10 : 15, rel: '', g: '', g2: '' };

  const name = input({ maxlength: 40, placeholder: mode === 'self' || mode === 'challenge' ? (me.name ? '' : t('setup.name.ph')) : '' });
  if ((mode === 'self' || mode === 'challenge') && me.name) { name.value = me.name; s.g = me.g || ''; }
  const name2 = input({ maxlength: 40 });
  const age = input({ inputmode: 'numeric', maxlength: 3 });
  const city = input({ maxlength: 60, placeholder: t('setup.city.ph') });
  const occ = input({ maxlength: 80, placeholder: t('setup.occasion.ph') });
  const bud = input({ maxlength: 40, placeholder: t('setup.budget.ph') });
  const skills = input({ maxlength: 80, placeholder: t('setup.skills.ph') });
  const pin = input({ type: 'password', inputmode: 'numeric', maxlength: 8, class: 'pin', autocomplete: 'new-password' });
  const myName = input({ maxlength: 40, value: me.name || syncState().user?.name?.split(' ')[0] || '' });
  const err = h('p.err-t', { hidden: true, role: 'alert' });

  const genderChips = (key) => chips([['m', t('g.m')], ['f', t('g.f')], ['', t('g.n')]], s[key], (v) => { s[key] = v; });
  const relChips = chips(RELS.map((r) => [r, t('rel.' + r)]), s.rel, (v) => { s.rel = v; });
  const lenChips = chips(LENGTHS.map((n) => [String(n), String(n)]), String(s.length), (v) => { s.length = +v || 15; });

  const deckIds = mode === 'guess' || mode === 'challenge' ? GUESS_DECKS : ['mix', ...DECKS.map((d) => d.id)];
  const custom = store.decks();
  const deckBox = h('div.decks-pick');
  const paintDecks = () => deckBox.querySelectorAll('.dk').forEach((b) => b.setAttribute('aria-pressed', String(b.dataset.v === s.deck)));
  const dk = (id, title, sub, color) => h('button.dk', { type: 'button', 'data-v': id, style: { '--c': color }, onclick: () => { s.deck = id; paintDecks(); } }, h('b', title), h('small', sub));
  for (const id of deckIds) {
    if (id === 'mix') deckBox.append(dk('mix', t('deck.mix'), t('deck.mix.d'), 'conic-gradient(#C6B7F2,#F2A65A,#E0708A,#5FB3D9,#C6B7F2)'));
    else { const d = DECKS.find((x) => x.id === id); deckBox.append(dk(id, deckName(id), deckAbout(id), d.color)); }
  }
  if (mode !== 'guess' && mode !== 'challenge') for (const d of custom) deckBox.append(dk(d.id, d.name, d.focus || t('deck.custom'), '#B9A6F5'));
  paintDecks();

  const fail = (msg, el) => { err.textContent = msg; err.hidden = false; el?.classList.add('err'); el?.focus(); };

  async function start() {
    err.hidden = true; [name, name2, pin].forEach((x) => x.classList.remove('err'));
    const n1 = name.value.trim(), n2 = name2.value.trim();
    let players, host = null;
    if (mode === 'interview') {
      if (!n1) return fail(t('setup.err.name'), name);
      players = [{ id: 'a', name: n1, rel: s.rel, g: s.g, age: age.value.trim(), city: city.value.trim() }];
      host = { occasion: occ.value.trim(), budget: bud.value.trim(), skills: skills.value.trim(), surprise: s.surprise };
      if (s.how === 'link') return startLink(players, host);
      if (!s.surprise) { /* no envelope, so no code */ } else if (pin.value.trim().length < 4 || /\D/.test(pin.value.trim())) return fail(t('setup.err.pin'), pin);
      if (s.surprise) { host.salt = uid(8); host.pin = await hashPin(pin.value.trim(), host.salt); }
    } else if (mode === 'self') {
      players = [{ id: 'a', name: n1 || t('setup.me'), g: s.g, rel: 'self' }];
      if (n1) store.set('me', { name: n1, g: s.g });
    } else if (mode === 'guess') {
      if (!n1) return fail(t('setup.err.name'), name);
      if (!n2) return fail(t('setup.err.name2'), name2);
      players = [{ id: 'a', name: n1, g: s.g }, { id: 'b', name: n2, g: s.g2 }];
    } else {
      if (!n1) return fail(t('setup.err.yourname'), name);
      players = [{ id: 'a', name: n1, g: s.g }];
      store.set('me', { name: n1, g: s.g });
    }
    const g = newGame({ mode, players, host, deck: s.deck, length: s.length });
    if (!g.qs.length) { toast(t('err.text')); return; }
    go(`#/play/${g.id}`);
  }

  // Questions by link: the person answers on their own phone, the reply comes back to the signed-in asker.
  let goBtn;
  async function startLink(players, host) {
    const me1 = myName.value.trim();
    if (!me1) return fail(t('setup.err.yourname'), myName);
    store.set('me', { ...(store.settings().me || {}), name: me1 });
    goBtn.disabled = true;
    try {
      await ensureAuth(); // a guest session is enough: no Google account needed to send questions
      const g = newGame({ mode: 'interview', players, host, deck: s.deck, length: s.length });
      const sid = await createSurvey({ from: me1, name: players[0].name, g: players[0].g, lang: g.lang, qs: g.qs, surprise: host.surprise });
      g.remote = { role: 'host', sid, status: 'waiting', from: me1 };
      store.saveGame(g);
      go(`#/wait/${g.id}`);
    } catch (e) { fail(t('setup.link.fail')); goBtn.disabled = false; }
  }
  const pinField = field(t('setup.pin'), pin, t('setup.pin.hint'));
  const meField = field(t('setup.name.you'), myName);
  const paintHow = () => {
    const link = s.how === 'link';
    pinField.hidden = link || !s.surprise; meField.hidden = !link;
    if (goBtn) goBtn.lastChild.textContent = link ? t('setup.makelink') : t('setup.start');
  };
  // Two kinds of game: a secret surprise (the envelope with gift ideas is the host's) or just getting to know each other.
  const mission = h('section.blk.mission', { 'data-tone': 'amber' }, h('header.blk-h', h('span.blk-ic', { 'aria-hidden': 'true' }, '🕵️'), h('h3', t('mission.title'))), h('p', t('mission.text')), h('p.sub.small', '🤫 ' + t('mission.player')));
  // Everything that has a sensible default folds away. Age and occasion only steer the AI, so without it they aren't asked.
  const ai = aiReady();
  const forIdeas = [ai ? field(t('setup.occasion'), occ) : null, field(t('setup.budget'), bud), field(t('setup.skills'), skills)].filter(Boolean);
  const moreBox = h('details.more', h('summary', t('setup.more')), h('div', ai ? field(t('setup.age'), age) : null, field(t('setup.city'), city), ...forIdeas, field(t('setup.length'), lenChips), field(t('setup.deck'), deckBox)));
  const after = h('p.sub.small.after-note', '✉️ ' + t('setup.after'));
  const paintKind = () => { mission.hidden = !s.surprise; after.hidden = !s.surprise; forIdeas.forEach((x) => { x.hidden = !s.surprise; }); paintHow(); };
  const kindBox = h('div.kinds', [['surprise', '🎁', t('kind.surprise'), t('kind.surprise.d')], ['plain', '💬', t('kind.plain'), t('kind.plain.d')]].map(([v, e, ttl, d]) =>
    h('button.kind', { type: 'button', 'aria-pressed': String((v === 'surprise') === s.surprise), onclick: (ev) => { s.surprise = v === 'surprise'; kindBox.querySelectorAll('.kind').forEach((b) => b.setAttribute('aria-pressed', String(b === ev.currentTarget))); paintKind(); } },
      h('span.kind-e', { 'aria-hidden': 'true' }, e), h('b', ttl, v === 'surprise' ? h('span.badge', t('kind.rec')) : null), h('span', d))));
  const howChips = chips([['link', t('setup.how.link')], ['near', t('setup.how.near')]], s.how, (v) => { s.how = v; paintHow(); });
  const form = h('div.form');
  if (mode === 'interview') {
    form.append(
      field(t('kind.q'), kindBox),
      mission,
      syncAvailable() ? field(t('setup.how'), howChips) : null,
      field(t('setup.name.player'), name),
      field(t('setup.rel'), relChips),
      field(t('setup.gender'), genderChips('g'), t('setup.gender.hint')),
      meField,
      pinField,
      moreBox,
      after,
    );
  } else if (mode === 'self') {
    form.append(h('p.sub', t('setup.self.note')), field(t('setup.name.you'), name), field(t('setup.gender'), genderChips('g'), t('setup.gender.hint')), field(t('setup.deck'), deckBox), field(t('setup.length'), lenChips));
  } else if (mode === 'guess') {
    form.append(h('p.sub', t('setup.guess.note')),
      field(t('setup.player1'), name), field(t('setup.gender'), genderChips('g')),
      field(t('setup.player2'), name2), field(t('setup.gender'), genderChips('g2')),
      field(t('setup.deck'), deckBox), field(t('setup.length'), lenChips));
  } else {
    form.append(h('p.sub', t('setup.challenge.note')), field(t('setup.name.you'), name), field(t('setup.gender'), genderChips('g'), t('setup.gender.hint')), field(t('setup.deck'), deckBox), field(t('setup.length'), lenChips));
  }
  form.append(err);
  goBtn = btn(t('setup.start'), start, 'lamp');
  if (mode === 'interview') paintKind();
  return {
    node: h('div.screen.setup', topbar(t('mode.' + mode)), h('div.paper', form), h('div.bar', h('div', goBtn))),
    title: t('mode.' + mode),
  };
}
