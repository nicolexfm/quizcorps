// The start screen and the quiz editor.
import { h, $ } from './util.js';
import { TYPES, NO_POINTS, CHOICE, TYPED, ORDER, MODES, BACKGROUNDS, LONGEST, MULTI, RULES, MARGINS, MARGIN_SHARE, NO_SLIDE_PHOTOS, newQuestion, setType, problem } from './types.js';
import { newQuiz, openFiles, checkQuiz, readPhoto, readSound, tiny, saveQuiz, draft } from './quizfile.js';
import { paintBackground, badge, logo, timerRing, photos, fit, fitAll } from './stage.js';
import { dropdown, cropBox } from './ui.js';
import { answerPad } from './pads.js';
import { sortable } from './sort.js';

const app = $('#app'); const box = $('#box');
let quiz = null; let at = 0; let view = 'projector'; let notes = []; let saving = null;
let unsaved = false;                                          // changed since the last "Save quiz"?

const btn = (label, onclick, cls = '', more = {}) => h('button', { type: 'button', class: 'btn ' + cls, onclick, ...more }, label);
const optionsOf = (o, group) => Object.entries(o).map(([value, text]) => ({ value, text, group }));
const field = (label, options, value, onchange, more = {}, ...after) => h('div', { class: 'fld' }, h('span', { 'aria-hidden': 'true' }, label), dropdown({ label, options, value, onchange, ...more }), after);
// Choose a photo, then crop it. shape 0 means any shape.
const choosePhoto = (label, shape, use, cls = '') => filePick(label, 'image/*', async (f) => { const big = await readPhoto(f, 2400); const cut = await cropBox(big.src, { ratio: shape, biggest: shape ? 1280 : 1000 }); if (cut) await use(cut); }, cls);
const WIDE = 16 / 9;
const filePick = (label, accept, onfile, cls = '') => h('label', { class: 'btn ' + cls }, label, h('input', { type: 'file', class: 'file', accept, onchange: (e) => { const f = e.target.files[0]; e.target.value = ''; if (f) onfile(f).catch((x) => tell(x.message)); } }));
const ICONS = { photo: 'M3 5h18v14H3zM3 16l5-5 4 4 3-3 6 6M15 9h.01', crop: 'M7 2v15h15M2 7h15v15', grip: 'M9 5h.01M15 5h.01M9 12h.01M15 12h.01M9 19h.01M15 19h.01', copy: 'M9 9h11v11H9zM15 9V4H4v11h5', trash: 'M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v5M14 11v5', plus: 'M12 5v14M5 12h14', up: 'M12 19V5M6 11l6-6 6 6', down: 'M12 5v14M6 13l6 6 6-6', play: 'M7 4l13 8-13 8z' };
function icon(name) { const t = document.createElement('template'); t.innerHTML = `<svg aria-hidden="true" viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" stroke-width="${name === 'grip' ? 3 : 1.8}" stroke-linecap="round" stroke-linejoin="round"><path d="${ICONS[name]}"/></svg>`; return t.content.firstChild; }
const tool = (name, label, onclick, cls = '', more = {}) => h('button', { type: 'button', class: 'tool ' + cls, title: label, 'aria-label': label, onclick, ...more }, icon(name));
function tell(text) { notes = [text]; drawNotes(); }

// Keep a copy in this browser while working, so a refresh doesn't lose anything.
function changed() { unsaved = true; clearTimeout(saving); saving = setTimeout(() => draft.set(quiz).catch(() => {}), 400); }
addEventListener('pagehide', () => { if (quiz && unsaved) draft.set(quiz).catch(() => {}); });

// ---------- start screen ----------
draft.get().then((d) => { if (d?.questions?.length && document.referrer.endsWith('/host')) open(d, [], true); else start('', d); });

const running = () => { try { return JSON.parse(localStorage.getItem('quizcorps-host'))?.code; } catch { return null; } };

function start(error = '', old = null) {
  quiz = null;
  const load = async (get) => { try { const r = await get(); open(r.quiz, r.notes); } catch (e) { start(e.message, old); } };
  const input = h('input', { type: 'file', multiple: true, class: 'file', 'aria-label': 'Upload a quiz', onchange: () => { if (input.files.length) load(() => openFiles(input.files)); } });
  const up = h('label', { class: 'door c2', ondragover: (e) => { e.preventDefault(); up.classList.add('over'); }, ondragleave: () => up.classList.remove('over'), ondrop: (e) => { e.preventDefault(); up.classList.remove('over'); const f = [...e.dataTransfer.files]; if (f.length) load(() => openFiles(f)); } },
    h('span', { class: 'big' }, 'Upload a quiz'), h('span', {}, 'A saved .quiz file, or a CSV. Select your photos and sounds along with the CSV.'), input);
  app.replaceChildren(h('main', { class: 'start' },
    h('h1', { class: 'big brand' }, logo()),
    error && h('div', { class: 'err', role: 'alert' }, error),
    running() && h('div', { class: 'links' }, h('a', { class: 'btn gold', href: '/host' }, `Go back to your game (${running()})`)),
    old?.questions?.length > 0 && h('div', { class: 'links' }, btn(`Keep working on "${old.title || 'Untitled quiz'}"`, () => open(old, [], true), 'gold'), btn('Throw it away', () => { draft.clear(); start(); })),
    h('div', { class: 'doors' }, h('button', { type: 'button', class: 'door c1', onclick: () => open({ ...newQuiz(), questions: [newQuestion()] }, []) }, h('span', { class: 'big' }, 'Start a new quiz'), h('span', {}, 'Write your questions here')), up),
    h('div', { class: 'links' },
      btn('Try the sample quiz', () => load(async () => ({ quiz: checkQuiz(await (await fetch('/example/sea-animals.quiz')).text()), notes: [] })))),
    h('p', {}, 'Quizzes aren\'t kept on this site. Use "Save quiz" to download yours, and upload it again next time.')));
}

function open(q, n, kept) { quiz = q; q.questions.forEach((x) => { if (!Array.isArray(x.right)) x.right = x.correct >= 0 ? [x.correct] : []; x.rule ||= 'all'; for (const [k, d] of Object.entries(newQuestion(x.type))) if (x[k] === undefined) x[k] = d; }); if (!BACKGROUNDS[q.color]) q.color = 'cream'; q.photo ||= ''; delete document.body.dataset.color; notes = n; at = 0; unsaved = !!kept; draft.set(quiz).catch(() => {}); editor(); scrollTo(0, 0); }

// ---------- editor ----------
const els = {};
document.fonts?.ready.then(() => els.mid && fitAll(els.mid));
function editor() {
  els.notes = h('div'); els.cards = h('ol', { class: 'cards' }); els.mid = h('section', { class: 'preview', 'aria-label': 'Preview' }); els.side = h('aside', { class: 'side', 'aria-label': 'Question settings' });
  app.replaceChildren(
    h('header', { class: 'topbar' },
      h('a', { class: 'big logo', href: '/create', onclick: (e) => { e.preventDefault(); draft.set(quiz).catch(() => {}).then(() => start('', quiz)); } }, logo()),
      h('input', { class: 'title', 'aria-label': 'Quiz title', placeholder: 'Name your quiz', maxlength: 60, value: quiz.title, oninput: (e) => { quiz.title = e.target.value; changed(); } }),
      btn('Theme', themeBox),
      btn('Save quiz', () => { saveQuiz(quiz); unsaved = false; }), btn('Play', play, 'gold')),
    els.notes,
    h('div', { class: 'desk' }, h('nav', { 'aria-label': 'Questions' }, els.cards, btn('Add question', addQuestion, 'add')), els.mid, els.side));
  sortable(els.cards, { handle: '.grip', wholeItem: true, onMove: move });
  els.mid.ondragover = (e) => { if ([...e.dataTransfer.types].includes('Files')) { e.preventDefault(); els.mid.classList.add('over'); } };
  els.mid.ondragleave = (e) => { if (!els.mid.contains(e.relatedTarget)) els.mid.classList.remove('over'); };
  els.mid.ondrop = (e) => { e.preventDefault(); els.mid.classList.remove('over'); const f = e.dataTransfer.files[0]; if (f) dropFile(f).catch((x) => tell(x.message)); };
  drawNotes(); all();
}
const all = () => { drawCards(); drawMid(); drawSide(); };
function drawNotes() { els.notes?.replaceChildren(...notes.map((n) => h('div', { class: 'msg', role: 'status' }, n, btn('OK', () => { notes = notes.filter((x) => x !== n); drawNotes(); })))); }

function drawCards() {
  const scroll = [els.cards.scrollTop, els.cards.scrollLeft];
  els.cards.replaceChildren(...quiz.questions.map((q, i) => {
    const fix = problem(q) || (q.note && 'Check this one');
    return h('li', { class: i === at ? 'on' : '' },
      h('button', { type: 'button', class: 'pickq', 'aria-current': i === at, onclick: () => { at = i; all(); } }, h('span', { class: 'n' }, i + 1), h('div', {}, h('small', {}, TYPES[q.type]), h('span', { class: 't' }, q.text || 'New question'), fix && h('span', { class: 'fix' }, fix))),
      h('div', { class: 'tools' },
        tool('grip', `Drag to move question ${i + 1}, or use the arrow keys`, null, 'grip', { onkeydown: (e) => { const d = { ArrowUp: -1, ArrowLeft: -1, ArrowDown: 1, ArrowRight: 1 }[e.key]; if (d) { e.preventDefault(); move(i, i + d); els.cards.children[at].querySelector('.grip').focus(); } } }),
        tool('copy', `Duplicate question ${i + 1}`, () => { quiz.questions.splice(i + 1, 0, structuredClone(q)); at = i + 1; changed(); all(); }),
        tool('trash', `Delete question ${i + 1}`, () => remove(i))));
  }));
  [els.cards.scrollTop, els.cards.scrollLeft] = scroll;
}
function remove(i) {
  const [q] = quiz.questions.splice(i, 1); const empty = !quiz.questions.length;
  if (empty) quiz.questions.push(newQuestion());
  if (at > i || at >= quiz.questions.length) at = Math.max(0, at - 1);
  changed(); all();
  els.undo?.remove(); const bar = els.undo = h('div', { class: 'undo', role: 'status' }, 'Question deleted', btn('Undo', () => { bar.remove(); if (empty) quiz.questions.pop(); quiz.questions.splice(i, 0, q); at = i; changed(); all(); }, 'gold'));
  app.append(bar); setTimeout(() => bar.remove(), 7000);
}
// Pick the type first. The new question goes in right after the one you're on.
function addQuestion() {
  const tiles = (fun) => h('div', { class: 'tiles' }, Object.entries(TYPES).filter(([k]) => NO_POINTS.includes(k) === fun).map(([k, t]) => btn(t, () => { box.close(); quiz.questions.splice(at + 1, 0, newQuestion(k)); at++; changed(); all(); els.cards.children[at].scrollIntoView({ block: 'nearest', inline: 'nearest' }); els.mid.querySelector('textarea')?.focus(); })));
  box.replaceChildren(h('h2', { class: 'big' }, 'Add a question'), h('p', {}, 'With points'), tiles(false), h('p', {}, 'No points'), tiles(true), h('div', { class: 'row' }, btn('Cancel', () => box.close())));
  box.showModal();
}
// A photo or sound dropped on the preview goes where it makes sense.
async function dropFile(f) {
  const q = quiz.questions[at];
  if (/^audio\//.test(f.type)) { if (q.type !== 'sound') return tell('Change this to a Sound clip question first.'); const x = await readSound(f); q.sound = x.src; q.soundName = x.name; }
  else {
    const cut = await cropBox((await readPhoto(f, 2400)).src, { biggest: 1000 }); if (!cut) return;
    if (q.type === 'zoom' || q.type === 'pin') { q.pic = cut.src; q.ratio = cut.ratio; } else if (q.images.length < 4) q.images.push(cut); else return tell('Each slide can have up to 4 photos. Remove one first.');
  }
  changed(); all();
}
function move(a, b) { if (b < 0 || b >= quiz.questions.length) return; const [q] = quiz.questions.splice(a, 1); quiz.questions.splice(b, 0, q); at = b; changed(); all(); }

// A short pointer for each question type, shown under the preview.
const HOW = {
  multiple: 'Click an answer to type it. Tick the right one, or more than one if several are right.', truefalse: 'Tick whether the statement is true or false.',
  typeanswer: "Type the answer players need. Add other spellings that should also count. Capitals, accents and punctuation don't matter.", slider: 'Type the two ends, drag the marker to the right answer, and choose how close counts.',
  puzzle: 'Type the items in the right order. Players get them mixed up.', match: 'Type each pair. Players get the right side mixed up and match them again.',
  pin: 'Add a picture, then mark the right spot: an oval, a box, or draw your own shape.', sound: 'Add a short sound clip, then tick the right answer.', zoom: 'Add a picture and type the answer. The picture starts zoomed in and slowly zooms out.',
  tug: 'Teams pull the rope with right answers. In a solo game, players get new teams just for this question.', poll: 'No right answer. Everyone sees how the room voted.', wordcloud: 'Players send as many words as they like. Click a word on the big screen to take it off.',
  scale: 'Players pick 1 to 5. Name the two ends.', ranking: 'Players put the items in their own order.', qa: 'Players send as many questions as they like and vote for the best ones. Click one on the big screen to take it off.', info: 'A slide to read together. No answers.'
};
let lastAt = -1;
function drawMid() {
  const q = quiz.questions[at]; const moved = lastAt !== at; const down = at > lastAt; lastAt = at; const seg = (id, label) => h('button', { type: 'button', 'aria-pressed': view === id, onclick: () => { view = id; drawMid(); } }, label);
  els.mid.replaceChildren(h('div', { class: 'view' }, h('div', { class: 'seg', role: 'group', 'aria-label': 'Preview as' }, seg('projector', 'Projector'), seg('phone', 'Phone')), h('span', {}, view === 'projector' ? 'Click anything to change it, or drop a photo here' : 'What each player sees')), view === 'projector' ? projector(q) : phone(q),
    h('div', { class: 'steps' }, h('button', { type: 'button', class: 'stepbtn', 'aria-label': 'Previous question', disabled: at === 0, onclick: () => { at--; all(); } }, '‹'),
      h('div', { class: 'how' }, h('b', {}, `${at + 1} of ${quiz.questions.length}`, h('span', {}, TYPES[q.type])), h('span', {}, HOW[q.type] || '')),
      h('button', { type: 'button', class: 'stepbtn', 'aria-label': 'Next question', disabled: at === quiz.questions.length - 1, onclick: () => { at++; all(); } }, '›')));
  fitAll(els.mid);
  if (moved && !matchMedia('(prefers-reduced-motion: reduce)').matches) els.mid.querySelector('.stagebox, .phone')?.animate([{ opacity: 0, transform: `translateY(${down ? 14 : -14}px)` }, { opacity: 1, transform: 'none' }], { duration: 320, easing: 'cubic-bezier(.2, .8, .2, 1)' });
}

function timePick(q) {
  const times = [...new Set([5, 10, 15, 20, 30, 45, 60, 90, 120, Number(q.time)])].sort((a, b) => a - b);
  return dropdown({ label: 'Timer', cls: 'over', face: ' ', options: times.map((t) => ({ value: t, text: `${t} seconds` })), value: q.time, onchange: (x) => { q.time = Number(x); changed(); drawMid(); } });
}

function projector(q) {
  const bg = h('div', { class: 'bg' }); paintBackground(bg, q.photo || quiz.photo);
  // A text box that shrinks its letters to fit, with a small counter that shows while you type.
  const area = (props, value, most, high, size, save) => {
    const count = h('small', { class: 'charcount' }); const t = h('textarea', { rows: 1, maxlength: most, 'data-fit': `${high},${size}`, value, ...props, oninput: () => { if (t.value.includes('\n')) t.value = t.value.replace(/\n/g, ' '); save(t.value); fit(t, high, size); show(); changed(); drawCards(); } });
    const show = () => { count.textContent = `${t.value.length} / ${most}`; }; show();
    return [t, count];
  };
  const box = (stage) => h('div', { class: 'stagebox' }, stage);
  const pics = q.images;
  if (q.type === 'info') {
    const body = h('textarea', { class: 'bodybox', maxlength: LONGEST.info, placeholder: 'Type the text for this slide', 'aria-label': 'Slide text', 'data-fit': '29,3', value: q.body, oninput: () => { q.body = body.value; fit(body, 29, 3); changed(); drawCards(); } });
    return box(h('div', { class: 'stage', 'data-color': quiz.color }, bg, h('div', { class: 'info both' }, h('div', { class: 'infotext' }, h('div', { class: 'big edit' }, area({ placeholder: 'Slide title', 'aria-label': 'Question' }, q.text, LONGEST.question, 16, 6, (x) => { q.text = x; })), h('div', { class: 'edit' }, body)), photoZone(q, 42, 44))));
  }
  const choice = CHOICE.includes(q.type); const own = NO_SLIDE_PHOTOS.includes(q.type); const small = pics.length > 0 || (!choice && !own);   // a smaller question leaves room for the photos
  const stage = h('div', { class: 'stage' + (choice ? (pics.length ? ' picstrip' : '') : own ? '' : ' picabove'), 'data-color': quiz.color }, bg,
    h('div', { class: 'ask' }, h('div', { class: 'qtext big edit' }, area({ placeholder: 'Type your question', 'aria-label': 'Question' }, q.text, LONGEST.question, small ? 10 : 15, small ? 5 : 6, (x) => { q.text = x; })), h('div', { class: 'timer big' }, timerRing(), timePick(q))));
  stage.querySelector('.timer span').textContent = q.time;
  const mid = h('div', { class: 'main' }); const midBox = h('div', { class: 'mid ' + (choice ? 'strip' : 'tall') }, mid); stage.append(midBox);
  // Photos on the slide. Without any, a "+" shows where they would go (players never see it).
  if (choice) mid.append(photoZone(q, q.type === 'sound' || q.type === 'tug' ? 50 : 88, pics.length ? 22.6 : 15));
  else if (!own) midBox.prepend(photoZone(q, 88, 14));
  const chip = (t) => h('div', { class: 'wait big' }, t);
  const tight = !choice;                                     // list rows sit under the photo area
  const opt = (i, ph, extra) => h('div', { class: `ans c${i}${q.opts[i].length > 34 ? ' long' : ''}` }, h('span', { class: 'n', title: choice ? null : 'Drag to move' }, badge(i)),
    h('div', { class: 'tx edit' }, area({ placeholder: ph, 'aria-label': `${ph} ${i + 1}` }, q.opts[i], LONGEST.answer, choice ? (pics.length ? 4.4 : 5.4) : tight ? 4.2 : 5.6, choice ? 2.8 : 3, (x) => { q.opts[i] = x; els.mid.querySelectorAll('.ans')[i].classList.toggle('long', x.length > 34); })),
    choice && q.type !== 'poll' && h('button', { type: 'button', class: 'tick', 'aria-pressed': q.right.includes(i), 'aria-label': `Answer ${i + 1} is correct`, title: MULTI.includes(q.type) ? 'Mark as correct. You can mark more than one' : 'Mark as correct', onclick: () => { q.right = !MULTI.includes(q.type) ? [i] : q.right.includes(i) ? q.right.filter((x) => x !== i) : [...q.right, i].sort(); q.note = ''; changed(); all(); } }, q.right.includes(i) ? '✓' : ''), extra);
  // Up and down arrows on each row, for putting things in a different order.
  const arrows = (i, n, swap) => h('span', { class: 'rowtools' }, tool('up', 'Move up', () => swap(i, i - 1), '', { disabled: i === 0 }), tool('down', 'Move down', () => swap(i, i + 1), '', { disabled: i === n - 1 }));
  if (choice) stage.append(h('div', { class: 'answers' }, q.opts.map((_, i) => opt(i, 'Answer'))));
  if (q.type === 'sound') {
    const pick = (label, cls) => filePick(label, 'audio/*,.mp3,.m4a,.wav', async (f) => { const x = await readSound(f); q.sound = x.src; q.soundName = x.name; changed(); all(); }, cls);
    mid.append(q.sound
      ? h('div', { class: 'soundbox' }, btn([icon('play'), 'Play'], () => new Audio(q.sound).play().catch(() => tell("This browser can't play that sound. Try an MP3.")), 'gold'), h('span', { class: 'sname' }, q.soundName || 'Sound clip'), pick('Change', ''), tool('trash', 'Remove the sound clip', () => { q.sound = q.soundName = ''; changed(); all(); }))
      : pick([h('b', { class: 'plus' }, icon('plus')), h('span', {}, 'Add a sound clip'), h('small', {}, 'MP3 works best')], 'addzone soundadd'));
  }
  if (q.type === 'tug') mid.append(h('div', { class: 'rope big' }, h('span', { class: 'chip', style: { background: '#FF8A70' } }, 'Team Red'), h('div', { class: 'cord' }, h('i', { class: 'flag' })), h('span', { class: 'chip', style: { background: '#E9B12F' } }, 'Team Gold')));
  if (ORDER.includes(q.type)) {
    const swap = (a, b) => { const [o] = q.opts.splice(a, 1); q.opts.splice(b, 0, o); changed(); drawMid(); drawCards(); };
    const list = h('div', { class: 'list' }, q.opts.map((_, i) => opt(i, q.type === 'puzzle' ? 'Correct order' : 'Choice', arrows(i, q.opts.length, swap))));
    list.querySelectorAll('.ans').forEach((row) => row.prepend(h('span', { class: 'grip', title: 'Drag to change the order', 'aria-hidden': 'true' }, icon('grip'))));
    sortable(list, { handle: '.grip, .n', onMove: swap }); mid.append(list);
  }
  if (q.type === 'match') {
    // A pair moves as one: the word or photo on the left and its answer on the right.
    const swap = (a, b) => { const [o] = q.opts.splice(a, 1); q.opts.splice(b, 0, o); const [x] = q.prompts.splice(a, 1); q.prompts.splice(b, 0, x); changed(); drawMid(); drawCards(); };
    const side = q.prompts.map((x, i) => h('div', { class: 'prompt' }, x.pic ? [h('img', { src: x.pic, alt: 'Picture for pair ' + (i + 1) }), tool('trash', `Remove picture ${i + 1}`, () => { x.pic = x.small = ''; changed(); all(); })] : choosePhoto(icon('photo'), 0, async (p) => { x.pic = p.src; x.ratio = p.ratio; x.small = (await tiny(p.src)).src; changed(); all(); }, 'mini'),
      h('div', { class: 'tx edit' }, area({ placeholder: x.pic ? 'Caption' : 'Word or photo', 'aria-label': `Match ${i + 1}` }, x.text, LONGEST.answer, 4.2, 2.6, (t) => { x.text = t; }))));
    const right = h('div', { class: 'list' }, q.opts.map((_, i) => opt(i, 'Answer', arrows(i, 4, swap)))); right.querySelectorAll('.ans').forEach((row) => row.prepend(h('span', { class: 'grip', title: 'Drag to change the order', 'aria-hidden': 'true' }, icon('grip')))); sortable(right, { handle: '.grip, .n', onMove: swap });
    mid.append(h('div', { class: 'pairs' }, h('div', { class: 'list' }, side), h('div', { class: 'joins' }, side.map(() => h('i', { class: 'on' }))), right));
  }
  if (q.type === 'zoom' || q.type === 'pin') {
    mid.classList.add(q.type === 'zoom' ? 'column' : 'pinrow');
    const use = (p) => { q.pic = p.src; q.ratio = p.ratio; changed(); all(); };
    if (!q.pic) mid.append(choosePhoto([h('b', { class: 'plus' }, icon('plus')), h('span', {}, q.type === 'pin' ? 'Add the picture to drop pins on' : 'Add the picture to zoom into')], 0, use, 'addzone picadd'));
    else {
      const w = Math.min(q.type === 'zoom' ? 60 : 64, (q.type === 'zoom' ? 17 : 21) * q.ratio); const size = { width: w + 'cqw', height: w / q.ratio + 'cqw' }; const img = h('img', { src: q.pic, alt: 'Your picture', draggable: 'false' });
      const tools = h('div', { class: 'phototools' }, choosePhoto(icon('photo'), 0, use, 'tool'), tool('trash', 'Remove the picture', () => { q.pic = ''; changed(); all(); }));
      tools.firstChild.title = 'Change the picture'; tools.firstChild.setAttribute('aria-label', 'Change the picture');

      if (q.type === 'pin') mid.append(pinEdit(q, img, size, tools));
      else {
        img.style.transform = `scale(${q.zoom})`;
        const preview = h('button', { type: 'button', class: 'btn previewzoom' }, icon('play'), 'Preview'); preview.onclick = () => { img.style.transition = 'none'; img.style.transform = `scale(${q.zoom})`; void img.offsetWidth; img.style.transition = 'transform 5s linear'; img.style.transform = 'none'; };
        mid.append(h('div', { class: 'picbox', style: size }, img, tools, preview));
      }
    }
    if (q.type === 'zoom') mid.append(acceptEdit(q));
  }
  if (q.type === 'typeanswer') mid.append(acceptEdit(q));
  if (q.type === 'slider') mid.append(sliderEdit(q));
  if (q.type === 'wordcloud') mid.append(chip("Players' words fill the screen"));
  if (q.type === 'qa') mid.append(chip('Players send questions and vote'));
  if (q.type === 'scale') mid.append(h('div', { class: 'scaleedit' }, [[0, '1 means'], [1, '5 means']].map(([i, t]) => h('label', {}, h('span', {}, t), h('input', { value: q.opts[i], maxlength: 24, 'aria-label': t, oninput: (e) => { q.opts[i] = e.target.value; changed(); drawSide(); } })))));
  return box(stage);
}

// Photos on a slide, each with crop and remove buttons, plus a "+" to add more (up to 4).
function photoZone(q, W, H) {
  const add = (p) => { if (q.images.length < 4) q.images.push(p); changed(); all(); };
  if (!q.images.length) return h('div', { class: 'photozone empty' }, choosePhoto([h('b', { class: 'plus' }, icon('plus')), h('span', {}, 'Add a photo'), h('small', {}, 'Optional. Players only see it if you add one')], 0, add, 'addzone'));
  const set = photos(q.images, W - (q.images.length < 4 ? 6 : 0), H);
  set.querySelectorAll('img').forEach((img, i) => {
    const wrap = h('span', { class: 'photoedit', style: { width: img.style.width, height: img.style.height } });
    img.replaceWith(wrap); wrap.append(img, h('span', { class: 'phototools' }, tool('crop', `Crop photo ${i + 1}`, async () => { const p = await cropBox(q.images[i].src, { biggest: 1000 }); if (p) { q.images[i] = p; changed(); all(); } }), tool('trash', `Remove photo ${i + 1}`, () => { q.images.splice(i, 1); changed(); all(); })));
  });
  const more = q.images.length < 4 && choosePhoto(icon('plus'), 0, add, 'tool addmore'); if (more) { more.title = 'Add another photo'; more.setAttribute('aria-label', 'Add another photo'); }
  return h('div', { class: 'photozone' }, set, more);
}

// The right answer for typed questions, on the slide: one box for the answer, small ones for other spellings that also count.
function acceptEdit(q) {
  const parts = q.accept.split('|').map((x) => x.trim()); if (!parts.length) parts.push('');
  const save = () => { q.accept = parts.map((x) => x.trim()).filter(Boolean).join(' | '); changed(); drawCards(); };
  const main = h('input', { class: 'accmain', value: parts[0], maxlength: LONGEST.answer, placeholder: 'Type the correct answer', 'aria-label': 'Correct answer', oninput: (e) => { parts[0] = e.target.value; save(); } });
  const alts = parts.slice(1).map((x, k) => h('span', { class: 'accalt' }, h('input', { value: x, maxlength: LONGEST.answer, placeholder: 'Other spelling', 'aria-label': `Other spelling ${k + 1}`, size: Math.max(8, x.length + 1), oninput: (e) => { parts[k + 1] = e.target.value; e.target.size = Math.max(8, e.target.value.length + 1); save(); } }),
    h('button', { type: 'button', class: 'accx', 'aria-label': `Remove spelling ${x || k + 1}`, onclick: () => { parts.splice(k + 1, 1); save(); drawMid(); } }, '×')));
  const more = parts.length < 6 && h('button', { type: 'button', class: 'accadd', onclick: () => { parts.push(''); q.accept = parts.join(' | '); drawMid(); const boxes = els.mid.querySelectorAll('.accalt input'); boxes[boxes.length - 1]?.focus(); } }, '+ Other spelling');
  return h('div', { class: 'accepts' }, main, h('div', { class: 'accrow' }, alts, more));
}

// Drop pin: the right area can be an oval, a box, or any shape you draw.
// Oval and box: drag inside to move, drag the white handles to stretch, or click anywhere on the picture to move it there.
// Draw: trace around the right spot with the mouse or a finger. Drag inside the shape to move it, or draw again to replace it.
const SVGNS = 'http://www.w3.org/2000/svg';
const inPoly = (x, y, pts) => { let inside = false; for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) { const [xi, yi] = pts[i]; const [xj, yj] = pts[j]; if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside; } return inside; };
const ovalPoints = (q) => Array.from({ length: 28 }, (_, k) => { const t = (k / 28) * Math.PI * 2; const c = Math.cos(t); const s = Math.sin(t);
  const f = q.pinShape === 'box' ? 1 / Math.max(Math.abs(c), Math.abs(s)) : 1; return [Math.round((q.pinX + q.pinW * c * f) * 10) / 10, Math.round((q.pinY + q.pinH * s * f) * 10) / 10]; });
function pinEdit(q, img, size, tools) {
  if (q.pinW == null) { q.pinW = q.pinR || 12; q.pinH = Math.round((q.pinR || 12) * (q.ratio || 1.5)); }
  const drawing = q.pinShape === 'draw'; if (drawing && !(q.pinPoly?.length >= 3)) q.pinPoly = ovalPoints({ ...q, pinShape: 'oval' });
  const clamp = (n, a, b) => Math.min(b, Math.max(a, n));
  const handle = (dir, label) => h('span', { class: 'grow ' + dir, title: label });
  const area = h('span', { class: 'pinarea ' + (q.pinShape === 'box' ? 'box' : 'oval') }, h('span', { class: 'ringlabel' }, 'Correct area'), handle('gx', 'Drag to make it wider or narrower'), handle('gy', 'Drag to make it taller or shorter'), handle('gxy', 'Drag to change its size'));
  const svg = document.createElementNS(SVGNS, 'svg'); svg.setAttribute('viewBox', '0 0 100 100'); svg.setAttribute('preserveAspectRatio', 'none'); svg.classList.add('pinpoly');
  const shape = document.createElementNS(SVGNS, 'polygon'); const line = document.createElementNS(SVGNS, 'polyline'); svg.append(shape, line);
  const pic = h('div', { class: 'picbox pinpic' + (drawing ? ' drawmode' : ''), style: size, role: 'application', 'aria-label': drawing ? 'Draw around the correct area' : 'Click or drag to set the correct area' }, img, drawing ? svg : area, tools);
  const pts = (list) => list.map((p) => p.join(',')).join(' ');
  const place = () => { if (drawing) { shape.setAttribute('points', pts(q.pinPoly)); line.setAttribute('points', ''); } else Object.assign(area.style, { left: q.pinX - q.pinW + '%', top: q.pinY - q.pinH + '%', width: q.pinW * 2 + '%', height: q.pinH * 2 + '%' }); };
  pic.addEventListener('pointerdown', (e) => {
    if (e.target.closest('.phototools')) return; e.preventDefault(); pic.setPointerCapture(e.pointerId);
    const b = pic.getBoundingClientRect(); const at = (ev) => ({ x: clamp(((ev.clientX - b.left) / b.width) * 100, 0, 100), y: clamp(((ev.clientY - b.top) / b.height) * 100, 0, 100) });
    const p0 = at(e); let go; let up;
    if (drawing && inPoly(p0.x, p0.y, q.pinPoly)) {               // move the whole shape, keeping it on the picture
      const start = q.pinPoly.map((p) => p.slice()); const xs = start.map((p) => p[0]); const ys = start.map((p) => p[1]);
      go = (ev) => { const p = at(ev); const dx = clamp(p.x - p0.x, -Math.min(...xs), 100 - Math.max(...xs)); const dy = clamp(p.y - p0.y, -Math.min(...ys), 100 - Math.max(...ys)); q.pinPoly = start.map(([x, y]) => [Math.round((x + dx) * 10) / 10, Math.round((y + dy) * 10) / 10]); place(); };
      up = () => {};
    } else if (drawing) {                                         // draw a new shape; it only replaces the old one if it's big enough
      const trail = [[p0.x, p0.y]]; shape.classList.add('old');
      go = (ev) => { const p = at(ev); const [lx, ly] = trail[trail.length - 1]; if (Math.hypot(p.x - lx, p.y - ly) >= 0.8) trail.push([p.x, p.y]); line.setAttribute('points', pts(trail)); };
      up = () => {
        shape.classList.remove('old'); const xs = trail.map((p) => p[0]); const ys = trail.map((p) => p[1]);
        if (trail.length >= 4 && Math.max(...xs) - Math.min(...xs) >= 3 && Math.max(...ys) - Math.min(...ys) >= 3) {
          const step = Math.max(1, Math.ceil(trail.length / 100)); q.pinPoly = trail.filter((_, k) => k % step === 0).map(([x, y]) => [Math.round(x * 10) / 10, Math.round(y * 10) / 10]);
          q.pinX = Math.round((Math.min(...xs) + Math.max(...xs)) / 2); q.pinY = Math.round((Math.min(...ys) + Math.max(...ys)) / 2);
        }
        place();
      };
    } else {
      const g = e.target.closest('.grow'); const dir = g ? ['gx', 'gy', 'gxy'].find((c) => g.classList.contains(c)) : ''; const inside = !g && e.target.closest('.pinarea');
      const off = inside ? { x: p0.x - q.pinX, y: p0.y - q.pinY } : { x: 0, y: 0 };
      go = (ev) => {
        const p = at(ev);
        if (dir) { if (dir !== 'gy') q.pinW = Math.round(clamp(Math.abs(p.x - q.pinX), 2, 50)); if (dir !== 'gx') q.pinH = Math.round(clamp(Math.abs(p.y - q.pinY), 2, 50)); }
        else { q.pinX = Math.round(clamp(p.x - off.x, 0, 100)); q.pinY = Math.round(clamp(p.y - off.y, 0, 100)); }
        place();
      };
      go(e); up = () => {};
    }
    pic.classList.add('dragging');
    const end = () => { pic.removeEventListener('pointermove', go); pic.classList.remove('dragging'); up(); changed(); };
    pic.addEventListener('pointermove', go); pic.addEventListener('pointerup', end, { once: true }); pic.addEventListener('pointercancel', end, { once: true });
  });
  place();
  const shapeBtn = (v, t) => h('button', { type: 'button', 'aria-pressed': (q.pinShape || 'oval') === v, onclick: () => { if (v === 'draw' && q.pinShape !== 'draw') q.pinPoly = ovalPoints(q); q.pinShape = v; changed(); drawMid(); } }, t);
  const tip = drawing ? 'Draw around the right spot. Drag inside it to move it.' : 'Drag the area to the right spot. Drag the white handles to stretch it.';
  return h('div', { class: 'pinwrap' }, pic, h('div', { class: 'pinrowctl' }, h('div', { class: 'seg small' }, shapeBtn('oval', 'Oval'), shapeBtn('box', 'Box'), shapeBtn('draw', 'Draw')), h('small', { class: 'slidenote' }, tip)));
}

// The slider, set up right on the slide: type the two ends, then drag the marker (or click the line) to the right answer.
function sliderEdit(q) {
  const lo = () => Number(q.min); const hi = () => Number(q.max); const ok = () => hi() > lo();
  const step = () => (hi() - lo() <= 1 ? 0.01 : Number.isInteger(lo()) && Number.isInteger(hi()) ? 1 : 0.1);
  const snap = (x) => { const s = step(); return Math.min(hi(), Math.max(lo(), Number((Math.round(x / s) * s).toFixed(2)))); };
  const save = () => { changed(); drawCards(); drawSide(); };
  const end = (k, label) => h('input', { class: 'endnum', type: 'number', step: 'any', value: q[k], 'aria-label': label, oninput: (e) => { q[k] = e.target.value; if (ok() && q.accept !== '') q.accept = snap(Number(q.accept)); place(); save(); } });
  const tag = h('b'); const knob = h('span', { class: 'knob', role: 'slider', tabindex: '0', 'aria-label': 'Correct answer',
    onkeydown: (e) => { const d = { ArrowLeft: -1, ArrowDown: -1, ArrowRight: 1, ArrowUp: 1 }[e.key]; if (!d || !ok()) return; e.preventDefault(); const from = q.accept === '' ? (lo() + hi()) / 2 : Number(q.accept); q.accept = snap(from + d * step() * (e.shiftKey ? 10 : 1)); place(); save(); } }, tag);
  const hint = h('span', { class: 'linehint' }, 'Click the line to set the right answer'); const note = h('div', { class: 'slidenote' });
  const band = h('span', { class: 'band' }); const bar = h('div', { class: 'sliderbar editbar' }, h('span', { class: 'track' }), band, knob, hint);
  function place() {
    const set = ok() && q.accept !== '' && Number(q.accept) >= lo() && Number(q.accept) <= hi(); const at = set ? ((q.accept - lo()) / (hi() - lo())) * 100 : 50;
    const room = MARGIN_SHARE[q.margin] * 100; band.hidden = !set || !room; band.style.left = Math.max(0, at - room) + '%'; band.style.right = Math.max(0, 100 - at - room) + '%';
    knob.style.left = at + '%'; bar.style.setProperty('--at', at + '%'); knob.hidden = !set; hint.hidden = set || !ok(); tag.textContent = set ? String(Number(q.accept)) : '';
    knob.setAttribute('aria-valuenow', set ? q.accept : ''); knob.setAttribute('aria-valuemin', lo()); knob.setAttribute('aria-valuemax', hi());
    bar.classList.toggle('bad', !ok()); note.textContent = ok() ? '' : 'The highest number must be bigger than the lowest'; note.classList.toggle('warn', !ok());
  }
  const grab = (e) => { if (!ok()) return; e.preventDefault(); bar.setPointerCapture(e.pointerId); bar.classList.add('dragging'); const go = (ev) => { const b = bar.getBoundingClientRect(); const f = Math.min(1, Math.max(0, (ev.clientX - b.left) / b.width)); q.accept = snap(lo() + f * (hi() - lo())); place(); knob.style.left = f * 100 + '%'; bar.style.setProperty('--at', f * 100 + '%'); }; go(e);   // the marker follows the finger; the number snaps
    const move = (ev) => go(ev); const up = () => { bar.removeEventListener('pointermove', move); bar.classList.remove('dragging'); place(); save(); knob.focus({ preventScroll: true }); }; bar.addEventListener('pointermove', move); bar.addEventListener('pointerup', up, { once: true }); bar.addEventListener('pointercancel', up, { once: true }); };
  bar.addEventListener('pointerdown', grab);
  const row = h('div', { class: 'slide big sliderset' }, end('min', 'Lowest number'), bar, end('max', 'Highest number'));
  place();
  // How close counts, like Kahoot's margin: the shaded band on the line shows who still scores.
  const near = h('div', { class: 'nearrow' }, h('span', {}, 'How close counts'), dropdown({ label: 'How close counts', options: optionsOf(MARGINS), value: q.margin, cls: 'slidedd', onchange: (x) => { q.margin = x; changed(); drawMid(); } }),
    h('small', {}, q.margin === 'none' ? 'Only the exact number scores.' : 'Exact gets full points. Inside the band still scores, more the closer.'));
  return h('div', { class: 'slidewrap' }, row, near, note);
}

// The look of the whole quiz: a background color, or your own photo.
function themeBox() {
  const redo = () => { changed(); drawMid(); themeBox(); };
  box.replaceChildren(h('h2', { class: 'big' }, 'Theme'), h('p', {}, 'Background color'),
    h('div', { class: 'swatches' }, Object.entries(BACKGROUNDS).map(([k, t]) => h('button', { type: 'button', 'data-color': k, 'aria-pressed': quiz.color === k, onclick: () => { quiz.color = k; redo(); } }, t))),
    h('p', {}, 'Or your own photo behind every question'), h('div', { class: 'row', style: { 'margin-top': '8px' } }, choosePhoto(quiz.photo ? 'Change photo' : 'Choose a photo', WIDE, (p) => { quiz.photo = p.src; redo(); }), quiz.photo && btn('Crop', async () => { const p = await cropBox(quiz.photo, { ratio: WIDE }); if (p) { quiz.photo = p.src; redo(); } }), quiz.photo && btn('Remove photo', () => { quiz.photo = ''; redo(); })),
    h('div', { class: 'row' }, btn('Done', () => box.close(), 'gold')));
  if (!box.open) box.showModal();
}

function phone(q) {
  if (q.type === 'info') return h('div', { class: 'phone', 'data-preview': '', 'data-color': quiz.color }, h('div', { class: 'play' }, h('div', { class: 'mid-msg' }, h('div', { class: 'big', style: { 'font-size': '34px' } }, q.text || 'Look at the big screen'), q.text && h('div', {}, 'Look at the big screen'))));
  const pairs = q.type === 'match' ? q.prompts.map((x, i) => ({ ...x, answer: q.opts[i] })).filter((x) => x.answer.trim() && (x.text.trim() || x.pic)) : [];
  const clean = { ...q, prompts: pairs, opts: q.type === 'match' ? pairs.map((x) => x.answer) : q.type === 'scale' ? q.opts : q.opts.filter((o) => o.trim()), min: Number(q.min), max: Number(q.max), multi: MULTI.includes(q.type) && q.right.length > 1 && q.rule !== 'any', half: q.rule === 'half' };
  return h('div', { class: 'phone', 'data-preview': '', 'data-color': quiz.color }, h('div', { class: 'play' }, h('div', { class: 'pq' }, q.text || 'Your question'), h('div', { class: 'time' }, h('i', { style: { width: '70%' } })), answerPad(clean, () => {}, q.type === 'match' ? pairs.map((x) => x.pic) : q.pic)));
}

function drawSide() {
  const q = quiz.questions[at]; const set = (k, redraw = true) => (e) => { q[k] = e.target.type === 'checkbox' ? e.target.checked : e.target.value; changed(); drawCards(); if (redraw) drawMid(); };
  const fun = NO_POINTS.includes(q.type); const slide = q.type === 'info';
  const types = [...optionsOf(TYPES).filter((o) => !NO_POINTS.includes(o.value)).map((o) => ({ ...o, group: 'For points' })), ...optionsOf(TYPES).filter((o) => NO_POINTS.includes(o.value)).map((o) => ({ ...o, group: 'No points' }))];
  els.side.replaceChildren(...[
    q.note && h('div', { class: 'tip warn' }, q.note, ' ', btn('Looks right', () => { q.note = ''; changed(); all(); }, '', { style: { color: 'inherit', 'border-color': 'currentColor', 'margin-top': '8px' } })),
    field('Question type', types, q.type, (x) => switchType(q, x)),
    q.type === 'tug' && field('Teams in a solo game', [2, 3, 4].map((n) => ({ value: n, text: `${n} teams` })), q.tugTeams, (x) => { q.tugTeams = Number(x); changed(); }, {}, h('small', {}, "Players get new teams just for this question. In a team game, the game's own teams pull instead.")),
    !slide && field('Scoring', fun ? [{ value: 'fun', text: MODES.fun }] : optionsOf(MODES), q.mode, (x) => { q.mode = x; changed(); drawSide(); }, { disabled: fun }, ['points', 'double'].includes(q.mode) && h('small', {}, `The fastest right answer gets ${q.mode === 'double' ? '2,000' : '1,000'} points, the slowest ${q.mode === 'double' ? '1,000' : '500'}.`)),
    q.type === 'match' && h('small', {}, 'Type a word or add a photo on the left, and its answer on the right. Players see the answers shuffled, and get points for each pair they match.'),
    MULTI.includes(q.type) && (q.right.length > 1 ? field(`${q.right.length} right answers`, optionsOf(RULES), q.rule, (x) => { q.rule = x; changed(); drawMid(); drawSide(); }, {}, h('small', {}, { all: 'Players pick several. Missing one or picking a wrong one scores nothing.', half: 'Half points if they find some but not all. A wrong pick scores nothing.', any: 'Players pick one, and any right answer counts.' }[q.rule])) : h('small', {}, 'Tick more than one answer if several are right.')),
    (q.type === 'wordcloud' || q.type === 'qa') && h('label', { class: 'chk' }, h('input', { type: 'checkbox', checked: q.approve, onchange: set('approve') }), 'Let me check each one before it shows'),
    q.type === 'zoom' && h('label', {}, 'Starting zoom', h('input', { type: 'range', min: 2, max: 14, value: q.zoom, oninput: (e) => { q.zoom = Number(e.target.value); changed(); drawMid(); } })),
    !NO_SLIDE_PHOTOS.includes(q.type) && h('div', { class: 'fld' }, h('span', {}, 'Photos on this slide'),
      q.images.length > 0 && h('div', { class: 'thumbs' }, q.images.map((x, i) => h('div', {}, h('img', { src: x.src, alt: `Photo ${i + 1}` }), tool('crop', `Crop photo ${i + 1}`, async () => { const p = await cropBox(x.src, { biggest: 1000 }); if (p) { q.images[i] = p; changed(); all(); } }), tool('trash', `Remove photo ${i + 1}`, () => { q.images.splice(i, 1); changed(); all(); })))),
      q.images.length < 4 && choosePhoto(q.images.length ? 'Add another photo' : 'Add a photo', 0, (p) => { q.images.push(p); changed(); all(); })),
    h('div', { class: 'fld' }, h('span', {}, 'Background'),
      q.photo && h('div', { class: 'thumbs' }, h('div', {}, h('img', { src: q.photo, alt: 'Background' }), tool('crop', 'Crop background', async () => { const p = await cropBox(q.photo, { ratio: WIDE }); if (p) { q.photo = p.src; changed(); all(); } }), tool('trash', 'Remove background', () => { q.photo = ''; changed(); all(); }))),
      choosePhoto(q.photo ? 'Change background photo' : 'Add background photo', WIDE, (p) => { q.photo = p.src; changed(); all(); }))
  ].filter(Boolean));
}

// Changing the type starts the question fresh: the question and timer stay, answers and files go. Undo brings it all back.
function switchType(q, type) {
  if (type === q.type) return;
  const old = structuredClone(q); const keepMode = !NO_POINTS.includes(type) && !NO_POINTS.includes(q.type);
  const fresh = newQuestion(type); fresh.text = q.text; fresh.time = q.time; if (keepMode) fresh.mode = q.mode;
  for (const k of Object.keys(q)) delete q[k]; Object.assign(q, fresh); changed(); all();
  const lost = old.images.length || old.photo || old.pic || old.sound || old.opts.some((o) => o.trim()) || old.accept || old.body || old.prompts?.some((x) => x.text || x.pic);
  if (!lost) return;
  els.undo?.remove(); const bar = els.undo = h('div', { class: 'undo', role: 'status' }, `Changed to ${TYPES[type]}. Answers and files were cleared.`, btn('Undo', () => { bar.remove(); for (const k of Object.keys(q)) delete q[k]; Object.assign(q, old); changed(); all(); }, 'gold'));
  app.append(bar); setTimeout(() => bar.remove(), 8000);
}

// ---------- play ----------
async function play() {
  const bad = quiz.questions.map((q, i) => [i, problem(q)]).filter(([, p]) => p); const good = quiz.questions.length - bad.length;
  const go = async () => {
    try { await draft.set(quiz); await draft.set(quiz, 'playing'); } catch { return tell("This browser won't hold the quiz. Turn off private browsing, or remove some photos."); }
    try { sessionStorage.removeItem('quizcorps-host'); localStorage.removeItem('quizcorps-host'); } catch {}
    location.href = '/host';
  };
  if (!bad.length) return go();
  box.replaceChildren(h('h2', { class: 'big' }, bad.length === 1 ? '1 question needs fixing' : `${bad.length} questions need fixing`), h('p', {}, bad.slice(0, 6).map(([i, p]) => h('span', { style: { display: 'block' } }, `Question ${i + 1}: ${p}`))),
    h('div', { class: 'row' }, btn('Fix them', () => { box.close(); at = bad[0][0]; all(); }, 'gold'), good > 0 && btn(`Play the other ${good}`, go)));
  box.showModal();
}
