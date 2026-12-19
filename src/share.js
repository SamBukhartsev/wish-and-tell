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
  await Promise.all(['700 72px Alegreya', '500 40px "Alegreya Sans"', '400 34px "Alegreya Sans"', 'italic 400 34px Alegreya'].map((f) => document.fonts?.load(f).catch(() => {})));
  const W = 1080, H = 1350, c = document.createElement('canvas'); c.width = W; c.height = H;
  const x = c.getContext('2d');
  const rtl = lang === 'he'; x.direction = rtl ? 'rtl' : 'ltr';
  const bg = x.createRadialGradient(W / 2, 120, 80, W / 2, 500, 1100); bg.addColorStop(0, '#4A2236'); bg.addColorStop(1, '#1C0F17');
  x.fillStyle = bg; x.fillRect(0, 0, W, H);
  rr(x, 90, 110, 900, 1110, 44); x.fillStyle = '#FBF3E6'; x.fill();
  const img = await svgImage(svg);
  x.save(); rr(x, 140, 160, 800, 800, 30); x.clip(); x.drawImage(img, 140, 160, 800, 800); x.restore();
  x.textAlign = 'center'; x.fillStyle = '#2A1720';
  x.font = '700 72px Alegreya, "Frank Ruhl Libre", serif'; x.fillText(fit(x, name || title || '', 820), W / 2, 1050);
  if (name && title) { x.font = '500 40px "Alegreya Sans", Assistant, sans-serif'; x.fillStyle = '#A0521D'; x.fillText(fit(x, title, 820), W / 2, 1104); }
  x.font = '400 30px "Alegreya Sans", Assistant, sans-serif'; x.fillStyle = '#6E5560';
  const line = chips.slice(0, 3).join('  ·  ');
  if (line) x.fillText(fit(x, line, 820), W / 2, 1160);
  x.font = 'italic 400 34px Alegreya, serif'; x.fillStyle = '#F7B538'; x.fillText(BRAND.name, W / 2, 1290);
  x.font = '400 24px "Alegreya Sans", sans-serif'; x.fillStyle = 'rgba(255,255,255,.55)'; x.fillText(appUrl().replace(/^https?:\/\//, '').replace(/\/$/, ''), W / 2, 1325);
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
