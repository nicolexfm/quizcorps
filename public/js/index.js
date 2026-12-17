// The page players use: join a game and play it on a phone, tablet or computer.
// Quizzes are made at /create, and nothing here links to it.
import { h, $, fmt, ordinal, store, connect, stayAwake } from './util.js';
import { TEAM_COLORS } from './types.js';
import { KINDS, COATS, EXTRAS, critter, randomCritter } from './critters.js';
import { answerPad } from './pads.js';
import { logo, wall, badge } from './stage.js';
import { play, enter, pop, leave as fadeOut } from './motion.js';

const app = $('#app');
const SAVED = 'quizcorps-player';                      // remembers the game, so this browser can always get back in
const MOVES = [['jump', 'Jump', 'M12 20V5M5 11L12 4L19 11'], ['spin', 'Spin', 'M20 12A8 8 0 1 1 17 5.8M17 2V6.5H12.5'], ['shake', 'Shake', 'M4 12H20M8 7L3 12L8 17M16 7L21 12L16 17'], ['confetti', 'Confetti', 'M4 20L9 8L16 15ZM14 5V3M18 9L20 7M19 13H21']];
let net = null; let v = null; let shown = ''; let picture = ''; let endAt = 0; let unsent = null; let note = ''; let editing = null; let tapped = 0; let timing = ''; let wait = null; let mine = null;

function banner(text, ...more) { $('.lost')?.remove(); if (text) document.body.append(h('div', { class: 'lost', role: 'status' }, text, ...more)); }

// Swap what's on screen: the old fades away while the new glides in.
function show(el) {
  const old = [...app.children]; old.forEach((x) => { x.style.top = -scrollY + 'px'; x.classList.add('old'); x.inert = true; fadeOut(x, 200); });
  scrollTo(0, 0); app.append(el); if (old.length) enter(el, 40, 14);
}

// ---------- joining ----------
function home(error) {
  net?.stop(); net = null; v = null; shown = ''; unsent = null; banner(''); document.body.className = ''; delete document.body.dataset.color;
  const code = new URLSearchParams(location.search).get('code') || '';
  const codeBox = h('input', { class: 'typebox code', inputmode: 'numeric', autocomplete: 'off', maxlength: 7, value: code, placeholder: '123456', required: true });
  const nameBox = h('input', { class: 'typebox', autocomplete: 'off', maxlength: 14, value: store.get('quizcorps-name') || '', required: true });
  editing = null; show(h('div', { class: 'home' }, h('h1', { class: 'big brand' }, logo()),
    h('form', { onsubmit: (e) => { e.preventDefault(); store.set('quizcorps-name', nameBox.value.trim()); join({ code: codeBox.value.replace(/\D/g, ''), name: nameBox.value.trim() }); } },
      error && h('div', { class: 'err', role: 'alert' }, error),
      h('label', {}, 'Game code', codeBox), h('label', {}, 'Your name', nameBox), h('button', { class: 'send big' }, 'Join'))));
  (code ? nameBox : codeBox).focus();
}

// Same name as someone who dropped out: is it them?
function askSame(m, who) {
  net.stop(); net = null;
  show(h('div', { class: 'home' }, h('h1', { class: 'big', style: { 'font-size': '40px' } }, `Are you the ${m.name} who was already playing?`), h('p', {}, `They had ${fmt(m.score)} points.`),
    h('button', { type: 'button', class: 'send big', onclick: () => join({ ...who, same: true }) }, "Yes, that's me"), h('button', { type: 'button', class: 'btn', onclick: () => join({ ...who, same: false }) }, "No, I'm new")));
}

function join(who) {
  let token = who.token; const code = who.code; let same = who.same; let seen = who.at || 0; let tries = 0;
  const newHere = !store.get('quizcorps-kind')?.includes?.('.'); if (newHere) store.set('quizcorps-kind', randomCritter());
  net?.stop(); shown = '';
  net = connect({
    hello: () => ({ t: 'join', code, name: who.name, token, same, kind: store.get('quizcorps-kind') }),
    onStatus: (ok) => { if (ok) { tries = 0; banner(''); } else if (v || token) { tries++; banner(tries > 2 ? 'Still trying to reconnect. Check your Wi-Fi.' : 'Reconnecting…', tries > 2 && h('button', { type: 'button', class: 'btn', onclick: () => { store.set(SAVED, null); home(); } }, 'Leave')); } },
    onMessage: (m) => {
      if (m.t === 'joined') { token = m.token; same = undefined; seen = Date.now(); who.name = m.name; store.set(SAVED, { code, token, name: m.name, at: seen }); stayAwake(); if (newHere && !who.token) editing = store.get('quizcorps-kind'); if (m.late !== null) note = m.late ? `You're in! You start with ${fmt(m.late)} points, level with last place.` : "You're in! Jump right in."; }
      if (m.t === 'same') askSame(m, who);
      if (m.t === 'error') home(m.text);
      if (m.t === 'gone') {
        // The server may just have restarted. The big screen brings the game back, so keep trying for a while.
        if (m.why === 'nogame' && token && Date.now() - seen < 3 * 60000) return 'retry';
        if (m.why === 'moved') { v = null; banner(''); show(h('div', { class: 'home' }, h('p', {}, m.text), h('button', { type: 'button', class: 'send big', onclick: () => join({ code, token, name: who.name, at: Date.now() }) }, 'Play here instead'))); return; }
        store.set(SAVED, null); home(who.quiet && !v ? '' : m.text);
      }
      if (m.t === 'picture') { picture = m.src; shown = ''; if (v) draw(); }
      if (m.t === 'state') {
        v = m; seen = Date.now(); endAt = Date.now() + m.left; store.set(SAVED, { code, token, name: who.name, at: seen });
        if (unsent) { const u = unsent; unsent = null; if (m.phase === (u.t === 'bet' ? 'bet' : 'ask') && m.q.n === u.n && !m.me.done) sendNow(u); }
        draw();
      }
    }
  });
}
// Answers sent while the connection is down are kept, and go out once it's back.
function sendNow(m) { if (!net.send(m)) { unsent = m; banner('Saved. Sending it as soon as you reconnect…'); } }
const answer = (a) => { tapped = Date.now(); mine = { n: v.q.n, v: a }; sendNow({ t: 'answer', n: v.q.n, v: a }); };
function leave() {
  const d = h('dialog', {}, h('h2', { class: 'big' }, 'Leave this game?'), h('p', {}, 'Your points will be lost.'), h('div', { class: 'row' }, h('button', { type: 'button', class: 'btn gold', onclick: () => { d.remove(); net.send({ t: 'leave' }); store.set(SAVED, null); home(); } }, 'Leave'), h('button', { type: 'button', class: 'btn', onclick: () => d.remove() }, 'Stay')));
  document.body.append(d); d.showModal(); d.onclose = () => d.remove();
}

// ---------- playing ----------
const say = (title, sub, mood = 'happy', move = 'bob', extra) => h('div', { class: 'mid-msg' }, h('div', { class: 'star' }, h('img', { class: move, src: critter(v.me.kind, mood), alt: '' })), h('div', { class: 'big' }, title), extra, sub && h('div', {}, sub));
const icon = (d) => { const t = document.createElement('template'); t.innerHTML = `<svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.4"><path d="${d}"/></svg>`; return t.content.firstChild; };
// Make your character move, here and on the big screen.
const moves = () => h('div', { class: 'moves', role: 'group', 'aria-label': 'Make your character move on the big screen' }, MOVES.map(([m, label, d], i) => h('button', { type: 'button', class: `c${i}`, onclick: () => {
  net.send({ t: 'move', m }); const el = $('.play:not(.old) .star'); if (!el) return;
  if (m === 'spin') play(el, [{ rotate: '0deg' }, { rotate: '360deg' }], 750);
  else if (m === 'shake') play(el, [{ rotate: '0deg' }, { rotate: '-14deg' }, { rotate: '12deg' }, { rotate: '-7deg' }, { rotate: '0deg' }], 600, { easing: 'ease-in-out' });
  else play(el, [{ translate: '0 0', easing: 'cubic-bezier(.2, .7, .4, 1)' }, { translate: '0 -56px', easing: 'cubic-bezier(.6, 0, .8, .4)' }, { translate: '0 0' }], 600);
  if (m === 'confetti') { const b = h('div', { class: 'puff fx' }, Array.from({ length: 16 }, (_, k) => h('i', { style: { '--a': k * 22.5 + 'deg', background: ['#C8371F', '#E9B12F', '#5B7BE8', '#EFE9DC'][k % 4] } }))); el.parentNode.append(b); setTimeout(() => b.remove(), 1000); }
} }, icon(d), label)));

function draw() {
  const { phase, q, me } = v;
  // Give a tapped answer a moment to show it was picked before moving on.
  clearTimeout(wait); const hold = tapped + 420 - Date.now(); if (hold > 0 && me.done) { wait = setTimeout(draw, hold); return; }
  // The game started while they were still designing: keep what they have and join in.
  if (editing && phase !== 'lobby') saveCharacter();
  // Only rebuild the screen when something really changed, so typing is never interrupted.
  const key = [phase, q?.at, me.done && v.sent === undefined, me.bet, me.kind, me.name, phase === 'ask' ? '' : me.score, v.teams, me.team, phase === 'ask' && v.sent >= 50, phase === 'lobby' && !!editing].join('|');
  if ($('.lost')?.dataset.host) banner('');
  if (!v.hostOn) { banner('The host dropped out. The game is paused until they are back.'); $('.lost').dataset.host = '1'; }
  runBar();
  if (key === shown) { if (v.sent !== undefined) extras(); if (phase === 'lobby') others(); return; }
  shown = key;
  document.body.dataset.color = v.color;
  document.body.className = phase === 'reveal' && q.scored ? (me.mark > 0 ? 'good' : 'bad') : '';
  const top = h('div', { class: 'me' }, h('img', { src: critter(me.kind), alt: '' }), h('span', { class: 'nm' }, me.name), me.teamName && h('span', { class: 'team', style: { background: TEAM_COLORS[me.team] } }, me.teamName), phase !== 'lobby' && h('span', { class: 'pts' }, fmt(me.score)), h('button', { type: 'button', class: 'leave', onclick: leave }, 'Leave'));
  const hello = note && h('div', { class: 'welcome', role: 'status' }, note); if (note) setTimeout(() => { note = ''; hello.remove(); }, 6000);
  show(h('div', { class: 'play' + (phase === 'ask' || phase === 'bet' ? ' asking' : '') + (phase === 'lobby' ? ' lobbyfit' : '') }, phase === 'lobby' && editing ? null : top, hello, h('div', { class: 'fill' }, screen())));
  timing = ''; runBar(); if (v.sent !== undefined) extras(); if (phase === 'lobby') others();
}

// ---------- the character window ----------
// Changes stay here until they press Save (or the game starts).
let tab = 0;
function saveCharacter(name) {
  const kind = editing; editing = null; store.set('quizcorps-kind', kind); v.me.kind = kind; net.send({ t: 'kind', kind });
  name = (name || '').trim(); if (name && name !== v.me.name && v.phase === 'lobby') { store.set('quizcorps-name', name); v.me.name = name; net.send({ t: 'name', name }); }   // only before the game starts
}
function studio() {
  const look = h('img', { class: 'bob', alt: 'Your character' }); const picks = h('div', { class: 'picks' }); const start = v.me.kind; const fresh = !store.get('quizcorps-made');
  const tabs = ['Animal', 'Color', 'Extra'].map((t, i) => h('button', { type: 'button', onclick: () => { tab = i; fill(); enter(picks, 0, 8); } }, t));
  const fill = () => {
    const part = editing.split('.'); look.src = critter(editing); tabs.forEach((t, i) => t.setAttribute('aria-pressed', tab === i));
    const choices = [Object.entries(KINDS), COATS.map(([n], i) => [String(i), n]), EXTRAS.map((n, i) => [String(i), n])][tab];
    picks.replaceChildren(...choices.map(([k, n]) => { const x = part.slice(); x[tab] = k; return h('button', { type: 'button', 'aria-label': n, 'aria-pressed': part[tab] === k, onclick: () => { editing = x.join('.'); fill(); pop(look); } }, h('img', { src: critter(x.join('.')), alt: '' })); }));
  };
  fill();
  // Your name can change too, but only while you're waiting for the game to start.
  const nameBox = h('input', { class: 'typebox namebox', maxlength: 14, value: v.me.name, autocomplete: 'off', 'aria-label': 'Your name' });
  const nameRow = v.phase === 'lobby' ? h('label', { class: 'namerow' }, h('span', {}, 'Your name'), nameBox) : null;
  return h('div', { class: 'studio' }, h('div', { class: 'pq' }, fresh ? 'Design your character' : 'Change your character'), h('div', { class: 'star' }, look), h('div', { class: 'seg', role: 'group', 'aria-label': 'What to change' }, tabs), picks,
    nameRow, h('div', { class: 'saves' }, h('button', { type: 'button', class: 'send big', onclick: () => { store.set('quizcorps-made', true); saveCharacter(nameBox.value); draw(); } }, fresh ? 'Save and go to the lobby' : 'Save changes'), !fresh && h('button', { type: 'button', class: 'btn', onclick: () => { editing = null; v.me.kind = start; draw(); } }, 'Cancel')));
}

// ---------- the waiting lobby ----------
const TIPS = ['Tap a button and watch the big screen', 'Right answers score more when you are quick', 'Get 3 in a row to earn a flame', 'Lost your connection? Just open this page again', 'Everyone can join in on the podium at the end'];
function waiting() {
  const tip = h('span', { class: 'tip1' }, TIPS[0]); let n = 0; const t = setInterval(() => { if (!tip.isConnected && n) return clearInterval(t); n++; tip.textContent = TIPS[n % TIPS.length]; enter(tip, 0, 8); }, 5000);
  return h('div', { class: 'waiting' },
    h('div', { class: 'scene1' }, wall(7, 6, 'bluewall'), h('div', { class: 'sun' }), h('div', { class: 'drift fx', 'aria-hidden': 'true' }, Array.from({ length: 9 }, (_, i) => h('i', { class: `d${i % 4}`, style: { left: 4 + i * 11 + '%', 'animation-duration': 7 + ((i * 5) % 6) + 's', 'animation-delay': -i * 1.7 + 's' } }))), h('div', { class: 'star' }, h('img', { class: 'bob', src: critter(v.me.kind), alt: 'Your character' })), h('div', { class: 'plinth' }, h('span', { class: 'big' }, v.me.name))),
    h('div', { class: 'status' }, h('b', {}, "You're in"), h('span', { class: 'breathe' }, 'Waiting for the host to start')), moves(), tip,
    h('div', { class: 'others', id: 'others' }), h('button', { type: 'button', class: 'btn', onclick: () => { editing = v.me.kind; draw(); } }, 'Change name or character'));
}
let crowdNow = '';
function others() {
  const el = $('.play:not(.old) #others'); if (!el) return; const now = JSON.stringify(v.others); if (now === crowdNow && el.childElementCount) return; const was = new Set(JSON.parse(crowdNow || '[]').map((x) => x.name)); crowdNow = now;
  el.replaceChildren(h('p', { class: 'hint' }, v.others.length ? `${v.count} players here` : "You're the first one here"), h('div', { class: 'faces1' }, v.others.map((x) => { const i = h('img', { src: critter(x.kind), alt: x.name, title: x.name }); if (!was.has(x.name)) pop(i); return i; })));
}

function screen() {
  const { phase, q, me } = v;
  if (phase === 'lobby') return editing ? studio() : waiting();
  if (phase === 'info') return [say(q.text || 'Look at the big screen', q.text ? 'Look at the big screen' : ''), moves()];
  if (phase === 'ready') return say('Get ready', q.mode === 'double' ? 'Double points' : q.mode === 'bet' ? 'Bet your points' : q.mode === 'fun' ? 'Just for fun' : '', 'happy', 'bob', h('div', { class: 'readyinfo' }, q.of && h('div', { class: 'qnum' }, `Question ${q.n} of ${q.of}`), me.tug && h('div', { class: 'tugme', style: { background: TEAM_COLORS[me.team] } }, `Tug-of-war: you pull for ${me.tug}`)));
  if (phase === 'bet') {
    if (me.bet !== null) return say(`You bet ${fmt(me.bet)}`, 'Waiting for the others');
    const out = h('output', { class: 'big sliderval' });
    let lastDraft = 0; const draft = () => { if (Date.now() - lastDraft < 200) return; lastDraft = Date.now(); net.send({ t: 'betdraft', n: q.n, v: Number(r.value) }); };
    const r = h('input', { type: 'range', min: 0, max: me.maxBet, step: 10, 'aria-label': 'Your bet', oninput: () => { out.textContent = fmt(r.value); draft(); }, onchange: () => { lastDraft = 0; draft(); } });
    r.value = Math.round(me.maxBet / 20) * 10; out.textContent = fmt(r.value); setTimeout(draft, 0);   // the slider counts as your bet if time runs out before you press "Place bet"
    return h('div', { class: 'pad' }, h('div', { class: 'pq l' }, 'How many points will you bet? Get it right to win them. Get it wrong and you lose them. If time runs out, the slider is your bet.'), bar(), out, r, h('div', { class: 'ends' }, h('span', {}, '0'), h('span', {}, fmt(me.maxBet))), h('button', { type: 'button', class: 'send big', onclick: () => sendNow({ t: 'bet', n: q.n, v: Number(r.value) }) }, 'Place bet'));
  }
  if (phase === 'ask') {
    if (me.done && v.sent === undefined) {
      // Show what they picked, in its own color and shape, so the wait feels like part of the game.
      const picks = mine?.n === q.n && q.opts?.length && (Array.isArray(mine.v) ? mine.v : [mine.v]).filter((i) => Number.isInteger(i) && q.opts[i] !== undefined);
      return say('Locked in', 'Waiting for the others', 'happy', 'bob', picks?.length ? h('div', { class: 'picked' }, picks.map((i) => h('div', { class: `choice c${i}` }, badge(i), h('span', { class: 'tx' }, q.opts[i])))) : null);
    }
    return [h('div', { class: 'pq' + (q.text.length > 160 ? ' xl' : q.text.length > 70 ? ' l' : '') }, q.text), bar(), v.sent >= 50 ? h('p', { class: 'hint' }, "That's the most you can send. Look at the big screen.") : answerPad(q, answer, picture), h('div', { class: 'votes', id: 'extras' })];
  }
  if (phase === 'drum') return say('Answers are in', 'Look at the big screen');
  if (phase === 'reveal') {
    if (!q.scored) return [say('Look at the big screen', ''), moves()];
    const right = me.mark > 0.999; const some = me.mark > 0;
    const gain = me.gain ? h('div', { class: 'big gain' }, (me.gain > 0 ? '+' : '−') + fmt(Math.abs(me.gain))) : null;
    const quick = me.fast > 0 ? h('div', { class: 'quick' }, `${fmt(me.fast)} of that for speed`) : null;
    const pulled = me.wonPull && q.mode !== 'fun' ? h('div', { class: 'quick' }, `${me.tug} won the pull: 300 of that`) : null;
    const sub = right ? (me.streak >= 3 ? `${me.streak} in a row. Keep going!` : '') : v.answerText ? `The answer was ${v.answerText}` : '';
    return [say(right ? 'Correct!' : q.multi && some ? 'Half right!' : some ? 'So close!' : me.done ? 'Not this time' : "Time's up", sub, some ? 'cheer' : 'sulk', some ? 'dance' : 'sulk', gain && h('div', {}, gain, quick, pulled)), moves()];
  }
  if (phase === 'scores') return [say(`${ordinal(me.place)} place`, me.behind && me.behind.by > 0 ? `${fmt(me.behind.by)} points behind ${me.behind.name}` : me.place === 1 ? 'Everyone is chasing you' : '', me.place <= 3 ? 'cheer' : 'happy', me.place <= 3 ? 'dance' : 'bob'), moves()];
  // podium
  const title = v.teams ? (me.teamWon ? 'Your team won!' : 'Good game!') : me.place === 1 ? 'You won!' : `${ordinal(me.place)} place`;
  const box = say('Who will it be?', 'Look at the big screen'); const run = shown;
  setTimeout(() => { if (shown === run) box.replaceWith(pop1(say(title, `${fmt(me.score)} points, ${me.right} of ${me.rightAll} correct`, 'cheer', 'dance'))); }, Math.min(3, v.teams || me.players) * 2900 - 300);
  return [box, h('p', { class: 'hint', style: { 'text-align': 'center' } }, 'Join the celebration on the big screen'), moves()];
}

function bar() { return h('div', { class: 'time' }, h('i')); }
const pop1 = (el) => enter(el, 0, 18);
// The time bar is one long animation, so it drains smoothly.
function runBar() {
  const i = $('.play:not(.old) .time i'); const now = [v.phase, v.q?.n, v.paused, Math.round((v.paused ? v.left : endAt) / 400)].join('|'); if (!i || (now === timing && i.getAnimations().length)) return; timing = now;
  i.getAnimations().forEach((a) => a.cancel()); const a = i.animate([{ transform: `scaleX(${Math.min(1, v.left / (v.total || 1))})` }, { transform: 'scaleX(0)' }], { duration: Math.max(1, v.left), fill: 'both' }); if (v.paused) a.pause();
}
function extras() { $('#extras')?.replaceChildren(h('p', { class: 'hint' }, v.sent ? `You've sent ${v.sent}. Send as many as you like.` : 'Send as many as you like'), ...(v.posts || []).map((p) => h('button', { type: 'button', 'aria-pressed': p.mine, onclick: () => net.send({ t: 'vote', id: p.id }) }, h('span', {}, p.text), h('b', {}, p.votes)))); }

const saved = store.get(SAVED); const link = new URLSearchParams(location.search).get('code');
if (saved?.token && (!link || link === saved.code)) { show(h('div', { class: 'home' }, h('p', {}, 'Getting you back into the game…'))); join({ ...saved, quiet: true }); } else home();
