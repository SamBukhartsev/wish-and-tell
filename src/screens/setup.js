import { h, uid } from '../util.js';
import { t, deckName, deckAbout } from '../i18n.js';
import { store } from '../store.js';
import { topbar, chips, field, input, btn, toast } from '../ui.js';
import { DECKS } from '../data/bank.js';
import { RELS, LENGTHS } from '../engine.js';
import { newGame, hashPin } from '../game.js';
import { go } from '../nav.js';

const GUESS_DECKS = ['mix', 'base', 'light', 'taste', 'whatif', 'memory', 'couple'];

export default function setup(mode, query = '') {
  const params = new URLSearchParams(query || '');
  const st = store.settings();
  const me = st.me || {};
  const s = { deck: params.get('deck') || 'mix', length: mode === 'challenge' || mode === 'guess' ? 10 : 15, rel: '', g: '', g2: '' };

  const name = input({ maxlength: 40, placeholder: mode === 'self' || mode === 'challenge' ? (me.name ? '' : t('setup.name.ph')) : '' });
  if ((mode === 'self' || mode === 'challenge') && me.name) { name.value = me.name; s.g = me.g || ''; }
  const name2 = input({ maxlength: 40 });
  const age = input({ inputmode: 'numeric', maxlength: 3 });
  const city = input({ maxlength: 60, placeholder: t('setup.city.ph') });
  const occ = input({ maxlength: 80, placeholder: t('setup.occasion.ph') });
  const bud = input({ maxlength: 40, placeholder: t('setup.budget.ph') });
  const skills = input({ maxlength: 80, placeholder: t('setup.skills.ph') });
  const pin = input({ type: 'password', inputmode: 'numeric', maxlength: 8, class: 'pin', autocomplete: 'new-password' });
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
    if (id === 'mix') deckBox.append(dk('mix', t('deck.mix'), t('deck.mix.d'), 'conic-gradient(#2F5D8C,#C98A2B,#B8394A,#2C8794,#2F5D8C)'));
    else { const d = DECKS.find((x) => x.id === id); deckBox.append(dk(id, deckName(id), deckAbout(id), d.color)); }
  }
  if (mode !== 'guess' && mode !== 'challenge') for (const d of custom) deckBox.append(dk(d.id, d.name, d.focus || t('deck.custom'), '#7A6650'));
  paintDecks();

  const fail = (msg, el) => { err.textContent = msg; err.hidden = false; el?.classList.add('err'); el?.focus(); };

  async function start() {
    err.hidden = true; [name, name2, pin].forEach((x) => x.classList.remove('err'));
    const n1 = name.value.trim(), n2 = name2.value.trim();
    let players, host = null;
    if (mode === 'interview') {
      if (!n1) return fail(t('setup.err.name'), name);
      if (pin.value.trim().length < 4 || /\D/.test(pin.value.trim())) return fail(t('setup.err.pin'), pin);
      players = [{ id: 'a', name: n1, rel: s.rel, g: s.g, age: age.value.trim(), city: city.value.trim() }];
      const salt = uid(8);
      host = { occasion: occ.value.trim(), budget: bud.value.trim(), skills: skills.value.trim(), salt, pin: await hashPin(pin.value.trim(), salt) };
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

  const form = h('div.form');
  if (mode === 'interview') {
    form.append(
      h('p.sub', t('setup.interview.note')),
      field(t('setup.name.player'), name),
      field(t('setup.rel'), relChips),
      field(t('setup.gender'), genderChips('g'), t('setup.gender.hint')),
      h('div.two', field(t('setup.age'), age), field(t('setup.city'), city)),
      h('details.more', { open: true }, h('summary', t('setup.forideas')), h('div', field(t('setup.occasion'), occ), field(t('setup.budget'), bud), field(t('setup.skills'), skills))),
      field(t('setup.deck'), deckBox), field(t('setup.length'), lenChips),
      field(t('setup.pin'), pin, t('setup.pin.hint')),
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
  return {
    node: h('div.screen', topbar(t('mode.' + mode)), h('div.paper', form), h('div.bar', h('div', btn(t('setup.start'), start, 'lamp')))),
    title: t('mode.' + mode),
  };
}
