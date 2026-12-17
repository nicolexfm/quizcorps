// Backgrounds, shapes and text fitting for the big screen. The editor's preview uses them too.
import { h } from './util.js';

export const svgEl = (html) => { const t = document.createElement('template'); t.innerHTML = html; return document.importNode(t.content.firstChild, true); };
const rnd = (i, m) => { const x = Math.sin(i * 127.1 + 11.7) * 43758.5; return (x - Math.floor(x)) * m; };   // looks random, but is the same every time
const SCENE = '<svg aria-hidden="true" viewBox="0 0 1280 720" preserveAspectRatio="xMidYMid slice"><g fill="currentColor"><g opacity=".035"><circle cx="1280" cy="0" r="430"/><path d="M0 720V430L290 720Z"/></g><path d="M850 0A430 430 0 0 0 1280 430V215A215 215 0 0 1 1065 0Z" opacity=".03"/></g></svg>';
// Fill an element with the quiz's background, or with a photo (darkened so the words stay readable).
export function paintBackground(el, photo) {
  const key = 'p' + (photo || '').length + (photo || '').slice(-40);
  if (el.dataset.key === key) return;
  const first = !el.dataset.key; el.dataset.key = key; const old = [...el.children]; const now = h('div', { class: 'paint' });
  if (photo) now.append(h('img', { src: photo, alt: '' }), h('div', { class: 'shade' })); else now.innerHTML = SCENE;
  el.append(now); if (first) return;
  now.animate([{ opacity: 0 }, { opacity: 1 }], { duration: 700, easing: 'ease' }).finished.then(() => old.forEach((x) => x.remove()), () => {});
}
// Every answer has its own shape as well as its own color, so nobody has to tell the colors apart.
// 1 circle, 2 triangle, 3 square, 4 plus. The same shapes show on the big screen and on phones.
const SHAPES = ['<circle cx="50" cy="50" r="46"/>', '<path d="M50 4L98 92H2Z"/>', '<path d="M8 8H92V92H8Z"/>', '<path d="M27 3H73V27H97V73H73V97H27V73H3V27H27Z"/>'];
export const SHAPE_NAMES = ['Circle', 'Triangle', 'Square', 'Plus'];
// The badge in front of an answer.
export const badge = (i) => h('span', { class: `badge s${i}` }, svgEl(`<svg role="img" aria-label="${SHAPE_NAMES[i]}" viewBox="0 0 100 100">${SHAPES[i]}</svg>`));
// The QuizCorps logo: a Q, and a C that is a stopwatch. Its name reads out for screen readers.
const MARK = '<svg class="mark" aria-hidden="true" viewBox="0 0 168 100"><circle cx="44" cy="54" r="30" fill="none" stroke="#C8371F" stroke-width="14"/><line x1="60" y1="70" x2="76" y2="86" stroke="#E9B12F" stroke-width="14" stroke-linecap="round"/><path d="M148.3 71.6A30 30 0 1 1 148.3 36.4" fill="none" stroke="#E9B12F" stroke-width="14" stroke-linecap="round"/><rect x="117" y="5" width="14" height="9" rx="4.5" fill="#E9B12F"/><line x1="124" y1="54" x2="135" y2="65" stroke="currentColor" stroke-width="6" stroke-linecap="round"/><circle cx="124" cy="54" r="5" fill="currentColor"/></svg>';
export const logo = () => h('span', { class: 'logo-mark', role: 'img', 'aria-label': 'QuizCorps' }, svgEl(MARK), h('span', { class: 'wordmark', 'aria-hidden': 'true' }, h('span', { class: 'lq' }, 'Q'), 'uiz', h('span', { class: 'lc' }, 'C'), 'orps'));
// The moving part is a plain box around the drawing: some browsers forget to paint a drawing that is itself animated.
export const tickMark = () => h('span', { class: 'mark' }, svgEl('<svg role="img" aria-label="Correct" viewBox="0 0 24 24"><path d="M3 13L9 19L21 5" fill="none" stroke="currentColor" stroke-width="4"/></svg>'));
export const timerRing = () => [svgEl('<svg aria-hidden="true" viewBox="0 0 100 100"><circle cx="50" cy="50" r="46"/><circle class="run" cx="50" cy="50" r="46" pathLength="100" stroke-dasharray="100 100"/></svg>'), h('span')];
export const flame = () => svgEl('<svg class="flame" role="img" aria-label="On a streak" viewBox="0 0 40 52"><path d="M20 2 C24 12 34 18 34 32 C34 43 27 50 20 50 C13 50 6 43 6 33 C6 25 10 20 14 16 C14 22 16 26 19 27 C17 18 18 9 20 2 Z" fill="#E2512F"/><path d="M20 26 C23 31 28 34 28 40 C28 45 24 48 20 48 C16 48 12 45 12 40 C12 36 15 33 17 31 C17 34 18 36 20 36 C19 32 19 29 20 26 Z" fill="#F7D774"/></svg>');
export const rays = () => svgEl(`<svg class="rays" aria-hidden="true" viewBox="-100 -100 200 200">${Array.from({ length: 12 }, (_, i) => `<path d="M0 0L-11 -100H11Z" transform="rotate(${i * 30})"/>`).join('')}</svg>`);
export const confetti = () => h('div', { class: 'fx', 'aria-hidden': 'true' }, Array.from({ length: 46 }, (_, i) => h('span', { class: 'confetti', style: { left: rnd(i, 100) + '%', background: ['#C8371F', '#E9B12F', '#5B7BE8', '#EFE9DC'][i % 4], animation: `fall ${3 + rnd(i + 4, 3)}s linear ${-rnd(i + 11, 5)}s infinite` } })));

// A wall of geometric tiles that slowly turn, for the waiting rooms.
const TILES = ['<path d="M0 0H40A40 40 0 0 1 0 40Z"/>', '<path d="M0 0H40L0 40Z"/>', '<circle cx="20" cy="20" r="13"/>', '<path d="M0 0H40V20H0Z"/>', '<path d="M0 0A20 20 0 0 0 40 0Z"/><path d="M0 40A20 20 0 0 1 40 40Z"/>', '<path d="M0 0H8V40H0ZM16 0H24V40H16ZM32 0H40V40H32Z"/>', ''];
export function wall(cols, rows, cls = '') {
  const tiles = Array.from({ length: cols * rows }, (_, i) => { const el = h('div', { class: `tile k${Math.floor(rnd(i + 40, 6))}` }, svgEl(`<svg viewBox="0 0 40 40">${TILES[Math.floor(rnd(i, TILES.length))]}</svg>`)); el.turn = Math.floor(rnd(i + 9, 4)) * 90; el.firstChild.style.transform = `rotate(${el.turn}deg)`; return el; });
  const el = h('div', { class: 'wall ' + cls, 'aria-hidden': 'true', style: { 'grid-template-columns': `repeat(${cols}, 1fr)` } }, tiles); let seen = false;
  if (!matchMedia('(prefers-reduced-motion: reduce)').matches) { const t = setInterval(() => { if (!el.isConnected) { if (seen) clearInterval(t); return; } seen = true; if (document.hidden) return; for (let k = 0; k < Math.ceil(tiles.length / 45); k++) { const x = tiles[Math.floor(Math.random() * tiles.length)]; x.turn += 90; x.firstChild.style.transform = `rotate(${x.turn}deg)`; } }, 420); }
  return el;
}
// Fit up to four photos into a space (in cqw), as big as possible.
export function photos(images, W, H, gap = 1) {
  let best = null;
  for (let rows = 1; rows <= images.length; rows++) {
    const per = Math.ceil(images.length / rows); const lines = Array.from({ length: rows }, (_, i) => images.slice(i * per, (i + 1) * per)).filter((x) => x.length); const tall = (H - gap * (lines.length - 1)) / lines.length;
    const size = Math.min(tall, ...lines.map((l) => (W - gap * (l.length - 1)) / l.reduce((a, x) => a + x.ratio, 0))); if (!best || size > best.size) best = { size, lines };
  }
  return h('div', { class: 'photos', style: { gap: gap + 'cqw' } }, best.lines.map((l) => h('div', { style: { gap: gap + 'cqw' } }, l.map((x) => h('img', { src: x.src, alt: '', style: { height: best.size + 'cqw', width: best.size * x.ratio + 'cqw' } })))));
}

// Make the words as big as they can be while still fitting. Sizes are in cqw (1% of the stage's width).
export function fit(el, high, max, min = 1.5) {
  const box = el.closest('.stagebox'); if (!box || !box.clientWidth) return;
  const limit = (high * box.clientWidth) / 100; const area = el.tagName === 'TEXTAREA';
  for (let size = max; ; size -= 0.2) {
    el.style.fontSize = size + 'cqw';
    if (area) el.style.height = '0';
    const tall = el.scrollHeight;
    if (area) el.style.height = Math.min(tall, limit) + 'px';
    if (tall <= limit + 1 || size <= min) return;
  }
}
export function fitAll(root) {
  root.querySelectorAll('[data-fit]').forEach((el) => { const [a, b] = el.dataset.fit.split(','); fit(el, Number(a), Number(b)); });
}
