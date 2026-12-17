// Reading and saving quizzes. All of this happens in the host's browser.
//  - A CSV holds the questions as text, and can name photo and sound files.
//  - A saved quiz (.quiz) is one file with the questions, photos, sounds and theme inside.

import { TYPES, MODES, BACKGROUNDS, LONGEST, MULTI, RULES, NO_POINTS, newQuestion } from './types.js';

export const newQuiz = () => ({ title: '', color: 'cream', photo: '', questions: [] });

// ---------- photos and sounds ----------
const asDataUrl = (blob) => new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = no; r.readAsDataURL(blob); });

// Shrink a photo so quizzes stay small. Returns { src, ratio }.
export async function readPhoto(file, biggest = 1280) {
  const url = URL.createObjectURL(file);
  try {
    const img = new Image(); img.src = url;
    await img.decode();
    const w0 = img.naturalWidth || 1000; const h0 = img.naturalHeight || 700;
    const k = Math.min(1, biggest / Math.max(w0, h0));
    const c = document.createElement('canvas'); c.width = Math.round(w0 * k); c.height = Math.round(h0 * k);
    const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(img, 0, 0, c.width, c.height);
    return { src: c.toDataURL('image/jpeg', 0.8), ratio: c.width / c.height };
  } catch { throw new Error(`Couldn't open ${file.name}. Use a JPG or PNG photo.`); } finally { URL.revokeObjectURL(url); }
}
// Cut a photo down to the part inside box (in 0 to 1), and shrink it.
export async function cutPhoto(src, box, biggest = 1280, quality = 0.82) {
  const img = new Image(); img.src = src; await img.decode();
  const w = box.w * img.naturalWidth; const t = box.h * img.naturalHeight; const k = Math.min(1, biggest / Math.max(w, t)); const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w * k)); c.height = Math.max(1, Math.round(t * k));
  const g = c.getContext('2d'); g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); g.drawImage(img, box.x * img.naturalWidth, box.y * img.naturalHeight, w, t, 0, 0, c.width, c.height);
  return { src: c.toDataURL('image/jpeg', quality), ratio: c.width / c.height };
}
export const tiny = (src) => cutPhoto(src, { x: 0, y: 0, w: 1, h: 1 }, 420, 0.75);       // a small copy for phones
export async function readSound(file) {
  if (!/^audio\//.test(file.type) && !/\.(mp3|m4a|wav|ogg)$/i.test(file.name)) throw new Error(`${file.name} isn't a sound file. Use an MP3.`);
  if (file.size > 3 * 1024 * 1024) throw new Error(`${file.name} is too big. Trim it to about 15 seconds.`);
  let src = await asDataUrl(file);
  if (!src.startsWith('data:audio/')) src = src.replace(/^data:[^;,]*/, 'data:audio/mpeg');
  return { src, name: file.name };
}

// ---------- CSV ----------
async function readText(file) {
  const bytes = new Uint8Array(await file.arrayBuffer());
  if (bytes[0] === 0xff && bytes[1] === 0xfe) return new TextDecoder('utf-16le').decode(bytes);
  try { return new TextDecoder('utf-8', { fatal: true }).decode(bytes); } catch {
    throw new Error(`The letters in ${file.name} are scrambled. In Excel, choose Save As, then "CSV UTF-8".`);
  }
}
export function parseCsv(text) {
  text = text.replace(/^﻿/, '').replace(/^sep=.\r?\n/i, '');
  // Excel uses ; instead of , in some countries, so look at the first line to find out.
  const first = text.split(/\r?\n/, 1)[0];
  const sep = [',', ';', '\t'].sort((a, b) => first.split(b).length - first.split(a).length)[0];
  const rows = []; let row = []; let cell = ''; let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (quoted) { if (c === '"' && text[i + 1] === '"') { cell += '"'; i++; } else if (c === '"') quoted = false; else cell += c; }
    else if (c === '"' && !cell.trim()) { quoted = true; cell = ''; }
    else if (c === sep) { row.push(cell); cell = ''; }
    else if (c === '\n') { row.push(cell); rows.push(row); row = []; cell = ''; }
    else if (c !== '\r') cell += c;
  }
  if (cell || row.length) { row.push(cell); rows.push(row); }
  return rows.map((r) => r.map((c) => c.trim())).filter((r) => r.some(Boolean));
}
const squash = (s) => String(s).toLowerCase().replace(/[^a-z]/g, '');
const TYPE_WORDS = { ...Object.fromEntries(Object.entries(TYPES).flatMap(([k, v]) => [[k, k], [squash(v), k]])), multiplechoice: 'multiple', tf: 'truefalse', type: 'typeanswer', open: 'typeanswer', order: 'puzzle', droppin: 'pin', pairs: 'match', slide: 'info', information: 'info', teamtugofwar: 'tug', typetheanswer: 'typeanswer', tugofwar: 'tug', questions: 'qa' };
const POINT_WORDS = { yes: 'points', y: 'points', points: 'points', forpoints: 'points', double: 'double', doublepoints: 'double', no: 'fun', n: 'fun', nopoints: 'fun', bet: 'bet', betyourpoints: 'bet' };

export function questionsFromCsv(text) {
  const rows = parseCsv(text);
  const head = (rows.shift() || []).map((x) => x.toLowerCase().replace(/\s/g, ''));
  if (!head.includes('type') || !head.includes('question')) throw new Error('The first line of the CSV needs the column names: type, question, option1 and so on. Download the example CSV to copy it.');
  return rows.map((r) => {
    const get = (name) => r[head.indexOf(name)] ?? '';
    const type = TYPE_WORDS[squash(get('type'))];
    const opts = [1, 2, 3, 4].map((n) => get('option' + n)); const correct = get('correct');
    const q = newQuestion(type || 'multiple', { text: get('question'), time: Math.min(300, Math.max(5, parseInt(get('time'), 10) || 20)) });
    if (type === 'slider') { q.min = opts[0] === '' ? 0 : Number(opts[0]); q.max = opts[1] === '' ? 10 : Number(opts[1]); q.accept = correct; }
    else if (type === 'typeanswer' || type === 'zoom') q.accept = correct;
    else if (type === 'info') q.body = opts[0];
    else if (type === 'match') opts.forEach((o, i) => { const k = o.indexOf('='); if (k > 0) { q.prompts[i].text = o.slice(0, k).trim(); q.opts[i] = o.slice(k + 1).trim(); } else q.opts[i] = o; });      // written as: France = Paris
    else if (type === 'truefalse' || type === 'tug' || type === 'scale') opts.slice(0, 2).forEach((o, i) => { if (o) q.opts[i] = o; });
    else q.opts = opts;
    if (!NO_POINTS.includes(q.type)) {
      q.mode = POINT_WORDS[squash(get('points'))] || 'points';
      // "correct" can be the answer's number or the answer itself. Put | between several, like 1|3.
      if (!q.accept) {
        const find = (c) => { const same = q.opts.findIndex((o) => o && o.toLowerCase() === c.toLowerCase()); return same >= 0 ? same : /^[1-4]$/.test(c) ? Number(c) - 1 : -1; };
        const whole = find(correct); q.right = whole >= 0 ? [whole] : [...new Set(correct.split('|').map((c) => find(c.trim())).filter((x) => x >= 0))].sort();
        if (!MULTI.includes(q.type)) q.right = q.right.slice(0, 1);
        if (RULES[squash(get('rule'))]) q.rule = squash(get('rule'));
        const near = { exact: 'none', none: 'none', low: 'low', medium: 'medium', high: 'high', maximum: 'max', max: 'max' }[squash(get('rule'))]; if (type === 'slider' && near) q.margin = near;   // slider: how close counts
      }
    }
    const long = q.text.length > LONGEST.question || q.opts.some((o) => o.length > LONGEST.answer);
    q.text = q.text.slice(0, LONGEST.question); q.opts = q.opts.map((o) => o.slice(0, LONGEST.answer));
    q.files = { photo: get('photo'), background: get('background'), sound: get('sound') };
    if (!type) q.note = `The CSV said "${get('type')}", which isn't a question type. Check this one.`;
    else if (r.length > head.length && r.slice(head.length).some(Boolean)) q.note = 'This line had too many commas, so the answers may be in the wrong boxes. Check this one.';
    else if (long) q.note = `Some of this was cut off. Questions can be ${LONGEST.question} letters long, and answers ${LONGEST.answer}.`;
    return q;
  });
}

// ---------- opening whatever the host picked ----------
// Returns { quiz, notes }. notes are things the host should know about.
export async function openFiles(files) {
  files = [...files]; const notes = [];
  const saved = files.find((f) => /\.(quiz|json)$/i.test(f.name));
  if (saved) return { quiz: checkQuiz(await saved.text()), notes };
  const csv = files.find((f) => /\.(csv|tsv|txt)$/i.test(f.name));
  if (!csv) throw new Error(files.some((f) => /\.(xlsx?|numbers)$/i.test(f.name)) ? 'That\'s a spreadsheet. Save it as a CSV first, then upload the CSV.' : 'Pick a CSV or a saved .quiz file. Photos can come along with a CSV.');
  const quiz = newQuiz(); quiz.title = csv.name.replace(/\.\w+$/, '').replace(/[-_]+/g, ' ');
  quiz.questions = questionsFromCsv(await readText(csv));
  if (!quiz.questions.length) throw new Error('That CSV has no questions in it.');
  const find = (name) => files.find((f) => f.name.normalize().toLowerCase() === name.normalize().toLowerCase());
  const missing = new Set();
  for (const q of quiz.questions) {
    for (const what of ['photo', 'background', 'sound']) {
      for (const name of q.files[what].split('|').map((x) => x.trim()).filter(Boolean)) {
        const f = find(name); if (!f) { missing.add(name); continue; }
        try {
          if (what === 'sound') { const s = await readSound(f); q.sound = s.src; q.soundName = s.name; } else if (what === 'background') q.photo = (await readPhoto(f)).src;
          else { const p = await readPhoto(f, 1000); if (q.type === 'zoom' || q.type === 'pin') { q.pic = p.src; q.ratio = p.ratio; } else if (q.images.length < 4) q.images.push(p); }
        } catch (e) { notes.push(e.message); }
      }
    }
    // In a matching question, "flag.jpg = France" uses the picture if you uploaded it.
    if (q.type === 'match') for (const x of q.prompts) if (/\.(jpe?g|png|webp|gif)$/i.test(x.text)) { const f = find(x.text); if (!f) { missing.add(x.text); continue; } try { const p = await readPhoto(f, 800); Object.assign(x, { text: '', pic: p.src, ratio: p.ratio, small: (await tiny(p.src)).src }); } catch (e) { notes.push(e.message); } }
    delete q.files;
  }
  if (missing.size) notes.push(`These files weren't in your upload: ${[...missing].join(', ')}. Add them in the editor, or upload again and select the CSV, photos and sounds together.`);
  return { quiz, notes };
}

// A saved quiz may come from someone else, so only keep the parts we know.
export function checkQuiz(text) {
  let d; try { d = JSON.parse(text); } catch { d = null; }
  if (!d || d.app !== 'quizcorps' || !Array.isArray(d.questions)) throw new Error("That file isn't a saved QuizCorps quiz.");
  const media = (v, kind) => (typeof v === 'string' && v.startsWith(`data:${kind}/`) ? v : '');
  return {
    title: String(d.title || '').slice(0, 60), color: BACKGROUNDS[d.color] ? d.color : 'cream', photo: media(d.photo, 'image'),
    questions: d.questions.filter((q) => q && TYPES[q.type]).map((q) => {
      const base = newQuestion(q.type); const out = { ...base };
      for (const k of Object.keys(base)) if (typeof q[k] === typeof base[k] || (['accept', 'min', 'max', 'time'].includes(k) && ['string', 'number'].includes(typeof q[k]))) out[k] = q[k];
      out.accept = String(out.accept); out.opts = (Array.isArray(q.opts) ? q.opts : base.opts).slice(0, 4).map((o) => String(o).slice(0, LONGEST.answer)); out.text = out.text.slice(0, LONGEST.question);
      out.mode = NO_POINTS.includes(out.type) ? 'fun' : MODES[out.mode] ? out.mode : 'points';
      out.right = (Array.isArray(q.right) ? q.right : Number.isInteger(q.correct) && q.correct >= 0 ? [q.correct] : []).filter((x) => Number.isInteger(x) && x >= 0 && x < 4); if (!RULES[out.rule]) out.rule = 'all';
      out.images = (Array.isArray(q.images) ? q.images : []).slice(0, 4).map((x) => ({ src: media(x?.src, 'image'), ratio: Number(x?.ratio) > 0 ? Number(x.ratio) : 1.5 })).filter((x) => x.src); out.body = String(out.body).slice(0, LONGEST.info);
      out.prompts = out.type === 'match' ? [0, 1, 2, 3].map((i) => { const x = q.prompts?.[i] || {}; return { text: String(x.text || '').slice(0, LONGEST.answer), pic: media(x.pic, 'image'), small: media(x.small, 'image'), ratio: Number(x.ratio) > 0 ? Number(x.ratio) : 1 }; }) : [];
      if (Number(q.pinW) > 0 && Number(q.pinH) > 0) { out.pinW = Math.min(50, Number(q.pinW)); out.pinH = Math.min(50, Number(q.pinH)); }   // the size of an oval or box area
      if (Array.isArray(q.pinPoly)) out.pinPoly = q.pinPoly.slice(0, 120).filter((x) => Array.isArray(x) && x.every((n) => Number.isFinite(+n))).map(([x, y]) => [+x, +y]);   // a drawn area
      out.photo = media(q.photo, 'image'); out.pic = media(q.pic, 'image'); out.sound = media(q.sound, 'audio');
      return out;
    })
  };
}
export function saveQuiz(quiz) {
  const blob = new Blob([JSON.stringify({ app: 'quizcorps', v: 1, ...quiz })], { type: 'application/octet-stream' });
  const a = document.createElement('a'); a.href = URL.createObjectURL(blob);
  a.download = (quiz.title.trim().replace(/[^\p{L}\p{N} _-]/gu, '').replace(/\s+/g, '-') || 'my-quiz') + '.quiz';
  document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 60000);
}

// ---------- the draft ----------
// The open quiz is kept in this browser only, so a refresh doesn't lose it
// and the big screen can pick it up from the editor.
function db() { return new Promise((ok, no) => { const r = indexedDB.open('quizcorps', 1); r.onupgradeneeded = () => r.result.createObjectStore('quiz'); r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); }); }
async function tx(mode, run) { const d = await db(); return new Promise((ok, no) => { const t = d.transaction('quiz', mode); const r = run(t.objectStore('quiz')); t.oncomplete = () => { d.close(); ok(r.result); }; t.onerror = t.onabort = () => { d.close(); no(t.error); }; }); }
export const draft = {
  get: (k = 'draft') => tx('readonly', (s) => s.get(k)).catch(() => null),
  set: (quiz, k = 'draft') => tx('readwrite', (s) => s.put(quiz, k)),
  clear: (k = 'draft') => tx('readwrite', (s) => s.delete(k)).catch(() => {})
};
