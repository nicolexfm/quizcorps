// What a player sees for each question type: buttons, sliders, text boxes.
// answer(v) is called once, when they've decided. The editor uses this for its phone preview.
import { h } from './util.js';
import { CHOICE, TYPED, ORDER, longClass } from './types.js';
import { sortable } from './sort.js';
import { badge } from './stage.js';

// Up and down buttons for anyone who'd rather tap than drag.
const arrows = (k, n, name, move) => h('span', { class: 'arrows' }, h('button', { type: 'button', 'aria-label': `Move ${name} up`, disabled: k === 0, onclick: () => move(k, k - 1) }, '↑'), h('button', { type: 'button', 'aria-label': `Move ${name} down`, disabled: k === n - 1, onclick: () => move(k, k + 1) }, '↓'));
// Pressing Send must not close the phone keyboard first: that makes the screen jump and the tap misses,
// so it took two presses. Holding focus where it is lets the first tap go straight through.
const steady = (e) => e.preventDefault();
const sendBtn = (label, onclick) => h('button', { class: 'send big', type: 'button', onclick, onpointerdown: steady, onmousedown: steady }, label);

export function answerPad(q, answer, picture) {
  if (CHOICE.includes(q.type) && q.multi) {                    // several right answers: tick them, then send
    const picked = new Set(); const go = sendBtn('Send', () => answer([...picked])); go.disabled = true;
    const btns = q.opts.map((o, i) => h('button', { class: `choice c${i}${longClass(o)}`, type: 'button', 'aria-pressed': false, onclick: () => { if (picked.has(i)) picked.delete(i); else picked.add(i); btns[i].setAttribute('aria-pressed', picked.has(i)); btns[i].lastChild.textContent = picked.has(i) ? '✓' : ''; go.disabled = !picked.size; go.textContent = picked.size > 1 ? `Send ${picked.size} answers` : 'Send'; } }, badge(i), h('span', { class: 'tx' }, o), h('span', { class: 'spot box' })));
    return h('div', { class: 'pad' }, h('p', { class: 'hint' }, q.half ? 'More than one is right. Half points if you find some.' : 'More than one is right. Find them all.'), h('div', { class: 'choices' }, btns), go);
  }
  if (CHOICE.includes(q.type)) {
    return h('div', { class: 'choices' }, q.opts.map((o, i) => h('button', { class: `choice c${i}${longClass(o)}`, type: 'button', onclick: (e) => { const me = e.currentTarget; me.parentNode.classList.add('chosen'); me.classList.add('mine'); answer(i); } }, badge(i), h('span', { class: 'tx' }, o))));
  }
  if (TYPED.includes(q.type) || q.type === 'wordcloud' || q.type === 'qa') return typingPad(q, answer);
  if (q.type === 'slider') {
    const step = q.max - q.min <= 1 ? 0.01 : Number.isInteger(q.min) && Number.isInteger(q.max) ? 1 : 0.1;
    // The thumb glides freely; the number snaps to whole steps, and that's what gets sent.
    const lo = Number(q.min); const hi = Number(q.max); const snap = (x) => Math.min(hi, Math.max(lo, Number((lo + Math.round((Number(x) - lo) / step) * step).toFixed(2))));
    const out = h('output', { class: 'big sliderval' }); const show = () => { r.style.setProperty('--fill', ((r.value - lo) / (hi - lo)) * 100 + '%'); const n = String(snap(r.value)); if (out.textContent !== n) out.textContent = n; };
    const r = h('input', { type: 'range', min: lo, max: hi, step: (hi - lo) / 1000, 'aria-label': 'Your answer', 'aria-valuetext': '', oninput: show });
    r.value = snap((lo + hi) / 2); show();
    const nudge = (d) => { r.value = snap(snap(r.value) + d * step); show(); };
    return h('div', { class: 'pad' }, out, r, h('div', { class: 'ends' }, h('button', { type: 'button', class: 'nudge', 'aria-label': 'One less', onclick: () => nudge(-1) }, '−'), h('span', {}, `${q.min} to ${q.max}`), h('button', { type: 'button', class: 'nudge', 'aria-label': 'One more', onclick: () => nudge(1) }, '+')), sendBtn('Send', () => answer(snap(r.value))));
  }
  if (q.type === 'scale') {
    return h('div', { class: 'pad' }, h('div', { class: 'five' }, [1, 2, 3, 4, 5].map((n) => h('button', { type: 'button', class: 'big', onclick: () => answer(n) }, n))), h('div', { class: 'ends' }, h('span', {}, q.opts[0]), h('span', {}, q.opts[1])));
  }
  if (q.type === 'match') {
    // Drag the answers on the right so each one sits next to its partner on the left. The arrows do the same.
    const order = q.opts.map((_, i) => i); const list = h('div', { class: 'matchright sortlist' });
    const move = (a, b) => { if (b < 0 || b >= order.length) return; const [x] = order.splice(a, 1); order.splice(b, 0, x); draw(); };
    const draw = () => list.replaceChildren(...order.map((i, k) => h('div', { class: `choice c${i}${longClass(q.opts[i])}` }, badge(i), h('span', { class: 'tx' }, q.opts[i]), arrows(k, order.length, q.opts[i], move))));
    const left = h('div', { class: 'matchleft' }, q.prompts.map((x, i) => h('div', { class: 'prompt' + (x.pic ? ' haspic' : '') }, x.pic ? h('img', { src: picture?.[i] || '', alt: x.text || 'Picture ' + (i + 1) }) : null, x.text && h('span', { class: 'tx' }, x.text))));
    draw(); requestAnimationFrame(() => setTimeout(() => list.classList.add('settled'), 600));
    sortable(list, { handle: '.choice', onMove: move });
    return h('div', { class: 'pad matchpad' }, h('p', { class: 'hint' }, 'Drag the answers to line up with their match'), h('div', { class: 'matchgrid' }, left, list), sendBtn('Send', () => answer(order.slice())));
  }
  if (ORDER.includes(q.type)) {
    // Drag the answers into order, first at the top. The arrows do the same for anyone who'd rather tap.
    const order = q.opts.map((_, i) => i); const list = h('div', { class: 'choices sortlist' });
    const move = (a, b) => { if (b < 0 || b >= order.length) return; const [x] = order.splice(a, 1); order.splice(b, 0, x); draw(); };
    const draw = () => list.replaceChildren(...order.map((i, k) => h('div', { class: `choice c${i}${longClass(q.opts[i])}` },
      h('span', { class: 'spot' }, k + 1), badge(i), h('span', { class: 'tx' }, q.opts[i]),
      arrows(k, order.length, q.opts[i], move))));
    draw(); requestAnimationFrame(() => setTimeout(() => list.classList.add('settled'), 600));
    sortable(list, { handle: '.choice', onMove: move });
    return h('div', { class: 'pad' }, h('p', { class: 'hint' }, q.type === 'ranking' ? 'Drag your favorite to the top' : 'Drag them into order, first at the top'), list, sendBtn('Send', () => answer(order.slice())));
  }
  if (q.type === 'pin') {
    let spot = null;
    const dot = h('span', { class: 'dot', hidden: true }); const go = sendBtn('Drop pin', () => answer(spot)); go.disabled = true;
    const box = h('button', { class: 'map', type: 'button', 'aria-label': 'Tap the picture', onclick: (e) => {
      const b = box.getBoundingClientRect(); spot = { x: ((e.clientX - b.left) / b.width) * 100, y: ((e.clientY - b.top) / b.height) * 100 };
      dot.hidden = false; dot.style.left = spot.x + '%'; dot.style.top = spot.y + '%'; go.disabled = false;
    } }, h('img', { src: picture || '', alt: '' }), dot);
    return h('div', { class: 'pad' }, h('p', { class: 'hint' }, 'Tap the picture'), box, go);
  }
  return h('div');
}

function typingPad(q, answer) {
  const many = q.type === 'wordcloud' || q.type === 'qa';
  const input = h('input', { type: 'text', class: 'typebox', placeholder: q.type === 'qa' ? 'Your question' : q.type === 'wordcloud' ? 'One word' : 'Your answer', 'aria-label': 'Your answer', maxlength: q.type === 'qa' ? 120 : q.type === 'wordcloud' ? 24 : 60, autocomplete: 'off', autocorrect: 'off', autocapitalize: 'off', spellcheck: 'false', enterkeyhint: 'send' });
  const form = h('form', { class: 'pad', onsubmit: (e) => { e.preventDefault(); const v = input.value.trim(); if (!v) return input.focus(); answer(v); if (many) { input.value = ''; input.focus(); } } }, input, h('button', { class: 'send big', onpointerdown: steady, onmousedown: steady }, 'Send'));
  setTimeout(() => { if (input.isConnected && !input.closest('[data-preview]')) input.focus(); }, 50);
  return form;
}
