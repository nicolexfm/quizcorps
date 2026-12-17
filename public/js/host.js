// The big screen. The quiz (with its photos and sounds) stays in this browser;
// the server only gets the words it needs to run the game.
import { h, $, fmt, connect, stayAwake, store } from './util.js';
import { CHOICE, TYPED, MODES, TYPES, TEAM_COLORS, NO_SLIDE_PHOTOS, problem } from './types.js';
import { critter } from './critters.js';
import { draft } from './quizfile.js';
import { paintBackground, confetti, flame, badge, logo, svgEl, rays, tickMark, timerRing, wall, photos, fit, fitAll } from './stage.js';
import { sfx, soundOn, music } from './sounds.js';
import { resultsScreen, seeAll, fitResults } from './results.js';
import { EASE, SPRING, play, enter, pop, leave, glide, countUp } from './motion.js';

const box = $('#box'); const bg = h('div', { class: 'bg' }); let layer = h('div', { class: 'scene' }); const floats = h('div');
const stage = h('div', { class: 'stage' }, bg, layer, floats); const controls = h('div', { class: 'controls' });
let quiz; let net; let v = null; let shown = ''; let refresh = () => {}; let endAt = 0; let lastSec = -1; let clip = null; let showTeams = true; let timers = [];
let sound = store.get('quizcorps-sound') !== false;
const SESSION = 'quizcorps-host';
// Remembers the running game, so closing this tab by accident doesn't end it.
const session = {
  get() { try { return JSON.parse(sessionStorage.getItem(SESSION) || localStorage.getItem(SESSION)); } catch { return null; } },
  set(x) { for (const box of ['sessionStorage', 'localStorage']) try { if (x) window[box].setItem(SESSION, JSON.stringify(x)); else window[box].removeItem(SESSION); } catch {} }
};

start();
async function start() {
  quiz = await draft.get('playing');
  if (!quiz) return message('There is no quiz open. Make one or upload one first.');
  $('#app').append(h('div', { class: 'hostpage' }, h('div', { class: 'stagebox' }, stage), controls));
  // Browsers only allow sound after a click, so the first click anywhere switches it on.
  document.addEventListener('pointerdown', () => { if (sound) { soundOn(true); if (v?.phase === 'lobby') music(true); } }, { once: true });
  document.body.dataset.color = quiz.color || 'cream'; document.fonts?.ready.then(() => fitAll(layer));
  stayAwake();
  setInterval(() => fetch('/health').catch(() => {}), 4 * 60000);      // stops a free server falling asleep mid-game
  net = connect({
    hello: () => { const s = session.get(); return s ? { t: s.save ? 'restore' : 'host', role: 'screen', ...s, quiz: s.save ? forServer() : undefined } : { t: 'create', quiz: forServer() }; },
    onStatus: (ok) => { $('.lost')?.remove(); if (!ok) document.body.append(h('div', { class: 'lost', role: 'status' }, 'Connection lost. Reconnecting…')); },
    onMessage: (m) => {
      if (m.t === 'created') session.set({ code: m.code, key: m.key });
      if (m.t === 'error') message(m.text);
      if (m.t === 'gone') { session.set(null); message(m.text); }
      if (m.t === 'save') session.set({ ...session.get(), save: m.save });
      if (m.t === 'move') act(m.id, m.m);
      if (m.t === 'state') { v = m; endAt = Date.now() + m.left; draw(); }
    }
  });
}
const forServer = () => ({ title: quiz.title, color: quiz.color, questions: quiz.questions.map((q, at) => ({ ...q, at, photo: '', images: [], sound: '', prompts: (q.prompts || []).map((x) => ({ text: x.text, small: x.small })), pic: q.type === 'pin' ? q.pic : '' })).filter((q) => !problem(quiz.questions[q.at])) });
function message(text) {
  music(false); clip?.pause(); if (box.open) box.close();
  $('#app').replaceChildren(h('div', { class: 'hostpage' }, h('div', { class: 'note' }, h('h1', { class: 'big brand' }, logo()), h('p', {}, text), h('a', { class: 'btn gold', href: '/create' }, 'Go to the editor'))));
}
const send = (t, more) => net.send({ t, ...more });
const later = (ms, fn) => timers.push(setTimeout(fn, ms));

// ---------- drawing ----------
// The stage shows one scene at a time, and scenes fade into each other.
// A question, its drumroll and its answer are ONE scene: things move, they aren't rebuilt.
let step = () => {}; let phaseNow = ''; let timing = '';
function draw() {
  const inQuestion = ['ask', 'drum', 'reveal'].includes(v.phase); const key = (inQuestion ? 'question' : v.phase) + (v.q ? v.q.at : '');
  const q = v.q && quiz.questions[v.q.at];
  if (key !== shown) {
    const first = !shown; shown = key; phaseNow = v.phase;
    timers.forEach(clearTimeout); timers = []; refresh = () => {}; step = () => {}; timing = '';
    clip?.pause(); clip = null; if (v.phase !== 'lobby') music(false);
    paintBackground(bg, (['lobby', 'podium', 'scores'].includes(v.phase) ? '' : q?.photo) || quiz.photo);
    leave(layer); layer = h('div', { class: 'scene' }); stage.insertBefore(layer, floats); people = new Map();
    if (!first) sfx.whoosh();
    if (!['lobby', 'podium'].includes(v.phase)) layer.append(h('div', { class: 'joinline' }, `Join any time at ${location.host}`, h('b', {}, v.code.slice(0, 3) + ' ' + v.code.slice(3))));
    if (inQuestion) question(q); else ({ lobby, ready, bet, info, scores, podium })[v.phase](q, first);
    refresh(); fitAll(layer);
  } else {
    if (v.phase !== phaseNow) { phaseNow = v.phase; timers.forEach(clearTimeout); timers = []; step(); fitAll(layer); }
    refresh();
  }
  runClock(); drawControls();
}

let people = new Map();                                        // player id -> their character on the stage right now
function guy(p, tag = true) {
  const el = h('button', { type: 'button', class: 'guy', title: p.name, onclick: () => person(p.id) }, h('div', { class: 'body' }, h('img', { class: 'bob', src: critter(p.kind), alt: '', style: { 'animation-delay': -Math.random() * 2 + 's' } })), tag && nameTag(h('span', { class: 'tag' }), p.name));
  people.set(p.id, el); return el;
}
// Long names get smaller letters so the whole name fits under the character.
function nameTag(el, name) { el.textContent = name; el.style.setProperty('--k', Math.min(1, 10 / Math.max(1, name.length)).toFixed(2)); return el; }
// Someone tapped a move on their phone. If their character isn't on stage, it pops up from the bottom.
function act(id, move) {
  const p = v?.players.find((x) => x.id === id); if (!p) return;
  let el = people.get(id); let wait = 0;
  if (!el?.isConnected) {
    if (['lobby', 'podium'].includes(v.phase)) return;          // everyone who fits is already on stage
    // Five places along the bottom, between the answer count and the join code.
    const spot = [0, 1, 2, 3, 4].sort(() => Math.random() - 0.5).find((n) => !floats.querySelector(`[data-spot="${n}"]`)); if (spot === undefined) return;
    el = h('div', { class: 'guy visitor', 'data-spot': String(spot), style: { left: 18 + spot * 8 + 'cqw' } }, h('div', { class: 'body' }, h('img', { src: critter(p.kind, 'cheer'), alt: '' })), nameTag(h('span', { class: 'tag' }), p.name));
    floats.append(el); people.set(id, el); play(el, [{ transform: 'translateY(13cqw)' }, { transform: 'none' }], 420);
    wait = 400;                                                  // the first move waits until they've popped up, so it isn't missed
  }
  // They stay while the player keeps tapping, then slip away a couple of seconds after the last one.
  const me = el; if (me.classList.contains('visitor')) { clearTimeout(me.away); me.away = setTimeout(() => { play(me, [{ transform: 'none' }, { transform: 'translateY(13cqw)' }], 420, { fill: 'forwards' }).finished.then(() => { me.remove(); if (people.get(id) === me) people.delete(id); }, () => me.remove()); }, wait + 2200); }
  if (wait) { setTimeout(() => move_(el, move), wait); return; }
  move_(el, move);
}
function move_(el, move) {
  const body = el.querySelector('.body');
  if (move === 'spin') play(body, [{ rotate: '0deg' }, { rotate: '360deg' }], 800);
  else if (move === 'shake') play(body, [{ rotate: '0deg' }, { rotate: '-14deg' }, { rotate: '12deg' }, { rotate: '-8deg' }, { rotate: '0deg' }], 650, { easing: 'ease-in-out' });
  else play(body, [{ translate: '0 0', easing: 'cubic-bezier(.2, .7, .4, 1)' }, { translate: '0 -60%', easing: 'cubic-bezier(.6, 0, .8, .4)' }, { translate: '0 0' }], 650);
  if (move === 'confetti') { const bits = h('div', { class: 'burst fx' }, Array.from({ length: 14 }, (_, i) => h('i', { style: { '--a': i * 26 + 'deg', background: ['#C8371F', '#E9B12F', '#5B7BE8', '#EFE9DC'][i % 4] } }))); el.append(bits); setTimeout(() => bits.remove(), 1000); }
  if (v?.phase === 'lobby') sfx.pop();                          // quiet during the game: only the waiting room makes a sound
}

function lobby() {
  if (sound) music(true);
  const MOST = 60; const crowd = h('div', { class: 'crowd' }); const total = h('div', { class: 'total big' }); let teams = -1; layer.append(wall(16, 9, 'quietwall'), h('div', { class: 'floor' }, wall(32, 1))); let groups = []; let sig = '';
  const wait = h('div', { class: 'wait big breathe', style: { position: 'absolute', left: '5cqw', right: '5cqw', bottom: '10cqw', 'text-align': 'center' } }, 'Waiting for players');
  layer.append(
    h('div', { class: 'lobby' }, enter(h('div', {}, h('div', { class: 'at big' }, `Join at ${location.host}`), h('div', { class: 'big code' }, v.code.slice(0, 3) + ' ' + v.code.slice(3)), h('div', { class: 'quiz' }, quiz.title))), enter(h('img', { class: 'qr', src: `/qr?path=${encodeURIComponent('/?code=' + v.code)}`, alt: 'QR code to join the game' }), 120)),
    wait, crowd, total);
  refresh = () => {
    const now = JSON.stringify([v.teams, v.players.map((p) => [p.id, p.name, p.kind, p.team, p.on])]); if (now === sig) return; sig = now;
    // With a big crowd, the first 60 stand on stage and the rest are counted.
    const here = v.players.slice().sort((a, b) => people.has(b.id) - people.has(a.id) || b.on - a.on).slice(0, MOST); const n = here.length; wait.hidden = n > 0; const fresh = [];
    const all = v.players.filter((p) => p.on).length; total.textContent = all ? `${all} ${all === 1 ? 'player' : 'players'}` : '';
    glide(() => people.values(), () => {
      if (teams !== v.teams) {                                 // teams stand together, under their own name
        teams = v.teams;
        groups = (teams ? v.teamScores : [{}]).map((t) => h('div', { class: 'group', style: teams ? { 'border-color': TEAM_COLORS[t.team] } : {} }, teams > 0 && h('div', { class: 'teamname big', style: { color: TEAM_COLORS[t.team] } }, t.name)));
        crowd.classList.toggle('teams', teams > 0); crowd.replaceChildren(...groups);
      }
      const room = teams ? Math.max(...v.teamScores.map((t) => here.filter((p) => p.team === t.team).length)) * teams * 1.25 : n;
      crowd.style.setProperty('--w', (room <= 9 ? 9.4 : room <= 20 ? 7.6 : room <= 36 ? 6.2 : 5) * (teams > 2 ? 0.85 : 1) + 'cqw');
      const ids = new Set(here.map((p) => p.id));
      for (const [id, el] of people) if (!ids.has(id)) { el.remove(); people.delete(id); }
      here.forEach((p) => {
        let el = people.get(p.id); const home = groups[teams ? p.team : 0];
        if (!el) { el = guy(p); fresh.push(el); }
        if (el.parentNode !== home) home.append(el);
        const src = critter(p.kind); const img = el.querySelector('img'); if (img.getAttribute('src') !== src) { img.src = src; pop(img); }
        const tg = el.querySelector('.tag'); if (tg && tg.textContent !== p.name) { nameTag(tg, p.name); el.title = p.name; pop(tg); }   // a new name shows straight away
        el.style.opacity = p.on ? 1 : 0.35;
      });
    });
    fresh.forEach((el, i) => pop(el, Math.min(i, 12) * 50)); if (fresh.length) sfx.pop();
  };
}

// Something to look at or talk about. No clock and no answers.
function info(q) {
  const pics = q.images || []; const words = v.q.text || v.q.body;
  layer.append(h('div', { class: 'info' + (pics.length && words ? ' both' : '') },
    words && h('div', { class: 'infotext' }, v.q.text && enter(h('h1', { class: 'big', 'data-fit': `${v.q.body ? 16 : 34},${pics.length ? 6 : 7.4}` }, v.q.text), 80), v.q.body && enter(h('p', { 'data-fit': '29,3' }, v.q.body), 200)),
    pics.length > 0 && enter(photos(pics, words ? 42 : 88, 44), 260)));
}

// Tug-of-war for 2, 3 or 4 teams: a rope runs from each team to a knot in the middle.
// The knot slides toward whichever team got the most right, so two teams make one straight rope.
function tugOfWar(pull) {
  const n = pull.n; const turn = { 2: [180, 0], 3: [210, 330, 90], 4: [180, 270, 0, 90] }[n] || [180, 0];
  const ends = turn.map((a) => ({ x: Math.cos((a * Math.PI) / 180), y: Math.sin((a * Math.PI) / 180) }));
  const at = (d) => ({ left: 50 + d.x * 42 + '%', top: 50 + d.y * 38 + '%' });
  const svg = svgEl(`<svg class="ropes" aria-hidden="true" viewBox="0 0 100 100" preserveAspectRatio="none">${ends.map(() => '<line vector-effect="non-scaling-stroke"/>').join('')}</svg>`);
  const knot = h('i', { class: 'knot' });
  const chips = ends.map((d, t) => h('span', { class: 'chip big tugteam', style: { background: TEAM_COLORS[t], ...at(d) } }, pull.names[t], h('small', {}, pull.sizes[t])));
  const el = h('div', { class: 'tug n' + n }, svg, chips, knot);
  const update = (p) => {
    const mean = p.shares.reduce((a, b) => a + b, 0) / n; let x = 0; let y = 0;
    p.shares.forEach((s, t) => { x += (s - mean) * ends[t].x; y += (s - mean) * ends[t].y; });
    x *= 1.8; y *= 1.8; const len = Math.hypot(x, y); if (len > 1) { x /= len; y /= len; }      // a clear pull, but never onto a team's label
    const k = { x: 50 + x * 30, y: 50 + y * 14 }; knot.style.left = k.x + '%'; knot.style.top = k.y + '%';
    [...svg.children].forEach((l, t) => { l.setAttribute('x1', k.x); l.setAttribute('y1', k.y); l.setAttribute('x2', 50 + ends[t].x * 42); l.setAttribute('y2', 50 + ends[t].y * 38); });
    chips.forEach((c, t) => { c.querySelector('small').textContent = p.sizes[t]; c.classList.toggle('won', !!p.winners?.includes(t)); });
  };
  // At the reveal the winning team's label says so, or the knot says it's a tie.
  const done = (w) => { if (!w.length) { const tie = h('b', { class: 'tie big' }, "It's a tie"); tie.style.left = knot.style.left; tie.style.top = knot.style.top; el.append(enter(tie, 300)); } w.forEach((t) => chips[t].append(enter(h('b', { class: 'wins' }, 'wins!'), 300))); };
  update(pull);
  return { el, update, done };
}
function ready() {
  const spot = h('div', { class: 'count big' }); const left = Math.max(0, endAt - Date.now());
  layer.append(h('div', { class: 'center' }, enter(h('div', { class: 'big', style: { 'font-size': '3.4cqw' } }, `Question ${v.q.n} of ${v.q.of}: ${TYPES[v.q.type]}`)), spot, enter(h('div', { class: 'chip big' }, MODES[v.q.mode]), 100), v.q.type === 'tug' && v.pull && enter(h('div', { class: 'tugready' }, h('div', { class: 'big' }, v.pull.real ? 'Tug-of-war! Pull for your team' : 'Tug-of-war! Teams for this one'), h('div', { class: 'row' }, v.pull.names.map((nm, t) => h('span', { class: 'chip big', style: { background: TEAM_COLORS[t] } }, `${nm}: ${v.pull.sizes[t]}`)))), 200)));
  [3, 2, 1].forEach((n) => { const at = left - n * 1000; if (at > -700) later(Math.max(0, at), () => { const el = h('span', {}, n); spot.append(el); sfx.beep(); el.animate([{ opacity: 0, scale: 1.7 }, { opacity: 1, scale: 1, offset: 0.3, easing: 'linear' }, { opacity: 1, scale: 0.94, offset: 0.78, easing: 'ease-in' }, { opacity: 0, scale: 0.6 }], { duration: 1000, easing: EASE, fill: 'both' }).finished.then(() => el.remove(), () => {}); }); });
}
function bet() {
  const who = h('div', { class: 'big', style: { 'font-size': '3cqw' } });
  layer.append(h('div', { class: 'center' }, enter(h('div', { class: 'big', style: { 'font-size': '8cqw' } }, 'Bet your points!')), pop(timer(), 100), enter(h('div', { class: 'chip big' }, TYPES[v.q.type]), 180), who));
  refresh = () => { who.textContent = `${v.players.filter((p) => p.done).length} of ${v.players.filter((p) => p.on).length} bets in`; };
}

// ---------- the clock ----------
// The ring and the zoom are handed to the browser as one long animation, so they run smoothly by themselves.
const timer = () => h('div', { class: 'timer big' }, timerRing());
function runClock() {
  const t = layer.querySelector('.timer'); if (!t) return;
  const running = ['ask', 'bet'].includes(v.phase); const now = [v.phase, v.paused, v.total, Math.round((v.paused ? v.left : endAt) / 400)].join('|');
  t.classList.toggle('over', !running); if (now === timing) return; timing = now; lastSec = -1;
  const run = t.querySelector('.run'); run.getAnimations().forEach((a) => a.cancel()); if (!running) return;
  const part = Math.min(1, v.left / (v.total || 1)); const go = (el, frames) => { const a = el.animate(frames, { duration: Math.max(1, v.left), fill: 'both' }); if (v.paused) a.pause(); };
  go(run, [{ strokeDashoffset: 100 * (1 - part) }, { strokeDashoffset: 100 }]);
  const z = layer.querySelector('.zoomer'); if (z && v.phase === 'ask') { z.getAnimations().forEach((a) => a.cancel()); go(z, zoomFrames(Number(z.dataset.zoom) || 7, 1 - part)); }
}
// Zoom reveal: the picture zooms out at an even pace to the eye (each second takes away the same share),
// and is fully zoomed out once three quarters of the time is gone, so everyone gets a good look at the whole picture.
const ZOOM_DONE = 0.75;
function zoomFrames(zoom, from) {
  const at = (f) => Math.pow(zoom, 1 - Math.min(1, f / ZOOM_DONE));
  const frames = []; for (let k = 0; k <= 16; k++) { const f = from + ((1 - from) * k) / 16; frames.push({ offset: k / 16, transform: `scale(${at(f).toFixed(4)})` }); }
  return frames;
}
setInterval(() => {
  const t = layer.querySelector('.timer'); if (!t || !v || !['ask', 'bet'].includes(v.phase)) return;
  const sec = Math.ceil((v.paused ? v.left : Math.max(0, endAt - Date.now())) / 1000); if (sec === lastSec) return;
  const n = t.lastChild; n.textContent = sec; t.classList.toggle('hurry', sec <= 5);
  if (sec <= 5 && lastSec > 0 && !v.paused) { play(n, [{ scale: 1.35 }, { scale: 1 }], 400); if (!clip || clip.paused) sfx.tick(); }
  lastSec = sec;
}, 50);

// ---------- a question, from start to answer ----------
function question(q) {
  const p = v.q; const choice = CHOICE.includes(p.type); const order = p.type === 'puzzle' || p.type === 'ranking'; const pics = NO_SLIDE_PHOTOS.includes(p.type) ? [] : q.images || []; const posting = p.type === 'wordcloud' || p.type === 'qa';
  const count = h('span', { class: 'counter' });
  // Two spots: "main" stays put (picture, slider, list), and "foot" holds messages that change.
  if (pics.length) layer.classList.add(choice ? 'picstrip' : 'picabove'); else if (p.type === 'wordcloud') layer.classList.add('clouding');     // a word cloud gets the whole middle
  const main = h('div', { class: 'main' }); const foot = h('div', { class: 'foot' }); const mid = h('div', { class: 'mid ' + (choice ? 'strip' : 'tall') }, main, foot);
  layer.append(h('div', { class: 'ask' }, enter(h('h1', { class: 'qtext big', 'data-fit': pics.length || p.type === 'wordcloud' ? '10.4,5' : '16.4,6.2' }, p.text)), pop(timer(), 150)), mid, count);
  if (pics.length) { const set = photos(pics, choice ? (p.type === 'sound' || p.type === 'tug' ? 50 : 88) : 88, choice ? 22.6 : 14); if (choice) { main.append(set); } else mid.prepend(set); enter(set, 160); }
  const tell = (...kids) => { [...foot.children].forEach((x) => leave(x, 200)); const el = h('div', { class: 'says' }, kids); foot.append(el); enter(el, 120, 14); };
  const faces = (n) => h('div', { class: 'faces' }, v.players.filter((x) => x.on).slice(0, n).map((x, i) => { const ok = x.mark > 0; return pop(h('div', {}, h('img', { class: 'react ' + (ok ? 'dance' : 'sulk'), src: critter(x.kind, ok ? 'cheer' : 'sulk'), alt: `${x.name} ${ok ? 'got it' : 'missed it'}` })), 250 + i * 60); }));
  const answer = (i, text, ...more) => h('div', { class: `ans c${i}${text.length > 34 ? ' long' : ''}` }, badge(i), h('span', { class: 'tx' }, h('span', { 'data-fit': `${choice ? (pics.length ? 4.4 : 5.4) : pics.length ? 4.2 : 5.8},${choice ? 2.8 : 3}`, style: { display: 'block' } }, text)), more);
  const on = {};                                               // what happens at each phase
  let tugFlag = null; const flag0 = () => tugFlag;

  if (choice) {
    const boxes = p.opts.map((o, i) => enter(answer(i, o), 200 + i * 80)); layer.append(h('div', { class: 'answers' }, boxes));
    let flag = null;
    if (p.type === 'tug') {
      if (v.pull) { flag = tugFlag = tugOfWar(v.pull); main.append(enter(flag.el, 150)); refresh = () => v.pull && flag.update(v.pull); }
      else later(300, () => tell(h('div', { class: 'chip big' }, 'Not enough players for teams, so this one counts as a normal question')));
    }
    on.ask = () => { if (p.type !== 'sound') return; clip = new Audio(q.sound); const go = () => { clip.currentTime = 0; clip.play().catch(() => {}); }; go(); tell(h('button', { type: 'button', class: 'btn gold big', style: { 'font-size': '2.4cqw', padding: '1cqw 2cqw' }, onclick: go }, 'Play it again')); };
    on.drum = () => { clip?.pause(); if (!flag) tell(h('div', { class: 'wait big breathe' }, 'And the answer is…')); boxes.forEach((b) => b.classList.add('hold')); };
    on.reveal = () => {
      const r = v.result; const scored = r.right.length > 0; if (pics.length) mid.classList.add('split');
      boxes.forEach((b, i) => {
        const win = r.right.includes(i); b.classList.remove('hold'); leave(b.querySelector('.shape'), 200); b.classList.add('done'); if (scored) b.classList.add(win ? 'win' : 'dim');
        if (win) { play(b, [{ scale: 1 }, { scale: 1.05, offset: 0.35 }, { scale: 1 }], 650); b.append(pop(tickMark(), 120)); }
        const n = h('span', { class: 'votes' }, 0); b.append(n); enter(n, 200, 0); countUp(n, 0, r.votes[i], 700, Math.round);
      });
      if (flag) { flag.update(v.pull); const w = v.pull.winners || []; flag.done(w); } else tell(scored ? faces(9) : h('div', { class: 'chip big' }, `${r.count} votes`));
    };
  } else if (p.type === 'zoom' || p.type === 'pin') {
    const ratio = q.ratio || 1.5; const w = Math.min(pics.length ? 52 : 88, (pics.length ? 19 : 30) * ratio); const img = h('img', { src: q.pic, alt: 'Question picture', class: p.type === 'zoom' ? 'zoomer' : '', 'data-zoom': q.zoom });
    const pic = h('div', { class: 'picbox', style: { width: w + 'cqw', height: w / ratio + 'cqw' } }, img); main.append(pic); enter(pic, 200);
    on.drum = () => { const s = getComputedStyle(img).transform; img.getAnimations().forEach((a) => a.cancel()); if (p.type === 'zoom') play(img, [{ transform: s }, { transform: 'none' }], 900); pic.classList.add('small'); tell(h('div', { class: 'wait big breathe' }, 'And the answer is…')); };
    on.reveal = () => {
      const r = v.result; pic.classList.add('small');
      if (p.type === 'pin') { r.pins.forEach((a, i) => pic.append(pop(h('span', { class: 'pin', style: { left: a.x + '%', top: a.y + '%' } }), Math.min(i * 40, 700)))); pic.append(pop(h('span', { class: 'ring', style: { left: r.x + '%', top: r.y + '%', width: r.r * 2 + '%', 'aspect-ratio': '1' } }), 500)); }
      const words = p.type === 'zoom' && r.answer.slice(0, 2).join(' / '); tell(words && pop(h('div', { class: 'chip big', style: { 'font-size': words.length > 24 ? '2.2cqw' : '3.4cqw' } }, words), 150), faces(words ? 5 : 8));
    };
  } else if (TYPED.includes(p.type)) {
    const hold = h('div', { class: 'says' }, h('div', { class: 'wait big' }, 'Type your answer')); main.append(enter(hold, 200));
    on.drum = () => { leave(hold.firstChild); later(200, () => hold.append(enter(h('div', { class: 'wait big breathe' }, 'And the answer is…')))); };
    on.reveal = () => { const r = v.result; hold.replaceChildren(pop(h('div', { class: 'chip big', style: { padding: '1.4cqw 2.4cqw', 'max-width': '100%' } }, h('div', { 'data-fit': '14,6', style: { 'overflow-wrap': 'anywhere' } }, r.answer.slice(0, 3).join(' / '))))); tell(faces(9)); };
  } else if (p.type === 'slider') {
    const pos = (x) => ((x - p.min) / (p.max - p.min)) * 100 + '%'; const line = h('div', { class: 'sliderbar' }); main.append(enter(h('div', { class: 'slide big' }, p.min, line, p.max), 200));
    on.drum = () => tell(h('div', { class: 'wait big breathe' }, 'And the answer is…'));
    on.reveal = () => { const r = v.result; if (r.room) { const span = p.max - p.min; line.append(enter(h('span', { class: 'band', style: { left: Math.max(0, ((r.answer - r.room - p.min) / span) * 100) + '%', right: Math.max(0, 100 - ((r.answer + r.room - p.min) / span) * 100) + '%' } }), 150)); } r.dots.forEach((d, i) => line.append(pop(h('i', { style: { left: pos(d) } }), Math.min(i * 40, 700)))); const b = h('b', { class: 'big', style: { left: pos(r.answer) } }, r.answer); line.append(b); play(b, [{ opacity: 0, translate: '-50% -80%' }, { opacity: 1, translate: '-50% 0' }], 600, { delay: 350, easing: SPRING }); tell(faces(9)); };
  } else if (order) {
    const rows = p.opts.map((o, i) => enter(answer(i, o), 180 + i * 80)); const list = h('div', { class: 'list' }, rows); main.append(list);
    on.drum = () => rows.forEach((b) => b.classList.add('hold'));
    on.reveal = () => {                                        // the rows slide into the right order
      const r = v.result; const want = p.type === 'puzzle' ? r.order.map((text) => ({ text })) : r.order; const free = new Set(rows);
      rows.forEach((b) => b.classList.remove('hold'));
      glide(() => rows, () => want.forEach((x) => { const row = [...free].find((b) => b.querySelector('.tx').textContent === x.text); free.delete(row); list.append(row); if (x.points !== undefined) { const n = h('span', { class: 'votes' }); row.append(n); countUp(n, 0, x.points, 800, Math.round); } }), 900);
    };
  } else if (p.type === 'match') {
    const left = p.prompts.map((x, i) => enter(h('div', { class: 'prompt' }, x.pic ? h('img', { src: usable(q)[i].pic, alt: '' }) : null, x.text && h('span', { class: 'tx' }, h('span', { 'data-fit': pics.length ? '4.2,2.6' : '5.8,3', style: { display: 'block' } }, x.text))), 160 + i * 80));
    const rows = p.opts.map((o, i) => enter(answer(i, o), 240 + i * 80)); const links = left.map(() => h('i')); const list = h('div', { class: 'list' }, rows);
    main.append(h('div', { class: 'pairs' }, h('div', { class: 'list' }, left), h('div', { class: 'joins' }, links), list));
    on.drum = () => rows.forEach((b) => b.classList.add('hold'));
    on.reveal = () => {                                        // each answer slides across from its partner, then they join up
      const free = new Set(rows); rows.forEach((b) => b.classList.remove('hold'));
      glide(() => rows, () => v.result.order.forEach((text) => { const row = [...free].find((b) => b.querySelector('.tx').textContent === text); free.delete(row); list.append(row); }), 900);
      links.forEach((x, i) => { x.classList.add('on'); play(x, [{ transform: 'scaleX(0)' }, { transform: 'scaleX(1)' }], 400, { delay: 800 + i * 110 }); });
    };
  } else if (p.type === 'scale') {
    const hold = h('div', { class: 'says' }, h('div', { class: 'wait big' }, `1 is "${p.opts[0]}", 5 is "${p.opts[1]}"`)); main.append(enter(hold, 200));
    on.reveal = () => { const r = v.result; const top = Math.max(1, ...r.votes); leave(hold); main.append(h('div', { class: 'bars big' }, r.votes.map((n, i) => { const bar = h('i', { style: { height: (n / top) * (pics.length ? 11 : 19) + 'cqw' } }); const num = h('span', {}, n); play(bar, [{ transform: 'scaleY(0)' }, { transform: 'scaleY(1)' }], 800, { delay: i * 70 }); return h('div', {}, enter(num, 500 + i * 70, 0), bar, i + 1, h('small', {}, i === 0 ? p.opts[0] : i === 4 ? p.opts[1] : '')); }))); };
  } else posts(main, p.type);

  // After the drumroll: the results screen takes over below the question (word clouds and audience questions keep their board).
  if (!posting) on.reveal = () => {
    if (flag0()) flag0().update(v.pull);
    layer.classList.add('resulting'); const qt = layer.querySelector('.qtext'); qt.dataset.fit = '10.4,5'; fit(qt, 10.4, 5);
    [mid, count, layer.querySelector('.answers')].forEach((x) => x && leave(x, 220));
    later(160, () => { const el = resultsScreen(layer, p, q, v.result); layer.append(el); fitResults(el); });
  };
  const inner = refresh;
  refresh = () => { inner(); count.textContent = v.phase !== 'ask' ? '' : `${v.players.filter((x) => x.done).length} of ${v.players.filter((x) => x.on).length} ${posting ? 'have sent one' : 'answered'}`; };
  step = () => {
    if (v.phase === 'drum') sfx.drum(Math.max(0.5, v.left / 1000));
    if (v.phase === 'reveal') { if (p.scored) { sfx.crash(); if (v.players.some((x) => x.mark > 0)) sfx.chime(); else sfx.sad(); } }
    on[v.phase]?.();
  };
  step();
}

const usable = (q) => q.prompts.filter((x, i) => q.opts[i].trim() && (x.text.trim() || x.pic));      // the finished pairs, as the server counts them

// Word cloud and audience questions. Click one to take it off the screen.
function posts(main, type) {
  const hint = h('div', { class: 'says' }, h('div', { class: 'wait big' }, 'Send yours now')); const board = h('div', { class: type === 'qa' ? 'list' : 'cloud big' }); main.append(hint, board); if (type !== 'qa') board.append(cloudShape());
  const items = new Map(); let sig = ''; const hide = (ids) => ids.forEach((post) => send('post', { post, ok: false }));
  const more = h('button', { type: 'button', class: 'btn cloudmore', hidden: true }); if (type !== 'qa') main.append(more);
  refresh = () => {
    const now = v.phase + JSON.stringify(v.posts); if (now === sig) return; sig = now;
    const ok = v.posts.filter((x) => x.ok); hint.hidden = ok.length > 0; board.querySelector('.cloudshape')?.classList.toggle('on', ok.length > 0); if (v.phase !== 'ask') hint.firstChild.textContent = 'Nothing was sent';
    if (type === 'qa') {
      const all = ok.slice().sort((a, b) => b.votes - a.votes).slice(0, 5).map((x) => ({ key: x.id, text: x.text, ids: [x.id], votes: x.votes })); const fresh = [];
      glide(() => items.values(), () => {
        const keep = new Set(all.map((x) => x.key)); for (const [k, el] of items) if (!keep.has(k)) { el.remove(); items.delete(k); }
        all.forEach((x) => { let el = items.get(x.key); if (!el) { el = h('button', { type: 'button', class: 'post', title: 'Click to remove' }, h('span', {}, x.text), h('b')); items.set(x.key, el); fresh.push(el); } el.onclick = () => hide(x.ids); el.lastChild.textContent = x.votes; board.append(el); });
      });
      fresh.forEach((el) => pop(el)); return;
    }
    // Word cloud: the same word from different people counts once, bigger the more it was sent.
    const words = new Map(); ok.forEach((x) => { const k = x.text.trim().toLowerCase(); const w = words.get(k) || { key: k, text: x.text.trim(), ids: [] }; w.ids.push(x.id); words.set(k, w); });
    const every = [...words.values()].sort((a, b) => b.ids.length - a.ids.length || a.key.localeCompare(b.key)); const shown = every.slice(0, CLOUD_MOST);
    const keep = new Set(shown.map((x) => x.key)); for (const [k, el] of items) if (!keep.has(k)) { el.remove(); items.delete(k); }
    const fresh = [];
    shown.forEach((x) => { let el = items.get(x.key); if (!el) { el = h('button', { type: 'button', class: 'k' + (hash(x.key) % 4), title: 'Click to remove' }, x.text); items.set(x.key, el); board.append(el); fresh.push(el); } el.onclick = () => hide(x.ids); el.dataset.n = x.ids.length; });
    layoutCloud(board, shown.map((x) => ({ el: items.get(x.key), n: x.ids.length, key: x.key })));
    fresh.forEach((el) => pop(el));
    more.hidden = every.length <= CLOUD_MOST; more.textContent = `See all ${every.length} words`;
    more.onclick = () => seeAll(layer, `All ${every.length} words`, `${v.q.text} Most sent first.`, every.map((x) => ({ t: x.text, n: x.ids.length })));
  };
}
const CLOUD_MOST = 60;                                         // more than this and the rest go behind "See all words"
const hash = (s) => [...s].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7);
// Packs the words into a cloud shape: biggest first in the middle, the rest spiralling outward without touching.
// Every word stays upright. The shape is a few overlapping bubbles with a flat bottom, stretched to fit the space,
// so nothing ever hangs below it. If the words don't all fit, everything shrinks a little and tries again.
const PUFFS = [[0.5, 0.5, 0.33], [0.31, 0.6, 0.23], [0.69, 0.6, 0.23], [0.15, 0.72, 0.15], [0.85, 0.72, 0.15], [0.37, 0.36, 0.21], [0.62, 0.31, 0.24]];   // x, y, size, as shares of the space
const FLOOR = 0.9;                                             // the flat bottom of the cloud
const inCloud = (u, v) => u >= 0 && u <= 1 && v >= 0.02 && v <= FLOOR && PUFFS.some(([x, y, r]) => ((u - x) / r) ** 2 + ((v - y) / (r * 1.35)) ** 2 <= 1);
// The soft cloud behind the words, drawn from the same bubbles the words are packed into.
function cloudShape() {
  const NS = 'http://www.w3.org/2000/svg'; const svg = document.createElementNS(NS, 'svg'); svg.setAttribute('viewBox', '0 0 100 100'); svg.setAttribute('preserveAspectRatio', 'none'); svg.setAttribute('class', 'cloudshape'); svg.setAttribute('aria-hidden', 'true');
  const clip = document.createElementNS(NS, 'clipPath'); clip.id = 'cloudfloor'; const r = document.createElementNS(NS, 'rect'); Object.entries({ x: -5, y: -5, width: 110, height: FLOOR * 100 + 5 + 2 }).forEach(([k, v]) => r.setAttribute(k, v)); clip.append(r);
  const g = document.createElementNS(NS, 'g'); g.setAttribute('clip-path', 'url(#cloudfloor)');
  PUFFS.forEach(([x, y, s]) => { const e = document.createElementNS(NS, 'ellipse'); Object.entries({ cx: x * 100, cy: y * 100, rx: s * 100 + 2, ry: s * 135 + 3 }).forEach(([k, v]) => e.setAttribute(k, v)); g.append(e); });
  svg.append(clip, g); return svg;
}
// The soft cloud behind is stretched to hug the words, so a few words get a small cloud and many words a big one.
function hug(board, boxes, W, H) {
  const svg = board.querySelector('.cloudshape'); if (!svg || !boxes.length) return;
  const l = Math.min(...boxes.map((b) => b.l)); const r = Math.max(...boxes.map((b) => b.r)); const t = Math.min(...boxes.map((b) => b.t)); const b = Math.max(...boxes.map((x) => x.b));
  const w = (r - l) / 0.86; const hh = (b - t) / 0.78;      // the words fill the middle of the cloud, with room for its bumps
  Object.assign(svg.style, { left: ((l + r) / 2 - w / 2) / W * 100 + '%', width: w / W * 100 + '%', top: (b + hh * 0.06 - hh * FLOOR) / H * 100 + '%', height: hh / H * 100 + '%' });
}
function layoutCloud(board, list) {
  const W = board.clientWidth; const H = board.clientHeight; const stage = board.closest('.stage'); if (!W || !H || !stage) return;
  const cq = stage.clientWidth / 100; const counts = list.map((x) => x.n); const most = Math.max(1, ...counts); const least = Math.min(...counts, most);
  const same = most === least; const base = same ? (list.length <= 12 ? 4.2 : list.length <= 30 ? 3.2 : 2.4) : 0;
  const fits = (b) => [[b.l, b.t], [b.r, b.t], [b.l, b.b], [b.r, b.b], [(b.l + b.r) / 2, b.t], [(b.l + b.r) / 2, b.b]].every(([x, y]) => inCloud(x / W, y / H));
  const mid = { x: W / 2, y: H * 0.54 };
  for (let scale = same ? 1 : 1.7, tries = 0; tries < 12; tries++, scale *= 0.9) {          // start big and shrink until everything fits, so the cloud fills its shape
    const placed = []; let all = true;
    for (const x of list) {
      const size = Math.min(8.5, (same ? base : 1.8 + 6.2 * Math.sqrt((x.n - least) / (most - least))) * scale);   // never giant, even with only a few words
      const was = x.el.style.fontSize; x.el.style.transition = 'none'; x.el.style.transform = 'none'; x.el.style.fontSize = size + 'cqw';
      const w0 = x.el.offsetWidth; const h0 = x.el.offsetHeight; x.size = size + 'cqw';      // measured at the final size, then it eases there
      x.el.style.fontSize = was; void x.el.offsetWidth; x.el.style.transition = ''; const bw = w0 + 0.4 * cq + h0 * 0.22; const bh = h0 * 0.9 + 0.3 * cq;   // a little more room side to side, so words never read as one
      let spot = null;
      for (let t = 0; t < 900 && !spot; t += 0.1) {
        const r = 0.35 * cq * t; const cx = mid.x + r * Math.cos(t) * (W / H) * 0.9; const cy = mid.y + r * Math.sin(t) * 0.9;     // a spiral the shape of the space
        if (r * (W / H) > W) break;
        const box = { l: cx - bw / 2, t: cy - bh / 2, r: cx + bw / 2, b: cy + bh / 2 };
        if (!fits(box)) continue;
        if (!placed.some((o) => box.l < o.r && box.r > o.l && box.t < o.b && box.b > o.t)) spot = { box, cx, cy };
      }
      if (!spot) { all = false; break; }
      placed.push(spot.box); x.spot = { left: spot.cx - w0 / 2, top: spot.cy - h0 / 2 };
    }
    if (all || tries === 11) { hug(board, placed, W, H); list.forEach((x) => { x.el.hidden = !x.spot; if (x.spot) { x.el.style.left = (x.spot.left / W) * 100 + '%'; x.el.style.top = (x.spot.top / H) * 100 + '%'; x.el.style.fontSize = x.size; } x.spot = null; }); return; }
    list.forEach((x) => { x.spot = null; });
  }
}

// Everyone starts in their old place, then the rows glide into the new order while the points count up.
function scores() {
  const title = h('div', { class: 'headline big' }); const table = h('div', { class: 'table' }); layer.append(enter(title), table);
  const build = (animate) => {
    const teams = v.teams && showTeams; title.textContent = teams ? 'Team scores' : 'Scores';
    const all = teams ? v.teamScores.map((t) => ({ name: t.name, score: t.score, prev: t.prev, kind: v.players.find((p) => p.team === t.team)?.kind })) : v.players;
    const top = all.slice().sort((a, b) => b.score - a.score).slice(0, 6); const old = all.slice().sort((a, b) => b.prev - a.prev); const most = Math.max(1, ...all.map((p) => p.score));
    const rows = top.map((p, i) => {
      const place = h('span'); const bar = h('i'); const sc = h('span', { class: 'sc' });
      const inner = h('div', { class: 'cells' }, place, p.kind ? h('img', { src: critter(p.kind, p.gain > 0 ? 'cheer' : 'happy'), alt: '' }) : h('span'), h('div', { class: 'nm' }, h('span', {}, p.name), !teams && p.streak >= 3 && flame()), h('div', { class: 'track' }, bar), sc); const el = h('div', { class: 'line' }, inner);
      const put = (k, score) => { el.style.transform = `translateY(${k * 6.7}cqw)`; el.style.opacity = k > 5 ? 0 : 1; place.textContent = k + 1; bar.style.transform = `scaleX(${Math.min(1, score / most)})`; el.classList.toggle('first', k === 0); };
      const from = Math.min(6, old.indexOf(p)); return { el, inner, from, before: () => { put(from, p.prev); sc.textContent = fmt(p.prev); }, after: (slow) => { put(i, p.score); if (slow) countUp(sc, p.prev, p.score, 1100, fmt); else sc.textContent = fmt(p.score); } };
    });
    table.replaceChildren(...rows.map((x) => x.el));
    if (!animate) return rows.forEach((x) => x.after());
    rows.forEach((x) => { x.before(); enter(x.inner, 80 + x.from * 60); }); later(1100, () => { if (rows[0]?.el.isConnected) { rows.forEach((x) => x.after(true)); sfx.chime(); } });
  };
  const state = () => showTeams + JSON.stringify(v.players.map((p) => p.score)); let was = state(); build(true);
  refresh = () => { if (state() !== was) { was = state(); build(false); } };
}

// Third, second, then first: each block rises to its own drumroll.
// Everyone else stands in front and can join in from their phone.
function podium(_, first) {
  const teams = v.teams > 0; const list = (teams ? v.teamScores.slice().sort((a, b) => b.score - a.score) : v.players).slice(0, 3);
  const title = h('div', { class: 'headline big' }); const sun = rays();
  const steps = [1, 0, 2].map((k) => {
    const p = list[k]; if (!p) return { k, el: h('div') };
    const stars = teams ? v.players.filter((x) => x.team === p.team).slice(0, 4) : [p];
    const who = h('div', { class: `who n${stars.length}` }, stars.map((x) => { const el = guy(x, teams); el.querySelector('img').src = critter(x.kind, 'cheer'); return el; }));
    const el = h('div', { class: `place down p${k}` }, who, h('div', { class: 'step big' }, h('div', { class: 'pl' }, k + 1), h('div', { class: 'nm', style: { '--k': Math.min(1, 9 / Math.max(1, p.name.length)).toFixed(2) } }, p.name), h('div', { class: 'pts' }, `${fmt(p.score)} points`)));
    return { k, stars, el, show: () => { el.classList.remove('down'); if (!first) play(el, [{ translate: '0 115%' }, { translate: '0 0' }], 900, { easing: 'cubic-bezier(.2, 1.12, .4, 1)' }); } };
  });
  const up = new Set(steps.flatMap((s) => (s.stars || []).map((x) => x.id))); const others = v.players.filter((p) => !up.has(p.id)); const rest = others.slice(0, 26);
  layer.append(sun, title, h('div', { class: 'podium' }, steps.map((s) => s.el)), h('div', { class: 'audience', style: { '--w': Math.min(6.4, 88 / Math.max(1, rest.length)) + 'cqw' } }, rest.map((p, i) => pop(guy(p, rest.length < 19), i * 40)), others.length > rest.length && h('b', { class: 'more' }, `+${others.length - rest.length}`)));
  const by = (k) => steps.find((s) => s.k === k); const names = ['And the winner is…', 'In second place…', 'In third place…']; const say = (t) => { title.textContent = t; enter(title, 0, 12); };
  const finish = () => { say(list.length ? `${list[0].name} wins!` : 'Thanks for playing!'); sun.classList.add('on'); sun.after(confetti()); };
  if (first) { steps.forEach((s) => s.show?.()); return finish(); }
  let at = 300;
  for (let k = list.length - 1; k >= 0; k--) {
    later(at, () => { say(names[k]); sfx.drum(1.9); }); at += 2000;
    later(at, () => { by(k).show(); if (k) { sfx.crash(); sfx.chime(); } else { finish(); sfx.fanfare(); later(2200, () => { if (sound) music(true); }); } }); at += k ? 900 : 0;
  }
  if (!list.length) finish();
}

// ---------- the bar under the stage ----------
const btn = (label, onclick, cls = '', more = {}) => h('button', { type: 'button', class: 'btn ' + cls, onclick, ...more }, label);
let barNow = '';
function drawControls() {
  // Only redraw the buttons when one of them really changes, so a click never gets lost.
  const sig = JSON.stringify([v.phase, v.q?.n, v.teams, v.paused, v.remote, sound, showTeams, !v.players.length, (v.posts || []).filter((x) => !x.ok).length]); if (sig === barNow) return; barNow = sig;
  const p = v.phase; const label = { lobby: 'Start game', ready: 'Get ready…', bet: 'Close bets', ask: ['wordcloud', 'qa'].includes(v.q?.type) ? 'Finish' : 'Show answer', drum: 'Drumroll…', reveal: v.q?.mode !== 'fun' ? 'Scores' : v.q?.last ? 'Podium' : 'Next question', info: v.q?.last ? 'Podium' : 'Next', scores: v.q?.last ? 'Podium' : 'Next question', podium: 'Play again' }[p];
  const waiting = (v.posts || []).filter((x) => !x.ok).length;
  const focused = document.activeElement?.closest('.controls') ? document.activeElement.textContent : null;
  controls.replaceChildren(...[
    btn(label, () => (p === 'podium' ? send('again') : send('next', { phase: p })), 'gold', { disabled: p === 'ready' || p === 'drum' || (p === 'lobby' && !v.players.length) }),
    p === 'lobby' && [btn('Solo', () => send('teams', { n: 0 }), '', { 'aria-pressed': !v.teams }), [2, 3, 4].map((n) => btn(`${n} teams`, () => send('teams', { n }), '', { 'aria-pressed': v.teams === n })), v.teams > 0 && btn('Shuffle', () => send('shuffle'))],
    (p === 'ask' || p === 'bet') && btn(v.paused ? 'Resume' : 'Pause', () => send('pause')), p === 'ask' && btn('+10 sec', () => send('more')),
    !['lobby', 'podium'].includes(p) && btn('Skip', () => send('skip')),
    waiting > 0 && btn(`Check ${waiting} waiting`, review, 'gold'),
    p === 'scores' && v.teams > 0 && btn(showTeams ? 'Show players' : 'Show teams', () => { showTeams = !showTeams; draw(); }),
    h('span', { class: 'space' }),
    btn(v.remote ? 'Remote is on' : 'Phone remote', remote),
    btn(sound ? 'Sound on' : 'Sound off', () => { sound = !sound; store.set('quizcorps-sound', sound); soundOn(sound); if (sound && p === 'lobby') music(true); drawControls(); }, '', { 'aria-pressed': sound }),
    document.documentElement.requestFullscreen && btn('Full screen', () => (document.fullscreenElement ? document.exitFullscreen() : document.documentElement.requestFullscreen().catch(() => {}))),
    btn(p === 'lobby' || p === 'podium' ? 'Close game' : 'End game', () => confirmEnd(p))
  ].flat(3).filter(Boolean));
  if (focused) [...controls.querySelectorAll('button')].find((b) => b.textContent === focused)?.focus();
}
function popup(...kids) { box.replaceChildren(...kids.flat().filter(Boolean)); if (!box.open) box.showModal(); }
const closeBtn = (label = 'Close') => btn(label, () => box.close());
function confirmEnd(p) {
  const over = p === 'lobby' || p === 'podium';
  popup(h('h2', { class: 'big' }, over ? 'Close this game?' : 'End the game now?'), h('p', {}, over ? 'Everyone will be sent back to the join page. Your quiz stays open in the editor.' : "You'll go straight to the podium with the scores so far."),
    h('div', { class: 'row' }, btn(over ? 'Close game' : 'End game', () => { box.close(); if (over) { session.set(null); send('close'); setTimeout(() => { location.href = '/create'; }, 150); } else send('end'); }, 'gold'), closeBtn('Keep playing')));
}
function remote() {
  const s = session.get(); const path = `/remote?code=${s.code}&key=${s.key}`;
  popup(h('h2', { class: 'big' }, 'Use your phone as a remote'), h('p', {}, 'Scan this with your own phone. Anyone who scans it can control the game, so do it before the projector is on.'), h('img', { class: 'qr', src: `/qr?path=${encodeURIComponent(path)}`, alt: 'QR code for the remote' }), h('div', { class: 'row' }, closeBtn()));
}
function person(id) {
  const p = v.players.find((x) => x.id === id); if (!p) return;
  popup(h('h2', { class: 'big' }, p.name), h('div', { class: 'row' }, v.teams > 0 && btn('Move to next team', () => { box.close(); send('move', { id }); }), btn('Remove from game', () => { box.close(); send('kick', { id }); }), closeBtn()));
}
function review() {
  const x = v.posts.filter((y) => !y.ok); if (!x.length) { if (box.open) box.close(); return; }
  popup(h('h2', { class: 'big' }, 'Waiting for your OK'), h('div', { class: 'review' }, x.map((y) => h('div', {}, h('span', {}, y.text), btn('Show', () => { send('post', { post: y.id, ok: true }); setTimeout(review, 200); }, 'gold'), btn('Remove', () => { send('post', { post: y.id, ok: false }); setTimeout(review, 200); })))), h('div', { class: 'row' }, closeBtn()));
}
