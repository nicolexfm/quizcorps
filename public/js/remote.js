// The host's phone remote.
import { h, $, fmt, connect, stayAwake } from './util.js';
import { MODES } from './types.js';

const app = $('#app'); const link = new URLSearchParams(location.search); let v = null; let bonus = false;
const net = connect({
  hello: () => ({ t: 'host', role: 'remote', code: link.get('code'), key: link.get('key') }),
  onStatus: (ok) => { $('.lost')?.remove(); if (!ok) document.body.append(h('div', { class: 'lost' }, 'Connection lost. Reconnecting…')); },
  onMessage: (m) => { if (m.t === 'gone' && m.why === 'nogame' && v) return 'retry'; if (m.t === 'gone') app.replaceChildren(h('div', { class: 'home' }, h('p', {}, m.text))); if (m.t === 'state') { v = m; document.body.dataset.color = m.color; draw(); } }
});
stayAwake();
const send = (t, more) => net.send({ t, ...more });
const btn = (label, onclick, cls = '', disabled = false) => h('button', { type: 'button', class: 'btn ' + cls, onclick, disabled, style: { 'min-height': '64px', width: '100%' } }, label);

function draw() {
  const p = v.phase; const on = v.players.filter((x) => x.on);
  const label = { lobby: 'Start game', ready: 'Get ready…', bet: 'Close bets', ask: ['wordcloud', 'qa'].includes(v.q?.type) ? 'Finish' : 'Show answer', drum: 'Drumroll…', reveal: v.q?.mode !== 'fun' ? 'Scores' : v.q?.last ? 'Podium' : 'Next question', info: v.q?.last ? 'Podium' : 'Next', scores: v.q?.last ? 'Podium' : 'Next question', podium: 'Play again' }[p];
  const go = btn(label, () => (p === 'podium' ? send('again') : send('next', { phase: p })), 'gold big', p === 'ready' || p === 'drum' || (p === 'lobby' && !on.length));
  go.style.minHeight = '130px'; go.style.fontSize = '32px';
  const posts = v.posts || []; const two = (...b) => h('div', { style: { display: 'grid', 'grid-template-columns': '1fr 1fr', gap: '10px' } }, b);
  const y = scrollY;
  app.replaceChildren(h('div', { class: 'play' },
    h('div', { class: 'pq' + (v.q?.text.length > 70 ? ' l' : '') }, p === 'lobby' ? `Game ${v.code}` : p === 'podium' ? 'Podium' : v.q.text),
    h('div', {}, p === 'lobby' || p === 'podium' ? `${on.length} players` : p === 'info' ? 'Info slide' : `Question ${v.q.n} of ${v.q.of}, ${MODES[v.q.mode].toLowerCase()}`, ['ask', 'bet'].includes(p) && h('div', {}, `${v.players.filter((x) => x.done).length} of ${on.length} ${p === 'bet' ? 'bets in' : 'answered'}`)),
    go,
    two(btn(v.paused ? 'Resume' : 'Pause', () => send('pause'), '', !['ask', 'bet'].includes(p)), btn('+10 sec', () => send('more'), '', p !== 'ask'), btn('Skip question', () => send('skip'), '', ['lobby', 'podium'].includes(p)), btn('Bonus points', () => { bonus = !bonus; draw(); })),
    bonus && h('div', { class: 'votes' }, v.players.slice(0, 200).map((x) => h('div', { style: { display: 'flex', gap: '8px', 'align-items': 'center' } }, h('b', { style: { flex: 1 } }, `${x.name} (${fmt(x.score)})`), h('button', { class: 'btn', type: 'button', 'aria-label': `Take 100 from ${x.name}`, onclick: () => send('bonus', { id: x.id, v: -100 }) }, '−100'), h('button', { class: 'btn gold', type: 'button', 'aria-label': `Give 100 to ${x.name}`, onclick: () => send('bonus', { id: x.id, v: 100 }) }, '+100')))),
    posts.length > 0 && h('div', { class: 'votes' }, h('b', {}, 'Sent in'), posts.slice().sort((a, b) => a.ok - b.ok).map((x) => h('div', { style: { display: 'flex', gap: '8px', 'align-items': 'center' } }, h('span', { style: { flex: 1, 'overflow-wrap': 'anywhere' } }, x.text), !x.ok && h('button', { class: 'btn gold', type: 'button', onclick: () => send('post', { post: x.id, ok: true }) }, 'Show'), h('button', { class: 'btn', type: 'button', onclick: () => send('post', { post: x.id, ok: false }) }, 'Remove'))))));
  scrollTo(0, y);
}
