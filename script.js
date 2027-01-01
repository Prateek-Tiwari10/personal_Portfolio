// Prateek Tiwari, portfolio. Plain JavaScript, no libraries.

const $ = (selector) => document.querySelector(selector);

/* ---------- light and dark ---------- */

const root = document.documentElement;
const themeButton = $('#theme');
const systemDark = matchMedia('(prefers-color-scheme: dark)');
const isDark = () => (root.dataset.theme ? root.dataset.theme === 'dark' : systemDark.matches);
const labelTheme = () => { themeButton.textContent = isDark() ? 'Light' : 'Dark'; };

themeButton.addEventListener('click', () => {
  root.dataset.theme = isDark() ? 'light' : 'dark';
  try { localStorage.setItem('theme', root.dataset.theme); } catch (e) { /* private window */ }
  labelTheme();
});
systemDark.addEventListener('change', labelTheme);
labelTheme();

/* ---------- MD5, last 32 bits only (what the key-value store uses) ---------- */

function hash32(text) {
  const bytes = [...new TextEncoder().encode(text)];
  const bitLength = bytes.length * 8;
  bytes.push(0x80);
  while (bytes.length % 64 !== 56) bytes.push(0);
  for (let i = 0; i < 8; i++) bytes.push(i < 4 ? (bitLength >>> (8 * i)) & 255 : 0);

  const shifts = [[7, 12, 17, 22], [5, 9, 14, 20], [4, 11, 16, 23], [6, 10, 15, 21]];
  const sines = Array.from({ length: 64 }, (_, i) => Math.floor(Math.abs(Math.sin(i + 1)) * 2 ** 32) >>> 0);
  let state = [0x67452301, 0xefcdab89, 0x98badcfe, 0x10325476];

  for (let at = 0; at < bytes.length; at += 64) {
    const word = (g) => bytes[at + g * 4] | (bytes[at + g * 4 + 1] << 8) | (bytes[at + g * 4 + 2] << 16) | (bytes[at + g * 4 + 3] << 24);
    let [a, b, c, d] = state;
    for (let i = 0; i < 64; i++) {
      const round = i >> 4;
      const [mix, g] = [
        [(b & c) | (~b & d), i],
        [(d & b) | (~d & c), (5 * i + 1) % 16],
        [b ^ c ^ d, (3 * i + 5) % 16],
        [c ^ (b | ~d), (7 * i) % 16],
      ][round];
      const sum = (a + mix + sines[i] + word(g)) | 0;
      const by = shifts[round][i % 4];
      [a, d, c, b] = [d, c, b, (b + ((sum << by) | (sum >>> (32 - by)))) | 0];
    }
    state = [state[0] + a, state[1] + b, state[2] + c, state[3] + d].map((n) => n | 0);
  }
  // The last four bytes of the digest, read as one big-endian number.
  const last = state[3];
  return (((last & 255) << 24) | ((last & 0xff00) << 8) | ((last >>> 8) & 0xff00) | (last >>> 24)) >>> 0;
}

/* ---------- figure: hash ring ---------- */

const RING = 2 ** 32;
const NODES = ['node1', 'node2', 'node3', 'node4', 'node5'];
const positions = NODES
  .flatMap((node) => Array.from({ length: 32 }, (_, i) => ({ at: hash32(`${node}#${i}`), node })))
  .sort((p, q) => p.at - q.at);

// Every node once, clockwise from the key, with the tick where we met it.
function walk(key) {
  const start = hash32(key);
  const first = positions.findIndex((p) => p.at >= start);
  const seen = [];
  for (let i = 0; i < positions.length && seen.length < NODES.length; i++) {
    const tick = positions[((first < 0 ? 0 : first) + i) % positions.length];
    if (!seen.some((s) => s.node === tick.node)) seen.push(tick);
  }
  return seen;
}

const down = new Set(['node4']); // start with one node down, so the stand-in is visible
let ringNews = '';
const MOST_DOWN = 2; // the live demo has the same limit

function svg(tag, attributes, text) {
  const el = document.createElementNS('http://www.w3.org/2000/svg', tag);
  for (const name in attributes) el.setAttribute(name, attributes[name]);
  if (text !== undefined) el.textContent = text;
  return el;
}

function list(names) {
  return names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`;
}

function drawRing() {
  const key = $('#ring-key').value.trim() || 'cart:42';
  const order = walk(key);
  const owners = order.slice(0, 3);
  const spare = order.slice(3).filter((t) => !down.has(t.node));
  const covers = new Map(); // stand-in node -> owner it covers for
  owners.filter((t) => down.has(t.node)).forEach((t) => {
    const standIn = spare.shift();
    if (standIn) covers.set(standIn.node, t.node);
  });

  const cx = 220, cy = 190, r = 132;
  const angle = (at) => (at / RING) * 2 * Math.PI - Math.PI / 2;
  const point = (a, radius) => [cx + radius * Math.cos(a), cy + radius * Math.sin(a)];
  const figure = $('#ring');
  figure.replaceChildren();

  const marked = order.filter((t) => owners.includes(t) || covers.has(t.node));
  for (const p of positions) {
    const a = angle(p.at);
    const [x1, y1] = point(a, r - 12);
    const [x2, y2] = point(a, marked.includes(p) ? r + 14 : r + 8);
    const state = down.has(p.node) ? 'down' : marked.includes(p) ? 'copy' : '';
    figure.append(svg('line', { x1, y1, x2, y2, class: `tick ${state}`, 'data-node': p.node }));
  }

  // The walk: an arc from the key, clockwise to the last node it needs.
  const from = angle(hash32(key));
  const turnTo = (t) => (((t.at - hash32(key) + RING) % RING) / RING) * 2 * Math.PI;
  const to = from + Math.max(...marked.map(turnTo));
  const inner = r - 24;
  const [ax, ay] = point(from, inner);
  const [bx, by] = point(to, inner);
  figure.append(svg('path', { d: `M${ax} ${ay}A${inner} ${inner} 0 ${to - from > Math.PI ? 1 : 0} 1 ${bx} ${by}`, class: 'walk' }));
  figure.append(svg('circle', { cx: ax, cy: ay, r: 5.5, class: 'key' }));
  const [tx, ty] = point(from, inner - 24);
  figure.append(svg('text', { x: tx, y: ty + 5, class: 'key-label' }, 'key'));

  // Numbered badges, spread out so neighbours never overlap.
  const badges = marked.map((t) => ({ t, turn: turnTo(t) })).sort((p, q) => p.turn - q.turn);
  const gap = 0.25;
  badges.forEach((badge, i) => { badge.place = i ? Math.max(badge.turn, badges[i - 1].place + gap) : badge.turn; });
  const shift = badges.length ? (badges.at(-1).place - badges.at(-1).turn) / 2 : 0;
  badges.forEach(({ t, turn, place }) => {
    const [x1, y1] = point(from + turn, r + 14);
    const [x, y] = point(from + place - shift, r + 42);
    const cover = covers.has(t.node);
    const gone = down.has(t.node);
    figure.append(svg('line', { x1, y1, x2: x, y2: y, class: 'leader' }));
    figure.append(svg('circle', { cx: x, cy: y, r: 15, class: `badge ${cover ? 'cover' : gone ? 'gone' : ''}` }));
    figure.append(svg('text', { x, y: y + 5, class: `badge-text ${cover ? 'cover' : gone ? 'gone' : ''}` }, t.node.slice(4)));
  });

  figure.append(svg('text', { x: cx, y: cy - 2, class: 'mid' }, key.length > 14 ? `${key.slice(0, 13)}…` : key));
  figure.append(svg('text', { x: cx, y: cy + 22, class: 'mid-small' }, 'three copies, clockwise'));

  // Node buttons.
  const box = $('#ring-nodes');
  if (!box.children.length) {
    NODES.forEach((node) => {
      const button = document.createElement('button');
      button.type = 'button';
      button.dataset.node = node;
      button.addEventListener('click', () => {
        if (down.delete(node)) ringNews = `${node} is back and gets the writes it missed. `;
        else if (down.size < MOST_DOWN) { down.add(node); ringNews = ''; }
        else {
          $('#ring-status').textContent = 'Only two nodes can be down at once, the same as in the live demo. Bring one back first.';
          return;
        }
        drawRing();
      });
      // Pointing at a node lights up its 32 places on the ring.
      const light = (on) => $('#ring').querySelectorAll(`[data-node="${node}"]`).forEach((t) => t.classList.toggle('lit', on));
      button.addEventListener('pointerenter', () => light(true));
      button.addEventListener('pointerleave', () => light(false));
      button.addEventListener('focus', () => light(true));
      button.addEventListener('blur', () => light(false));
      box.append(button);
    });
  }
  for (const button of box.children) {
    const node = button.dataset.node;
    const copy = owners.findIndex((t) => t.node === node);
    const isDown = down.has(node);
    const role = isDown ? 'down' : covers.has(node) ? 'stand-in' : copy >= 0 ? `copy ${copy + 1}` : 'no copy';
    button.className = isDown ? 'is-down' : covers.has(node) ? 'cover' : copy >= 0 ? 'copy' : '';
    button.setAttribute('aria-pressed', String(isDown));
    button.innerHTML = `${node}<span>${role}</span>`;
  }

  const alive = owners.filter((t) => !down.has(t.node)).map((t) => t.node);
  const ownerNames = list(owners.map((t) => t.node));
  let message = ringNews;
  if (!covers.size) message += `${key} is stored on ${ownerNames}.`;
  else {
    message += [...covers].map(([standIn, owner]) => `${owner} is down, so ${standIn} keeps its writes.`).join(' ');
    message += ` A write still gets its two confirmations, from ${list([...alive, ...covers.keys()].slice(0, 2))}.`;
  }
  $('#ring-status').textContent = message;
}

$('#ring-key').addEventListener('input', () => { ringNews = ''; drawRing(); });
drawRing();

/* ---------- figure: the missing fact ---------- */

const verdict = $('#verdict');
const showVerdict = (onlyAdmin) => {
  verdict.classList.toggle('block', onlyAdmin);
  verdict.innerHTML = onlyAdmin
    ? '<strong>Block</strong> The company would be left with no admin.'
    : '<strong>Allow</strong> Another admin is still there.';
};
document.querySelectorAll('input[name="fact"]').forEach((input) => {
  input.addEventListener('change', () => showVerdict(input.value === 'yes'));
});
showVerdict($('input[name="fact"]:checked').value === 'yes');

/* ---------- figure: ten setups ---------- */

const readout = $('#readout');
if (readout) {
  const rest = readout.textContent;
  document.querySelectorAll('.scatter .hit').forEach((dot) => {
    const show = () => { readout.textContent = dot.getAttribute('aria-label'); };
    const hide = () => { readout.textContent = rest; };
    dot.addEventListener('pointerenter', show);
    dot.addEventListener('focus', show);
    dot.addEventListener('click', show);
    dot.addEventListener('pointerleave', hide);
    dot.addEventListener('blur', hide);
  });
}

/* ---------- figure: pieces from peers ---------- */

const PIECES = 24;
const WORKERS = 4;
const peers = [
  { name: 'Peer A', has: [0, 1, 2, 3, 5, 6, 8, 9, 11, 12, 14, 15, 17, 18, 20, 21, 23], online: true },
  { name: 'Peer B', has: [0, 2, 4, 5, 7, 8, 10, 11, 13, 14, 16, 18, 19, 20, 22, 23], online: true },
  { name: 'Peer C', has: [1, 2, 3, 6, 7, 9, 11, 12, 13, 15, 17, 19, 21, 22], online: true },
];
const mine = new Set();
const busy = new Map(); // piece -> peer sending it
let running = false;
let timer = null;

function buildPieces() {
  const box = $('#p2p');
  [...peers, { name: 'You' }].forEach((peer, i) => {
    const row = document.createElement('div');
    row.className = i === 3 ? 'p2p-row mine' : 'p2p-row';
    row.innerHTML = `<p><b>${peer.name}</b><span></span></p><div class="cells" aria-hidden="true">${'<i></i>'.repeat(PIECES)}</div>`;
    box.append(row);
    peer.row = row;
    if (i === 3) mine.row = row;
  });
}

function drawPieces(note) {
  peers.forEach((peer) => {
    peer.row.classList.toggle('off', !peer.online);
    peer.row.querySelector('span').textContent = peer.online ? `${peer.has.length} pieces` : 'offline';
    [...peer.row.querySelectorAll('i')].forEach((cell, piece) => {
      cell.className = busy.get(piece) === peer ? 'sending' : peer.has.includes(piece) ? 'has' : '';
    });
  });
  mine.row.querySelector('span').textContent = `${mine.size} of ${PIECES} pieces`;
  [...mine.row.querySelectorAll('i')].forEach((cell, piece) => {
    cell.className = busy.has(piece) ? 'busy' : mine.has(piece) ? 'has' : '';
  });

  const missing = PIECES - mine.size;
  const waiting = [...Array(PIECES).keys()].filter((p) => !mine.has(p) && !busy.has(p) && !holders(p).length);
  let text = note || '';
  if (!text) {
    if (!running && !mine.size) text = 'Pieces that only one peer holds are fetched first.';
    else if (!missing) {
      text = peers[1].online
        ? 'All 24 pieces are here and the whole file matches its hash.'
        : 'All 24 pieces are here even though peer B left, because the pieces only it held were fetched first.';
    }
    else if (waiting.length === missing) text = `Waiting for ${missing} ${missing === 1 ? 'piece' : 'pieces'} that only peer B holds. Finished pieces are kept, so nothing is fetched twice.`;
    else text = 'Four workers are fetching, rarest piece first.';
  }
  $('#p2p-status').textContent = text;
  $('#p2p-go').textContent = !missing ? 'Start again' : 'Start the download';
  $('#p2p-go').disabled = running && missing > 0;
  $('#p2p-drop').textContent = peers[1].online ? 'Take peer B offline' : 'Bring peer B back';
}

function holders(piece) {
  return peers.filter((peer) => peer.online && peer.has.includes(piece));
}

function step() {
  // Pieces in flight arrive, unless the peer sending them has gone.
  for (const [piece, peer] of busy) {
    if (peer.online) mine.add(piece);
    busy.delete(piece);
  }
  const queue = [...Array(PIECES).keys()]
    .filter((piece) => !mine.has(piece) && holders(piece).length)
    .sort((p, q) => holders(p).length - holders(q).length || p - q);
  queue.slice(0, WORKERS).forEach((piece) => {
    const from = holders(piece);
    // Share the work: use the peer that is sending the fewest pieces.
    from.sort((p, q) => [...busy.values()].filter((b) => b === p).length - [...busy.values()].filter((b) => b === q).length);
    busy.set(piece, from[0]);
  });
  if (mine.size === PIECES) { running = false; clearInterval(timer); }
  drawPieces();
}

$('#p2p-go').addEventListener('click', () => {
  if (mine.size === PIECES) mine.clear();
  running = true;
  clearInterval(timer);
  timer = setInterval(step, 650);
  step();
});
$('#p2p-drop').addEventListener('click', () => {
  peers[1].online = !peers[1].online;
  let lost = 0;
  if (!peers[1].online) for (const [piece, peer] of busy) if (peer === peers[1]) { busy.delete(piece); lost++; }
  drawPieces(!lost ? '' : lost === 1
    ? 'Peer B left while sending a piece. It goes back in the queue for another peer.'
    : `Peer B left while sending ${lost} pieces. They go back in the queue for another peer.`);
});
buildPieces();
drawPieces();

/* ---------- figure: five lines from a shopkeeper ---------- */

// The answers of the project's own order code for shop R041 in the sample data.
const calls = [
  ['Parachute 500 ml, 10, piece', 'Added', '10 at ₹176 each, ₹1,760 in all. It’s saved only after the order is read back and they say yes.'],
  ['Parachute 500 ml, 2, box', 'Asks back', 'How many pieces? Nobody gave the agent a box size, so it won’t guess one.'],
  ['Saffola Gold 1 litre, 5, piece', 'Not available', 'Out of stock at the distributor. It offers Saffola Active 1 litre and books a call for tomorrow.'],
  ['Parachute 500 ml, 500, piece', 'Asks back', 'Only 125 are in stock. Is that many fine?'],
  ['A discount request', 'Passed on', 'The agent has no discount tool, so it can’t promise one. A person calls back.'],
];
function showCall(index) {
  const [heard, decision, why] = calls[index];
  $('#heard').textContent = heard;
  const box = $('#reply');
  box.classList.toggle('block', decision === 'Not available');
  box.innerHTML = `<strong>${decision}</strong> ${why}`;
}
document.querySelectorAll('input[name="say"]').forEach((input) => {
  input.addEventListener('change', () => showCall(Number(input.value)));
});
showCall(Number($('input[name="say"]:checked').value));

/* ---------- figure: one dot per person ---------- */

// Percent of frames right for each person: all frames, near the end, middle.
// Recomputed from the study's raw answer files with its own cleaning rules.
const groups = [
  { name: 'Ended naturally', style: '', people: [
    [65,60,70], [67.5,75,60], [70,65,75], [72.5,60,85], [72.5,65,80], [74.36,68.42,80],
    [75,60,90], [77.42,87.5,66.67], [77.5,80,75], [78.95,77.78,80], [80,75,85], [80,80,80],
    [82.05,78.95,85], [82.05,80,84.21], [82.05,89.47,75], [82.5,85,80], [82.5,80,85], [82.5,80,85],
    [82.5,80,85], [82.5,85,80], [82.5,70,95], [83.78,83.33,84.21], [83.78,83.33,84.21], [84.62,84.21,85],
    [85,75,95], [85,85,85], [85,80,90], [85,85,85], [85,80,90], [85,80,90],
    [86.11,73.68,100], [86.84,90,83.33], [87.18,85,89.47], [87.5,95,80], [87.5,85,90], [87.5,80,95],
    [87.5,85,90], [87.5,90,85], [87.5,85,90], [87.5,85,90], [87.5,80,95], [87.5,90,85],
    [87.5,80,95], [87.5,80,95], [88.57,94.12,83.33], [89.47,90,88.89], [89.47,85,94.44], [89.74,89.47,90],
    [89.74,90,89.47], [89.74,95,84.21], [90,95,85], [90,90,90], [90,85,95], [90,90,90],
    [90,90,90], [90,90,90], [90,85,95], [90,95,85], [91.43,100,83.33], [92.11,85,100],
    [92.31,90,94.74], [92.5,95,90], [92.5,90,95], [92.5,100,85], [92.5,90,95], [92.5,100,85],
    [94.12,100,88.24], [94.74,89.47,100], [94.74,89.47,100], [94.87,90,100], [94.87,94.74,95], [94.87,94.74,95],
    [95,95,95], [95,95,95], [95,95,95], [95,100,90], [95,95,95], [95,90,100],
    [95,95,95], [95,95,95], [95,90,100], [97.37,94.74,100], [97.44,100,95], [97.5,95,100],
    [97.5,95,100], [97.5,100,95], [100,100,100],
  ] },
  { name: 'Cut short', style: 'short', people: [
    [57.5,65,50], [58.97,45,73.68], [67.5,55,80], [70,70,70], [70,70,70], [70,60,80],
    [71.79,68.42,75], [75,70,80], [75,75,75], [75,70,80], [76.92,78.95,75], [77.5,75,80],
    [77.5,75,80], [77.5,70,85], [77.5,75,80], [79.49,75,84.21], [79.49,78.95,80], [79.49,70,89.47],
    [79.49,84.21,75], [80,75,85], [81.08,84.21,77.78], [81.58,84.21,78.95], [81.58,89.47,73.68], [82.05,84.21,80],
    [82.05,90,73.68], [82.5,65,100], [82.5,85,80], [82.5,90,75], [82.5,80,85], [82.5,85,80],
    [82.5,85,80], [82.5,80,85], [82.5,70,95], [82.5,85,80], [82.5,80,85], [84.62,75,94.74],
    [84.62,80,89.47], [85,80,90], [85,85,85], [85,85,85], [85,75,95], [85,75,95],
    [85,85,85], [85,90,80], [85,90,80], [85,85,85], [86.11,77.78,94.44], [87.18,89.47,85],
    [87.5,80,95], [87.5,90,85], [89.19,83.33,94.74], [89.19,77.78,100], [89.47,84.21,94.74], [89.47,90,88.89],
    [89.74,90,89.47], [89.74,89.47,90], [89.74,85,94.74], [90,85,95], [90,85,95], [90,90,90],
    [90,85,95], [90,95,85], [90,95,85], [90,90,90], [90,100,80], [90,95,85],
    [92.5,90,95], [92.5,95,90], [92.5,90,95], [92.5,90,95], [95,90,100], [95,90,100],
    [97.3,100,94.74], [97.37,94.74,100], [97.37,100,94.74], [97.5,100,95], [97.5,100,95], [100,100,100],
  ] },
];
const FRAME_VIEWS = [
  { step: 2.5, text: 'Over all frames' },
  { step: 5, text: 'For frames from the last three seconds' },
  { step: 5, text: 'For frames from the middle' },
];
const LOW = 45;
const peopleX = (percent) => 14 + ((percent - LOW) / (100 - LOW)) * 462;
const average = (numbers) => numbers.reduce((sum, n) => sum + n, 0) / numbers.length;

const people = $('#people');
groups.forEach((group, row) => {
  group.base = 124 + row * 142;
  people.append(svg('line', { x1: 0, x2: 500, y1: group.base + 6, y2: group.base + 6, class: 'base' }));
  group.mean = svg('line', { y1: group.base + 6, y2: group.base - 88, class: 'mean' });
  group.label = svg('text', { y: group.base - 95, class: 'strong', 'text-anchor': 'middle' });
  people.append(group.mean, group.label);
  people.append(svg('text', { x: 0, y: group.base - 62, class: 'strong' }, group.name));
  people.append(svg('text', { x: 0, y: group.base - 42, class: 'soft' }, `${group.people.length} people`));
  group.dots = group.people.map(() => svg('circle', { r: 4, class: group.style }));
  people.append(...group.dots);
});
[50, 60, 70, 80, 90, 100].forEach((percent) => {
  people.append(svg('text', { x: peopleX(percent), y: 296, class: 'soft', 'text-anchor': 'middle' }, `${percent}%`));
});

function showPeople(view) {
  const { step, text } = FRAME_VIEWS[view];
  const columns = step === 5 ? 4 : 2;
  const means = groups.map((group) => {
    const binned = group.people.map((scores) => Math.round(scores[view] / step) * step);
    const total = new Map(); // people at each score
    binned.forEach((score) => total.set(score, (total.get(score) || 0) + 1));
    const placed = new Map();
    binned.forEach((score, i) => {
      const place = placed.get(score) || 0;
      placed.set(score, place + 1);
      const line = Math.floor(place / columns);
      const inLine = Math.min(columns, total.get(score) - line * columns); // centers a part-filled line
      const x = peopleX(score) + ((place % columns) - (inLine - 1) / 2) * 9.8;
      group.dots[i].style.transform = `translate(${x}px, ${group.base - line * 9.8}px)`;
    });
    const mean = average(group.people.map((scores) => scores[view]));
    group.mean.setAttribute('x1', peopleX(mean));
    group.mean.setAttribute('x2', peopleX(mean));
    group.label.setAttribute('x', peopleX(mean));
    group.label.textContent = `average ${mean.toFixed(1)}%`;
    return mean;
  });
  $('#memory-status').textContent = `${text}, the average is ${means[0].toFixed(1)}% when clips ended naturally and ${means[1].toFixed(1)}% when they were cut short.`;
}
document.querySelectorAll('input[name="frames"]').forEach((input) => {
  input.addEventListener('change', () => showPeople(Number(input.value)));
});
showPeople(Number($('input[name="frames"]:checked').value));
