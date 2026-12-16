// The characters. Players choose an animal, a color and an extra, saved as text like "fox.2.1".
// Everything is drawn from flat, straight-edged shapes, like folded paper.

const INK = '#1B1B22'; const PALE = '#FFF6EA'; const C = 'COLOR';
// Name, shapes, then left eye, right eye, eye height, top of the head, and chin.
const ANIMALS = {
  fox: ['Fox', `<path d="M8 10L22 20H38L52 10L48 34L30 52L12 34Z" fill="${C}"/><path d="M12 34L26 36L30 52ZM48 34L34 36L30 52Z" fill="${PALE}"/><path d="M27 47H33L30 52Z" fill="${INK}"/>`, 22, 38, 29, 20, 52],
  owl: ['Owl', `<path d="M10 8L24 16H36L50 8V38L30 54L10 38Z" fill="${C}"/><path d="M14 20H29V35H14ZM31 20H46V35H31Z" fill="${PALE}"/><path d="M26 35H34L30 43Z" fill="#E9A92F"/>`, 21.5, 38.5, 28, 16, 52],
  cat: ['Cat', `<path d="M10 8L22 18H38L50 8V36L40 50H20L10 36Z" fill="${C}"/><path d="M20 38H40L36 46H24Z" fill="${PALE}"/><path d="M27 38H33L30 42Z" fill="${INK}"/>`, 21, 39, 30, 18, 51],
  bear: ['Bear', `<path d="M8 10H20V16H40V10H52V24L48 28V42L38 52H22L12 42V28L8 24Z" fill="${C}"/><path d="M20 36H40V46L36 50H24L20 46Z" fill="${PALE}"/><path d="M26 37H34L30 42Z" fill="${INK}"/>`, 22, 38, 28, 16, 53],
  ram: ['Ram', `<path d="M4 14L18 10L22 18H38L42 10L56 14V32L46 28L38 52H22L14 28L4 32Z" fill="${C}"/><path d="M20 20H40L36 50H24Z" fill="${PALE}"/><path d="M27 43H33L30 47Z" fill="${INK}"/>`, 25, 35, 30, 18, 53],
  eagle: ['Eagle', `<path d="M12 12L30 6L48 12V34L36 54H24L12 34Z" fill="${C}"/><path d="M12 34L24 40H36L48 34L36 54H24Z" fill="${PALE}"/><path d="M25 29H35L33 38L30 42L27 38Z" fill="#E9A92F"/>`, 21, 39, 23, 8, 54],
  wolf: ['Wolf', `<path d="M10 4L22 18H38L50 4L52 30L40 40L34 54H26L20 40L8 30Z" fill="${C}"/><path d="M20 40L30 30L40 40L34 54H26Z" fill="${PALE}"/><path d="M26 47H34L32 54H28Z" fill="${INK}"/>`, 20, 40, 27, 18, 54],
  hare: ['Hare', `<path d="M16 2H25L28 22H32L35 2H44L42 24L48 34L40 52H20L12 34L18 24Z" fill="${C}"/><path d="M22 40H38L34 50H26Z" fill="${PALE}"/><path d="M27 40H33L30 44Z" fill="${INK}"/>`, 22, 38, 32, 23, 53]
};
export const KINDS = Object.fromEntries(Object.entries(ANIMALS).map(([k, a]) => [k, a[0]]));
export const COATS = [['Orange', '#E0692F'], ['Purple', '#8672C9'], ['Blue', '#4F8FD0'], ['Brown', '#9C6846'], ['Sand', '#CDB488'], ['Grey', '#8794AB'], ['Pink', '#E58FA0'], ['Green', '#5FA77A']];
export const EXTRAS = ['Nothing', 'Glasses', 'Crown', 'Bow tie', 'Party hat', 'Eye patch'];

function extra(n, l, r, y, top, chin) {
  if (n === 1) return `<path d="M${l - 6} ${y - 5}H${l + 6}V${y + 5}H${l - 6}ZM${r - 6} ${y - 5}H${r + 6}V${y + 5}H${r - 6}ZM${l + 6} ${y}H${r - 6}" fill="none" stroke="${INK}" stroke-width="2.4"/><path d="M${l - 6} ${y - 5}H${l + 6}V${y + 5}H${l - 6}ZM${r - 6} ${y - 5}H${r + 6}V${y + 5}H${r - 6}Z" fill="#fff" opacity=".35"/>`;
  if (n === 2) return `<path d="M18 ${top + 2}V${top - 12}L24 ${top - 6}L30 ${top - 15}L36 ${top - 6}L42 ${top - 12}V${top + 2}Z" fill="#E9B12F" stroke="${INK}" stroke-width="1.4"/><path d="M27 ${top - 3}L30 ${top - 6}L33 ${top - 3}L30 ${top}Z" fill="#C8371F"/>`;
  if (n === 3) return `<path d="M16 ${chin - 3}L30 ${chin + 2}L44 ${chin - 3}V${chin + 9}L30 ${chin + 4}L16 ${chin + 9}Z" fill="#C8371F" stroke="${INK}" stroke-width="1.4"/><path d="M27 ${chin}H33V${chin + 6}H27Z" fill="${INK}"/>`;
  if (n === 4) return `<path d="M20 ${top + 3}L30 ${top - 18}L40 ${top + 3}Z" fill="#2C4DB8" stroke="${INK}" stroke-width="1.4"/><path d="M23.5 ${top - 4}H36.5L38.5 ${top}H21.5Z" fill="#E9B12F"/>`;
  if (n === 5) return `<path d="M${l - 12} ${y - 10}L${r + 12} ${y + 2}" stroke="${INK}" stroke-width="2"/><path d="M${r - 6} ${y - 5}H${r + 6}L${r + 3} ${y + 6}H${r - 3}Z" fill="${INK}"/>`;
  return '';
}

// mood is happy, cheer or sulk: only the eyes change. Returns a picture address for <img src>.
const made = {};
export function critter(kind, mood = 'happy') {
  const id = kind + mood; if (made[id]) return made[id];
  const [animal, coat, ex] = String(kind).split('.'); const [, shapes, l, r, y, top, chin] = ANIMALS[animal] || ANIMALS.fox;
  const eye = (x) => (mood === 'cheer' ? `<path d="M${x - 4} ${y + 2}L${x} ${y - 3}L${x + 4} ${y + 2}" fill="none" stroke="${INK}" stroke-width="2.6"/>` : mood === 'sulk' ? `<path d="M${x - 3.5} ${y + 1}H${x + 3.5}" stroke="${INK}" stroke-width="2.6"/>` : `<path d="M${x - 2.6} ${y - 2.6}H${x + 2.6}V${y + 2.6}H${x - 2.6}Z" fill="${INK}"/>`);
  return (made[id] = 'data:image/svg+xml,' + encodeURIComponent(`<svg xmlns="http://www.w3.org/2000/svg" viewBox="-5 -8 70 70">${shapes.replaceAll(C, (COATS[coat] || COATS[0])[1])}${eye(l)}${eye(r)}${extra(Number(ex), l, r, y, top, chin)}</svg>`));
}
export const randomCritter = () => `${Object.keys(KINDS)[Math.floor(Math.random() * 8)]}.${Math.floor(Math.random() * 8)}.0`;
