// Tidebound: serves the game and connects everyone who opens it into one shared ocean.
const http = require('http'), fs = require('fs'), path = require('path'), crypto = require('crypto'), zlib = require('zlib');
const { WebSocketServer } = require('ws');

const PORT = process.env.PORT || 3000;
const MAX_PLAYERS = Number(process.env.MAX_PLAYERS) || 24;
const FIELDS = new Set(['n', 'k', 'b', 's', 'a', 'm', 'f', 'h', 'w', 'T', 'e', 'j']); // what a player may share
const MOTION = ['s', 'T', 'm', 'f', 'a']; // the part that changes all the time
const NEAR = 220;     // metres: closer players are updated ten times a second
const FAR_EVERY = 20; // ticks: everyone else every two seconds
const page = fs.readFileSync(path.join(__dirname, 'public', 'index.html')), zipped = zlib.gzipSync(page, { level: 9 });
const tag = '"' + crypto.createHash('sha1').update(page).digest('hex').slice(0, 16) + '"';

const server = http.createServer((req, res) => {
  const url = req.url.split('?')[0];
  if (url === '/health') { res.writeHead(200, { 'content-type': 'text/plain' }); return res.end('ok ' + players.size); }
  if (url !== '/' && url !== '/index.html') { res.writeHead(404); return res.end(); }
  const head = { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-cache', etag: tag, vary: 'accept-encoding', 'x-content-type-options': 'nosniff' };
  if ((req.headers['if-none-match'] || '').includes(tag)) { res.writeHead(304, head); return res.end(); } // already has this version
  const gz = /\bgzip\b/.test(req.headers['accept-encoding'] || '');
  if (gz) head['content-encoding'] = 'gzip';
  res.writeHead(200, head);
  res.end(req.method === 'HEAD' ? undefined : gz ? zipped : page);
});

const players = new Map(); // id -> { ws, state, news }
const send = (ws, m) => { if (ws.readyState === 1 && ws.bufferedAmount < 262144) ws.send(m); };

// Only pages served from this same address may connect.
const sameSite = req => { try { return new URL(req.headers.origin).host === req.headers.host; } catch { return false; } };
const wss = new WebSocketServer({ server, path: '/ws', maxPayload: 4096, verifyClient: ({ req }) => sameSite(req),
  perMessageDeflate: { threshold: 64, serverMaxWindowBits: 12, zlibDeflateOptions: { level: 4, memLevel: 6 } } });

wss.on('connection', ws => {
  ws.on('error', () => {});
  if (players.size >= MAX_PLAYERS) { ws.send('{"t":"full"}'); return ws.close(); }
  const id = crypto.randomBytes(4).toString('hex'), me = { ws, state: {}, news: {} };
  let budget = 60, last = Date.now();
  ws.alive = true;
  ws.on('pong', () => { ws.alive = true; });
  const others = {};
  for (const [k, p] of players) others[k] = p.state;
  players.set(id, me);
  send(ws, JSON.stringify({ t: 'hi', id, ps: others }));

  ws.on('message', raw => {
    const now = Date.now();
    budget = Math.min(60, budget + (now - last) * 0.03); last = now; // about 30 updates a second
    if (budget < 1) return;
    budget--;
    let m; try { m = JSON.parse(raw); } catch { return; }
    if (!m || typeof m !== 'object' || Array.isArray(m)) return;
    const changed = {};
    for (const k of Object.keys(m)) if (FIELDS.has(k) && JSON.stringify(m[k]) !== JSON.stringify(me.state[k])) changed[k] = m[k];
    if (JSON.stringify({ ...me.state, ...changed }).length > 6000) return;
    Object.assign(me.state, changed); Object.assign(me.news, changed);
  });
  ws.on('close', () => { players.delete(id); for (const p of players.values()) send(p.ws, JSON.stringify({ t: 'x', id })); });
});

// Ten times a second each player gets one parcel with whatever is new around them.
const spot = p => Array.isArray(p.state.s) ? p.state.s : null;
const near = (a, b) => { const u = spot(a), v = spot(b); if (!u || !v) return true; const d = Math.hypot(u[0] - v[0], u[1] - v[1], u[2] - v[2]) / 100; return !(d > NEAR); };
let tick = 0;
setInterval(() => {
  tick++;
  for (const [id, me] of players) {
    const l = {}; let some = false;
    for (const [k, p] of players) {
      if (k === id) continue;
      let d = p.news;
      if (!near(me, p)) {
        d = { ...p.news }; for (const f of MOTION) delete d[f];
        if (tick % FAR_EVERY === 0) for (const f of MOTION) if (f in p.state) d[f] = p.state[f];
      }
      if (Object.keys(d).length) { l[k] = d; some = true; }
    }
    if (some) send(me.ws, JSON.stringify({ t: 'b', l }));
  }
  for (const p of players.values()) p.news = {};
}, 100);

setInterval(() => { for (const { ws } of players.values()) { if (!ws.alive) { ws.terminate(); continue; } ws.alive = false; ws.ping(); } }, 20000);
server.listen(PORT, () => console.log('Tidebound is running on port ' + PORT));
