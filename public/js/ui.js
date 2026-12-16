// Menus and the photo cropper, drawn by the site itself so they match its style.
import { h } from './util.js';
import { enter, play } from './motion.js';
import { cutPhoto } from './quizfile.js';

// ---------- drop-down menu ----------
// options: [{ value, text, group }]. Works with a mouse, a finger or the keyboard.
let closeOpen = () => {};
export function dropdown({ label, options, value, onchange, disabled = false, cls = '', face }) {
  const now = () => options.find((o) => String(o.value) === String(value)) || options[0];
  const text = h('span', {}, face || now().text);
  const btn = h('button', { type: 'button', class: 'dd ' + cls, 'aria-haspopup': 'listbox', 'aria-expanded': false, 'aria-label': `${label}: ${now().text}`, disabled, onclick: () => (btn.getAttribute('aria-expanded') === 'true' ? closeOpen() : open()), onkeydown: (e) => { if (['ArrowDown', 'ArrowUp'].includes(e.key)) { e.preventDefault(); open(); } } }, text, !face && h('i', { 'aria-hidden': 'true' }));
  function open() {
    closeOpen(); let typed = ''; let typedAt = 0; let group = null;
    const list = h('div', { class: 'ddlist', role: 'listbox', 'aria-label': label }); const items = [];
    options.forEach((o) => {
      if (o.group && o.group !== group) { group = o.group; list.append(h('div', { class: 'ddgroup', role: 'presentation' }, group)); }
      const it = h('button', { type: 'button', role: 'option', tabindex: -1, 'aria-selected': String(o.value) === String(value), onclick: () => { close(true); if (String(o.value) !== String(value)) { value = o.value; if (!face) text.textContent = o.text; btn.setAttribute('aria-label', `${label}: ${o.text}`); onchange(o.value); } } }, o.text);
      items.push(it); list.append(it);
    });
    (btn.closest('dialog') || document.body).append(list); btn.setAttribute('aria-expanded', true);
    const b = btn.getBoundingClientRect(); const w = Math.max(b.width, 190); list.style.minWidth = w + 'px';
    const below = innerHeight - b.bottom - 12; const above = b.top - 12; const down = below >= Math.min(list.scrollHeight, 260) || below >= above;
    list.style.maxHeight = Math.min(440, down ? below : above) + 'px'; list.style.left = Math.max(8, Math.min(b.left, innerWidth - list.offsetWidth - 8)) + 'px'; list.style.top = (down ? b.bottom + 6 : b.top - 6 - list.offsetHeight) + 'px';
    play(list, [{ opacity: 0, translate: `0 ${down ? -8 : 8}px` }, { opacity: 1, translate: '0 0' }], 180);
    const focus = (i) => { const it = items[(i + items.length) % items.length]; it.focus(); it.scrollIntoView({ block: 'nearest' }); }; focus(Math.max(0, options.indexOf(now())));
    const outside = (e) => { if (!list.contains(e.target) && !btn.contains(e.target)) close(); }; const moved = (e) => { if (!list.contains(e.target)) close(); };
    list.onkeydown = (e) => {
      const i = items.indexOf(document.activeElement); const go = { ArrowDown: i + 1, ArrowUp: i - 1, Home: 0, End: items.length - 1 }[e.key];
      if (go !== undefined) { e.preventDefault(); focus(go); } else if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(true); } else if (e.key === 'Tab') close(true);
      else if (e.key.length === 1 && e.key !== ' ') { typed = Date.now() - typedAt > 700 ? e.key : typed + e.key; typedAt = Date.now(); const k = options.findIndex((o) => o.text.toLowerCase().startsWith(typed.toLowerCase())); if (k >= 0) focus(k); }
    };
    function close(back) { list.remove(); btn.setAttribute('aria-expanded', false); removeEventListener('pointerdown', outside, true); removeEventListener('scroll', moved, true); removeEventListener('resize', close); closeOpen = () => {}; if (back && btn.isConnected) btn.focus(); }
    closeOpen = close; addEventListener('pointerdown', outside, true); addEventListener('scroll', moved, true); addEventListener('resize', close);
  }
  return btn;
}

// ---------- crop a photo ----------
// Drag the photo, zoom with the slider or the mouse wheel. Resolves to { src, ratio }, or null if they cancel.
const SHAPES = [['Original', 0], ['Wide', 16 / 9], ['Square', 1], ['Tall', 3 / 4]];
export async function cropBox(src, { ratio = 0, biggest = 1280 } = {}) {
  const img = new Image(); img.src = src; img.draggable = false; img.alt = 'Your photo'; await img.decode();
  const own = img.naturalWidth / img.naturalHeight; let shape = ratio || own; let zoom = 1; let x = 0.5; let y = 0.5;      // x and y: the middle of the crop, 0 to 1
  return new Promise((done) => {
    const part = () => { const w = own > shape ? shape / own : 1; const t = own > shape ? 1 : own / shape; return { w: w / zoom, h: t / zoom }; };
    const frame = h('div', { class: 'cropframe', tabindex: 0, role: 'group', 'aria-label': 'Drag the photo, or use the arrow keys' }, img, h('div', { class: 'thirds' })); const slider = h('input', { type: 'range', min: 1, max: 4, step: 0.01, value: 1, 'aria-label': 'Zoom', oninput: () => { zoom = Number(slider.value); draw(); } });
    const draw = () => {
      const p = part(); x = Math.min(1 - p.w / 2, Math.max(p.w / 2, x)); y = Math.min(1 - p.h / 2, Math.max(p.h / 2, y));
      frame.style.aspectRatio = shape; frame.style.width = `min(100%, ${Math.round(shape * 46)}vh)`;
      img.style.width = 100 / p.w + '%'; img.style.height = 100 / p.h + '%'; img.style.left = -((x - p.w / 2) / p.w) * 100 + '%'; img.style.top = -((y - p.h / 2) / p.h) * 100 + '%';
    };
    const shapes = ratio ? [] : SHAPES.map(([name, r], i) => h('button', { type: 'button', 'aria-pressed': i === 0, onclick: (e) => { shape = r || own; shapes.forEach((b) => b.setAttribute('aria-pressed', b === e.currentTarget)); draw(); } }, name));
    const d = h('dialog', { class: 'crop', 'aria-label': 'Crop the photo' }, h('h2', { class: 'big' }, 'Crop the photo'), shapes.length > 0 && h('div', { class: 'seg' }, shapes), frame, h('label', { class: 'zoomrow' }, 'Zoom', slider),
      h('div', { class: 'row' }, h('button', { type: 'button', class: 'btn gold', onclick: async () => { const p = part(); const out = await cutPhoto(src, { x: x - p.w / 2, y: y - p.h / 2, ...p }, biggest); end(out); } }, 'Use photo'), h('button', { type: 'button', class: 'btn', onclick: () => end(null) }, 'Cancel')));
    const end = (v) => { d.remove(); done(v); }; d.oncancel = () => end(null);
    frame.onpointerdown = (e) => { e.preventDefault(); frame.setPointerCapture(e.pointerId); let last = e; frame.onpointermove = (m) => { const b = frame.getBoundingClientRect(); const p = part(); x -= ((m.clientX - last.clientX) / b.width) * p.w; y -= ((m.clientY - last.clientY) / b.height) * p.h; last = m; draw(); }; frame.onpointerup = frame.onpointercancel = () => { frame.onpointermove = null; }; };
    frame.onwheel = (e) => { e.preventDefault(); zoom = Math.min(4, Math.max(1, zoom * (e.deltaY < 0 ? 1.06 : 0.94))); slider.value = zoom; draw(); };
    frame.onkeydown = (e) => { const k = { ArrowLeft: [-1, 0], ArrowRight: [1, 0], ArrowUp: [0, -1], ArrowDown: [0, 1] }[e.key]; if (k) { e.preventDefault(); x += k[0] * 0.02; y += k[1] * 0.02; draw(); } };
    document.body.append(d); d.showModal(); draw(); enter(d, 0, 12);
  });
}
