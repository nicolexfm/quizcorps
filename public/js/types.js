// Everything the pages need to know about the question types.

export const TYPES = {
  multiple: 'Multiple choice', truefalse: 'True or false', typeanswer: 'Type answer', slider: 'Slider', puzzle: 'Puzzle', match: 'Matching', pin: 'Drop pin',
  sound: 'Sound clip', zoom: 'Zoom reveal', tug: 'Tug-of-war',
  info: 'Info slide', poll: 'Poll', wordcloud: 'Word cloud', scale: 'Scale', ranking: 'Ranking', qa: 'Audience questions'
};
export const NO_POINTS = ['poll', 'wordcloud', 'scale', 'ranking', 'qa', 'info'];   // no right answer, so never any points
export const CHOICE = ['multiple', 'truefalse', 'sound', 'tug', 'poll'];
export const TYPED = ['typeanswer', 'zoom'];
export const ORDER = ['puzzle', 'ranking'];
export const MODES = { points: 'For points', double: 'Double points', fun: 'No points', bet: 'Bet your points' };
export const MULTI = ['multiple', 'sound'];             // these can have more than one right answer
export const RULES = { all: 'Must pick all of them', half: 'Half points for getting some', any: 'Any one of them is right' };
export const BACKGROUNDS = { cream: 'Cream', ink: 'Ink', navy: 'Navy', forest: 'Forest', plum: 'Plum', slate: 'Slate' };   // the colors are in css/base.css
export const LONGEST = { question: 250, answer: 120, info: 600 };      // letters. Also in lib/game.js

// The answer colors are c0 to c3 in css/base.css.
export const TEAM_COLORS = ['#FF8A70', '#E9B12F', '#9DB4FF', '#9ED9B4'];   // Red, Gold, Blue, Green

// Slider: how close counts. Each is a share of the whole slider either side of the right number.
// Question types that bring their own pictures, so they don't get the extra photos on the slide.
export const NO_SLIDE_PHOTOS = ['match', 'pin', 'zoom'];
export const MARGINS = { none: 'Exact number only', low: 'Low (5%)', medium: 'Medium (10%)', high: 'High (20%)', max: 'Maximum (40%)' };
export const MARGIN_SHARE = { none: 0, low: 0.05, medium: 0.1, high: 0.2, max: 0.4 };
export function newQuestion(type = 'multiple', extra = {}) {
  const q = { type, text: '', opts: ['', '', '', ''], right: [], rule: 'all', margin: 'medium', tugTeams: 2, pinShape: 'oval', time: 20, mode: 'points', accept: '', min: 0, max: 10, zoom: 7, photo: '', pic: '', ratio: 1.5, pinX: 50, pinY: 50, pinR: 12, sound: '', soundName: '', approve: false, images: [], prompts: [], body: '', note: '', ...extra };
  return setType(q, type);
}
// Change a question's type and keep whatever still makes sense.
export function setType(q, type) {
  const was = q.type; q.type = type;
  const two = (t) => t === 'truefalse' || t === 'tug';
  if (two(type)) { if (!two(was) || q.opts.length !== 2) { q.opts = ['True', 'False']; q.right = q.right.filter((x) => x < 2); } }
  if (two(type)) q.right = q.right.slice(0, 1);
  else if (type === 'scale') { if (was !== 'scale' || q.opts.length !== 2) q.opts = ['No way', 'Yes, please']; }
  else q.opts = [...q.opts, '', '', '', ''].slice(0, 4);
  if (type === 'match') q.prompts = [0, 1, 2, 3].map((i) => q.prompts?.[i] || { text: '', pic: '', small: '', ratio: 1 });
  if (NO_POINTS.includes(type)) q.mode = 'fun'; else if (NO_POINTS.includes(was) && was !== type) q.mode = 'points';
  return q;
}

export const longClass = (t) => (t.length > 90 ? ' xl' : t.length > 40 ? ' l' : '');   // long words get smaller letters on phones

// What still needs fixing before this question can be played? '' means it is ready.
export function problem(q) {
  const filled = q.opts.filter((o) => o.trim()).length;
  if (q.type === 'info') return q.text.trim() || q.body.trim() || q.images.length ? '' : 'Add a title, text or photo';
  if (!q.text.trim()) return 'Add a question';
  if (q.type === 'match') { const half = [0, 1, 2, 3].map((i) => [!!(q.prompts[i]?.text.trim() || q.prompts[i]?.pic), !!q.opts[i].trim()]); return half.some(([a, b]) => a !== b) ? 'Finish every pair' : half.filter(([a]) => a).length < 2 ? 'Add at least 2 pairs' : ''; }
  if ((CHOICE.includes(q.type) || ORDER.includes(q.type)) && filled < 2) return 'Add at least 2 answers';
  if (CHOICE.includes(q.type) && q.type !== 'poll' && !q.right.some((x) => (q.opts[x] || '').trim())) return 'Mark the correct answer';
  if (TYPED.includes(q.type) && !q.accept.replace(/\|/g, '').trim()) return 'Add the answer';
  if (q.type === 'slider' && !(Number(q.max) > Number(q.min))) return 'Highest must be above lowest';
  if (q.type === 'slider' && (String(q.accept).trim() === '' || !(Number(q.accept) >= Number(q.min) && Number(q.accept) <= Number(q.max)))) return 'Add the correct number';
  if (q.type === 'sound' && !q.sound) return 'Add a sound clip';
  if ((q.type === 'zoom' || q.type === 'pin') && !q.pic) return 'Add a picture';
  return '';
}
