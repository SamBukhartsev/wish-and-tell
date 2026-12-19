// The character: the white figure from «Узнай меня», dressed and placed in a scene
// from the answers. Pure SVG, no AI needed. AI may pick the traits instead of the rules.
import { rng, pick, uid, esc } from './util.js';
import { top } from './engine.js';

export const CATALOG = {
  scene: ['sea', 'mountains', 'forest', 'city', 'room', 'stage', 'space', 'garden'],
  item: ['camera', 'book', 'guitar', 'palette', 'mug', 'plant', 'map', 'gamepad', 'laptop', 'ball', 'dumbbell', 'whisk', 'cupcake', 'icecream', 'flowers', 'compass', 'notebook', 'microphone', 'popcorn', 'balloon'],
  hair: ['none', 'short', 'curly', 'long', 'bun', 'ponytail', 'wavy', 'buzz'],
  hairColor: ['brown', 'black', 'blonde', 'ginger', 'chestnut', 'silver', 'pink', 'blue'],
  hat: ['none', 'beanie', 'cap', 'beret', 'sunhat', 'headphones', 'flowers'],
  glasses: ['none', 'round', 'square', 'sun'],
  top: ['tee', 'hoodie', 'sweater', 'shirt'],
  pattern: ['plain', 'stripes', 'dots'],
  expression: ['smile', 'grin', 'calm', 'wink', 'laugh', 'dreamy'],
  companion: ['none', 'cat', 'dog', 'bird'],
  accents: ['hearts', 'notes', 'stars', 'sparkles', 'leaves', 'bubbles'],
};
const HAIR = { brown: '#5A3A28', black: '#2A2228', blonde: '#E6BE6A', ginger: '#C8642E', chestnut: '#7C4A2D', silver: '#C9C6D3', pink: '#F29BC4', blue: '#6FA3F7' };
const PANTS = ['#3D4F74', '#4A3B33', '#33303B', '#CDB894', '#5B6B4E'];
const ITEM_BY_TAG = { tr: ['map', 'compass'], na: ['plant'], ho: ['mug'], fo: ['whisk', 'cupcake'], cr: ['palette', 'camera'], mu: ['guitar', 'microphone'], bo: ['book'], fi: ['popcorn'], ga: ['gamepad'], te: ['laptop'], sp: ['ball', 'dumbbell'], we: ['mug'], st: ['flowers'], le: ['book', 'notebook'], pe: ['balloon'], fa: ['flowers'], ad: ['compass', 'map'], me: ['camera'], ca: ['notebook', 'laptop'], an: ['ball'] };
const SCENE_BY_TAG = { tr: 'sea', na: 'forest', ho: 'room', fo: 'room', cr: 'stage', mu: 'stage', bo: 'room', fi: 'stage', ga: 'room', te: 'city', sp: 'mountains', we: 'garden', st: 'city', le: 'room', pe: 'stage', fa: 'garden', ad: 'mountains', me: 'sea', ca: 'city', an: 'garden' };
const HAT_BY_TAG = { mu: 'headphones', ad: 'cap', sp: 'cap', tr: 'sunhat', na: 'sunhat', cr: 'beret', ho: 'beanie', we: 'beanie', fa: 'flowers' };
const ACC_BY_TAG = { mu: 'notes', pe: 'stars', fa: 'hearts', na: 'leaves', we: 'bubbles', st: 'sparkles', tr: 'sparkles', ad: 'stars', ho: 'hearts', fo: 'hearts', cr: 'sparkles', bo: 'stars', fi: 'stars', ga: 'stars', te: 'sparkles', sp: 'sparkles', le: 'stars', me: 'hearts', ca: 'sparkles', an: 'hearts' };
const EXPR_BY_VALUE = { jo: 'laugh', cl: 'smile', gr: 'grin', fr: 'wink', se: 'calm', mn: 'dreamy', rc: 'grin', cu: 'smile' };
const COLOR_BY_VALUE = { fr: '#5FA8E8', cl: '#EF7C99', gr: '#45B985', se: '#E5B13F', jo: '#F2944A', mn: '#9A7BDF', rc: '#DE5C5C', cu: '#E58AB3' };

// Rules: answers → traits.
export function traitsFromProfile(prof, seed, g) {
  const r = rng(seed);
  const tt = top(prof.tags, 4); const t0 = tt[0] || 'pe', t1 = tt[1] || t0;
  const v0 = top(prof.values, 1)[0];
  const hairPool = g === 'f' ? ['long', 'bun', 'ponytail', 'wavy', 'curly', 'short'] : g === 'm' ? ['short', 'curly', 'buzz', 'wavy', 'none', 'short'] : CATALOG.hair.filter((x) => x !== 'none');
  let hat = 'none';
  for (const t of tt) if (HAT_BY_TAG[t] && r() < 0.75) { hat = HAT_BY_TAG[t]; break; }
  let glasses = 'none';
  if (tt.includes('st') && r() < 0.6) glasses = 'sun'; else if (tt.some((t) => ['bo', 'le', 'te'].includes(t)) && r() < 0.65) glasses = r() < 0.5 ? 'round' : 'square'; else if (r() < 0.12) glasses = 'round';
  let companion = 'none';
  if (tt.includes('an')) companion = pick(['cat', 'dog', 'bird'], r); else if (r() < 0.08) companion = 'bird';
  const topWear = tt.includes('sp') ? 'hoodie' : (t0 === 'ho' || t0 === 'we') ? 'sweater' : (t0 === 'ca' || t0 === 'st') ? 'shirt' : pick(['tee', 'tee', 'hoodie', 'sweater'], r);
  return {
    scene: SCENE_BY_TAG[r() < 0.75 ? t0 : t1] || 'garden',
    item: pick(ITEM_BY_TAG[t0] || ['balloon'], r),
    hair: pick(hairPool, r),
    hairColor: r() < 0.85 ? pick(['brown', 'black', 'blonde', 'ginger', 'chestnut'], r) : pick(['silver', 'pink', 'blue'], r),
    hat, glasses, companion,
    top: topWear,
    pattern: r() < 0.6 ? 'plain' : r() < 0.6 ? 'stripes' : 'dots',
    color: COLOR_BY_VALUE[v0] || pick(Object.values(COLOR_BY_VALUE), r),
    expression: EXPR_BY_VALUE[v0] || 'smile',
    accents: ACC_BY_TAG[t0] || 'sparkles',
  };
}
// Keep AI-chosen traits inside the catalog.
export function sanitizeTraits(t, fallback) {
  const out = { ...fallback };
  for (const k of Object.keys(CATALOG)) if (t && CATALOG[k].includes(t[k])) out[k] = t[k];
  if (t && /^#[0-9a-f]{6}$/i.test(t.color || '')) out.color = t.color;
  return out;
}

// ——— drawing ———
const shade = (hex, f) => { const n = parseInt(hex.slice(1), 16); let r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255; const m = (c) => Math.round(f < 0 ? c * (1 + f) : c + (255 - c) * f); r = m(r); g = m(g); b = m(b); return '#' + ((1 << 24) | (r << 16) | (g << 8) | b).toString(16).slice(1); };

export function render(traits, opts = {}) {
  const T = { ...traitsFromProfile({ tags: {}, values: {}, picks: [] }, 1), ...traits };
  const P = opts.id || 'a' + uid(5);
  const col = T.color, colD = shade(col, -0.25), colL = shade(col, 0.25);
  const hair = HAIR[T.hairColor] || HAIR.brown, hairD = shade(hair, -0.25);
  const r = rng(P);
  const pants = PANTS[Math.floor(r() * PANTS.length)];
  const defs = `<defs>
<radialGradient id="${P}w" cx=".38" cy=".3" r=".85"><stop offset="0" stop-color="#ffffff"/><stop offset=".62" stop-color="#f1eef3"/><stop offset="1" stop-color="#cfcad8"/></radialGradient>
<linearGradient id="${P}c" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${colL}"/><stop offset="1" stop-color="${colD}"/></linearGradient>
<linearGradient id="${P}h" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${shade(hair, 0.15)}"/><stop offset="1" stop-color="${hairD}"/></linearGradient>
<linearGradient id="${P}p" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${shade(pants, 0.12)}"/><stop offset="1" stop-color="${shade(pants, -0.18)}"/></linearGradient>
<pattern id="${P}s" width="16" height="16" patternUnits="userSpaceOnUse"><rect width="16" height="8" fill="#fff" opacity=".28"/></pattern>
<pattern id="${P}d" width="18" height="18" patternUnits="userSpaceOnUse"><circle cx="9" cy="9" r="3.2" fill="#fff" opacity=".42"/></pattern>
<filter id="${P}b" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="3"/></filter>
<clipPath id="${P}k"><path d="${TOP_D}"/></clipPath>
</defs>`;
  const parts = [defs, scene(T.scene, P), `<ellipse cx="200" cy="384" rx="92" ry="11" fill="#000" opacity=".22" filter="url(#${P}b)"/>`];
  if (T.companion !== 'none' && T.companion !== 'bird') parts.push(companion(T.companion, P));
  if (T.hair === 'long' || T.hair === 'ponytail') parts.push(backHair(T.hair, P));
  parts.push(legs(P, pants), arms(P, T.top, 'back'), topWear(T, P), arms(P, T.top, 'front'));
  parts.push(`<circle cx="200" cy="100" r="64" fill="url(#${P}w)"/>`);
  parts.push(face(T.expression));
  parts.push(frontHair(T.hair, P, T.hat));
  parts.push(hat(T.hat, P, col));
  parts.push(glasses(T.glasses));
  parts.push(`<g transform="translate(286 262) scale(1.32) translate(-286 -262)">${item(T.item, 286, 262, col)}</g>`);
  if (T.companion === 'bird') parts.push(companion('bird', P));
  parts.push(accents(T.accents, r));
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 400" role="img"${opts.label ? ` aria-label="${esc(opts.label)}"` : ''}>${parts.join('')}</svg>`;
}

// The figure itself (shapes from the original base).
const TOP_D = 'M146 198Q146 162 180 162H220Q254 162 254 198L249 284Q247 304 226 304H174Q153 304 151 284Z';
function legs(P, pants) {
  return `<rect x="158" y="258" width="38" height="116" rx="19" fill="url(#${P}w)"/><rect x="204" y="258" width="38" height="116" rx="19" fill="url(#${P}w)"/>
<rect x="152" y="262" width="96" height="44" rx="14" fill="url(#${P}p)"/><rect x="156" y="270" width="42" height="80" rx="18" fill="url(#${P}p)"/><rect x="202" y="270" width="42" height="80" rx="18" fill="url(#${P}p)"/>
<path d="M146 374q0-16 26-16h6q22 0 22 16v2q0 6-6 6h-42q-6 0-6-8z" fill="#fff"/><path d="M146 374h54" stroke="${'#d9d3dc'}" stroke-width="4"/>
<path d="M200 374q0-16 22-16h6q26 0 26 16q0 8-6 8h-42q-6 0-6-6z" fill="#fff"/><path d="M200 374h54" stroke="#d9d3dc" stroke-width="4"/>`;
}
function arms(P, top, layer) {
  const sleeve = top === 'tee' ? 42 : 90;
  const one = (tx, rot) => `<g transform="translate(${tx} 180) rotate(${rot})"><rect x="-17" y="0" width="34" height="108" rx="17" fill="url(#${P}w)"/><rect x="-19" y="-6" width="38" height="${sleeve}" rx="19" fill="url(#${P}c)"/>${top === 'sweater' && sleeve > 50 ? `<rect x="-19" y="${sleeve - 12}" width="38" height="10" rx="5" fill="#000" opacity=".12"/>` : ''}</g>`;
  return layer === 'back' ? one(154, 16) : one(246, -16);
}
function topWear(T, P) {
  let s = '';
  if (T.top === 'hoodie') s += `<path d="M162 172q38-34 76 0q-6 16-38 18q-32-2-38-18z" fill="${shade(T.color, -0.32)}"/>`;
  s += `<path d="${TOP_D}" fill="url(#${P}c)"/>`;
  if (T.pattern === 'stripes') s += `<rect x="140" y="160" width="120" height="150" fill="url(#${P}s)" clip-path="url(#${P}k)"/>`;
  if (T.pattern === 'dots') s += `<rect x="140" y="160" width="120" height="150" fill="url(#${P}d)" clip-path="url(#${P}k)"/>`;
  if (T.top === 'tee') s += `<path d="M184 163q16 14 32 0" fill="none" stroke="${shade(T.color, -0.35)}" stroke-width="4" stroke-linecap="round"/>`;
  if (T.top === 'hoodie') s += `<rect x="172" y="244" width="56" height="36" rx="12" fill="#000" opacity=".1"/><path d="M190 172v26M210 172v26" stroke="#fff" stroke-width="3" stroke-linecap="round" opacity=".9"/>`;
  if (T.top === 'sweater') s += `<rect x="150" y="288" width="100" height="14" rx="7" fill="#000" opacity=".12"/><path d="M180 164q20 12 40 0" fill="none" stroke="#000" stroke-opacity=".15" stroke-width="7" stroke-linecap="round"/>`;
  if (T.top === 'shirt') s += `<path d="M182 162l18 22 18-22" fill="#fff" stroke="${shade(T.color, -0.3)}" stroke-width="2"/><path d="M200 186v100" stroke="#000" stroke-opacity=".15" stroke-width="2"/><circle cx="200" cy="210" r="3" fill="#fff"/><circle cx="200" cy="236" r="3" fill="#fff"/><circle cx="200" cy="262" r="3" fill="#fff"/>`;
  return s;
}
function face(e) {
  const ink = '#2A1720';
  const eye = (x) => `<ellipse cx="${x}" cy="104" rx="7" ry="9" fill="${ink}"/><circle cx="${x - 2.5}" cy="100" r="2.6" fill="#fff"/>`;
  const happy = (x) => `<path d="M${x - 8} 106q8-10 16 0" fill="none" stroke="${ink}" stroke-width="4" stroke-linecap="round"/>`;
  let eyes = eye(178) + eye(222), brows = `<path d="M168 86q10-6 20 0M212 86q10-6 20 0" fill="none" stroke="${ink}" stroke-width="3.2" stroke-linecap="round" opacity=".75"/>`, mouth;
  if (e === 'wink') eyes = eye(178) + happy(222);
  if (e === 'laugh') eyes = happy(178) + happy(222);
  if (e === 'dreamy') { eyes = `<ellipse cx="178" cy="104" rx="7" ry="8" fill="${ink}"/><ellipse cx="222" cy="104" rx="7" ry="8" fill="${ink}"/><circle cx="176" cy="99" r="2.6" fill="#fff"/><circle cx="220" cy="99" r="2.6" fill="#fff"/><path d="M169 100q9-5 18 0M213 100q9-5 18 0" fill="#f6f3f7" stroke="${ink}" stroke-width="2.4" stroke-linecap="round"/>`; brows = `<path d="M168 84q10-4 20 1M212 85q10-5 20-1" fill="none" stroke="${ink}" stroke-width="3" stroke-linecap="round" opacity=".7"/>`; }
  if (e === 'calm') mouth = `<path d="M188 128q12 6 24 0" fill="none" stroke="${ink}" stroke-width="3.6" stroke-linecap="round"/>`;
  else if (e === 'grin' || e === 'laugh') mouth = `<path d="M182 122q18 2 36 0q-2 20-18 20q-16 0-18-20z" fill="${ink}"/><path d="M190 135q10 6 20 0q-4 6-10 6q-6 0-10-6z" fill="#F08A9B"/><path d="M186 123.5q14 1.6 28 0v3.5q-14 2-28 0z" fill="#fff"/>`;
  else if (e === 'wink') mouth = `<path d="M184 124q14 12 32 2" fill="none" stroke="${ink}" stroke-width="3.8" stroke-linecap="round"/>`;
  else mouth = `<path d="M184 122q16 14 32 0" fill="none" stroke="${ink}" stroke-width="3.8" stroke-linecap="round"/>`;
  return `${brows}${eyes}${mouth}<ellipse cx="163" cy="124" rx="10" ry="6" fill="#F49AAC" opacity=".45"/><ellipse cx="237" cy="124" rx="10" ry="6" fill="#F49AAC" opacity=".45"/>`;
}
function backHair(kind, P) {
  if (kind === 'long') return `<path d="M136 96C130 34 270 34 264 96L272 196Q266 206 252 202L246 150H154L148 202Q134 206 128 196Z" fill="url(#${P}h)"/>`;
  return `<path d="M248 70q46 18 40 86q-2 18-16 22q8-40-8-64q-8-14-24-22z" fill="url(#${P}h)"/>`;
}
function frontHair(kind, P, hatKind) {
  const f = `url(#${P}h)`;
  if (kind === 'none') return '';
  if (hatKind === 'beanie' || hatKind === 'sunhat') return kind === 'long' || kind === 'wavy' ? `<path d="M138 98q-4 30 10 50q-2-26 6-44z" fill="${f}"/><path d="M262 98q4 30-10 50q2-26-6-44z" fill="${f}"/>` : '';
  if (kind === 'buzz') return `<path d="M138 92C140 50 168 36 200 36S260 50 262 92C246 74 222 66 200 66S154 74 138 92Z" fill="${f}" opacity=".55"/>`;
  if (kind === 'curly') {
    let s = '';
    for (let i = 0; i <= 9; i++) { const a = Math.PI * (1.06 + i * 0.098); s += `<circle cx="${(200 + Math.cos(a) * 60).toFixed(1)}" cy="${(98 + Math.sin(a) * 60).toFixed(1)}" r="${i % 2 ? 17 : 19}" fill="${f}"/>`; }
    return s + `<path d="M142 84C150 46 250 46 258 84C240 70 222 64 200 64S160 70 142 84Z" fill="${f}"/>`;
  }
  if (kind === 'wavy') return `<path d="M136 100C130 44 168 32 200 32S270 44 264 100C256 88 248 84 240 90C232 76 222 76 212 84C202 72 190 72 182 84C172 76 160 78 154 92C148 88 142 92 136 100Z" fill="${f}"/>`;
  let s = `<path d="M136 98C136 52 168 34 200 34C238 34 266 56 264 98C252 80 232 70 206 72C186 73 170 80 156 92C148 98 140 100 136 98Z" fill="${f}"/>`;
  if (kind === 'long') s = `<path d="M136 100C134 46 168 32 200 32S266 46 264 100C246 86 226 64 200 62C176 64 154 84 136 100Z" fill="${f}"/>`;
  if (kind === 'bun') s += `<circle cx="200" cy="34" r="22" fill="${f}"/><path d="M186 46q14 6 28 0" stroke="#000" stroke-opacity=".15" stroke-width="3" fill="none"/>`;
  return s;
}
function hat(kind, P, col) {
  const c = shade(col, -0.12), d = shade(col, -0.35);
  switch (kind) {
    case 'beanie': return `<path d="M134 92C134 38 266 38 266 92Z" fill="${c}"/><rect x="130" y="82" width="140" height="22" rx="11" fill="${d}"/><path d="M150 84v18M166 84v18M182 84v18M198 84v18M214 84v18M230 84v18M246 84v18" stroke="#fff" stroke-opacity=".18" stroke-width="3"/><circle cx="200" cy="38" r="13" fill="#fff"/>`;
    case 'cap': return `<path d="M136 88C138 42 262 42 264 88Z" fill="${c}"/><path d="M220 84q58-4 70 10q-26 8-74 6z" fill="${d}"/><circle cx="200" cy="44" r="5" fill="${d}"/>`;
    case 'beret': return `<path d="M128 70q30-46 104-30q30 8 26 30q-6 14-60 14q-60 2-70-14z" fill="${c}"/><path d="M196 36q2-10 8-10" stroke="${d}" stroke-width="4" stroke-linecap="round"/>`;
    case 'sunhat': return `<ellipse cx="200" cy="72" rx="98" ry="22" fill="${'#E9CF8B'}"/><path d="M150 72C150 26 250 26 250 72Z" fill="#E1C277"/><rect x="150" y="60" width="100" height="12" rx="4" fill="${c}"/>`;
    case 'headphones': return `<path d="M142 98C142 30 258 30 258 98" fill="none" stroke="#3a3340" stroke-width="10" stroke-linecap="round"/><rect x="124" y="86" width="24" height="40" rx="11" fill="${c}"/><rect x="252" y="86" width="24" height="40" rx="11" fill="${c}"/>`;
    case 'flowers': { let s = ''; [[150, 58], [172, 44], [200, 38], [228, 44], [250, 58]].forEach(([x, y], i) => { const fc = ['#F49AAC', '#FFD45C', '#B9A6F5', '#8FD3B6', '#F59E42'][i]; s += `<circle cx="${x}" cy="${y}" r="10" fill="${fc}"/><circle cx="${x}" cy="${y}" r="3.6" fill="#fff"/>`; }); return s; }
    default: return '';
  }
}
function glasses(kind) {
  const ink = '#2A1720';
  if (kind === 'round') return `<g fill="none" stroke="${ink}" stroke-width="3"><circle cx="178" cy="104" r="15"/><circle cx="222" cy="104" r="15"/><path d="M193 103q7-5 14 0M163 102l-24-6M237 102l24-6"/></g>`;
  if (kind === 'square') return `<g fill="none" stroke="${ink}" stroke-width="3"><rect x="161" y="92" width="34" height="25" rx="7"/><rect x="205" y="92" width="34" height="25" rx="7"/><path d="M195 102h10M161 100l-22-5M239 100l22-5"/></g>`;
  if (kind === 'sun') return `<g><rect x="159" y="92" width="37" height="24" rx="9" fill="${ink}"/><rect x="204" y="92" width="37" height="24" rx="9" fill="${ink}"/><path d="M196 100h8" stroke="${ink}" stroke-width="3"/><path d="M166 98l10 0M211 98l10 0" stroke="#fff" stroke-opacity=".45" stroke-width="3" stroke-linecap="round"/></g>`;
  return '';
}
function item(kind, x, y, col) {
  const g = (inner, rot = 0) => `<g transform="translate(${x} ${y}) rotate(${rot})">${inner}</g>`;
  const c = col, d = shade(col, -0.35);
  switch (kind) {
    case 'camera': return g(`<rect x="-30" y="-20" width="60" height="42" rx="9" fill="#3a3340"/><rect x="-14" y="-28" width="24" height="10" rx="3" fill="#3a3340"/><circle cx="0" cy="1" r="14" fill="#cfd6e3"/><circle cx="0" cy="1" r="8" fill="#22303f"/><circle cx="-3" cy="-2" r="2.5" fill="#fff"/><rect x="18" y="-14" width="7" height="5" rx="1" fill="#F7B538"/>`, -8);
    case 'book': return g(`<rect x="-22" y="-30" width="44" height="58" rx="4" fill="${c}"/><rect x="-22" y="-30" width="8" height="58" rx="3" fill="${d}"/><rect x="-6" y="-18" width="22" height="4" rx="2" fill="#fff" opacity=".8"/><rect x="-6" y="-10" width="16" height="3" rx="1.5" fill="#fff" opacity=".6"/><path d="M22 -26v52" stroke="#f6efe2" stroke-width="3"/>`, 12);
    case 'guitar': return g(`<rect x="-4" y="-78" width="8" height="64" rx="3" fill="#6b4a33"/><rect x="-7" y="-86" width="14" height="14" rx="3" fill="#4a3426"/><circle cx="0" cy="-4" r="18" fill="#D98B42"/><circle cx="0" cy="18" r="23" fill="#D98B42"/><circle cx="0" cy="6" r="7" fill="#4a3426"/><rect x="-10" y="24" width="20" height="5" rx="2" fill="#4a3426"/>`, 28);
    case 'palette': return g(`<path d="M-30 4c0-22 20-34 38-30c22 4 30 22 22 34c-6 9-16 2-20 10c-4 10 8 18-6 22c-18 4-34-12-34-36z" fill="#F3D9A9"/><circle cx="-14" cy="-8" r="6" fill="#E86F52"/><circle cx="4" cy="-14" r="6" fill="#5FA8E8"/><circle cx="18" cy="-2" r="6" fill="#45B985"/><circle cx="-16" cy="12" r="6" fill="#F7B538"/><rect x="10" y="-44" width="6" height="40" rx="3" fill="#8b5a3c" transform="rotate(30)"/>`, 0);
    case 'mug': return g(`<rect x="-20" y="-16" width="40" height="40" rx="8" fill="${c}"/><path d="M20 -6q16 0 16 12t-16 12" fill="none" stroke="${c}" stroke-width="7"/><path d="M-8 -26q-6-8 0-16M4 -26q-6-8 0-16" stroke="#fff" stroke-width="3" stroke-linecap="round" fill="none" opacity=".8"/><rect x="-14" y="-10" width="10" height="26" rx="5" fill="#fff" opacity=".25"/>`, 0);
    case 'plant': return g(`<path d="M-20 4h40l-6 30h-28z" fill="#D97A55"/><rect x="-23" y="-2" width="46" height="9" rx="3" fill="#C2643F"/><path d="M0 -2c-4-24-26-30-30-22c10 2 22 8 30 22z" fill="#4FA56B"/><path d="M0 -2c4-28 26-36 30-26c-12 2-24 10-30 26z" fill="#3E8E5A"/><path d="M0 -2c0-22 6-34 12-38c2 14-4 28-12 38z" fill="#6CC08A"/>`, 0);
    case 'map': return g(`<path d="M-32 -22l20 6 20-6 20 6v44l-20-6-20 6-20-6z" fill="#F6E3B4"/><path d="M-12 -16v44M8 -22v44" stroke="#d9c08a" stroke-width="2"/><path d="M-24 14q14-16 26-4t24-12" fill="none" stroke="#E86F52" stroke-width="3" stroke-dasharray="5 5"/><circle cx="24" cy="-4" r="5" fill="#E86F52"/>`, -6);
    case 'gamepad': return g(`<path d="M-34 -8q4-14 18-14h32q14 0 18 14l6 20q4 14-8 16q-8 2-14-8l-4-6h-28l-4 6q-6 10-14 8q-12-2-8-16z" fill="#3a3340"/><path d="M-20 -6v12M-26 0h12" stroke="#fff" stroke-width="4" stroke-linecap="round"/><circle cx="16" cy="-4" r="4" fill="#E86F52"/><circle cx="24" cy="4" r="4" fill="#5FA8E8"/>`, -10);
    case 'laptop': return g(`<rect x="-30" y="-30" width="60" height="40" rx="4" fill="#3a3340"/><rect x="-25" y="-25" width="50" height="30" rx="2" fill="${shade(c, 0.35)}"/><path d="M-38 12h76l-6 10h-64z" fill="#6f6878"/><circle cx="0" cy="-10" r="6" fill="#fff" opacity=".8"/>`, -8);
    case 'ball': return g(`<circle r="24" fill="#fff"/><path d="M0 -10l9 7-3 11h-12l-3-11z" fill="#2A1720"/><path d="M0 -24v14M9 -3l14-4M6 8l8 12M-6 8l-8 12M-9 -3l-14-4" stroke="#2A1720" stroke-width="2.4"/>`, 0);
    case 'dumbbell': return g(`<rect x="-30" y="-4" width="60" height="8" rx="3" fill="#8a8494"/><rect x="-38" y="-16" width="12" height="32" rx="4" fill="#3a3340"/><rect x="26" y="-16" width="12" height="32" rx="4" fill="#3a3340"/>`, -20);
    case 'whisk': return g(`<rect x="-4" y="8" width="8" height="34" rx="4" fill="#8b5a3c"/><path d="M0 10c-16-10-16-44 0-48c16 4 16 38 0 48zM0 10c-7-10-7-42 0-48M0 10c7-10 7-42 0-48" fill="none" stroke="#b9b4c4" stroke-width="3"/>`, 20);
    case 'cupcake': return g(`<path d="M-20 0h40l-6 26h-28z" fill="#5FA8E8"/><path d="M-12 0l3 26M0 0v26M12 0l-3 26" stroke="#fff" stroke-opacity=".4" stroke-width="2"/><path d="M-24 2c-4-14 8-22 16-20c2-10 18-10 20 0c10-2 18 8 12 20z" fill="#F7C6D3"/><circle cx="0" cy="-22" r="6" fill="#E04F5F"/>`, 0);
    case 'icecream': return g(`<path d="M-14 4l14 40 14-40z" fill="#E1B26E"/><path d="M-10 10l20 0M-7 18l14 0" stroke="#c48f4a" stroke-width="2"/><circle cx="0" cy="-4" r="16" fill="#F7C6D3"/><circle cx="-8" cy="-20" r="12" fill="#B9E3C6"/><circle cx="8" cy="-22" r="11" fill="#FBE29A"/>`, 10);
    case 'flowers': return g(`<path d="M-4 34l-6-34M2 34l2-36M8 34l10-30" stroke="#3E8E5A" stroke-width="3"/><circle cx="-12" cy="-6" r="11" fill="#F49AAC"/><circle cx="4" cy="-12" r="11" fill="#FFD45C"/><circle cx="18" cy="-4" r="10" fill="#B9A6F5"/><circle cx="-12" cy="-6" r="4" fill="#fff"/><circle cx="4" cy="-12" r="4" fill="#fff"/><circle cx="18" cy="-4" r="4" fill="#fff"/><path d="M-16 18l32 0-8 22h-16z" fill="${c}"/>`, 0);
    case 'compass': return g(`<circle r="24" fill="#E5B13F"/><circle r="18" fill="#fff8e6"/><path d="M0 -14l5 14-5 14-5-14z" fill="#E86F52"/><path d="M0 14l5-14h-10z" fill="#3a3340"/><circle r="3" fill="#3a3340"/>`, 0);
    case 'notebook': return g(`<rect x="-22" y="-28" width="44" height="56" rx="5" fill="${c}"/><path d="M-16 -22v44M-14 -14h24M-14 -4h24M-14 6h18" stroke="#fff" stroke-opacity=".7" stroke-width="2"/><rect x="18" y="-34" width="6" height="44" rx="3" fill="#F7B538" transform="rotate(20)"/>`, 8);
    case 'microphone': return g(`<rect x="-5" y="6" width="10" height="36" rx="5" fill="#3a3340"/><circle cx="0" cy="-6" r="15" fill="#b9b4c4"/><path d="M-12 -12h24M-14 -4h28M-12 4h24" stroke="#8a8494" stroke-width="2"/>`, 14);
    case 'popcorn': return g(`<path d="M-20 -6h40l-6 40h-28z" fill="#fff"/><path d="M-12 -6l3 40M0 -6v40M12 -6l-3 40" stroke="#E04F5F" stroke-width="6"/><circle cx="-14" cy="-10" r="8" fill="#FFF3C4"/><circle cx="-2" cy="-16" r="9" fill="#FFF3C4"/><circle cx="12" cy="-11" r="8" fill="#FFF3C4"/><circle cx="4" cy="-6" r="7" fill="#FBE29A"/>`, 0);
    case 'balloon': return g(`<path d="M0 0q-8 40 6 70" fill="none" stroke="#8a8494" stroke-width="2"/><ellipse cx="0" cy="-34" rx="26" ry="30" fill="${c}"/><path d="M-4 -4l4 6 4-6z" fill="${d}"/><ellipse cx="-9" cy="-44" rx="7" ry="11" fill="#fff" opacity=".35"/>`, 0);
    default: return '';
  }
}
function companion(kind, P) {
  if (kind === 'cat') return `<g transform="translate(90 306) scale(1.18)"><path d="M-26 52q-4-40 12-58l-6-22 18 12q8-2 16 0l18-12-6 22q16 18 12 58z" fill="#F2B880"/><path d="M30 46q22 2 18-22" fill="none" stroke="#F2B880" stroke-width="10" stroke-linecap="round"/><circle cx="-6" cy="4" r="3.4" fill="#2A1720"/><circle cx="14" cy="4" r="3.4" fill="#2A1720"/><path d="M0 12q4 4 8 0" stroke="#2A1720" stroke-width="2" fill="none"/><path d="M-14 0l-12-2M-14 8l-12 2M26 0l12-2M26 8l12 2" stroke="#2A1720" stroke-width="1.4" opacity=".5"/></g>`;
  if (kind === 'dog') return `<g transform="translate(90 306) scale(1.18)"><path d="M-26 50q-6-34 10-50q8-8 22-8t22 8q16 16 10 50z" fill="#D9A066"/><path d="M-20 -6q-14 2-14 26q10 0 16-14z" fill="#9C6B3E"/><path d="M32 -6q14 2 14 26q-10 0-16-14z" fill="#9C6B3E"/><circle cx="-2" cy="6" r="3.6" fill="#2A1720"/><circle cx="16" cy="6" r="3.6" fill="#2A1720"/><ellipse cx="7" cy="16" rx="6" ry="4.4" fill="#2A1720"/><path d="M7 20v6" stroke="#2A1720" stroke-width="2"/><path d="M3 30q4 6 8 0" fill="#F08A9B"/></g>`;
  if (kind === 'bird') return `<g transform="translate(128 156)"><ellipse rx="16" ry="13" fill="#5FB3D9"/><path d="M-2 -2q-14 4-16 14q12-2 18-8z" fill="#3E8FB8"/><circle cx="8" cy="-4" r="2.6" fill="#2A1720"/><path d="M15 -2l8 3-8 3z" fill="#F7B538"/></g>`;
  return '';
}
function accents(kind, r) {
  const spots = [[64, 66], [336, 84], [52, 178], [350, 196], [86, 120], [318, 140]].filter(() => r() < 0.85).slice(0, 4);
  const one = (x, y, s) => {
    switch (kind) {
      case 'hearts': return `<path transform="translate(${x} ${y}) scale(${s})" d="M0 6c-10-8-14-12-14-18a7 7 0 0 1 14-2a7 7 0 0 1 14 2c0 6-4 10-14 18z" fill="#F49AAC" opacity=".9"/>`;
      case 'notes': return `<g transform="translate(${x} ${y}) scale(${s})" fill="#2A1720" opacity=".55"><ellipse cx="-5" cy="8" rx="6" ry="4.4"/><rect x="0" y="-16" width="3" height="24"/><path d="M0 -16q10 2 12 10q-6-4-12-4z"/></g>`;
      case 'stars': return `<path transform="translate(${x} ${y}) scale(${s})" d="M0-12l3.5 7.5 8 1-6 5.5 1.5 8-7-4-7 4 1.5-8-6-5.5 8-1z" fill="#FFD45C"/>`;
      case 'leaves': return `<path transform="translate(${x} ${y}) scale(${s}) rotate(${Math.round(r() * 90)})" d="M0 -12c10 4 10 18 0 24c-10-6-10-20 0-24z" fill="#6CC08A" opacity=".9"/>`;
      case 'bubbles': return `<circle cx="${x}" cy="${y}" r="${8 * s}" fill="#fff" opacity=".35" stroke="#fff" stroke-opacity=".7"/>`;
      default: return `<path transform="translate(${x} ${y}) scale(${s})" d="M0-12q2 10 12 12q-10 2-12 12q-2-10-12-12q10-2 12-12z" fill="#fff" opacity=".85"/>`;
    }
  };
  return spots.map(([x, y]) => one(x, y, (0.75 + r() * 0.5).toFixed(2))).join('');
}
function scene(kind, P) {
  const sky = (a, b) => `<linearGradient id="${P}g" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient><rect width="400" height="400" fill="url(#${P}g)"/>`;
  switch (kind) {
    case 'sea': return sky('#FFC9A3', '#FFE7C7') + `<circle cx="300" cy="190" r="46" fill="#FFF3D6" opacity=".9"/><rect y="230" width="400" height="70" fill="#6CB4D6"/><path d="M0 248q25-8 50 0t50 0 50 0 50 0 50 0 50 0 50 0 50 0M0 272q25-8 50 0t50 0 50 0 50 0 50 0 50 0 50 0 50 0" fill="none" stroke="#fff" stroke-opacity=".5" stroke-width="3"/><path d="M0 300q100-22 200-8t200-4v112H0z" fill="#F2D3A2"/>`;
    case 'mountains': return sky('#BCDDFB', '#EAF5FF') + `<path d="M-10 280l90-120 70 80 60-70 90 110 110-130v250H-10z" fill="#B7B3E6"/><path d="M80 160l20 26-18-6-14 10zM300 150l22 30-20-8-16 12z" fill="#fff"/><path d="M-10 320l120-90 90 70 80-60 130 90v70H-10z" fill="#7FB59A"/><rect y="330" width="400" height="70" fill="#9CCB8E"/>`;
    case 'forest': return sky('#D3EFE2', '#F2FBF6') + `<g fill="#A6D3B4"><path d="M40 300l40-110 40 110z"/><path d="M300 300l36-96 36 96z"/><path d="M340 300l30-80 30 80z"/></g><g fill="#5E9E72"><path d="M-6 330l46-140 46 140z"/><path d="M330 330l40-120 40 120z"/></g><rect y="318" width="400" height="82" fill="#86BE78"/><circle cx="70" cy="70" r="28" fill="#FFF7D6" opacity=".8"/>`;
    case 'city': { let w = ''; const bs = [[0, 200, 60], [56, 160, 50], [102, 220, 44], [290, 180, 56], [342, 140, 58]]; bs.forEach(([x, y, wd]) => { w += `<rect x="${x}" y="${y}" width="${wd}" height="${330 - y}" fill="#2E3567"/>`; for (let yy = y + 14; yy < 316; yy += 24) for (let xx = x + 8; xx < x + wd - 10; xx += 16) if ((xx * 7 + yy * 3) % 5 < 3) w += `<rect x="${xx}" y="${yy}" width="8" height="10" rx="1" fill="#FFD77A" opacity=".85"/>`; }); return sky('#1E2552', '#45479A') + `<circle cx="320" cy="70" r="26" fill="#FFF3C9"/><circle cx="332" cy="62" r="24" fill="#2A3164" opacity=".55"/>${[[40, 40], [120, 80], [200, 30], [250, 110], [380, 150]].map(([x, y]) => `<circle cx="${x}" cy="${y}" r="1.8" fill="#fff"/>`).join('')}${w}<rect y="330" width="400" height="70" fill="#272B4D"/>`; }
    case 'room': return `<rect width="400" height="400" fill="#F6E4D2"/><rect x="250" y="40" width="110" height="120" rx="8" fill="#BFE1F5"/><path d="M305 40v120M250 100h110" stroke="#fff" stroke-width="6"/><rect x="244" y="34" width="122" height="132" rx="10" fill="none" stroke="#E7C9AC" stroke-width="8"/><rect x="30" y="120" width="96" height="10" rx="3" fill="#C99A74"/><rect x="38" y="84" width="14" height="36" fill="#E86F52"/><rect x="54" y="92" width="12" height="28" fill="#5FA8E8"/><rect x="68" y="80" width="16" height="40" fill="#45B985"/><rect x="86" y="96" width="12" height="24" fill="#F7B538"/><path d="M70 170l-24 50h48z" fill="#F7B538" opacity=".9"/><rect x="66" y="220" width="8" height="80" fill="#8a6d5a"/><ellipse cx="70" cy="196" rx="70" ry="50" fill="#FFE8A8" opacity=".25"/><rect y="310" width="400" height="90" fill="#D9B796"/><ellipse cx="200" cy="370" rx="150" ry="26" fill="#C98E8E" opacity=".45"/>`;
    case 'stage': return `<rect width="400" height="400" fill="#3C1530"/><path d="M0 0h80q-10 160 10 330H0zM400 0h-80q10 160-10 330h90z" fill="#7A1E3E"/><path d="M110 0l-60 330h300L290 0z" fill="#fff" opacity=".08"/><path d="M150 0l-30 330h160L250 0z" fill="#FFE9B8" opacity=".12"/><rect y="320" width="400" height="80" fill="#24101E"/><ellipse cx="200" cy="350" rx="150" ry="24" fill="#FFE9B8" opacity=".15"/>`;
    case 'space': return sky('#151A3F', '#2C2068') + `${[[30, 40], [80, 120], [140, 60], [260, 40], [340, 90], [370, 200], [50, 230], [300, 250], [180, 20], [110, 200]].map(([x, y], i) => `<circle cx="${x}" cy="${y}" r="${i % 3 ? 1.6 : 2.6}" fill="#fff" opacity=".85"/>`).join('')}<circle cx="320" cy="120" r="34" fill="#F29BC4"/><ellipse cx="320" cy="120" rx="58" ry="12" fill="none" stroke="#FFD45C" stroke-width="5" transform="rotate(-18 320 120)"/><path d="M0 330q200-40 400 0v70H0z" fill="#B9B0E6"/><circle cx="90" cy="360" r="12" fill="#9E95D6"/><circle cx="300" cy="372" r="8" fill="#9E95D6"/>`;
    default: return sky('#FFF0C2', '#FFF9E8') + `<circle cx="80" cy="80" r="30" fill="#FFD45C" opacity=".9"/><path d="M0 300h400" stroke="#D7B98C" stroke-width="6"/>${Array.from({ length: 10 }, (_, i) => `<rect x="${i * 42 + 6}" y="250" width="14" height="60" rx="5" fill="#E9D2A8"/>`).join('')}<rect y="310" width="400" height="90" fill="#A6D785"/>${[[60, 330, '#F49AAC'], [110, 350, '#FFD45C'], [300, 336, '#B9A6F5'], [350, 356, '#F49AAC']].map(([x, y, c]) => `<circle cx="${x}" cy="${y}" r="9" fill="${c}"/><circle cx="${x}" cy="${y}" r="3.5" fill="#fff"/>`).join('')}`;
  }
}

// The plain white figure (logo and empty states), drawn from the original base shape.
export function baseFigure(withGift = false) {
  const g = withGift ? `<g transform="translate(118 248) rotate(-10)"><rect x="-22" y="-20" width="44" height="40" rx="6" fill="#F7B538"/><rect x="-4" y="-20" width="8" height="40" fill="#E0708A"/><rect x="-22" y="-4" width="44" height="8" fill="#E0708A"/><path d="M0 -20q-14-16-18-4q4 6 18 4q14-16 18-4q-4 6-18 4z" fill="#E0708A"/></g>` : '';
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 400 400" aria-hidden="true"><defs><radialGradient id="bw" cx=".38" cy=".3" r=".85"><stop offset="0" stop-color="#fff"/><stop offset=".65" stop-color="#eeebf1"/><stop offset="1" stop-color="#c7c3d2"/></radialGradient></defs><ellipse cx="200" cy="380" rx="80" ry="10" fill="#000" opacity=".25"/>${g}<rect x="158" y="258" width="38" height="116" rx="19" fill="url(#bw)"/><rect x="204" y="258" width="38" height="116" rx="19" fill="url(#bw)"/><rect x="-17" y="0" width="34" height="108" rx="17" fill="url(#bw)" transform="translate(154 180) rotate(16)"/><rect x="-17" y="0" width="34" height="108" rx="17" fill="url(#bw)" transform="translate(246 180) rotate(-16)"/><path d="M150 196Q150 166 180 166H220Q250 166 250 196L246 282Q244 300 226 300H174Q156 300 154 282Z" fill="url(#bw)"/><circle cx="200" cy="100" r="64" fill="url(#bw)"/></svg>`;
}
