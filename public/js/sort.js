// Drag things in a list into a new order, with a mouse or a finger.
// The others slide out of the way while you drag.
//   list: the element holding the items    handle: what to grab (mouse can grab the whole item if wholeItem is true)
//   onMove(from, to) is called when you let go
export function sortable(list, { handle, wholeItem = false, onMove }) {
  list.addEventListener('pointerdown', (e) => {
    if (e.button) return;
    const grip = e.target.closest(handle);
    const item = [...list.children].find((x) => x.contains(e.target));
    if (!item || (!grip && !(wholeItem && e.pointerType === 'mouse' && !e.target.closest('.tools button:not(.grip)')))) return;   // the whole card drags, except its buttons
    if (grip) e.preventDefault();

    const items = [...list.children]; const from = items.indexOf(item); let to = from; let moving = false; let spin = 0; let last = e;
    const row = getComputedStyle(list).flexDirection === 'row'; const pos = (p) => (row ? p.clientX : p.clientY);
    const scroll = () => (row ? list.scrollLeft : list.scrollTop); const scroll0 = scroll(); const start = pos(e);
    const boxes = items.map((x) => { const b = x.getBoundingClientRect(); return row ? { at: b.left, size: b.width } : { at: b.top, size: b.height }; });
    const gap = boxes[1] ? boxes[1].at - boxes[0].at - boxes[0].size : 0;
    const shift = (x, d) => { x.style.transform = d ? (row ? `translateX(${d}px)` : `translateY(${d}px)`) : ''; };

    const place = () => {
      const d = pos(last) - start + scroll() - scroll0; const me = boxes[from]; const top = me.at + d; const bottom = top + me.size;
      to = from;
      boxes.forEach((b, i) => { const mid = b.at + b.size / 2; if (i > from && bottom > mid) to = Math.max(to, i); if (i < from && top < mid) to = Math.min(to, i); });
      items.forEach((x, i) => { if (i === from) shift(x, d); else shift(x, i > from && i <= to ? -(me.size + gap) : i < from && i >= to ? me.size + gap : 0); });
    };
    const edge = () => {                                       // scroll when dragging near the end of a long list
      const b = list.getBoundingClientRect(); const a = row ? b.left : b.top; const z = row ? b.right : b.bottom; const p = pos(last);
      const by = p < a + 40 ? -9 : p > z - 40 ? 9 : 0;
      if (by) { if (row) list.scrollLeft += by; else list.scrollTop += by; place(); }
      spin = requestAnimationFrame(edge);
    };
    const move = (ev) => {
      if (ev.pointerId !== e.pointerId) return;
      last = ev;
      if (!moving) { if (Math.abs(pos(ev) - start) < 5) return; moving = true; list.classList.add('sorting'); item.classList.add('dragging'); edge(); }
      ev.preventDefault(); place();
    };
    const end = (ev) => {
      if (ev.pointerId !== e.pointerId) return;
      cancelAnimationFrame(spin);
      removeEventListener('pointermove', move); removeEventListener('pointerup', end); removeEventListener('pointercancel', end);
      if (!moving) return;
      list.classList.remove('sorting'); item.classList.remove('dragging'); items.forEach((x) => shift(x, 0));
      const stop = (c) => { c.stopPropagation(); c.preventDefault(); }; list.addEventListener('click', stop, { capture: true, once: true }); setTimeout(() => list.removeEventListener('click', stop, { capture: true }), 50);
      if (ev.type === 'pointerup' && to !== from) onMove(from, to);
    };
    addEventListener('pointermove', move, { passive: false }); addEventListener('pointerup', end); addEventListener('pointercancel', end);
  });
}
