// Small helpers every page uses.

// Build a piece of the page: h('button', { class: 'go', onclick: play }, 'Play')
// Text always goes in as plain text, so a player's name can never run as code.
export function h(tag, props, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(props || {})) {
    if (k.startsWith('aria-') && typeof v === 'boolean') { el.setAttribute(k, String(v)); continue; }
    if (v === null || v === undefined || v === false) continue;
    if (k === 'style' && typeof v === 'object') for (const [a, b] of Object.entries(v)) el.style.setProperty(a, b);
    else if (k.startsWith('on') || ['value', 'checked', 'disabled', 'selected', 'draggable'].includes(k)) el[k] = v;
    else el.setAttribute(k, v === true ? '' : v);
  }
  el.append(...kids.flat(3).filter((x) => x !== null && x !== undefined && x !== false));
  return el;
}
export const $ = (sel) => document.querySelector(sel);
export const fmt = (n) => Math.round(n).toLocaleString('en-US');
export const ordinal = (n) => n + (n % 100 > 10 && n % 100 < 14 ? 'th' : ['th', 'st', 'nd', 'rd'][n % 10] || 'th');

// Memory that only lasts in this browser, and never breaks the page if it is blocked.
export const store = {
  get(k) { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } },
  set(k, v) { try { if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, JSON.stringify(v)); } catch {} }
};

// A connection to the server that looks after itself.
// Phones often drop the connection without saying so when the screen locks, so it checks every few
// seconds, and straight away when the page is opened again or the Wi-Fi comes back.
// onMessage can return 'retry' for a 'gone' message to keep trying.
export function connect({ hello, onMessage, onStatus }) {
  let ws = null; let stopped = false; let wait = 400; let timer = null; let check = null;
  const open = () => {
    clearTimeout(timer); clearTimeout(check); check = null; if (stopped) return;
    if (ws) { ws.onclose = ws.onmessage = ws.onopen = null; ws.close(); }
    const me = ws = new WebSocket((location.protocol === 'https:' ? 'wss://' : 'ws://') + location.host);
    const slow = setTimeout(() => { if (me.readyState === 0) lost(); }, 8000);
    ws.onopen = () => { clearTimeout(slow); ws.send(JSON.stringify(hello())); };
    ws.onmessage = (e) => {
      clearTimeout(check); check = null; const m = JSON.parse(e.data); if (m.t === 'pong') return;
      if (m.t === 'gone') { if (onMessage(m) === 'retry') return lost(2500); stopped = true; me.close(); return; }
      wait = 400; onStatus?.(true); onMessage(m);
    };
    ws.onclose = () => { clearTimeout(slow); lost(); };
  };
  const lost = (pause) => { if (stopped) return; if (ws) { ws.onclose = ws.onmessage = ws.onopen = null; ws.close(); ws = null; } clearTimeout(check); check = null; onStatus?.(false); clearTimeout(timer); timer = setTimeout(open, (pause || wait) * (0.7 + Math.random() * 0.6)); wait = Math.min(wait * 1.6, 4000); };
  const ping = () => { if (stopped) return; if (!ws) return; if (ws.readyState === 1 && !check) { ws.send('{"t":"ping"}'); check = setTimeout(() => lost(), 4000); } };
  const wake = () => { if (stopped || document.visibilityState === 'hidden') return; if (!ws || ws.readyState > 1) { wait = 400; open(); } else ping(); };
  const beat = setInterval(ping, 10000);
  addEventListener('online', wake); addEventListener('pageshow', wake); addEventListener('focus', wake); document.addEventListener('visibilitychange', wake);
  open();
  return {
    send: (m) => { if (!ws || ws.readyState !== 1) return false; ws.send(JSON.stringify(m)); return true; },
    stop: () => { stopped = true; clearInterval(beat); clearTimeout(timer); clearTimeout(check); removeEventListener('online', wake); removeEventListener('pageshow', wake); removeEventListener('focus', wake); document.removeEventListener('visibilitychange', wake); ws?.close(); }
  };
}

// Keep the screen from going to sleep during a game, where the browser allows it.
export function stayAwake() {
  const ask = () => { if (document.visibilityState === 'visible') navigator.wakeLock?.request('screen').catch(() => {}); };
  ask(); document.addEventListener('visibilitychange', ask);
}
