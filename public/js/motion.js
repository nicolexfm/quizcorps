// Smooth movement. Everything here moves with transforms and fades, which browsers draw
// on the graphics chip, so it stays fluid even on slow laptops and old phones.
export const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;   // some people switch animations off
export const EASE = 'cubic-bezier(.22, .8, .26, 1)';                // quick start, soft landing
export const SPRING = 'cubic-bezier(.3, 1.45, .45, 1)';             // goes a little past, then settles

export function play(el, frames, ms = 450, more = {}) { return el.animate(frames, { duration: calm() ? 1 : ms, easing: EASE, fill: 'backwards', ...more, delay: calm() ? 0 : more.delay || 0 }); }
export const enter = (el, delay = 0, up = 22) => { play(el, [{ opacity: 0, translate: `0 ${up}px` }, { opacity: 1, translate: '0 0' }], 480, { delay }); return el; };
export const pop = (el, delay = 0) => { play(el, [{ opacity: 0, scale: 0.5 }, { opacity: 1, scale: 1 }], 460, { delay, easing: SPRING }); return el; };
export function leave(el, ms = 240) { if (!el) return; el.style.pointerEvents = 'none'; play(el, [{ opacity: getComputedStyle(el).opacity }, { opacity: 0 }], ms, { fill: 'both' }).finished.then(() => el.remove(), () => el.remove()); }

// Change a list, and let everything already in it glide from where it was to where it ends up.
export function glide(items, change, ms = 480) {
  const was = new Map([...items()].map((el) => [el, el.getBoundingClientRect()]));
  change();
  if (calm()) return;
  for (const el of items()) {
    const a = was.get(el); if (!a) continue; const b = el.getBoundingClientRect(); const x = a.left - b.left; const y = a.top - b.top; const s = b.width ? a.width / b.width : 1;
    if (Math.abs(x) + Math.abs(y) > 1 || Math.abs(s - 1) > 0.02) el.animate([{ transformOrigin: '0 0', transform: `translate(${x}px, ${y}px) scale(${s})` }, { transformOrigin: '0 0', transform: 'none' }], { duration: ms, easing: EASE });
  }
}
// Numbers that count up instead of jumping.
export function countUp(el, from, to, ms, show) {
  if (calm() || from === to) { el.textContent = show(to); return; }
  const t0 = performance.now();
  const step = (t) => { const k = Math.min(1, Math.max(0, (t - t0) / ms)); el.textContent = show(from + (to - from) * (1 - (1 - k) ** 3)); if (k < 1 && el.isConnected) requestAnimationFrame(step); };
  requestAnimationFrame(step);
}
