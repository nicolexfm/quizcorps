// The characters. Players choose an animal, a color and an extra, saved as text like "fox.2.1".
// Every animal is a little bean-shaped body drawn with smooth curves, so ears, horns and tufts
// flow into the head without any seams. The color you pick is the coat; the feet, wings and
// belly are worked out from it, a little darker or lighter.

const INK = '#191919'; const PALE = '#FBF8F1'; const PINK = '#F2A0A0'; const GOLD = '#E9B12F';

// Mixes a color toward another one: share 0 keeps the first color, share 1 gives the second.
function mix(a, b, share) {
  const n = (c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));
  return '#' + n(a).map((x, i) => Math.round(x + (n(b)[i] - x) * share).toString(16).padStart(2, '0')).join('');
}
const dark = (c) => mix(c, '#000000', 0.22);
const light = (c) => mix(c, '#FFFFFF', 0.55);
const isDark = (c) => { const [r, g, b] = [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16)); return r * 0.3 + g * 0.59 + b * 0.11 < 70; };

// The plain bean: a rounded top, straight sides, a rounded bottom. "t" is how high the head goes.
const bean = (t = -32) => `M-22 -8 C-22 ${t + 10} -12 ${t} 0 ${t} C12 ${t} 22 ${t + 10} 22 -8 L22 6 C22 20 12 28 0 28 C-12 28 -22 20 -22 6 Z`;
// A bean with two ears grown out of the top. "tip" is how high the ear tips reach, "w" how far apart.
const eared = (tip, w = 22) => `M-22 -6 C-22 -18 -24 ${tip + 10} -${w} ${tip + 2} Q-${w - 1} ${tip - 2} -${w - 5} ${tip + 1} C-12 ${tip + 5} -8 -32 -4 -32 Q0 -33 4 -32 C8 -32 12 ${tip + 5} ${w - 5} ${tip + 1} Q${w - 1} ${tip - 2} ${w} ${tip + 2} C24 ${tip + 10} 22 -18 22 -6 L22 6 C22 20 12 28 0 28 C-12 28 -22 20 -22 6 Z`;
const feet = (c, w = 8) => `<ellipse cx="-10" cy="28" rx="${w}" ry="5" fill="${c}"/><ellipse cx="10" cy="28" rx="${w}" ry="5" fill="${c}"/>`;
const cheeks = (y) => `<ellipse cx="-13" cy="${y}" rx="3.5" ry="2" fill="${PINK}" opacity=".7"/><ellipse cx="13" cy="${y}" rx="3.5" ry="2" fill="${PINK}" opacity=".7"/>`;

// Each animal: its name, then a drawing for a coat color c. The drawing gives
// back (behind the body), body, front (on top), where the eyes go, round white eyes or not, and the top of the head.
const ANIMALS = {
  fox: ['Fox', (c) => ({
    back: `<path d="M14 18 C30 22 44 10 36 -8 C33 4 26 9 16 8 Z" fill="${c}"/><path d="M36 -8 C39 -2 38 3 35 6 C33 1 34 -4 36 -8 Z" fill="${PALE}"/>` + feet(dark(c)),
    body: eared(-42),
    front: `<path d="M-19 -38 C-18 -34 -15 -32 -11 -32 C-15 -34 -17 -36 -19 -38 Z M19 -38 C18 -34 15 -32 11 -32 C15 -34 17 -36 19 -38 Z" fill="${PINK}"/><ellipse cy="12" rx="13" ry="12" fill="${PALE}"/><ellipse cy="-8" rx="2.6" ry="2" fill="${INK}"/>` + cheeks(-7),
    eyes: [-7, 7, -14], top: -36 })],
  cat: ['Cat', (c) => ({
    back: `<path d="M18 20 C34 22 40 6 32 -6" fill="none" stroke="${c}" stroke-width="6" stroke-linecap="round"/>` + feet(dark(c)),
    body: eared(-39, 21),
    front: `<path d="M-18 -35 C-17 -32 -15 -31 -12 -31.5 C-15 -32.5 -16 -33.5 -18 -35 Z M18 -35 C17 -32 15 -31 12 -31.5 C15 -32.5 16 -33.5 18 -35 Z" fill="${PINK}"/><path d="M-2 -8 Q0 -6 2 -8" fill="none" stroke="${PINK}" stroke-width="2.4" stroke-linecap="round"/><path d="M-11 -8 L-24 -10 M-11 -5 L-24 -3 M11 -8 L24 -10 M11 -5 L24 -3" stroke="${isDark(c) ? '#8F887B' : PALE}" stroke-width="1.2" stroke-linecap="round" opacity=".8"/>`,
    eyes: [-7, 7, -14], tall: true, top: -33 })],
  owl: ['Owl', (c) => ({
    back: feet(dark(c), 6),
    body: `M-22 -6 C-22 -18 -22 -28 -19 -35 Q-17 -38 -14 -35 C-10 -31 -6 -30 0 -30 C6 -30 10 -31 14 -35 Q17 -38 19 -35 C22 -28 22 -18 22 -6 L22 6 C22 20 12 28 0 28 C-12 28 -22 20 -22 6 Z`,
    front: `<path d="M-22 -2 C-27 8 -24 18 -14 22 C-18 14 -18 6 -22 -2 Z M22 -2 C27 8 24 18 14 22 C18 14 18 6 22 -2 Z" fill="${dark(c)}"/><ellipse cy="10" rx="11" ry="12" fill="${light(c)}"/><circle cx="-8" cy="-14" r="8" fill="${PALE}"/><circle cx="8" cy="-14" r="8" fill="${PALE}"/><path d="M-3 -5 L3 -5 L0 0 Z" fill="${c === '#E9B12F' ? '#C8402A' : GOLD}" stroke="${c === '#E9B12F' ? '#C8402A' : GOLD}" stroke-width="2" stroke-linejoin="round"/>`,
    eyes: [-7.5, 7.5, -13.5], round: true, top: -31 })],
  bear: ['Bear', (c) => ({
    back: feet(dark(c)) + `<circle cx="-15" cy="-30" r="9" fill="${c}"/><circle cx="15" cy="-30" r="9" fill="${c}"/><circle cx="-15" cy="-30" r="4.5" fill="${light(c)}"/><circle cx="15" cy="-30" r="4.5" fill="${light(c)}"/>`,
    body: bean(-34),
    front: `<ellipse cy="12" rx="13" ry="12" fill="${light(c)}"/><ellipse cy="-7" rx="9" ry="6.5" fill="${mix(light(c), PALE, 0.5)}"/><ellipse cy="-9" rx="3" ry="2.2" fill="${INK}"/>`,
    eyes: [-8, 8, -17], top: -35 })],
  ram: ['Ram', (c) => ({
    back: feet(dark(c)),
    body: bean(-30),
    front: `<ellipse cx="-24" cy="-12" rx="6" ry="3.4" transform="rotate(-20 -24 -12)" fill="${dark(c)}"/><ellipse cx="24" cy="-12" rx="6" ry="3.4" transform="rotate(20 24 -12)" fill="${dark(c)}"/>` +
      `<g fill="${PALE}"><circle cx="-12" cy="-30" r="7"/><circle cx="-3" cy="-34" r="7.5"/><circle cx="6" cy="-33" r="7"/><circle cx="14" cy="-28" r="6"/><circle cx="-17" cy="-24" r="5"/><circle cx="18" cy="-22" r="4.5"/></g>` +
      `<path d="M-14 -26 C-28 -34 -36 -16 -26 -10 C-20 -7 -17 -15 -22 -17" fill="none" stroke="#D9C39A" stroke-width="5" stroke-linecap="round"/><path d="M14 -26 C28 -34 36 -16 26 -10 C20 -7 17 -15 22 -17" fill="none" stroke="#D9C39A" stroke-width="5" stroke-linecap="round"/>` +
      `<ellipse cy="12" rx="13" ry="12" fill="${PALE}"/><ellipse cy="-4" rx="2.4" ry="1.8" fill="${INK}"/>` + cheeks(-5),
    eyes: [-7, 7, -12], top: -38 })],
  eagle: ['Eagle', (c) => ({
    back: feet(GOLD, 7),
    body: bean(-32),
    front: `<path d="M-22 -8 C-22 -22 -12 -32 0 -32 C12 -32 22 -22 22 -8 Q0 -1 -22 -8 Z" fill="${PALE}"/><path d="M-4 -31 C-4 -38 2 -40 6 -38 C2 -37 1 -34 2 -31 Z" fill="${PALE}"/>` +
      `<path d="M-22 -2 C-28 8 -25 18 -14 22 C-18 14 -18 6 -22 -2 Z M22 -2 C28 8 25 18 14 22 C18 14 18 6 22 -2 Z" fill="${dark(c)}"/>` +
      `<path d="M-4 -11 C-4 -13 4 -13 4 -11 C4 -7 2 -4 0 -2 C-1 -5 -4 -7 -4 -11 Z" fill="${GOLD}"/>`,
    eyes: [-8, 8, -17], top: -33 })],
  wolf: ['Wolf', (c) => ({
    back: `<path d="M14 18 C32 22 42 8 34 -8 C32 4 26 9 16 8 Z" fill="${c}"/>` + feet(dark(c)),
    body: eared(-47, 21),
    front: `<path d="M-18 -42 C-17 -36 -15 -33 -11 -32 C-15 -35 -17 -38 -18 -42 Z M18 -42 C17 -36 15 -33 11 -32 C15 -35 17 -38 18 -42 Z" fill="${dark(c)}"/><path d="M-13 -11 Q0 -3 13 -11 Q11 3 0 5 Q-11 3 -13 -11 Z" fill="${PALE}"/><ellipse cy="12" rx="12" ry="11" fill="${light(c)}"/><ellipse cy="-7" rx="2.8" ry="2.1" fill="${INK}"/>`,
    eyes: [-8, 8, -17], top: -36 })],
  hare: ['Hare', (c) => ({
    back: `<circle cx="22" cy="16" r="6" fill="${PALE}"/>` + feet(dark(c)),
    body: `M-22 -6 C-22 -16 -20 -22 -16 -26 C-20 -40 -19 -52 -12 -52 C-5 -52 -6 -38 -6 -31 Q0 -33 6 -31 C6 -38 5 -52 12 -52 C19 -52 20 -40 16 -26 C20 -22 22 -16 22 -6 L22 6 C22 20 12 28 0 28 C-12 28 -22 20 -22 6 Z`,
    front: `<ellipse cx="-12" cy="-41" rx="2.6" ry="8" fill="${PINK}"/><ellipse cx="12" cy="-41" rx="2.6" ry="8" fill="${PINK}"/><ellipse cy="12" rx="12" ry="11" fill="${light(c)}"/><ellipse cy="-7" rx="2.4" ry="1.8" fill="${PINK}"/>` + cheeks(-6),
    eyes: [-7, 7, -13], top: -32 })],
  frog: ['Frog', (c) => ({
    back: feet(dark(c), 9) + `<circle cx="-11" cy="-28" r="10" fill="${c}"/><circle cx="11" cy="-28" r="10" fill="${c}"/>`,
    body: bean(-30),
    front: `<ellipse cy="12" rx="13" ry="11" fill="${light(c)}"/><circle cx="-11" cy="-29" r="6.5" fill="${PALE}"/><circle cx="11" cy="-29" r="6.5" fill="${PALE}"/><path d="M-9 -12 Q0 -6 9 -12" fill="none" stroke="${INK}" stroke-width="2.2" stroke-linecap="round"/>` + cheeks(-12),
    eyes: [-10.5, 10.5, -28.5], round: true, top: -38 })]
};
export const KINDS = Object.fromEntries(Object.entries(ANIMALS).map(([k, a]) => [k, a[0]]));
export const COATS = [['Red', '#C8402A'], ['Gold', '#E9B12F'], ['Blue', '#3355C8'], ['Ink', '#2B2A28'], ['Brown', '#8A5A2B'], ['Green', '#3E8E5A'], ['Pink', '#E58FA0'], ['Purple', '#8672C9']];
export const EXTRAS = ['Nothing', 'Glasses', 'Crown', 'Bow tie', 'Party hat', 'Eye patch'];

function extra(n, [l, r, y], top, ink) {
  if (n === 1) return `<g fill="#fff" fill-opacity=".3" stroke="${ink}" stroke-width="2"><circle cx="${l}" cy="${y}" r="6"/><circle cx="${r}" cy="${y}" r="6"/></g><path d="M${l + 6} ${y} Q0 ${y - 3} ${r - 6} ${y}" fill="none" stroke="${ink}" stroke-width="2"/>`;
  if (n === 2) return `<path d="M-11 ${top + 2} L-12 ${top - 10} L-5 ${top - 4} L0 ${top - 12} L5 ${top - 4} L12 ${top - 10} L11 ${top + 2} Z" fill="${GOLD}" stroke="${INK}" stroke-width="1.4" stroke-linejoin="round"/><circle cy="${top - 2}" r="2" fill="#C8402A"/>`;
  if (n === 3) return `<path d="M0 2 L-11 -4 Q-13 2 -11 8 Z M0 2 L11 -4 Q13 2 11 8 Z" fill="#C8402A" stroke="${INK}" stroke-width="1.2" stroke-linejoin="round"/><circle cy="2" r="2.8" fill="#8E2A18"/>`;
  if (n === 4) return `<path d="M-9 ${top + 2} L0 ${top - 17} L9 ${top + 2} Q0 ${top + 5} -9 ${top + 2} Z" fill="#3355C8" stroke="${INK}" stroke-width="1.2" stroke-linejoin="round"/><path d="M-5.5 ${top - 6} L5.5 ${top - 6}" stroke="${GOLD}" stroke-width="2.4"/><circle cy="${top - 18}" r="2.6" fill="${GOLD}"/>`;
  if (n === 5) return `<path d="M-23 ${y - 9} Q0 ${y - 7} 23 ${y + 4}" fill="none" stroke="${INK}" stroke-width="1.8"/><ellipse cx="${r}" cy="${y}" rx="5" ry="4.5" fill="${INK}"/>`;
  return '';
}

// mood is happy, cheer or sulk: only the eyes change. Returns a picture address for <img src>.
const made = {};
export function critter(kind, mood = 'happy') {
  const id = kind + mood; if (made[id]) return made[id];
  const [animal, coat, ex] = String(kind).split('.'); const c = (COATS[coat] || COATS[0])[1];
  const a = (ANIMALS[animal] || ANIMALS.fox)[1](c); const [l, r, y] = a.eyes;
  const ink = isDark(c) && !a.round ? PALE : INK;              // dark coats get light eyes so they still show
  const eye = (x) => mood === 'cheer' ? `<path d="M${x - 3.6} ${y + 1.5} Q${x} ${y - 4} ${x + 3.6} ${y + 1.5}" fill="none" stroke="${ink}" stroke-width="2.4" stroke-linecap="round"/>`
    : mood === 'sulk' ? `<path d="M${x - 3.4} ${y} L${x + 3.4} ${y}" stroke="${ink}" stroke-width="2.4" stroke-linecap="round"/>`
    : a.tall ? `<ellipse cx="${x}" cy="${y}" rx="2.5" ry="3.6" fill="${ink}"/>` : `<circle cx="${x}" cy="${y}" r="${a.round ? 3.4 : 3}" fill="${ink}"/>`;
  return (made[id] = 'data:image/svg+xml,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="-46 -58 92 92">${a.back}<path d="${a.body}" fill="${c}"/>${a.front}${eye(l)}${eye(r)}${extra(Number(ex), a.eyes, a.top, ink)}</svg>`));
}
export const randomCritter = () => { const k = Object.keys(KINDS); return `${k[Math.floor(Math.random() * k.length)]}.${Math.floor(Math.random() * COATS.length)}.0`; };
