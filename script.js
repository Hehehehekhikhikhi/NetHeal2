const INF = 32, $ = id => document.getElementById(id);
let nodes, links, packets, src, dst, mode = 'ls', tool = 'cut', pick = null, paused = false, spawn = 0, clock = 0, roundT = 0;
const blank = () => ({ sent: 0, ok: 0, delay: 0, noRoute: 0, loop: 0, cut: 0, random: 0, full: 0 });
let stats = { ls: blank(), dv: blank() };

const HINTS = {
  cut: 'Tap a cable to cut it. Tap again to repair it.',
  add: 'Tap empty space to place a router (12 at most).',
  cable: 'Tap two routers to join them.',
  remove: 'Tap a router to remove it.',
  src: 'Tap the router that sends packets.',
  dst: 'Tap the router that receives packets.'
};

const node = id => nodes.find(n => n.id === id);
const linkBetween = (a, b) => links.find(l => (l.a === a && l.b === b) || (l.a === b && l.b === a));
const neighbours = id => links.filter(l => l.up && (l.a === id || l.b === id)).map(l => ({ id: l.a === id ? l.b : l.a, cost: l.cost }));

function addLink(a, b) {
  if (a === b || linkBetween(a, b)) return;
  const A = node(a), B = node(b);
  links.push({ a, b, up: true, cost: Math.max(1, Math.round(Math.hypot(A.x - B.x, A.y - B.y) / 80)) });
}

/* Link state: every router knows the whole map and runs Dijkstra */
function dijkstra(start) {
  const dist = {}, hop = {}, todo = new Set(nodes.map(n => n.id));
  nodes.forEach(n => dist[n.id] = INF);
  dist[start] = 0;
  while (todo.size) {
    const u = [...todo].reduce((a, b) => dist[b] < dist[a] ? b : a);
    todo.delete(u);
    if (dist[u] >= INF) break;
    for (const v of neighbours(u)) {
      if (dist[u] + v.cost < dist[v.id]) {
        dist[v.id] = dist[u] + v.cost;
        hop[v.id] = u === start ? v.id : hop[u];
      }
    }
  }
  return { dist, hop };
}

/* Distance vector: a router only hears its neighbours' last tables (Bellman-Ford) */
let dv = {};
function dvRound() {
  const next = {};
  for (const u of nodes) {
    const t = next[u.id] = { dist: { [u.id]: 0 }, hop: {} };
    for (const d of nodes) {
      if (d.id === u.id) continue;
      t.dist[d.id] = INF;
      for (const v of neighbours(u.id)) {
        const old = dv[v.id];
        let heard = v.id === d.id ? 0 : old?.dist[d.id] ?? INF;
        if ($('poison').checked && old?.hop[d.id] === u.id) heard = INF;
        if (v.cost + heard < t.dist[d.id]) { t.dist[d.id] = v.cost + heard; t.hop[d.id] = v.id; }
      }
    }
  }
  dv = next;
}
const routes = id => mode === 'ls' ? dijkstra(id) : dv[id] || { dist: {}, hop: {} };

function forward(p) {
  const s = stats[mode];
  if (p.at === p.dst) { s.ok++; s.delay += clock - p.born; return false; }
  if (p.ttl-- <= 0) { s.loop++; return false; }
  const to = routes(p.at).hop[p.dst], l = to && linkBetween(p.at, to);
  if (!l || !l.up) { s.noRoute++; return false; }
  if (packets.filter(q => q.link === l).length >= 8) { s.full++; return false; }
  Object.assign(p, { to, link: l, t: 0 });
  return true;
}

function update(dt) {
  clock += dt;
  roundT += dt;
  if (roundT > 0.9) { roundT = 0; dvRound(); drawTables(); }
  spawn += dt * $('rate').value;
  while (spawn >= 1) {
    spawn--;
    if (!node(src) || !node(dst) || src === dst) continue;
    stats[mode].sent++;
    const p = { at: src, dst, ttl: 16, born: clock };
    if (forward(p)) packets.push(p);
  }
  for (const p of [...packets]) {
    if (!packets.includes(p)) continue;
    let keep = true;
    if (!p.link.up || !links.includes(p.link)) { stats[mode].cut++; keep = false; }
    else {
      const busy = packets.filter(q => q.link === p.link).length > 4;
      p.t += dt * 2 / (p.link.cost * 0.5 + 0.5) / (busy ? 2.5 : 1);
      if (p.t >= 1) {
        if (Math.random() * 100 < $('loss').value) { stats[mode].random++; keep = false; }
        else { p.at = p.to; p.link = null; packets.splice(packets.indexOf(p), 1); if (forward(p)) packets.push(p); continue; }
      }
    }
    if (!keep) packets.splice(packets.indexOf(p), 1);
  }
}

function drawNet() {
  let s = '';
  for (const l of links) {
    const a = node(l.a), b = node(l.b), load = packets.filter(p => p.link === l).length;
    const color = !l.up ? '#ff5d73' : load > 4 ? '#ffb020' : '#a3a8d0';
    s += `<line x1="${a.x}" y1="${a.y}" x2="${b.x}" y2="${b.y}" stroke="${color}" stroke-width="7" stroke-linecap="round" ${l.up ? '' : 'stroke-dasharray="4 14"'}/>`;
    s += `<text x="${(a.x + b.x) / 2}" y="${(a.y + b.y) / 2 - 8}" text-anchor="middle" font-size="16" fill="#1e2148">${l.cost}</text>`;
  }
  for (const p of packets) {
    const a = node(p.at), b = node(p.to);
    if (a && b) s += `<circle cx="${a.x + (b.x - a.x) * p.t}" cy="${a.y + (b.y - a.y) * p.t}" r="7" fill="#6c5ce7" stroke="#fff" stroke-width="2"/>`;
  }
  for (const n of nodes) {
    const fill = n.id === src ? '#00a99b' : n.id === dst ? '#ff5d73' : '#1e2148';
    s += `<circle cx="${n.x}" cy="${n.y}" r="23" fill="${fill}" stroke="${n.id === pick ? '#ffb020' : '#fff'}" stroke-width="5"/><text x="${n.x}" y="${n.y + 7}" text-anchor="middle" font-size="20" font-weight="800" fill="#fff">${n.id}</text>`;
  }
  $('net').innerHTML = s;
}

function drawTables() {
  const r = node(src) ? routes(src) : { dist: {}, hop: {} };
  $('tt').textContent = node(src) ? `Routing table of router ${src}` : 'Choose a source router';
  $('table').innerHTML = nodes.filter(n => n.id !== src).map(n => {
    const d = r.dist[n.id] ?? INF;
    return `<tr><td>${n.id}</td><td>${d < INF ? r.hop[n.id] : 'none'}</td><td>${d < INF ? d : 'unreachable'}</td></tr>`;
  }).join('');
  const rows = [
    ['Packets sent', s => s.sent],
    ['Delivered', s => s.ok],
    ['Delivery rate', s => s.sent ? Math.round(100 * s.ok / s.sent) + '%' : 'no data'],
    ['Average delay', s => s.ok ? (s.delay / s.ok).toFixed(2) + ' s' : 'no data'],
    ['Lost: no route', s => s.noRoute],
    ['Lost: routing loop', s => s.loop],
    ['Lost: cut cable', s => s.cut],
    ['Lost: random', s => s.random],
    ['Lost: congestion', s => s.full]
  ];
  $('stats').innerHTML = rows.map(([name, f]) => `<tr><td>${name}</td><td>${f(stats.ls)}</td><td>${f(stats.dv)}</td></tr>`).join('');
}

function load(points, edges, from, to) {
  nodes = points.map(([x, y], i) => ({ id: 'ABCDEFGHIJKL'[i], x, y }));
  links = []; packets = []; dv = {}; src = from; dst = to; pick = null;
  edges.forEach(e => addLink(e[0], e[1]));
  for (let i = 0; i < 12; i++) dvRound();
  stats = { ls: blank(), dv: blank() };
  drawNet(); drawTables();
}
const mesh = () => load([[60, 210], [190, 80], [190, 340], [320, 200], [430, 70], [430, 340], [545, 210]], ['AB', 'AC', 'BD', 'CD', 'BE', 'CF', 'DE', 'DF', 'EG', 'FG'], 'A', 'G');

$('net').addEventListener('pointerdown', e => {
  const box = $('net').getBoundingClientRect();
  const x = (e.clientX - box.left) * 600 / box.width, y = (e.clientY - box.top) * 420 / box.height;
  const n = nodes.find(n => Math.hypot(n.x - x, n.y - y) < 32);
  if (tool === 'add' && !n) {
    const id = [...'ABCDEFGHIJKL'].find(c => !node(c));
    if (id) nodes.push({ id, x, y });
  } else if (tool === 'cut') {
    const dist = l => {
      const a = node(l.a), b = node(l.b), dx = b.x - a.x, dy = b.y - a.y;
      const t = Math.max(0, Math.min(1, ((x - a.x) * dx + (y - a.y) * dy) / (dx * dx + dy * dy || 1)));
      return Math.hypot(a.x + t * dx - x, a.y + t * dy - y);
    };
    const l = [...links].sort((p, q) => dist(p) - dist(q))[0];
    if (l && dist(l) < 22) l.up = !l.up;
  } else if (n && tool === 'cable') {
    if (pick) { addLink(pick, n.id); pick = null; } else pick = n.id;
  } else if (n && tool === 'remove') {
    nodes = nodes.filter(m => m !== n);
    links = links.filter(l => l.a !== n.id && l.b !== n.id);
    packets = packets.filter(p => p.at !== n.id && p.to !== n.id && p.dst !== n.id);
    dv = {};
    if (pick === n.id) pick = null;
  } else if (n && tool === 'src') src = n.id;
  else if (n && tool === 'dst') dst = n.id;
  drawNet(); drawTables();
});

function setTool(t) {
  tool = t; pick = null;
  document.querySelectorAll('[data-tool]').forEach(b => b.classList.toggle('on', b.dataset.tool === t));
  $('hint').textContent = HINTS[t];
}
function setMode(m) {
  mode = m; packets = [];
  $('ls').classList.toggle('on', m === 'ls');
  $('dv').classList.toggle('on', m === 'dv');
  drawTables();
}
document.querySelectorAll('[data-tool]').forEach(b => b.onclick = () => setTool(b.dataset.tool));
$('ls').onclick = () => setMode('ls');
$('dv').onclick = () => setMode('dv');
$('pause').onclick = () => { paused = !paused; $('pause').textContent = paused ? 'Resume' : 'Pause'; };
$('clear').onclick = () => { stats = { ls: blank(), dv: blank() }; packets = []; drawTables(); };
$('mesh').onclick = mesh;
$('line').onclick = () => { $('poison').checked = false; load([[100, 210], [300, 210], [500, 210]], ['AB', 'BC'], 'A', 'C'); setMode('dv'); setTool('cut'); };

let last = 0;
function frame(now) {
  const dt = Math.min((now - last) / 1000, 0.05);
  last = now;
  if (!paused) { update(dt); drawNet(); }
  requestAnimationFrame(frame);
}
setTool('cut');
mesh();
requestAnimationFrame(frame);
