// One live game: who is playing, which question is up, and who gets points.
//
// A question goes through these phases:
//   ready -> (bet) -> ask -> (drum) -> reveal -> (scores) -> next question ... -> podium
// The server keeps the clock, so every device agrees on it.

const crypto = require('crypto');

// ---- Numbers you might want to change ----
const READY_MS = 3000;        // the 3-2-1 countdown
const BET_MS = 12000;         // time to place a bet
const DRUM_MS = 3000;         // drumroll
const MAX_PLAYERS = 5000;     // a safety stop against spam, far more than a room can hold
const SEND_EVERY = 150;       // with a crowd, group updates together instead of sending each one (milliseconds)
const FULL_POINTS = 1000;     // the fastest right answer; the slowest gets half
const TUG_BONUS = 300;        // for everyone on the team that wins tug-of-war
// How close a slider answer has to be, as a share of the whole slider. Closer still scores more.
const MARGINS = { none: 0, low: 0.05, medium: 0.1, high: 0.2, max: 0.4 };
const FIRST_BET = 300;        // a player with fewer points than this can still bet this much
const TEAMS = ['Red', 'Gold', 'Blue', 'Green'];
const GRACE_MS = 8000;        // if a phone drops out, wait this long for it before moving on

const NO_POINTS = ['poll', 'wordcloud', 'scale', 'ranking', 'qa', 'info'];           // no right answer
const CHOICE = ['multiple', 'truefalse', 'sound', 'tug', 'poll'];
const TYPED = ['typeanswer', 'zoom'];
const ORDER = ['puzzle', 'ranking', 'match'];            // the answers get shuffled
const TYPES = [...CHOICE, ...TYPED, ...ORDER, 'slider', 'pin', 'wordcloud', 'scale', 'qa', 'info'];
const KINDS = ['fox', 'owl', 'cat', 'bear', 'ram', 'eagle', 'wolf', 'hare', 'frog'];
const LONGEST_QUESTION = 250; const LONGEST_ANSWER = 120; const LONGEST_INFO = 600;   // letters. Also in public/js/types.js
const MOVES = ['jump', 'spin', 'shake', 'confetti'];
// A character is an animal, a color and an extra, such as "fox.2.1".
const cleanKind = (v) => (/^[a-z]+\.[0-7]\.[0-5]$/.test(v) && KINDS.includes(v.split('.')[0]) ? v : `${KINDS[crypto.randomInt(KINDS.length)]}.${crypto.randomInt(8)}.0`);
const COLORS = ['cream', 'ink', 'navy', 'forest', 'plum', 'slate'];

const text = (v, max) => String(v ?? '').replace(/\s+/g, ' ').trim().slice(0, max);
const num = (v, fallback) => (v !== '' && v !== null && Number.isFinite(Number(v)) ? Number(v) : fallback);
const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const shuffle = (list) => { const a = list.slice(); for (let i = a.length - 1; i > 0; i--) { const j = crypto.randomInt(i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; };

// Forgiving comparison for typed answers, in any language: ignores capitals, spaces,
// punctuation and accents, so "Café!" matches "cafe".
function plain(s) {
  return String(s).normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/և/g, 'եւ').replace(/[^\p{L}\p{M}\p{N}]/gu, '');
}

// Tidy one question from the host's browser. Never trust what a browser sends.
function cleanQuestion(q) {
  if (!q || !TYPES.includes(q.type)) return null;
  let opts = (Array.isArray(q.opts) ? q.opts : []).slice(0, 4).map((o) => text(o, LONGEST_ANSWER));
  const image = (v, most) => (/^data:image\//.test(v || '') && v.length < most ? v : '');
  let prompts = [];
  if (q.type === 'match') {                                   // pairs: what they see, and the answer that belongs to it
    prompts = opts.map((o, i) => ({ text: text(q.prompts?.[i]?.text, LONGEST_ANSWER), pic: image(q.prompts?.[i]?.small, 260000), answer: o })).filter((x) => x.answer && (x.text || x.pic));
    opts = prompts.map((x) => x.answer);
  }
  if (q.type === 'scale') opts = [opts[0] || 'No', opts[1] || 'Yes'];
  else {
    // Blank answers are left out, so the number of the right one may shift.
    const keep = opts.map((o, i) => [o, i]).filter(([o]) => o);
    q = { ...q, right: (Array.isArray(q.right) ? q.right : []).map((x) => keep.findIndex(([, i]) => i === x)).filter((x) => x >= 0) };
    opts = keep.map(([o]) => o);
  }
  const min = num(q.min, 0); const max = Math.max(min + 1, num(q.max, 10));
  return {
    type: q.type, text: text(q.text, LONGEST_QUESTION), opts, right: Array.isArray(q.right) ? q.right : [], rule: ['all', 'half', 'any'].includes(q.rule) ? q.rule : 'all',
    prompts, body: String(q.body ?? '').slice(0, LONGEST_INFO), accept: text(q.accept, 400), min, max,
    time: clamp(num(q.time, 20), 5, 300) * 1000,
    mode: NO_POINTS.includes(q.type) ? 'fun' : ['points', 'double', 'bet', 'fun'].includes(q.mode) ? q.mode : 'points',
    pic: q.type === 'pin' ? image(q.pic, 900000) : '',
    pinX: clamp(num(q.pinX, 50), 0, 100), pinY: clamp(num(q.pinY, 50), 0, 100), pinR: clamp(num(q.pinR, 12), 4, 40), ratio: clamp(num(q.ratio, 1.5), 0.2, 5), pinShape: ['box', 'draw'].includes(q.pinShape) ? q.pinShape : 'oval', pinPoly: cleanPoly(q.pinPoly),
    pinW: clamp(num(q.pinW, num(q.pinR, 12)), 2, 50), pinH: clamp(num(q.pinH, num(q.pinR, 12) * clamp(num(q.ratio, 1.5), 0.2, 5)), 2, 50),
    approve: !!q.approve, margin: q.margin in MARGINS ? q.margin : 'medium', tugTeams: clamp(Math.round(num(q.tugTeams, 2)), 2, 4)
  };
}

class Game {
  constructor(code, key, quiz) {
    this.code = code; this.key = key;
    this.title = text(quiz?.title, 60) || 'Quiz';
    this.color = COLORS.includes(quiz?.color) ? quiz.color : 'cream';
    this.quiz = (Array.isArray(quiz?.questions) ? quiz.questions : []).slice(0, 100).map((q) => {
      const c = cleanQuestion(q); if (c) c.at = num(q.at, 0); return c;   // "at" is its place in the host's own copy
    }).filter(Boolean);
    this.players = new Map();          // token -> player
    this.hosts = new Set();
    this.hostGoneSince = Date.now();
    this.teams = 0;                    // 0 = everyone plays solo
    this.i = -1; this.phase = 'lobby';
    this.endAt = 0; this.pausedLeft = null; this.timer = null;
    this.posts = []; this.pullN = 0; this.shares = []; this.winners = [];
  }
  get q() { return this.quiz[this.i]; }
  get list() { return [...this.players.values()]; }
  get multi() { return !!this.q && ['multiple', 'sound'].includes(this.q.type) && this.q.right.length > 1 && this.q.rule !== 'any'; }
  get online() { return this.list.filter((p) => p.ws); }
  // People to wait for: everyone connected, and anyone who dropped out a moment ago.
  get expected() { return this.list.filter((p) => p.ws || Date.now() - p.lostAt < GRACE_MS); }
  get screens() { return [...this.hosts].filter((w) => w.role === 'screen').length; }

  // ---------- people coming and going ----------
  addHost(ws, role) {
    ws.game = this; ws.role = role; this.hosts.add(ws); this.hostGoneSince = null;
    if (role === 'screen') { if (this.autoPaused) { this.autoPaused = false; if (this.pausedLeft !== null) this.resume(); } this.save(); }
    this.update();
  }
  addPlayer(ws, m) {
    let p = this.players.get(String(m.token || '')); let late = false;
    if (!p) {
      const want = text(m.name, 14);
      if (!want) return send(ws, { t: 'error', text: 'Type your name first.' });
      // Same name as someone who dropped out? It's probably them on another device or browser.
      const lost = this.list.find((x) => !x.ws && x.name.toLowerCase() === want.toLowerCase());
      if (lost && m.same === undefined) return send(ws, { t: 'same', name: lost.name, score: lost.score });
      if (lost && m.same) { p = lost; this.players.delete(p.token); p.token = crypto.randomBytes(12).toString('hex'); this.players.set(p.token, p); }
      else {
        if (this.players.size >= MAX_PLAYERS) return send(ws, { t: 'error', text: 'This game is full.' });
        let name = want; let n = 2;
        while (this.list.some((x) => x.name.toLowerCase() === name.toLowerCase())) name = `${want} ${n++}`;
        // Joining late? Start level with whoever is in last place, so it's still worth playing.
        late = !['lobby', 'podium'].includes(this.phase);
        const start = late && this.online.length ? Math.min(...this.online.map((x) => x.score)) : 0;
        p = { id: crypto.randomBytes(4).toString('hex'), token: crypto.randomBytes(12).toString('hex'), name, kind: cleanKind(m.kind), score: start, prev: start, streak: 0, right: 0, team: this.smallestTeam(), answer: undefined, bet: null, mark: 0, gain: 0, speed: 0, lastFun: 0, lostAt: 0, from: Math.max(0, this.i) };
        if (this.pullN) p.pull = this.pullReal ? p.team : this.smallestPull();     // joining during tug-of-war: help the smallest team
        this.players.set(p.token, p);
      }
    }
    if (p.ws && p.ws !== ws) { const old = p.ws; old.game = null; send(old, { t: 'gone', why: 'moved', text: 'This game is open in another tab or on another device.' }); old.close(); }
    p.ws = ws; ws.game = this; ws.role = 'player'; ws.player = p;
    send(ws, { t: 'joined', token: p.token, code: this.code, name: p.name, late: late ? p.score : null });
    if (this.phase === 'ask') this.sendPicture(p);
    send(ws, this.playerView(p)); this.soon(this.phase === 'lobby'); if (late) this.saveSoon();
  }
  disconnected(ws) {
    if (ws.role === 'player') {
      const p = ws.player; if (p.ws !== ws) return;
      p.ws = null; p.lostAt = Date.now();
      setTimeout(() => { if (!this.closed) this.checkAllIn(); }, GRACE_MS + 100).unref();
      this.soon();
    } else {
      this.hosts.delete(ws);
      // No big screen? Stop the clock until it's back.
      if (!this.screens && ['ask', 'bet'].includes(this.phase) && this.pausedLeft === null) { this.pause(); this.autoPaused = true; }
      if (!this.hosts.size) this.hostGoneSince = Date.now();
      this.update();
    }
  }
  // A copy of the game for the big screen to keep, in case the server restarts.
  save() { this.toScreens({ t: 'save', save: { i: this.i, phase: this.phase, teams: this.teams, players: this.list.map(({ id, token, name, kind, score, prev, streak, right, team, from }) => ({ id, token, name, kind, score, prev, streak, right, team, from })) } }); }
  restore(d) {
    this.teams = [2, 3, 4].includes(d.teams) ? d.teams : 0;
    (Array.isArray(d.players) ? d.players : []).slice(0, MAX_PLAYERS).forEach((p) => {
      if (!/^[0-9a-f]{24}$/.test(p.token) || !/^[0-9a-f]{8}$/.test(p.id)) return;
      const whole = (x) => Math.max(0, Math.round(num(x, 0)));
      this.players.set(p.token, { id: p.id, token: p.token, name: text(p.name, 18) || 'Player', kind: cleanKind(p.kind), score: whole(p.score), prev: whole(p.score), streak: whole(p.streak), right: whole(p.right), team: clamp(whole(p.team), 0, Math.max(0, this.teams - 1)), from: whole(p.from), answer: undefined, bet: null, mark: 0, gain: 0, speed: 0, lastFun: 0, lostAt: 0 });
    });
    const i = clamp(Math.round(num(d.i, -1)), -1, this.quiz.length - 1); const done = ['reveal', 'scores', 'info'].includes(d.phase);
    this.i = done || d.phase === 'podium' ? i : i - 1;              // an interrupted question gets asked again
    this.phase = d.phase === 'podium' ? 'podium' : this.i < 0 ? 'lobby' : 'scores'; if (this.phase === 'lobby') this.i = -1;
    this.mix = [...Array(this.q ? this.q.opts.length : 0).keys()];
  }
  close() {
    clearTimeout(this.timer); this.closed = true;
    for (const ws of [...this.hosts, ...this.online.map((p) => p.ws)]) { ws.game = null; send(ws, { t: 'gone', why: 'ended', text: 'The game has ended. Thanks for playing!' }); ws.close(); }
  }
  smallestTeam() {
    if (!this.teams) return 0;
    const n = Array(this.teams).fill(0); this.list.forEach((p) => n[p.team]++);
    return n.indexOf(Math.min(...n));
  }
  dealTeams() { shuffle(this.list).forEach((p, k) => { p.team = this.teams ? k % this.teams : 0; }); }

  // ---------- messages from players ----------
  fromPlayer(ws, m) {
    const p = ws.player;
    if (m.t === 'name' && typeof m.name === 'string') {        // names can change in the waiting room, but not once the game has started
      if (this.phase !== 'lobby') return send(ws, { t: 'error', text: "The game has started, so names can't change now." });
      const want = text(m.name, 14); if (!want) return;
      let name = want; let n = 2; while (this.list.some((x) => x !== p && x.name.toLowerCase() === name.toLowerCase())) name = `${want} ${n++}`;
      p.name = name; send(ws, this.playerView(p)); return this.soon(true);
    }
    if (m.t === 'kind' && typeof m.kind === 'string') { p.kind = cleanKind(m.kind); send(ws, this.playerView(p)); return this.soon(this.phase === 'lobby'); }
    if (m.t === 'move') {                                     // their character does something on the big screen
      if (Date.now() - p.lastFun < 250 || !MOVES.includes(m.m) || !['lobby', 'reveal', 'scores', 'podium', 'info'].includes(this.phase)) return;
      p.lastFun = Date.now();
      return this.toScreens({ t: 'move', id: p.id, m: m.m });
    }
    if (m.t === 'leave') { this.players.delete(p.token); p.ws = null; ws.game = null; ws.close(); if (!this.checkAllIn()) this.soon(); return; }
    if (m.t === 'betdraft' && this.phase === 'bet' && p.bet === null && m.n === this.publicQuestion().n) { p.draftBet = Math.round(num(m.v, 0)); return; }   // where their slider is now
    if (m.t === 'bet' && this.phase === 'bet' && p.bet === null && m.n === this.publicQuestion().n) {
      p.bet = clamp(Math.round(num(m.v, 0)), 0, Math.max(p.score, FIRST_BET));
      send(ws, this.playerView(p)); this.soon();
      if (this.expected.every((x) => x.bet !== null)) this.startAsk();
      return;
    }
    if (m.t === 'vote' && this.q?.type === 'qa' && this.phase === 'ask') {
      const post = this.posts.find((x) => x.id === m.id && x.ok);
      if (!post) return;
      if (post.votes.has(p.id)) post.votes.delete(p.id); else post.votes.add(p.id);
      send(ws, this.playerView(p)); return this.soon(true);
    }
    if (m.t === 'answer' && this.phase === 'ask' && m.n === this.publicQuestion().n) this.takeAnswer(p, m.v);
  }

  takeAnswer(p, v) {
    const q = this.q; const n = q.opts.length;
    if (q.type === 'wordcloud' || q.type === 'qa') {          // up to three each
      const words = text(v, q.type === 'qa' ? 120 : 24);
      if (!words || this.posts.filter((x) => x.by === p.id).length >= 50) return;   // send as many as you like; the host can take any off the screen
      this.posts.push({ id: crypto.randomBytes(4).toString('hex'), by: p.id, text: words, ok: !q.approve, votes: new Set() });
      p.answer = words;
      send(p.ws, this.playerView(p)); return this.soon(q.type === 'qa');
    }
    if (p.answer !== undefined) return;                        // one go only
    if (this.multi) { if (!Array.isArray(v) || !v.length || new Set(v).size !== v.length || !v.every((x) => Number.isInteger(x) && x >= 0 && x < n)) return; }
    else if (CHOICE.includes(q.type)) { if (!Number.isInteger(v) || v < 0 || v >= n) return; }
    else if (TYPED.includes(q.type)) { v = text(v, 60); if (!v) return; }
    else if (q.type === 'slider') { v = num(v, null); if (v === null) return; v = clamp(v, q.min, q.max); }
    else if (q.type === 'scale') { if (![1, 2, 3, 4, 5].includes(v)) return; }
    else if (q.type === 'pin') { if (!v || num(v.x, null) === null || num(v.y, null) === null) return; v = { x: clamp(Number(v.x), 0, 100), y: clamp(Number(v.y), 0, 100) }; }
    else if (ORDER.includes(q.type) || q.type === 'match') {  // positions on the player's screen -> real answers
      if (!Array.isArray(v) || v.length !== n || new Set(v).size !== n || !v.every((x) => Number.isInteger(x) && x >= 0 && x < n)) return;
      v = v.map((x) => this.mix[x]);
    }
    p.answer = v; p.speed = clamp(this.left() / q.time, 0, 1); p.mark = this.mark(v);
    if (q.type === 'tug') this.pullRope();
    send(p.ws, this.playerView(p));
    if (!this.checkAllIn()) this.soon();
  }
  checkAllIn() {
    if (this.phase !== 'ask' || !this.online.length || this.pausedLeft !== null || ['wordcloud', 'qa'].includes(this.q.type)) return false;
    if (!this.expected.every((p) => p.answer !== undefined)) return false;
    this.endAsk(); return true;
  }

  // How right is this answer? 1 = right, 0 = wrong, in between = partly right.
  mark(v) {
    const q = this.q;
    if (this.multi) {                                          // several right answers, and players pick more than one
      const good = v.filter((x) => q.right.includes(x)).length;
      if (good < v.length || !good) return 0;                  // any wrong pick means no points
      return good === q.right.length ? 1 : q.rule === 'half' ? 0.5 : 0;
    }
    if (CHOICE.includes(q.type)) return q.right.includes(v) ? 1 : 0;
    if (TYPED.includes(q.type)) return q.accept.split('|').some((a) => plain(a) && plain(a) === plain(v)) ? 1 : 0;
    if (q.type === 'slider') {                                  // spot on = full marks; inside the margin = between full and a quarter
      const off = Math.abs(v - Number(q.accept)); const range = q.max - q.min; const room = MARGINS[q.margin] * range;
      if (off <= range * 1e-6) return 1;
      return room && off <= room ? 1 - 0.75 * (off / room) : 0;
    }
    if (q.type === 'match') return v.filter((x, i) => q.opts[x] === q.opts[i]).length / v.length;
    if (q.type === 'puzzle') { const k = v.filter((x, i) => x === i).length / v.length; return k; }
    if (q.type === 'pin' && q.pinShape === 'draw' && q.pinPoly.length >= 3) return inPoly(v.x, v.y, q.pinPoly) ? 1 : 0;   // inside the shape the host drew
    if (q.type === 'pin') { const dx = (v.x - q.pinX) / q.pinW; const dy = (v.y - q.pinY) / q.pinH; return (q.pinShape === 'box' ? Math.abs(dx) <= 1 && Math.abs(dy) <= 1 : dx * dx + dy * dy <= 1) ? 1 : 0; }   // inside the oval or box
    return 0;
  }
  // Tug-of-war: who pulls together. Team games use their teams. Solo games make new teams for each tug question.
  dealPull() {
    this.pullN = 0; this.pullReal = false; this.shares = []; this.winners = []; this.list.forEach((p) => { p.pull = null; });
    const q = this.q; if (!q || q.type !== 'tug') return;
    if (this.teams) { this.pullN = this.teams; this.pullReal = true; this.list.forEach((p) => { p.pull = p.team; }); }
    else { const n = Math.min(q.tugTeams, this.list.length); if (n < 2) return; this.pullN = n; shuffle(this.list).forEach((p, k) => { p.pull = k % n; }); }   // too few people: a normal question
    this.shares = Array(this.pullN).fill(0);
  }
  smallestPull() { const n = Array(this.pullN).fill(0); this.list.forEach((p) => { if (p.pull !== null && p.pull !== undefined) n[p.pull]++; }); return n.indexOf(Math.min(...n)); }
  // Each team's share of right answers moves the rope (or the knot) toward the best team.
  pullRope() {
    if (!this.pullN) return;
    this.shares = [...Array(this.pullN).keys()].map((t) => { const team = this.list.filter((p) => p.pull === t && (p.ws || p.answer !== undefined)); return team.length ? team.filter((p) => p.mark === 1).length / team.length : 0; });
    const top = Math.max(...this.shares);
    this.winners = top > 0 && this.shares.some((s) => s < top) ? this.shares.map((s, t) => (s === top ? t : -1)).filter((t) => t >= 0) : [];
  }

  // ---------- moving through the game ----------
  phaseTo(phase, ms, then) {
    clearTimeout(this.timer); this.phase = phase; this.pausedLeft = null; this.then = then || null;
    this.endAt = ms ? Date.now() + ms : 0; this.total = ms || 0;
    if (ms) this.timer = setTimeout(then, ms);
    this.autoPaused = false;
    if (ms && !this.screens && ['ask', 'bet'].includes(phase)) { this.pause(); this.autoPaused = true; }
    this.save(); this.update();
  }
  pause() { this.pausedLeft = this.left(); clearTimeout(this.timer); }
  resume() { this.endAt = Date.now() + this.pausedLeft; this.timer = setTimeout(this.then, this.pausedLeft); this.pausedLeft = null; }
  left() { return this.pausedLeft ?? Math.max(0, this.endAt - Date.now()); }

  nextQuestion() {
    this.i++;
    if (!this.q) return this.phaseTo('podium');
    if (this.q.type === 'info') { this.mix = []; return this.phaseTo('info'); }           // just something to look at: no clock, no answers
    this.posts = []; this.pullN = 0; this.shares = []; this.winners = [];
    const n = this.q.opts.length;
    this.mix = [...Array(n).keys()];
    if ((ORDER.includes(this.q.type) || this.q.type === 'match') && n > 1) do this.mix = shuffle(this.mix); while (this.mix.every((x, i) => x === i));
    this.list.forEach((p) => { p.answer = undefined; p.mark = 0; p.gain = 0; p.bet = null; p.draftBet = null; p.speed = 0; });
    this.dealPull();
    this.phaseTo('ready', READY_MS, () => (this.q.mode === 'bet' ? this.phaseTo('bet', BET_MS, () => this.startAsk()) : this.startAsk()));
  }
  startAsk() {
    // Anyone who didn't press "Place bet" in time bets whatever their slider was showing when the time ran out.
    if (this.q.mode === 'bet') this.list.forEach((p) => { if (p.bet === null && p.draftBet != null) p.bet = clamp(p.draftBet, 0, Math.max(p.score, FIRST_BET)); });
    this.list.forEach((p) => this.sendPicture(p));
    this.phaseTo('ask', this.q.time, () => this.endAsk());
  }
  endAsk() {
    if (NO_POINTS.includes(this.q.type)) return this.reveal();
    this.phaseTo('drum', DRUM_MS, () => this.reveal());
  }
  points(p, share) { return Math.round((FULL_POINTS * p.mark * share * (this.q.mode === 'double' ? 2 : 1)) / 10) * 10; }
  reveal() {
    const q = this.q; if (q.type === 'tug') this.pullRope();      // count again, in case someone left
    if (!NO_POINTS.includes(q.type)) {
      this.list.forEach((p) => {
        p.prev = p.score; p.fast = 0;
        const won = p.mark > 0;
        if (q.mode === 'bet') p.gain = p.mark >= 0.999 ? (p.bet || 0) : this.multi && p.mark ? Math.round((p.bet || 0) / 2) : -(p.bet || 0);
        else if (q.mode !== 'fun' && won) p.gain = this.points(p, 0.5 + 0.5 * p.speed);
        if (q.mode !== 'fun' && q.mode !== 'bet' && won) p.fast = p.gain - this.points(p, 0.5);           // how much of it was for being quick
        if (q.type === 'tug' && q.mode !== 'fun' && this.winners.includes(p.pull)) p.gain += TUG_BONUS;
        p.gain = Math.max(p.gain, -p.score);                  // nobody goes below zero
        p.score += p.gain;
        if (p.mark >= 0.999) { p.streak++; p.right++; } else p.streak = 0;
      });
    }
    this.phaseTo('reveal');
  }
  next() {                                                    // the host's big "Next" button
    if (this.phase === 'lobby') { if (this.list.length) this.nextQuestion(); return; }
    if (this.phase === 'ready' || this.phase === 'drum') return;                    // these move on by themselves
    if (this.phase === 'bet') return this.startAsk();
    if (this.phase === 'ask') return this.endAsk();
    if (this.phase === 'reveal' && this.q.mode !== 'fun') return this.phaseTo('scores');
    if (['reveal', 'scores', 'info'].includes(this.phase)) return this.nextQuestion();
  }

  // ---------- messages from the host (big screen or phone remote) ----------
  fromHost(ws, m) {
    const p = m.id && this.list.find((x) => x.id === m.id);
    switch (m.t) {
      case 'next': if (m.phase === this.phase) this.next(); return;                    // ignores an accidental double tap
      case 'skip': if (!['lobby', 'podium'].includes(this.phase)) this.nextQuestion(); return;
      case 'pause':
        if (!['ask', 'bet'].includes(this.phase)) return;
        if (this.pausedLeft === null) this.pause(); else this.resume();
        return this.update();
      case 'more':
        if (this.phase !== 'ask') return;
        if (this.pausedLeft !== null) this.pausedLeft += 10000;
        else { this.endAt += 10000; clearTimeout(this.timer); this.timer = setTimeout(this.then, this.left()); }
        return this.update();
      case 'teams': if (this.phase !== 'lobby') return; this.teams = [0, 2, 3, 4].includes(m.n) ? m.n : 0; this.dealTeams(); return this.update();
      case 'shuffle': if (this.phase !== 'lobby') return; this.dealTeams(); return this.update();
      case 'move': if (p && this.teams) { p.team = (p.team + 1) % this.teams; if (this.pullReal) p.pull = p.team; this.update(); } return;
      case 'kick': if (p) { this.players.delete(p.token); if (p.ws) { const w = p.ws; p.ws = null; w.game = null; send(w, { t: 'gone', why: 'removed', text: 'The host removed you from the game.' }); w.close(); } if (!this.checkAllIn()) this.update(); } return;
      case 'bonus': if (p && [100, -100].includes(m.v)) { p.score = Math.max(0, p.score + m.v); this.update(); } return;
      case 'post': { const x = this.posts.find((y) => y.id === m.post); if (x) { x.ok = !!m.ok; if (!m.ok) this.posts = this.posts.filter((y) => y !== x); this.update(); } return; }
      case 'end': if (this.phase !== 'lobby') { this.phaseTo('podium'); } return;
      case 'again': this.list.forEach((x) => Object.assign(x, { score: 0, prev: 0, streak: 0, right: 0, from: 0, answer: undefined })); this.i = -1; return this.phaseTo('lobby');
      case 'close': return this.close();
    }
  }

  // ---------- what each device gets to see ----------
  update() {
    clearTimeout(this.waiting); this.waiting = null; this.waitAll = false;
    this.updateHosts(); const shared = this.shared(); this.online.forEach((p) => send(p.ws, this.playerView(p, shared)));
  }
  updateHosts() { if (!this.hosts.size) return; const v = JSON.stringify(this.hostView()); this.hosts.forEach((ws) => ws.readyState === 1 && ws.send(v)); }
  // Small changes (someone joined, someone answered) are gathered up and sent together,
  // so 500 people tapping at once doesn't mean 500 separate updates.
  soon(everyone = false) {
    this.waitAll = this.waitAll || everyone; if (this.waiting) return;
    this.waiting = setTimeout(() => { this.waiting = null; if (this.closed) return; if (this.waitAll) this.update(); else this.updateHosts(); }, this.players.size > 40 ? SEND_EVERY * 3 : SEND_EVERY);
  }
  saveSoon() { if (this.saving) return; this.saving = setTimeout(() => { this.saving = null; if (!this.closed) this.save(); }, 1500); this.saving.unref(); }
  toScreens(m) { const t = JSON.stringify(m); this.hosts.forEach((ws) => ws.role === 'screen' && ws.readyState === 1 && ws.send(t)); }
  sendPicture(p) {
    if (p.ws?.readyState !== 1 || !this.q) return;
    if (this.q.type === 'pin') send(p.ws, { t: 'picture', src: this.q.pic });
    if (this.q.type === 'match' && this.q.prompts.some((x) => x.pic)) send(p.ws, { t: 'picture', src: this.q.prompts.map((x) => x.pic) });
  }

  ranked() { return this.list.filter((p) => p.ws || p.score || this.phase === 'lobby' || Date.now() - p.lostAt < 120000).sort((a, b) => b.score - a.score || a.name.localeCompare(b.name)); }
  teamScores() {                                              // a team's score is its players' average, so uneven teams are fair
    const before = this.phase === 'reveal' || this.phase === 'scores';
    return [...Array(this.teams).keys()].map((t) => {
      const team = this.list.filter((p) => p.team === t); const avg = (f) => (team.length ? Math.round(team.reduce((s, p) => s + f(p), 0) / team.length) : 0);
      return { name: 'Team ' + TEAMS[t], team: t, size: team.length, score: avg((p) => p.score), prev: avg((p) => (before ? p.prev : p.score)) };
    });
  }
  publicQuestion() {
    const q = this.q; if (!q) return null;
    const real = (x) => x.type !== 'info';
    return { n: this.quiz.slice(0, this.i + 1).filter(real).length, of: this.quiz.filter(real).length, last: !this.quiz.slice(this.i + 1).length, at: q.at, type: q.type, text: q.text, opts: ORDER.includes(q.type) || q.type === 'match' ? this.mix.map((k) => q.opts[k]) : q.opts, prompts: q.type === 'match' ? q.prompts.map((x) => ({ text: x.text, pic: !!x.pic })) : undefined, body: q.type === 'info' ? q.body : undefined, min: q.min, max: q.max, mode: q.mode, multi: this.multi, half: q.rule === 'half', scored: !NO_POINTS.includes(q.type) };
  }
  base() { return { t: 'state', color: this.color, hostOn: this.screens > 0, phase: this.phase, left: this.left(), total: this.total, paused: this.pausedLeft !== null, teams: this.teams, q: this.publicQuestion() }; }

  hostView() {
    const v = this.base(); const q = this.q;
    v.code = this.code; v.title = this.title; v.remote = [...this.hosts].some((w) => w.role === 'remote');
    v.players = this.ranked().map((p) => ({ id: p.id, name: p.name, kind: p.kind, team: p.team, score: p.score, prev: p.prev, gain: p.gain, streak: p.streak, mark: p.mark, on: !!p.ws, done: this.phase === 'bet' ? p.bet !== null : p.answer !== undefined }));
    if (this.teams) v.teamScores = this.teamScores();
    if (!q) return v;
    v.posts = this.posts.slice(-300).map((x) => ({ id: x.id, text: x.text, ok: x.ok, votes: x.votes.size }));
    v.pull = this.pullView();
    if (this.phase === 'reveal' || this.phase === 'drum') v.result = this.results();
    return v;
  }
  // What the big screen needs to draw the tug: teams, their sizes, how well each did, and (at the reveal) who won.
  pullView() {
    if (!this.q || this.q.type !== 'tug' || !this.pullN) return null;
    return { n: this.pullN, real: this.pullReal, names: [...Array(this.pullN).keys()].map((t) => 'Team ' + TEAMS[t]), sizes: [...Array(this.pullN).keys()].map((t) => this.list.filter((p) => p.pull === t).length),
      shares: this.shares, winners: this.phase === 'reveal' || this.phase === 'scores' ? this.winners : null };
  }
  // What the results screen needs. Counts only: no names, so nobody is singled out.
  results() {
    const q = this.q; const who = this.list.filter((p) => p.answer !== undefined); const a = who.map((p) => p.answer); const r = { count: a.length };
    const close = q.type === 'slider' || q.type === 'pin';                  // any points there means close enough
    r.got = who.filter((p) => (close ? p.mark > 0 : p.mark >= 0.999)).length; r.half = CHOICE.includes(q.type) && q.right.length > 1 ? who.filter((p) => p.mark > 0 && p.mark < 0.999).length : 0;
    if (TYPED.includes(q.type)) {                              // what people typed, alike spellings together, most common first
      const groups = new Map(); who.forEach((p) => { const k = plain(p.answer); if (!k) return; const g = groups.get(k) || { t: String(p.answer).trim().slice(0, 60), n: 0, ok: p.mark >= 0.999 }; g.n++; groups.set(k, g); });
      r.typed = [...groups.values()].sort((x, y) => y.n - x.n || x.t.localeCompare(y.t)).slice(0, 400);
    }
    if (q.type === 'puzzle') { const hits = a.map((x) => x.filter((y, i) => y === i).length); const tally = {}; hits.forEach((k) => { tally[k] = (tally[k] || 0) + 1; }); r.usual = hits.length ? Number(Object.entries(tally).sort((x, y) => y[1] - x[1] || y[0] - x[0])[0][0]) : 0; r.size = q.opts.length; }
    if (q.type === 'match') r.pairs = q.opts.map((o, i) => a.filter((x) => q.opts[x[i]] === o).length);
    if (q.type === 'tug' && this.pullN) r.teams = [...Array(this.pullN).keys()].map((t) => { const team = who.filter((p) => p.pull === t); return { name: 'Team ' + TEAMS[t], right: team.filter((p) => p.mark >= 0.999).length, size: this.list.filter((p) => p.pull === t).length, win: this.winners.includes(t) }; });
    if (CHOICE.includes(q.type)) { r.votes = q.opts.map((_, k) => a.filter((x) => (Array.isArray(x) ? x.includes(k) : x === k)).length); r.right = q.type === 'poll' ? [] : q.right; }
    if (TYPED.includes(q.type)) r.answer = q.accept.split('|').map((s) => s.trim()).filter(Boolean);
    if (q.type === 'slider') { r.answer = Number(q.accept); r.dots = a.slice(0, 600); r.room = MARGINS[q.margin] * (q.max - q.min); }
    if (q.type === 'puzzle' || q.type === 'match') r.order = q.opts;
    if (q.type === 'pin') { r.pins = who.slice(0, 400).map((p) => ({ x: p.answer.x, y: p.answer.y, ok: p.mark > 0 })); r.area = { x: q.pinX, y: q.pinY, w: q.pinW, h: q.pinH, shape: q.pinShape === 'draw' && q.pinPoly.length >= 3 ? 'draw' : q.pinShape === 'draw' ? 'oval' : q.pinShape, poly: q.pinPoly }; }
    if (q.type === 'scale') { r.votes = [1, 2, 3, 4, 5].map((k) => a.filter((x) => x === k).length); r.average = a.length ? a.reduce((s, x) => s + x, 0) / a.length : 0; }
    if (q.type === 'ranking') r.order = q.opts.map((o, k) => ({ text: o, points: a.reduce((s, x) => s + (q.opts.length - x.indexOf(k)), 0) })).sort((x, y) => y.points - x.points);
    return r;
  }
  // Work that's the same for every player, done once per update instead of once per person.
  shared() {
    const s = { base: this.base(), online: this.online };
    if (['reveal', 'scores', 'podium'].includes(this.phase)) { s.order = this.ranked(); s.spot = new Map(); s.place = new Map(); s.order.forEach((p, i) => { s.spot.set(p, i); if (!s.place.has(p.score)) s.place.set(p.score, i + 1); }); if (this.teams) s.teams = this.teamScores(); }
    if (this.phase === 'ask' && this.q.type === 'qa') s.posts = this.posts.filter((x) => x.ok).sort((a, b) => b.votes.size - a.votes.size).slice(0, 30);
    return s;
  }
  playerView(p, s = this.shared()) {
    const v = { ...s.base }; const q = this.q;
    const pulling = this.q?.type === 'tug' && this.pullN && p.pull !== null && p.pull !== undefined;   // a solo game's tug team counts as their team for now
    v.me = { id: p.id, name: p.name, kind: p.kind, score: p.score, team: this.teams ? p.team : pulling ? p.pull : null, teamName: this.teams ? 'Team ' + TEAMS[p.team] : pulling ? 'Team ' + TEAMS[p.pull] : '', tug: pulling ? 'Team ' + TEAMS[p.pull] : '', wonPull: pulling && this.winners.includes(p.pull), done: p.answer !== undefined, bet: p.bet, maxBet: Math.max(p.score, FIRST_BET) };
    if (this.phase === 'lobby') { v.others = s.online.slice(-15).filter((x) => x !== p).slice(-14).map((x) => ({ name: x.name, kind: x.kind })); v.count = s.online.length; }
    if (this.phase === 'reveal' || this.phase === 'scores' || this.phase === 'podium') {
      const { order } = s; const k = s.spot.get(p) ?? -1;
      v.me.place = s.place.get(p.score) || order.length; v.me.behind = k > 0 ? { name: order[k - 1].name, by: order[k - 1].score - p.score } : null;
      v.me.gain = p.gain; v.me.fast = p.fast; v.me.mark = p.mark; v.me.streak = p.streak; v.me.right = p.right; v.me.players = order.length;
      if (q && this.phase === 'reveal' && v.q.scored) v.answerText = CHOICE.includes(q.type) ? q.right.map((x) => q.opts[x]).join(q.rule === 'any' ? ' or ' : ' and ') : TYPED.includes(q.type) ? q.accept.split('|')[0].trim() : q.type === 'slider' ? String(q.accept) : q.type === 'puzzle' ? q.opts.join(', ') : q.type === 'match' ? q.prompts.filter((x) => x.text).map((x) => `${x.text}: ${x.answer}`).join(', ') : '';
      if (this.teams && this.phase === 'podium') { const ts = s.teams; v.me.teamWon = ts[p.team].score === Math.max(...ts.map((t) => t.score)); }
      v.me.rightAll = this.quiz.slice(p.from, this.i + 1).filter((x) => !NO_POINTS.includes(x.type)).length;
    }
    if (this.phase === 'ask' && (q.type === 'wordcloud' || q.type === 'qa')) {
      v.sent = this.posts.filter((x) => x.by === p.id).length;
      if (q.type === 'qa') v.posts = s.posts.map((x) => ({ id: x.id, text: x.text, votes: x.votes.size, mine: x.votes.has(p.id) }));
    }
    return v;
  }
}

function send(ws, m) { if (ws && ws.readyState === 1) ws.send(JSON.stringify(m)); }

module.exports = { Game, plain };

// A drawn correct area: a list of [x, y] points, in percent of the picture.
function cleanPoly(list) {
  if (!Array.isArray(list)) return [];
  return list.slice(0, 120).filter((p) => Array.isArray(p) && Number.isFinite(+p[0]) && Number.isFinite(+p[1])).map(([x, y]) => [Math.round(Math.min(100, Math.max(0, +x)) * 10) / 10, Math.round(Math.min(100, Math.max(0, +y)) * 10) / 10]);
}
// Is the point inside the drawn shape? Counts how many edges a line going right from the point crosses.
function inPoly(x, y, pts) {
  let inside = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const [xi, yi] = pts[i]; const [xj, yj] = pts[j];
    if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}
