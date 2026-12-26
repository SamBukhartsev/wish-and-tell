import { h, put, uid } from '../util.js';
import { t, deckName, deckAbout, qText, angles, lang } from '../i18n.js';
import { store } from '../store.js';
import { topbar, icon, btn, chips, sheet, statusBox, errorBox, aiWait, confirmSheet, input } from '../ui.js';
import { DECKS, QUESTIONS } from '../data/bank.js';
import { aiReady, aiDeck } from '../ai/index.js';
import { go } from '../nav.js';
import { MODE_COLORS } from './home.js';

function playSheet(deckId) {
  sheet((close) => h('div.stack', h('h2', t('decks.play')),
    ...['interview', 'self', 'guess'].map((m) => h('button.mode', { type: 'button', onclick: () => { close(); go(`#/new/${m}?deck=${deckId}`); } }, h('span.ic', icon({ interview: 'eye', self: 'mirror', guess: 'two' }[m])), h('b', t('mode.' + m)), h('span', t('mode.' + m + '.d'))))));
}
function deckCard({ id, name, about, color, qs, custom }) {
  return h('details.paper', { style: { padding: '0', overflow: 'hidden' } },
    h('summary', { style: { listStyle: 'none', cursor: 'pointer', padding: '18px 20px', display: 'grid', gridTemplateColumns: '10px 1fr auto', gap: '4px 14px', alignItems: 'center' } },
      h('span', { style: { gridRow: '1/3', alignSelf: 'stretch', borderRadius: '6px', background: color } }),
      h('b', { style: { fontFamily: 'var(--serif)', fontSize: '21px' } }, name), h('small', { style: { gridRow: '1/3', gridColumn: '3', color: 'var(--ink-2)' } }, t('decks.count', { n: qs.length })),
      h('span', { style: { color: 'var(--ink-2)', fontSize: '15px' } }, about)),
    h('div', { style: { padding: '0 20px 20px', display: 'grid', gap: '12px' } },
      h('ol', { style: { margin: 0, paddingInlineStart: '22px', display: 'grid', gap: '6px' } }, qs.map((q) => h('li', q))),
      h('div.row', btn(t('decks.play'), () => playSheet(id), 'lamp'), custom ? btn(t('delete'), async () => { if (await confirmSheet(t('decks.del.q'), '', t('delete'), true)) { store.deleteDeck(id); go('#/decks'); } }, 'ghost', 'trash') : null)));
}

export default function decks() {
  const root = h('div.screen.decks');
  let angle = angles()[0];
  const topic = input({ maxlength: 120, placeholder: t('decks.ai.topic.ph') });
  const out = h('div.stack');
  const builtIn = DECKS.map((d) => deckCard({ id: d.id, name: deckName(d.id), about: deckAbout(d.id), color: d.color, qs: QUESTIONS.filter((q) => q.deck === d.id).map((q) => qText(q.id, '')?.text || q.id) }));
  const mine = store.decks().map((d) => deckCard({ id: d.id, name: d.name, about: d.focus, color: '#B9A6F5', qs: d.qs.map((q) => q.text), custom: true }));
  async function generate(b) {
    b.disabled = true;
    const ctl = new AbortController(), st = { t0: Date.now(), model: '' };
    out.replaceChildren(aiWait(t('decks.ai.wait'), () => st, () => ctl.abort()));
    try {
      const used = [...new Set([...store.decks().flatMap((d) => d.qs.map((q) => q.text)), ...store.games().flatMap((g) => g.qs.map((q) => q.text))])].slice(-120);
      const surprise = angle === angles()[0];
      const d = await aiDeck(angle, topic.value.trim(), used, lang(), surprise, { signal: ctl.signal, onModel: (m) => { st.model = m; } });
      const deck = { id: 'u_' + uid(8), name: d.name, focus: d.focus, qs: d.qs.map((q) => ({ ...q, deck: null })), lang: lang(), createdAt: Date.now() };
      deck.qs.forEach((q) => { q.deck = deck.id; });
      store.saveDeck(deck);
      out.replaceChildren(statusBox('ok', t('decks.ai.done', { name: deck.name })), btn(t('decks.play'), () => playSheet(deck.id), 'lamp'));
      if (!mineBox.firstChild) mineBox.append(h('div.section-h', t('decks.mine')));
      mineBox.firstChild.after(deckCard({ id: deck.id, name: deck.name, about: deck.focus, color: '#B9A6F5', qs: deck.qs.map((q) => q.text), custom: true }));
    } catch (e) { out.replaceChildren(...(e.code === 'aborted' ? [] : [errorBox(e, () => generate(b))])); }
    b.disabled = false;
  }
  const aiBox = aiReady()
    ? h('section.paper.stack', h('h2', t('decks.ai.title')), h('p.sub', t('decks.ai.text')), chips(angles().map((a) => [a, a]), angle, (v) => { angle = v || angles()[0]; }), h('label.field', h('span', t('decks.ai.topic')), topic), btn(t('decks.ai.make'), (e) => generate(e.currentTarget), 'lamp', 'spark'), out)
    : h('button.note-card', { type: 'button', onclick: () => go('#/settings/ai') }, icon('spark'), h('div', h('b', t('decks.ai.title')), h('span', t('decks.ai.need'))));
  const mineBox = put(h('div.stack'), mine.length ? h('div.section-h', t('decks.mine')) : null, ...mine);
  // Making your own deck is the most interesting thing here, so it comes first.
  put(root, topbar(t('decks.title')), h('p.sub', t('decks.text')), aiBox, mineBox, h('div.section-h', t('decks.builtin')), ...builtIn);
  return { node: root, title: t('decks.title') };
}
