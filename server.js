// QuizCorps server.
// It hands out the web pages, and passes messages between the big screen,
// the host's phone remote and the players. The game rules are in lib/game.js.
// Nothing is saved: when a game ends or the server restarts, it is gone.

const express = require('express');
const http = require('http');
const path = require('path');
const crypto = require('crypto');
const QRCode = require('qrcode');
const { WebSocketServer } = require('ws');
const { Game } = require('./lib/game');

const PORT = process.env.PORT || 3000;
const MAX_GAMES = 30;              // games running at the same time
const HOST_GONE_MS = 30 * 60000;   // close a game 30 minutes after its host leaves

const app = express();
app.set('trust proxy', 1);
app.get('/health', (req, res) => res.send('ok'));

// A QR code picture for a link on this site, e.g. /qr?path=/?code=123456
app.get('/qr', async (req, res) => {
  const p = String(req.query.path || '/');
  if (!/^\/(remote)?(\?[\w=&-]*)?(#[\w=&-]*)?$/.test(p)) return res.status(400).end();
  const svg = await QRCode.toString(`${req.protocol}://${req.get('host')}${p}`, { type: 'svg', margin: 1 });
  res.type('svg').set('Cache-Control', 'no-store').send(svg);
});
app.use(express.static(path.join(__dirname, 'public'), { extensions: ['html'] }));

const server = http.createServer(app);
const wss = new WebSocketServer({ server, maxPayload: 12 * 1024 * 1024 });
const games = new Map();           // game code -> Game

function newCode() {
  let code;
  do code = String(crypto.randomInt(100000, 1000000)); while (games.has(code));
  return code;
}

wss.on('connection', (ws) => {
  ws.alive = true;
  ws.on('pong', () => { ws.alive = true; });
  ws.on('error', () => {});
  ws.on('message', (raw) => {
    let m;
    try { m = JSON.parse(raw); } catch { return; }
    if (!m || typeof m !== 'object') return;
    try { handle(ws, m); } catch (err) { console.error('Message failed:', m.t, err); }
  });
  ws.on('close', () => { if (ws.game) ws.game.disconnected(ws); });
});

function say(ws, msg) { if (ws.readyState === 1) ws.send(JSON.stringify(msg)); }

function handle(ws, m) {
  if (m.t === 'ping') return say(ws, { t: 'pong' });
  // Already part of a game: let the game deal with it.
  if (ws.game) return ws.role === 'player' ? ws.game.fromPlayer(ws, m) : ws.game.fromHost(ws, m);

  if (m.t === 'create') {
    if (games.size >= MAX_GAMES) return say(ws, { t: 'error', text: 'The site is full right now. Try again in a few minutes.' });
    const game = new Game(newCode(), crypto.randomBytes(12).toString('hex'), m.quiz);
    if (!game.quiz.length) return say(ws, { t: 'error', text: 'This quiz has no questions.' });
    games.set(game.code, game);
    say(ws, { t: 'created', code: game.code, key: game.key });
    return game.addHost(ws, 'screen');
  }
  const code = String(m.code || '').replace(/\D/g, '');
  // The server restarted mid-game: the big screen hands back its saved copy and everyone carries on.
  if (m.t === 'restore' && !games.has(code) && /^\d{6}$/.test(code) && /^[0-9a-f]{24}$/.test(m.key) && m.save && games.size < MAX_GAMES) {
    const again = new Game(code, m.key, m.quiz);
    if (again.quiz.length) { again.restore(m.save); games.set(code, again); return again.addHost(ws, 'screen'); }
  }
  const game = games.get(code);
  if (m.t === 'restore') m.t = 'host';
  if (m.t === 'host') {
    if (!game || game.key !== m.key) return say(ws, { t: 'gone', why: game ? 'wrong' : 'nogame', text: 'That game has ended.' });
    return game.addHost(ws, m.role === 'remote' ? 'remote' : 'screen');
  }
  if (m.t === 'join') {
    if (!game) return say(ws, { t: 'gone', why: 'nogame', text: 'No game has that code. Check the numbers on the big screen.' });
    return game.addPlayer(ws, m);
  }
}

// Every 25 seconds: drop dead connections and close abandoned games.
setInterval(() => {
  for (const ws of wss.clients) {
    if (!ws.alive) { ws.terminate(); continue; }
    ws.alive = false;
    ws.ping();
  }
  for (const [code, game] of games) {
    if (game.hostGoneSince && Date.now() - game.hostGoneSince > HOST_GONE_MS) { game.close(); games.delete(code); }
    else if (game.closed) games.delete(code);
  }
}, 25000);

server.listen(PORT, () => console.log(`QuizCorps is running. Open http://localhost:${PORT}`));
