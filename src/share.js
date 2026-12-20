// Links that carry a game (challenge, result, wish card), QR codes, the share card image and printing.
import { pack, unpack, clean, h, copyText } from './util.js';
import { BRAND } from './brand.js';

export const appUrl = () => location.origin + location.pathname;
export async function makeLink(kind, data) { return `${appUrl()}#/${kind}/${await pack({ v: 1, ...data })}`; }
export async function readLink(payload) {
  const x = await unpack(payload);
  if (!x || x.v !== 1) throw new Error('bad link');
  return x;
}
// Compact question form for links: bank questions by id, others in full.
export const packQs = (qs) => qs.map((q) => (q.src === 'bank' && q.id ? q.id : { t: q.text, o: q.opts.map((o) => o.t), g: q.opts.map((o) => o.tags || []) }));
export function unpackQs(list, resolveBank) {
  return (Array.isArray(list) ? list : []).slice(0, 60).map((x) => {
    if (typeof x === 'string') return resolveBank(x);
    if (!x || typeof x.t !== 'string' || !Array.isArray(x.o)) return null;
    return { src: 'custom', text: clean(x.t, 220), talk: '', opts: x.o.slice(0, 6).map((t, i) => ({ t: clean(t, 90), tags: Array.isArray(x.g?.[i]) ? x.g[i].slice(0, 3).map(String) : [] })) };
  }).filter(Boolean);
}

export async function shareLink({ url, title, text }) {
  if (navigator.share) {
    try { await navigator.share({ url, title, text }); return 'shared'; }
    catch (e) { if (e?.name === 'AbortError') return 'cancelled'; }
  }
  await copyText(url);
  return 'copied';
}

let qrMod = null;
export async function qrSvg(text) {
  qrMod = qrMod || (await import('./vendor/qrcode.mjs'));
  for (const level of ['M', 'L']) {
    try { const q = qrMod.default(0, level); q.addData(text, 'Byte'); q.make(); return q.createSvgTag({ cellSize: 4, margin: 2, scalable: true }); }
    catch { /* too long for this level */ }
  }
  return '';
}

// A 1080×1350 card with the character, for messengers and stories.
export async function shareCard({ svg, name, title, about, chips = [], lang }) {
  await Promise.all(['600 72px Literata', '500 40px "Golos Text"', '400 30px "Golos Text"'].map((f) => document.fonts?.load(f).catch(() => {})));
  const W = 1080, H = 1350, c = document.createElement('canvas'); c.width = W; c.height = H;
  const x = c.getContext('2d');
  const rtl = lang === 'he' || lang === 'ar' || lang === 'ur'; x.direction = rtl ? 'rtl' : 'ltr';
  // kraft envelope with a perforated white stamp on it
  x.fillStyle = '#24131C'; x.fillRect(0, 0, W, H);
  const sx = 90, sy = 100, sw = 900, sh = 1110, hole = 11, gap = 34;
  x.fillStyle = '#FBF3E6'; x.fillRect(sx, sy, sw, sh);
  x.globalCompositeOperation = 'destination-out';
  for (let i = 0; i <= Math.round(sw / gap); i++) { const px = sx + i * (sw / Math.round(sw / gap)); for (const py of [sy, sy + sh]) { x.beginPath(); x.arc(px, py, hole, 0, Math.PI * 2); x.fill(); } }
  for (let i = 0; i <= Math.round(sh / gap); i++) { const py = sy + i * (sh / Math.round(sh / gap)); for (const px of [sx, sx + sw]) { x.beginPath(); x.arc(px, py, hole, 0, Math.PI * 2); x.fill(); } }
  x.globalCompositeOperation = 'source-over';
  x.strokeStyle = 'rgba(247,181,56,.8)'; x.lineWidth = 3; x.strokeRect(sx + 26, sy + 26, sw - 52, sh - 52);
  const img = await svgImage(svg);
  x.save(); rr(x, 160, 160, 760, 760, 18); x.clip(); x.drawImage(img, 160, 160, 760, 760); x.restore();
  x.textAlign = 'center'; x.fillStyle = '#2A1720';
  x.font = '600 70px Literata, "Frank Ruhl Libre", serif'; x.fillText(fit(x, name || title || '', 800), W / 2, 1020);
  if (name && title) { x.font = '500 40px "Golos Text", Assistant, sans-serif'; x.fillStyle = '#A0521D'; x.fillText(fit(x, title, 800), W / 2, 1078); }
  x.font = '400 30px "Golos Text", Assistant, sans-serif'; x.fillStyle = '#6E5560';
  const line = chips.slice(0, 3).join('  ·  ');
  if (line) x.fillText(fit(x, line, 800), W / 2, 1136);
  x.font = '600 36px Literata, serif'; x.fillStyle = '#F7B538'; x.fillText(BRAND.name, W / 2, 1268);
  x.font = '400 24px "Golos Text", sans-serif'; x.fillStyle = 'rgba(255,255,255,.6)'; x.fillText(appUrl().replace(/^https?:\/\//, '').replace(/\/$/, ''), W / 2, 1310);
  void about;
  return new Promise((res) => c.toBlob((b) => res(b), 'image/png'));
}
function rr(x, a, b, w, hh, r) { x.beginPath(); x.moveTo(a + r, b); x.arcTo(a + w, b, a + w, b + hh, r); x.arcTo(a + w, b + hh, a, b + hh, r); x.arcTo(a, b + hh, a, b, r); x.arcTo(a, b, a + w, b, r); x.closePath(); }
function fit(x, s, max) { if (x.measureText(s).width <= max) return s; while (s.length > 2 && x.measureText(s + '…').width > max) s = s.slice(0, -1); return s + '…'; }
function svgImage(svg) {
  return new Promise((res, rej) => {
    const url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }));
    const im = new Image(); im.onload = () => { URL.revokeObjectURL(url); res(im); }; im.onerror = (e) => { URL.revokeObjectURL(url); rej(e); }; im.src = url;
  });
}
// A 9:16 story picture: logo, portrait, a few words, and the address in big letters,
// so the service is recognisable even when people delete the text that came with it.
export async function storyCard({ svg, name, title, about, chips = [], cta, lang }) {
  await Promise.all(['600 72px Literata', '500 40px "Golos Text"', '400 30px "Golos Text"'].map((f) => document.fonts?.load(f).catch(() => {})));
  const W = 1080, H = 1920, c = document.createElement('canvas'); c.width = W; c.height = H;
  const x = c.getContext('2d');
  const rtl = lang === 'he' || lang === 'ar' || lang === 'ur'; x.direction = rtl ? 'rtl' : 'ltr';
  x.fillStyle = '#24131C'; x.fillRect(0, 0, W, H);
  const glow = x.createRadialGradient(W * 0.8, 120, 40, W * 0.8, 120, 900); glow.addColorStop(0, 'rgba(247,181,56,.20)'); glow.addColorStop(1, 'rgba(247,181,56,0)');
  x.fillStyle = glow; x.fillRect(0, 0, W, H);
  // logo: a small stamp with the ampersand, then the name
  stamp(x, 372, 236, 96, 112, 6, 14, '#FBF3E6');
  x.textAlign = 'center'; x.fillStyle = '#A0521D'; x.font = '600 84px Literata, serif'; x.fillText('&', 420, 322);
  x.textAlign = 'left'; x.direction = 'ltr'; x.fillStyle = '#FBF3E6'; x.font = '600 58px Literata, serif'; x.fillText(BRAND.name, 492, 312);
  x.direction = rtl ? 'rtl' : 'ltr';
  // the portrait on a perforated stamp
  const sx = 110, sy = 400, sw = 860, sh = 1090;
  stamp(x, sx, sy, sw, sh, 12, 36, '#FBF3E6');
  x.strokeStyle = 'rgba(247,181,56,.85)'; x.lineWidth = 3; x.strokeRect(sx + 26, sy + 26, sw - 52, sh - 52);
  const img = await svgImage(svg);
  x.save(); rr(x, 200, 470, 680, 680, 20); x.clip(); x.drawImage(img, 200, 470, 680, 680); x.restore();
  x.textAlign = 'center'; x.fillStyle = '#2A1720';
  x.font = '600 66px Literata, "Frank Ruhl Libre", serif'; x.fillText(fit(x, name || '', 760), W / 2, 1238);
  if (title) { x.font = '600 40px "Golos Text", Assistant, sans-serif'; x.fillStyle = '#A0521D'; x.fillText(fit(x, title, 760), W / 2, 1300); }
  x.font = '400 32px "Golos Text", Assistant, sans-serif'; x.fillStyle = '#6E5560';
  const all = wrap(x, about || chips.slice(0, 3).join(' · '), 740), lines = all.slice(0, 3);
  if (all.length > 3) lines[2] = fit(x, lines[2] + '…', 740);
  lines.forEach((l, i) => x.fillText(l, W / 2, 1362 + i * 44));
  // the invitation and the address, large enough to read in a story
  x.fillStyle = '#FBF3E6'; x.font = '600 56px Literata, serif';
  wrap(x, cta || '', 900).slice(0, 2).forEach((l, i) => x.fillText(l, W / 2, 1600 + i * 66));
  x.fillStyle = '#F7B538'; x.font = '600 44px "Golos Text", sans-serif'; x.direction = 'ltr';
  x.fillText(appUrl().replace(/^https?:\/\//, '').replace(/\/$/, ''), W / 2, 1760);
  return new Promise((res) => c.toBlob((b) => res(b), 'image/png'));
}
function stamp(x, a, b, w, hh, r, gap, color) {
  x.fillStyle = color; x.fillRect(a, b, w, hh);
  x.save(); x.globalCompositeOperation = 'destination-out';
  const nx = Math.round(w / gap), ny = Math.round(hh / gap);
  for (let i = 0; i <= nx; i++) for (const y of [b, b + hh]) { x.beginPath(); x.arc(a + (i * w) / nx, y, r, 0, Math.PI * 2); x.fill(); }
  for (let i = 0; i <= ny; i++) for (const xx of [a, a + w]) { x.beginPath(); x.arc(xx, b + (i * hh) / ny, r, 0, Math.PI * 2); x.fill(); }
  x.restore();
  // put the background back into the punched holes
  x.save(); x.globalCompositeOperation = 'destination-over'; x.fillStyle = '#24131C'; x.fillRect(a - r, b - r, w + 2 * r, hh + 2 * r); x.restore();
}
function wrap(x, text, max) {
  const words = String(text || '').split(/\s+/).filter(Boolean), out = [];
  let line = '';
  for (const w of words) { const t = line ? line + ' ' + w : w; if (x.measureText(t).width > max && line) { out.push(line); line = w; } else line = t; }
  if (line) out.push(line);
  return out;
}
// One button: the story picture and the text with the link go together to whatever app the person picks.
export async function shareStory(blob, filename, text) {
  const file = new File([blob], filename, { type: 'image/png' });
  if (navigator.canShare?.({ files: [file], text })) {
    try { await navigator.share({ files: [file], text }); return 'shared'; } catch (e) { if (e?.name === 'AbortError') return 'cancelled'; }
  }
  download(blob, filename);
  await copyText(text);
  return 'downloaded';
}
export async function shareImage(blob, filename, text) {
  const file = new File([blob], filename, { type: 'image/png' });
  if (navigator.canShare?.({ files: [file] })) {
    try { await navigator.share({ files: [file], text }); return 'shared'; } catch (e) { if (e?.name === 'AbortError') return 'cancelled'; }
  }
  download(blob, filename);
  return 'downloaded';
}
export function download(blob, filename) {
  const a = h('a', { href: URL.createObjectURL(blob), download: filename }); document.body.append(a); a.click();
  setTimeout(() => { URL.revokeObjectURL(a.href); a.remove(); }, 1500);
}
// Print a prepared node (the browser's "Save as PDF" turns it into a file).
export function printNode(node, title) {
  const host = document.getElementById('print');
  host.replaceChildren(node);
  const old = document.title; document.title = title || old;
  const done = () => { host.replaceChildren(); document.title = old; window.removeEventListener('afterprint', done); };
  window.addEventListener('afterprint', done);
  setTimeout(() => window.print(), 60);
}
