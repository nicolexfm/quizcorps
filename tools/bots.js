// Practice players, so you can test a game by yourself.
//   npm run bots 123456        12 players join game 123456 on your Mac
//   npm run bots 123456 30     30 players
//   npm run bots 123456 12 https://your-site.onrender.com     on the live site
const WebSocket = require('ws');
const [code, many = 12, site = 'http://localhost:3000'] = process.argv.slice(2);
if (!/^\d{6}$/.test(code || '')) { console.log('Add the 6-digit game code: npm run bots 123456'); process.exit(1); }
const NAMES = ['Ani', 'Davit', 'Mariam', 'Narek', 'Lilit', 'Aram', 'Gohar', 'Tigran', 'Anahit', 'Hayk', 'Nare', 'Gor', 'Sona', 'Vahe', 'Eva', 'Arman', 'Mane', 'Levon', 'Lusine', 'Karen'];
const MOVES = ['jump', 'spin', 'shake', 'confetti']; const KINDS = ['fox', 'owl', 'cat', 'bear', 'ram', 'eagle', 'wolf', 'hare', 'frog'];
const any = (n) => Math.floor(Math.random() * n);
// A few common words and a long tail of rare ones, so word clouds and typed answers look like a real room.
const COMMON = ['octopus', 'blue', 'deep', 'waves', 'fish', 'salty'];
const RARE = ['cold', 'big', 'calm', 'huge', 'home', 'sunny', 'storms', 'boats', 'shells', 'sand', 'coral', 'dolphins', 'quiet', 'wild', 'mystery', 'green', 'sailing', 'foam', 'tides', 'beach', 'swimming', 'whales', 'summer', 'peace', 'endless', 'sharks', 'squid', 'crab', 'jellyfish', 'starfish', 'spider', 'lobster', 'shrimp', 'eel', 'kraken', 'seaweed', 'pirates', 'islands', 'horizon', 'turtles', 'reef', 'currents', 'lighthouse', 'anchor', 'surf', 'pearls', 'treasure', 'seagulls', 'harbor', 'mermaid', 'icebergs', 'plankton', 'seahorse', 'sunset', 'breeze', 'ripples', 'depths', 'spray', 'driftwood', 'clams'];
const word = () => (Math.random() < 0.45 ? COMMON[any(COMMON.length)] : RARE[any(RARE.length)]);

for (let i = 0; i < Math.min(2000, Number(many)); i++) {
  const ws = new WebSocket(site.replace(/^http/, 'ws').replace(/\/$/, '')); let did = '';
  const say = (m) => ws.readyState === 1 && ws.send(JSON.stringify(m));
  ws.on('open', () => say({ t: 'join', code, name: NAMES[i % NAMES.length], same: false, kind: `${KINDS[any(KINDS.length)]}.${any(8)}.${any(6)}` }));
  ws.on('error', (e) => console.log('Could not connect:', e.message));
  ws.on('message', (raw) => {
    const m = JSON.parse(raw);
    if (m.t === 'gone' || m.t === 'error') { console.log(m.text); ws.close(); return; }
    if (m.t !== 'state') return;
    const now = m.phase + m.q?.n; if (now === did) return; did = now;
    const q = m.q;
    if (m.phase === 'lobby') setTimeout(() => say({ t: 'move', m: MOVES[any(4)] }), any(5000));
    if (m.phase === 'bet') setTimeout(() => say({ t: 'bet', n: q.n, v: any(m.me.maxBet) }), any(4000));
    if (m.phase === 'reveal' || m.phase === 'podium') setTimeout(() => say({ t: 'move', m: MOVES[any(4)] }), any(3000));
    if (m.phase === 'ask') setTimeout(() => {
      const v = ['typeanswer', 'zoom', 'wordcloud'].includes(q.type) ? word() : q.type === 'qa' ? 'Why is the sea ' + word() + '?' : q.type === 'slider' ? q.min + any(q.max - q.min + 1) : q.type === 'scale' ? 1 + any(5) : q.type === 'pin' ? { x: any(100), y: any(100) } : ['puzzle', 'ranking', 'match'].includes(q.type) ? q.opts.map((_, k) => k).sort(() => Math.random() - 0.5) : q.multi ? [any(q.opts.length)] : any(q.opts.length);
      say({ t: 'answer', n: q.n, v });
    }, 800 + any(5000));
  });
}
