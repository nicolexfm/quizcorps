// The results screen after each question: how the room did, and the right answer.
// Counts only, never names, so nobody is singled out for getting it wrong.
import { h, fmt } from './util.js';
import { badge, svgEl, tickMark, fitAll } from './stage.js';
import { enter, pop, countUp, play } from './motion.js';
import { CHOICE, TYPED } from './types.js';

// What the ring says under the percentage, for each kind of question.
const RING = { typeanswer: 'typed it right', zoom: 'guessed it', slider: 'were close', puzzle: 'all in order', match: 'matched them all', pin: 'hit the spot' };

const label = (t) => h('div', { class: 'rlabel' }, t);
const people = (n) => `${fmt(n)} ${n === 1 ? 'person' : 'people'}`;
const note = (t) => h('div', { class: 'rnote' }, t);

// The big ring: the share who got it, and how many people that is.
function ring(got, count, words) {
  const pct = count ? Math.round((100 * got) / count) : 0; const C = 2 * Math.PI * 90;
  const arc = svgEl(`<svg aria-hidden="true" viewBox="0 0 220 220"><circle cx="110" cy="110" r="90" class="track"/><circle cx="110" cy="110" r="90" class="fillarc" stroke-dasharray="0 ${C}"/></svg>`);
  const num = h('span', { class: 'pct' }, '0%');
  setTimeout(() => { arc.lastChild.style.strokeDasharray = `${(C * pct) / 100} ${C}`; countUp(num, 0, pct, 1100, (x) => Math.round(x) + '%'); }, 250);
  return h('div', { class: 'rring' }, h('div', { class: 'donut', role: 'img', 'aria-label': `${pct}% ${words}` }, arc, h('div', { class: 'inside' }, num, h('span', {}, words))),
    pop(h('div', { class: 'ofpeople' }, h('b', {}, fmt(got)), ` of ${people(count)}`), 900));
}
// The right answer, big, in its own color and shape (or plain, for typed answers).
function card(i, text, n, big = true) {
  const k = Math.max(0.55, Math.min(1, (big ? 15 : 22) / Math.max(1, String(text).length)));   // long answers get smaller letters so they stay on one line
  return h('div', { class: `rcard ${i === null ? 'plain' : 'c' + i}${big ? '' : ' small'}` }, i !== null && badge(i), h('span', { class: 'tx' }, h('span', { 'data-fit': big ? `6.4,${(4 * k).toFixed(2)}` : `4.4,${(2.8 * k).toFixed(2)}` }, text)), n !== undefined && h('span', { class: 'n' }, people(n)), tickMark());
}
const tag = (text, n, i) => h('span', { class: 'rtag' }, i !== undefined && i !== null && badge(i), h('span', { class: 'tx' }, text), n !== undefined && h('b', {}, fmt(n)));
const tags = (list) => h('div', { class: 'rtags' }, list);

// Everything people typed, in a panel that scrolls inside the screen. Close goes back.
export function seeAll(stage, title, sub, groups) {
  const close = () => { panel.remove(); document.removeEventListener('keydown', esc); }; const esc = (e) => { if (e.key === 'Escape') close(); };
  const tile = (g) => h('span', { class: 'atile' + (g.ok ? ' ok' : '') }, h('span', { class: 'tx' }, g.t), h('b', {}, fmt(g.n)));
  const right = groups.filter((g) => g.ok); const rest = groups.filter((g) => !g.ok);
  const panel = h('div', { class: 'allpanel', role: 'dialog', 'aria-label': title },
    h('div', { class: 'allhead' }, h('div', {}, h('h2', {}, title), h('p', {}, sub)), h('button', { type: 'button', class: 'btn', onclick: close }, 'Close')),
    h('div', { class: 'allbody' }, right.length > 0 && [label('Counted as right'), h('div', { class: 'agrid' }, right.map(tile))], rest.length > 0 && [label(right.length ? 'Other answers' : 'Answers'), h('div', { class: 'agrid' }, rest.map(tile))]));
  stage.append(enter(panel, 0, 12)); document.addEventListener('keydown', esc); panel.querySelector('button').focus();
}
// The few most common other answers, and a button for the rest.
function others(stage, q, groups, what) {
  const wrong = groups.filter((g) => !g.ok); if (!wrong.length) return null;
  const top = wrong.slice(0, 5); const more = groups.length - top.length - groups.filter((g) => g.ok).length;
  return [label('Most common other answers'), tags(top.map((g) => tag(g.t, g.n))),
    h('div', { class: 'rmore' }, more > 0 && h('span', {}, `+ ${fmt(more)} more ${more === 1 ? 'answer' : 'answers'}`),
      h('button', { type: 'button', class: 'btn gold', onclick: () => seeAll(stage, `All ${fmt(groups.reduce((s, g) => s + g.n, 0))} ${what}`, `${q.text} Most common first. Answers only, never names.`, groups) }, 'See all answers'))];
}

export function resultsScreen(stage, p, q, r) {
  const t = p.type; let side = [];
  const noRing = t === 'poll' || t === 'scale' || t === 'ranking' || (CHOICE.includes(t) && !r.right?.length);
  if (CHOICE.includes(t) && !noRing) {
    const right = r.right; const big = right.length === 1;
    side = [label(right.length > 1 ? 'The answers' : 'The answer'), h('div', { class: 'rcards' }, right.map((i) => card(i, p.opts[i], r.votes[i], big))),
      tags(p.opts.map((o, i) => (right.includes(i) ? null : tag(o, r.votes[i], i))).filter(Boolean))];
    if (r.half) side.push(note(`${people(r.half)} found some of the right answers and got half points.`));
    if (t === 'sound' && q.sound) side.push(h('div', {}, h('button', { type: 'button', class: 'btn', onclick: () => new Audio(q.sound).play().catch(() => {}) }, 'Play it again')));
    if (t === 'tug' && r.teams) side.push(label('How each team pulled'), h('div', { class: 'rteams' }, r.teams.map((x, k) => h('div', { class: 'rteam' + (x.win ? ' won' : '') }, h('span', { class: 'chip', style: { background: ['#FF8A70', '#E9B12F', '#8FA8F0', '#8DD3B0'][k] } }, x.name),
      h('span', { class: 'bar' }, h('i', { style: { width: (x.size ? (100 * x.right) / x.size : 0) + '%' } })), h('span', { class: 'n' }, `${x.right} of ${x.size}${x.win ? ' wins!' : ''}`)))));
  }
  if (TYPED.includes(t)) {
    const groups = r.typed || []; const main = r.answer[0] || '';
    const body = [label('The answer'), card(null, main, r.got), ...(others(stage, p, groups, 'answers') || [])];
    side = t === 'zoom' && q.pic ? [h('div', { class: 'rzoom' }, h('img', { src: q.pic, alt: 'The full picture' }), h('div', { class: 'col' }, body))] : body;
  }
  if (t === 'slider') {   // laid out like the other questions: the answer in its card with how many said exactly that, then the dots
    const exact = r.dots.filter((d) => d === r.answer).length;
    side = [label('The answer'), card(null, String(r.answer), exact, false), r.room ? note('Everyone inside the shaded band was close enough to score.') : null, dotPlot(p, r)];
  }
  if (t === 'puzzle') {
    side = [label('The right order'), h('div', { class: 'rlist' }, p.opts.map((_, k) => k).map((k) => rowOf(r.order[k], k)))];
    if (r.count) side.push(note(`Most people had ${r.usual} of ${r.size} in the right place.`));
  }
  if (t === 'match') {
    const hard = r.pairs.indexOf(Math.min(...r.pairs)); const pr = (q.prompts || []).filter((x, i) => q.opts[i]?.trim() && (x.text.trim() || x.pic));   // the finished pairs, as the server counts them
    side = [label('The right pairs'), h('div', { class: 'rpairs' }, r.order.map((o, i) => h('div', { class: 'rpair' }, h('span', { class: 'prompt' }, pr[i]?.pic ? h('img', { src: pr[i].pic, alt: '' }) : null, h('span', { class: 'tx' }, pr[i]?.text || '')), h('i'), rowOf(o, i))))];
    if (r.count && r.pairs.some((n) => n < r.count)) side.push(note(`The trickiest pair was ${pr[hard]?.text || 'picture ' + (hard + 1)} and ${r.order[hard]}.`));
  }
  if (t === 'pin') side = [label('The right spot, and where everyone tapped'), pinPicture(q, r)];
  if (noRing) side = [t === 'scale' ? scaleBars(p, r) : t === 'ranking' ? rankRows(r) : pollBars(p, r)];

  const el = h('div', { class: 'results' + (noRing ? ' wide' : '') }, !noRing && ring(r.got, r.count, RING[t] || (r.right?.length > 1 ? 'found them all' : 'got it right')), h('div', { class: 'rside' }, side));
  [...el.querySelector('.rside').children].forEach((x, k) => enter(x, 300 + k * 90));
  return el;
}
// After sizing for height, any answer still too wide for its box shrinks until the whole answer shows on one line.
export function fitResults(el) {
  fitAll(el);
  el.querySelectorAll('.rcard .tx > span').forEach((t) => { const box = t.parentElement; let size = parseFloat(t.style.fontSize) || 4; while (t.scrollWidth > box.clientWidth + 1 && size > 1.4) { size -= 0.15; t.style.fontSize = size + 'cqw'; } });
}

const rowOf = (text, i) => h('div', { class: `rrow c${i % 4}` }, h('span', { class: 'num' }, i + 1), badge(i % 4), h('span', { class: 'tx' }, text));

// Every guess as a dot above its number. Lots of guesses on one number stack up; very tall stacks become bars.
function dotPlot(p, r) {
  const lo = Number(p.min); const hi = Number(p.max); const span = hi - lo || 1; const steps = Number.isInteger(lo) && Number.isInteger(hi) && span <= 40 ? span : 40;
  const at = (x) => Math.round(((x - lo) / span) * steps); const bins = Array(steps + 1).fill(0); r.dots.forEach((d) => { bins[Math.max(0, Math.min(steps, at(d)))]++; });
  const most = Math.max(1, ...bins); const room = 15; const dot = Math.min(1.5, room / most);
  const pos = (k) => (k / steps) * 100 + '%'; const close = (k) => Math.abs(lo + (k / steps) * span - r.answer) <= (r.room || 0) + 1e-9;
  const band = r.room ? h('span', { class: 'band', style: { left: Math.max(0, ((r.answer - r.room - lo) / span) * 100) + '%', right: Math.max(0, 100 - ((r.answer + r.room - lo) / span) * 100) + '%' } }) : null;
  const stacks = bins.map((n, k) => n && (dot >= 0.6
    ? h('span', { class: 'stack', style: { left: pos(k) } }, Array.from({ length: n }, () => h('i', { class: close(k) ? 'ok' : '', style: { width: dot + 'cqw', height: dot + 'cqw' } })))
    : h('span', { class: 'stack', style: { left: pos(k) } }, h('i', { class: 'col' + (close(k) ? ' ok' : ''), style: { height: (n / most) * room + 'cqw' } }))));
  return h('div', { class: 'rplot' }, band, stacks.filter(Boolean), h('span', { class: 'axis' }), h('span', { class: 'end lo' }, lo), h('span', { class: 'end hi' }, hi), h('span', { class: 'mark', style: { left: ((r.answer - lo) / span) * 100 + '%' } }, String(r.answer)));
}
// The picture with the right area, and a dot for every tap: gold inside, grey outside.
function pinPicture(q, r) {
  const ratio = q.ratio || 1.5; const w = Math.min(46, 30 * ratio); const a = r.area;
  let area = h('span', { class: 'area ' + a.shape, style: { left: a.x - a.w + '%', top: a.y - a.h + '%', width: a.w * 2 + '%', height: a.h * 2 + '%' } });
  if (a.shape === 'draw') {                                        // the shape the host drew
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg'); svg.setAttribute('viewBox', '0 0 100 100'); svg.setAttribute('preserveAspectRatio', 'none'); svg.setAttribute('class', 'area drawn');
    const poly = document.createElementNS('http://www.w3.org/2000/svg', 'polygon'); poly.setAttribute('points', a.poly.map((p) => p.join(',')).join(' ')); svg.append(poly); area = svg;
  }
  const dots = r.pins.map((x, i) => pop(h('span', { class: 'tap' + (x.ok ? ' ok' : ''), style: { left: x.x + '%', top: x.y + '%' } }), 400 + Math.min(i * 25, 900)));
  return h('div', { class: 'rpin', style: { width: w + 'cqw', height: w / ratio + 'cqw' } }, h('img', { src: q.pic, alt: 'The question picture' }), area, dots);
}
function pollBars(p, r) {
  const total = Math.max(1, r.count); const top = Math.max(...r.votes);
  return [label('How the room voted'), h('div', { class: 'rbars' }, p.opts.map((o, i) => { const bar = h('i', { class: 'c' + i, style: { width: (100 * r.votes[i]) / total + '%' } }); play(bar, [{ transform: 'scaleX(0)' }, { transform: 'scaleX(1)' }], 900, { delay: 300 + i * 80 });
    return h('div', { class: 'rbar' + (r.votes[i] === top && top > 0 ? ' top' : '') }, h('span', { class: 'who' }, badge(i), h('span', { class: 'tx' }, o)), h('span', { class: 'track' }, bar), h('span', { class: 'n' }, fmt(r.votes[i]), h('small', {}, Math.round((100 * r.votes[i]) / total) + '%'))); }))];
}
function scaleBars(p, r) {
  const top = Math.max(1, ...r.votes);
  return h('div', { class: 'rscale' }, h('div', { class: 'cols' }, r.votes.map((n, i) => { const bar = h('i', { style: { height: (n / top) * 100 + '%' } }); play(bar, [{ transform: 'scaleY(0)' }, { transform: 'scaleY(1)' }], 900, { delay: 300 + i * 70 }); return h('div', { class: 'col' }, h('b', {}, fmt(n)), h('span', { class: 'track' }, bar), h('span', { class: 'v' }, i + 1)); }),
    h('div', { class: 'ends' }, h('span', {}, `1 means ${p.opts[0]}`), h('span', {}, `5 means ${p.opts[1]}`))), h('div', { class: 'avg' }, label('Average'), h('b', {}, r.count ? r.average.toFixed(1) : '–')));
}
function rankRows(r) {
  const top = Math.max(1, ...r.order.map((x) => x.points));
  return [label("The room's ranking"), h('div', { class: 'rbars rank' }, r.order.map((x, k) => { const bar = h('i', { class: 'c' + (k % 4), style: { width: (100 * x.points) / top + '%' } }); play(bar, [{ transform: 'scaleX(0)' }, { transform: 'scaleX(1)' }], 900, { delay: 300 + k * 80 });
    return h('div', { class: 'rbar' }, h('span', { class: 'who' }, h('b', { class: 'place' }, k + 1), h('span', { class: 'tx' }, x.text)), h('span', { class: 'track' }, bar), h('span', { class: 'n' }, fmt(x.points), h('small', {}, 'pts'))); }))];
}
