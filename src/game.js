// Creating games and filling their results (offline first, then AI when it is connected).
import { store } from './store.js';
import * as E from './engine.js';
import * as I from './i18n.js';
import { CLUE_IDS, DIRECT_IDS } from './data/bank.js';
import { uid, sha256 } from './util.js';
import { traitsFromProfile } from './avatar.js';
import { aiReady, aiFollowups, aiCharacter, aiPortrait, aiGifts } from './ai/index.js';

export async function hashPin(pin, salt) { return sha256(salt + ':' + pin); }

export function newGame({ mode, players, host = null, deck = 'mix', length = 15, lang = I.lang() }) {
  const id = uid(10);
  const p0 = players[0];
  let qs;
  const custom = deck.startsWith('u_') ? store.deck(deck) : null;
  if (custom) qs = custom.qs.slice(0, Math.max(length, custom.qs.length)).map((q) => ({ ...q, opts: q.opts.map((o) => ({ ...o })), deck }));
  else {
    const used = E.usedIds(store.games(), p0.name);
    const ids = E.buildSession({ mode, deck, length, rel: p0.rel, used, seed: id });
    // In the guessing game players take turns answering, so each question speaks to its own player.
    qs = ids.map((qid, i) => E.bankQuestion(qid, mode === 'guess' ? players[i % 2]?.g : p0.g, lang)).filter(Boolean);
  }
  const game = { id, v: 1, mode, lang, deck, length: qs.length, players, host, qs, ans: [], pos: 0, stage: mode === 'guess' ? 'handoff' : null, done: false, res: {}, focus: custom?.focus || '', createdAt: Date.now(), followups: 0 };
  return store.saveGame(game);
}

// ——— AI follow-up questions during play (interview and self) ———
const inflight = new Set();
export function maybeFollowup(game, onAdded) {
  if (!aiReady() || !['interview', 'self'].includes(game.mode) || inflight.has(game.id)) return;
  const answered = E.answeredCount(game);
  const cap = Math.floor(game.length / 3);
  if (answered < 3 || answered % 3 !== 0 || (game.followups || 0) >= cap) return;
  inflight.add(game.id);
  aiFollowups(game, 2, game.lang).then((qs) => {
    const g = store.game(game.id); if (!g || g.done || !qs.length) return;
    const at = Math.min(g.pos + 1, g.qs.length);
    // Keep the length: drop not-yet-asked bank questions from the end, but never the clue and direct ones.
    for (let k = 0; k < qs.length; k++) {
      for (let j = g.qs.length - 1; j > at; j--) {
        if (g.qs[j].src !== 'bank' || g.ans[j] || CLUE_IDS.includes(g.qs[j].id) || DIRECT_IDS.includes(g.qs[j].id)) continue;
        g.qs.splice(j, 1); break;
      }
    }
    g.qs.splice(at, 0, ...qs);
    g.followups = (g.followups || 0) + qs.length;
    store.saveGame(g); onAdded?.(g);
  }).catch(() => { /* silent: the bank questions keep the game going */ }).finally(() => inflight.delete(game.id));
}

// Add more questions after the end ("5 more").
export async function addMore(game, n = 5) {
  let extra = [];
  if (aiReady()) { try { extra = await aiFollowups(game, n, game.lang); } catch { extra = []; } }
  if (extra.length < n) {
    const usedHere = new Set(game.qs.map((q) => q.id).filter(Boolean));
    const used = new Set([...E.usedIds(store.games(), game.players[0].name), ...usedHere]);
    const ids = E.buildSession({ mode: game.mode, deck: 'mix', length: n - extra.length, rel: game.players[0].rel, used, seed: uid(6) }).filter((x) => !usedHere.has(x));
    extra.push(...ids.map((qid, k) => E.bankQuestion(qid, game.mode === 'guess' ? game.players[(game.qs.length + extra.length + k) % 2]?.g : game.players[0].g, game.lang)).filter(Boolean));
  }
  game.qs.push(...extra); game.length = game.qs.length; game.done = false; game.pos = game.ans.length;
  return store.saveGame(game);
}

// ——— Results ———
export function autoAvatar(game, pid, reroll = 0) {
  const p = game.players.find((x) => x.id === pid) || game.players[0];
  const prof = E.profile(game, p.id);
  return { traits: traitsFromProfile(prof, E.seedFor(game, p.id) + reroll * 7919, p.g), title: E.autoTitle(prof, p.g, game.lang), about: E.autoAbout(game, prof, p.g, game.lang), src: 'auto' };
}
export function ensureAutoResults(game) {
  game.res = game.res || {};
  game.res.avatar = game.res.avatar || {};
  const who = game.mode === 'guess' ? game.players : game.mode === 'reply' ? [] : [game.players[0]];
  let changed = false;
  for (const p of who) if (!game.res.avatar[p.id]) { game.res.avatar[p.id] = autoAvatar(game, p.id); changed = true; }
  if (game.mode === 'self' && !game.res.portrait) { game.res.portrait = E.offlinePortrait(game, game.lang); changed = true; }
  if (changed) store.saveGame(game);
  return game;
}
// ——— AI work in the background ———
// One record per game and kind ('look' — portrait and character, 'gifts'): when it started, how to stop it, how it failed.
// Screens subscribe by name, so leaving and coming back in the middle still shows the result.
const work = new Map(), screens = new Map();
const wid = (id, kind) => id + ':' + kind;
export const aiState = (id, kind) => { const w = work.get(wid(id, kind)); return { busy: !!w?.promise, t0: w?.t0 || 0, model: w?.model || '', error: w?.error || null }; };
export const onAI = (screen, id, fn) => screens.set(screen, { id, fn });
export const stopAI = (id, kind) => work.get(wid(id, kind))?.ctl.abort();
const tell = (id) => screens.forEach((s) => { if (s.id === id) s.fn(store.game(id)); });
function runAI(id, kind, job) {
  const now = work.get(wid(id, kind));
  if (now?.promise) return now.promise;
  const w = { t0: Date.now(), ctl: new AbortController(), error: null };
  w.promise = job({ signal: w.ctl.signal, onModel: (m) => { w.model = m; } }).then((v) => { w.promise = null; tell(id); return v; }, (e) => { w.promise = null; w.error = e; tell(id); throw e; });
  work.set(wid(id, kind), w);
  return w.promise;
}
// Upgrade results with AI. A failure is remembered, so opening the page again doesn't start another long wait by itself.
export function aiResults(game, { force = false } = {}) {
  if (!aiReady()) return;
  const p0 = game.players[0], free = (kind) => force || !aiState(game.id, kind).error;
  const traits = game.res.avatar?.[p0.id]?.traits || autoAvatar(game, p0.id).traits;
  const put = (f) => { const g = store.game(game.id); if (g) { f(g); store.saveGame(g); } };
  if (free('look')) {
    if (game.mode === 'interview' && game.res.avatar?.[p0.id]?.src !== 'ai') {
      runAI(game.id, 'look', (o) => aiCharacter(game, p0.id, game.lang, traits, o).then((av) => put((g) => { g.res.avatar[p0.id] = { ...av, svg: g.res.avatar[p0.id]?.svg }; }))).catch(() => {});
    } else if (game.mode === 'self' && game.res.portrait?.auto) {
      runAI(game.id, 'look', (o) => aiPortrait(game, game.lang, traits, o).then((r) => put((g) => { g.res.portrait = r.portrait; g.res.avatar[p0.id] = r.avatar; }))).catch(() => {});
    }
  }
  if (game.mode === 'interview' && game.host?.surprise !== false && !game.res.gifts && free('gifts')) giftsFor(game).catch(() => {});
}
export async function giftsFor(game, { force = false, pid } = {}) {
  const g = store.game(game.id) || game;
  if (g.res?.gifts && !g.res.gifts.auto && !force) return g.res.gifts;
  const cur = g.res?.cur || E.guessCurrency(g);
  const target = pid || (g.mode === 'reply' ? 'c' : g.players[0].id);
  return runAI(g.id, 'gifts', (o) => aiGifts(g, g.lang, cur, target, o).then((gifts) => {
    const fresh = store.game(g.id) || g;
    fresh.res = fresh.res || {};
    fresh.res.gifts = gifts; fresh.res.cur = gifts.currency;
    store.saveGame(fresh);
    return gifts;
  }));
}
// The gift ideas the envelope shows right now: AI ones when they exist, otherwise the built-in ones.
export function giftIdeas(game) {
  const g = game.res?.gifts;
  return g && !g.auto ? E.tidyGifts(game, g) : offlineGiftsFor(game);
}
// How many ideas wait in the envelope (without the ones the host has turned down).
export function ideaCount(game) {
  const d = giftIdeas(game), nope = game.res?.nope || [];
  return new Set([...(d.concrete || []), ...(d.themes || []).flatMap((x) => x.ideas || [])].map((i) => i.name).filter((n) => n && !nope.includes(n))).size;
}
// The envelope's way to the host. env: 'player' — the person who answered still holds the phone;
// 'hand' — the phone is on its way back; 'sealed' — waiting for the host; 'open' — opened (as are all older games).
export const hasEnvelope = (game) => game.mode === 'interview' && game.done && game.host?.surprise !== false;
export function setEnv(game, env) { const g = store.game(game.id) || game; g.env = env; game.env = env; store.saveGame(g); return g; }
export function offlineGiftsFor(game) {
  const g = game.mode === 'reply' ? { ...game, players: [game.players[0]] } : game;
  return E.offlineGifts(g, game.lang);
}
