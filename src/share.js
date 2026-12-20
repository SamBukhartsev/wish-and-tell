// Links that carry a game (challenge, result, wish card), QR codes, the share card image and printing.
import { pack, unpack, clean, h, copyText } from './util.js';
import { MARK } from './brand.js';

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

function rr(x, a, b, w, hh, r) { x.beginPath(); x.moveTo(a + r, b); x.arcTo(a + w, b, a + w, b + hh, r); x.arcTo(a + w, b + hh, a, b + hh, r); x.arcTo(a, b + hh, a, b, r); x.arcTo(a, b, a + w, b, r); x.closePath(); }
function fit(x, s, max) { if (x.measureText(s).width <= max) return s; while (s.length > 2 && x.measureText(s + '…').width > max) s = s.slice(0, -1); return s + '…'; }
function svgImage(svg) {
  return new Promise((res, rej) => {
    const url = URL.createObjectURL(new Blob([svg], { type: 'image/svg+xml' }));
    const im = new Image(); im.onload = () => { URL.revokeObjectURL(url); res(im); }; im.onerror = (e) => { URL.revokeObjectURL(url); rej(e); }; im.src = url;
  });
}
// A 9:16 story picture. The person's card is the hero and is shown whole;
// the service stays small in the corners: logo and name on top, invitation and address below.
export async function storyCard({ svg, name, title, about, chips = [], cta, lang }) {
  await Promise.all(['600 72px Literata', '500 40px "Golos Text"', '400 30px "Golos Text"', '700 40px Caveat'].map((f) => document.fonts?.load(f).catch(() => {})));
  const W = 1080, H = 1920, c = document.createElement('canvas'); c.width = W; c.height = H;
  const x = c.getContext('2d');
  const rtl = lang === 'he' || lang === 'ar' || lang === 'ur', dir = rtl ? 'rtl' : 'ltr';
  x.fillStyle = BG; x.fillRect(0, 0, W, H);
  const glow = x.createRadialGradient(W * 0.85, 0, 40, W * 0.85, 0, 1000); glow.addColorStop(0, 'rgba(247,181,56,.16)'); glow.addColorStop(1, 'rgba(247,181,56,0)');
  x.fillStyle = glow; x.fillRect(0, 0, W, H);
  // corner: logo + name, small
  const mark = await svgImage(MARK);
  x.drawImage(mark, 64, 70, 76, 80);
  wordmark(x, 156, 126, 46);
  // the card: as big as the picture allows, text never cut
  const sx = 56, sy = 196, sw = W - 112, inner = sw - 140;
  let fs = 38, lines, nameFs = 80, pic;
  x.direction = dir;
  for (;;) {
    x.font = `400 ${fs}px "Golos Text", Assistant, sans-serif`;
    lines = wrap(x, about || chips.slice(0, 4).join(' · '), inner);
    const textH = nameFs * 1.15 + (title ? 64 : 0) + 28 + lines.length * fs * 1.42;
    pic = Math.min(inner, 1560 - 70 - 40 - textH - 60);
    if (pic >= 600 || fs <= 26) break;
    fs -= 2;
  }
  const textH = nameFs * 1.15 + (title ? 64 : 0) + 28 + lines.length * fs * 1.42;
  const sh = 70 + pic + 40 + textH + 60;
  const top = sy + Math.max(0, (1560 - sh) / 2);
  stamp(x, sx, top, sw, sh, 12, 36, '#FBF3E6');
  x.strokeStyle = 'rgba(247,181,56,.85)'; x.lineWidth = 3; x.strokeRect(sx + 26, top + 26, sw - 52, sh - 52);
  const img = await svgImage(svg);
  const px = (W - pic) / 2, py = top + 70;
  x.save(); rr(x, px, py, pic, pic, 22); x.clip(); x.drawImage(img, px, py, pic, pic); x.restore();
  let y = py + pic + 40 + nameFs;
  x.textAlign = 'center'; x.fillStyle = '#2A1720';
  x.font = `600 ${nameFs}px Literata, "Frank Ruhl Libre", serif`; x.fillText(fit(x, name || '', inner), W / 2, y);
  if (title) { y += 64; x.font = '600 44px "Golos Text", Assistant, sans-serif'; x.fillStyle = '#A0521D'; x.fillText(fit(x, title, inner), W / 2, y); }
  y += 28;
  x.font = `400 ${fs}px "Golos Text", Assistant, sans-serif`; x.fillStyle = '#5E4550';
  lines.forEach((l) => { y += fs * 1.42; x.fillText(l, W / 2, y - fs * 0.3); });
  // bottom corner: a short invitation and the address
  x.textAlign = 'center'; x.direction = dir; x.fillStyle = 'rgba(251,243,230,.85)'; x.font = '500 34px "Golos Text", sans-serif';
  x.fillText(fit(x, cta || '', W - 128), W / 2, 1812);
  x.direction = 'ltr'; x.fillStyle = '#F7B538'; x.font = '600 36px "Golos Text", sans-serif';
  x.fillText(appUrl().replace(/^https?:\/\//, '').replace(/\/$/, ''), W / 2, 1864);
  return new Promise((res) => c.toBlob((b) => res(b), 'image/png'));
}
const BG = '#24131C';
// "Wish & Tell" with a handwritten amber ampersand, like on the home screen.
function wordmark(x, left, base, size) {
  x.direction = 'ltr'; x.textAlign = 'left'; x.fillStyle = '#FBF3E6';
  x.font = `600 ${size}px Literata, serif`; x.fillText('Wish', left, base);
  let at = left + x.measureText('Wish ').width;
  x.font = `700 ${size * 1.25}px Caveat, cursive`; x.fillStyle = '#F7B538'; x.fillText('&', at, base + size * 0.04);
  at += x.measureText('& ').width;
  x.font = `600 ${size}px Literata, serif`; x.fillStyle = '#FBF3E6'; x.fillText('Tell', at, base);
}
function stamp(x, a, b, w, hh, r, gap, color) {
  x.fillStyle = color; x.fillRect(a, b, w, hh);
  x.save(); x.globalCompositeOperation = 'destination-out';
  const nx = Math.round(w / gap), ny = Math.round(hh / gap);
  for (let i = 0; i <= nx; i++) for (const y of [b, b + hh]) { x.beginPath(); x.arc(a + (i * w) / nx, y, r, 0, Math.PI * 2); x.fill(); }
  for (let i = 0; i <= ny; i++) for (const xx of [a, a + w]) { x.beginPath(); x.arc(xx, b + (i * hh) / ny, r, 0, Math.PI * 2); x.fill(); }
  x.restore();
  // put the background back into the punched holes
  x.save(); x.globalCompositeOperation = 'destination-over'; x.fillStyle = BG; x.fillRect(a - r, b - r, w + 2 * r, hh + 2 * r); x.restore();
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
