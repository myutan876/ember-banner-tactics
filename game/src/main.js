// Ember Banner Tactics — an original turn-based tactics game.
// Command a five-hero squad on a grid across three hand-made stages: blue tiles show
// movement range, red tiles show attack range, terrain grants defence, and the enemy
// force answers with its own phase. Plain static files, canvas only, no network.
'use strict';

const W = 1280, H = 720;
const COLS = 12, ROWS = 8, TILE = 64;
const BX = 36, BY = 96;               // board origin
const PX = 824;                        // side panel x
const canvas = document.getElementById('game');
canvas.width = W; canvas.height = H;
const ctx = canvas.getContext('2d');
const statusEl = document.getElementById('status');
const params = new URLSearchParams(location.search);
const SHOT = params.get('shot');

// ---------- seeded random ----------
let rngState = (parseInt(params.get('seed') || '0', 10) || (Math.random() * 1e9 | 0)) >>> 0;
function rnd() { rngState |= 0; rngState = rngState + 0x6D2B79F5 | 0; let t = Math.imul(rngState ^ rngState >>> 15, 1 | rngState); t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t; return ((t ^ t >>> 14) >>> 0) / 4294967296; }
function hash2(x, y, s) { let n = (x * 374761393 + y * 668265263 + s * 974634211) | 0; n = Math.imul(n ^ n >>> 13, 1274126177); return ((n ^ n >>> 16) >>> 0) / 4294967296; }
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const dist = (a, b) => Math.abs(a.x - b.x) + Math.abs(a.y - b.y);
const key = (x, y) => x + ',' + y;

// ---------- terrain & classes ----------
const TERRAIN = {
  '.': { name: 'Plains', cost: 1, def: 0, avo: 0 },
  'R': { name: 'Road', cost: 1, def: 0, avo: 0 },
  'F': { name: 'Forest', cost: 2, def: 2, avo: 20 },
  'M': { name: 'Mountain', cost: 3, def: 3, avo: 10 },
  'W': { name: 'River', cost: 99, def: 0, avo: 0 },
  'T': { name: 'Fort', cost: 1, def: 3, avo: 15, heal: 4 },
  'B': { name: 'Bridge', cost: 1, def: 0, avo: 0 },
};
const CLASSES = {
  knight: { label: 'Knight', hp: 30, atk: 11, def: 6, mov: 4, minR: 1, maxR: 1, color: '#3f7fd6', trim: '#ffd76a', weapon: 'sword' },
  lancer: { label: 'Lancer', hp: 26, atk: 12, def: 4, mov: 5, minR: 1, maxR: 1, color: '#37b08a', trim: '#e8fff4', weapon: 'lance' },
  archer: { label: 'Archer', hp: 22, atk: 11, def: 3, mov: 4, minR: 2, maxR: 3, color: '#e09a3c', trim: '#5a3a16', weapon: 'bow' },
  mage:   { label: 'Mage',   hp: 21, atk: 13, def: 2, mov: 4, minR: 1, maxR: 2, color: '#8b5fd6', trim: '#ffd76a', weapon: 'staff' },
  cleric: { label: 'Cleric', hp: 23, atk: 7,  def: 3, mov: 4, minR: 1, maxR: 2, color: '#f2f0e6', trim: '#e0b84c', weapon: 'rod', heal: 13 },
  brute:  { label: 'Brute',  hp: 32, atk: 12, def: 4, mov: 4, minR: 1, maxR: 1, color: '#c0453e', trim: '#3a1512', weapon: 'axe' },
  raider: { label: 'Raider', hp: 25, atk: 11, def: 3, mov: 5, minR: 1, maxR: 1, color: '#a03a54', trim: '#ffd0d8', weapon: 'sword' },
  hexer:  { label: 'Hexer',  hp: 22, atk: 12, def: 2, mov: 4, minR: 1, maxR: 2, color: '#5e3a8c', trim: '#c9a8ff', weapon: 'staff' },
  sniper: { label: 'Sniper', hp: 22, atk: 11, def: 3, mov: 4, minR: 2, maxR: 3, color: '#7a4a2b', trim: '#ffe0b0', weapon: 'bow' },
  warlord:{ label: 'Warlord',hp: 44, atk: 15, def: 6, mov: 4, minR: 1, maxR: 1, color: '#8c1f28', trim: '#ffd76a', weapon: 'axe', boss: true },
};

// ---------- stages ----------
const STAGES = [
  {
    name: 'Stage 1 · Verdant Crossing', objective: 'Rout the raiding party!',
    sky: ['#7ec8e8', '#dff4ff'], grass: ['#79c25e', '#6ab254'], accent: '#2e7d46',
    map: [
      '....FF....F.',
      '.F....RR...F',
      '...F.WW..M..',
      '..T..WW.F...',
      '.....BB..F..',
      '.F...WW...T.',
      '....F.WW.M..',
      '..F...WW....',
    ],
    heroes: [['knight','Alda',1,3],['lancer','Bram',1,5],['archer','Cora',0,4],['mage','Dain',0,2],['cleric','Elin',0,6]],
    foes: [['raider','Raider',8,2],['brute','Brute',9,4],['sniper','Sniper',10,1],['raider','Raider',8,6],['hexer','Hexer',10,5],['brute','Brute',9,3]],
  },
  {
    name: 'Stage 2 · Ember Fort', objective: 'Break the fort garrison!',
    sky: ['#f2a56b', '#ffe3c2'], grass: ['#a8b45e', '#97a452'], accent: '#b45a2e',
    map: [
      '..F....TT...',
      '....F.T..F..',
      '.M....RR.M..',
      '...FF.RR....',
      '.F....RR.F..',
      '....M.RR...T',
      '..F...RR.F..',
      '.....F......',
    ],
    heroes: [['knight','Alda',1,4],['lancer','Bram',2,6],['archer','Cora',0,5],['mage','Dain',0,3],['cleric','Elin',1,7]],
    foes: [['brute','Brute',8,3],['raider','Raider',7,5],['sniper','Sniper',9,1],['hexer','Hexer',9,4],['raider','Raider',8,6],['brute','Brute',10,3],['sniper','Sniper',10,6]],
  },
  {
    name: 'Stage 3 · Moonlit Summit', objective: 'Defeat Warlord Vex!',
    sky: ['#2b3a6e', '#7a86c8'], grass: ['#4e7d6a', '#43705f'], accent: '#ffd76a',
    map: [
      'M...F..T..M.',
      '..F....F....',
      '...MM....F..',
      '.F...TT...M.',
      '....F..F....',
      '..M....MM.F.',
      '.F..F.......',
      '....F..F..M.',
    ],
    heroes: [['knight','Alda',1,4],['lancer','Bram',2,6],['archer','Cora',0,5],['mage','Dain',0,3],['cleric','Elin',1,7]],
    foes: [['warlord','Vex',9,3],['hexer','Hexer',8,2],['brute','Brute',8,4],['sniper','Sniper',10,1],['raider','Raider',7,6],['hexer','Hexer',10,5],['brute','Brute',9,6],['raider','Raider',7,1]],
  },
];

// ---------- game state ----------
let screen = 'title';            // title | play | victory | defeat | clear
let helpOpen = false;
let stageIdx = 0, turn = 1, phase = 'player';   // phase: player | enemy
let units = [], selected = null, mode = 'idle'; // mode: idle | moved | target | heal
let moveTiles = new Map(), attackTiles = new Set();
let origin = null;               // where selected unit stood before moving (undo)
let hover = { x: -1, y: -1 }, cursor = { x: 1, y: 3 };
let logLines = [], floaters = [], particles = [], projectiles = [];
let anim = null;                 // {t, dur, update(k), done()}
let banner = null;               // {text, sub, t}
let buttons = [];
let stats = { kills: 0, turns: 0, heals: 0 };
let muted = false, audioCtx = null;
let shake = 0, flashUnit = null, flashT = 0;
const stage = () => STAGES[stageIdx];
const tileAt = (x, y) => (x < 0 || y < 0 || x >= COLS || y >= ROWS) ? 'W' : stage().map[y][x];
const terrAt = (x, y) => TERRAIN[tileAt(x, y)];
const unitAt = (x, y) => units.find(u => u.hp > 0 && u.x === x && u.y === y) || null;
const alive = side => units.filter(u => u.hp > 0 && u.side === side);
const inRange = (u, t) => { const d = dist(u, t); return d >= u.minR && d <= u.maxR; };

function makeUnit(side, cls, name, x, y, bonus) {
  const c = CLASSES[cls];
  return { side, cls, name, x, y, rx: x, ry: y, hp: c.hp + bonus, maxHp: c.hp + bonus,
    atk: c.atk + (side === 'foe' ? stageIdx : 0), def: c.def, mov: c.mov,
    minR: c.minR, maxR: c.maxR, color: c.color, trim: c.trim, weapon: c.weapon,
    label: c.label, heal: c.heal || 0, boss: !!c.boss, acted: false, face: side === 'hero' ? 1 : -1, bob: rnd() * 6.28 };
}
function loadStage(i) {
  stageIdx = i; turn = 1; phase = 'player'; selected = null; mode = 'idle';
  moveTiles.clear(); attackTiles.clear(); floaters = []; particles = []; projectiles = []; anim = null;
  units = [];
  for (const [cls, name, x, y] of stage().heroes) units.push(makeUnit('hero', cls, name, x, y, i * 2));
  for (const [cls, name, x, y] of stage().foes) units.push(makeUnit('foe', cls, name, x, y, i * 3));
  logLines = [stage().objective];
  banner = { text: stage().name, sub: stage().objective, t: 0 };
  cursor = { x: units[0].x, y: units[0].y };
  say(stage().name + '. ' + stage().objective);
}
function say(s) { if (statusEl) statusEl.textContent = s; }
function log(s) { logLines.unshift(s); logLines = logLines.slice(0, 4); }

// ---------- sound (WebAudio, generated) ----------
function ensureAudio() { if (!audioCtx) { try { audioCtx = new (window.AudioContext || window.webkitAudioContext)(); } catch (e) { /* no audio */ } } if (audioCtx && audioCtx.state === 'suspended') audioCtx.resume(); }
function tone(freq, dur, type, vol, slide) {
  if (muted || !audioCtx) return;
  const t = audioCtx.currentTime, o = audioCtx.createOscillator(), g = audioCtx.createGain();
  o.type = type || 'sine'; o.frequency.setValueAtTime(freq, t);
  if (slide) o.frequency.exponentialRampToValueAtTime(slide, t + dur);
  g.gain.setValueAtTime(vol || 0.12, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
  o.connect(g).connect(audioCtx.destination); o.start(t); o.stop(t + dur + 0.02);
}
function sfx(name) {
  if (name === 'select') tone(660, 0.08, 'triangle', 0.08);
  else if (name === 'move') { tone(330, 0.09, 'triangle', 0.07); setTimeout(() => tone(392, 0.09, 'triangle', 0.07), 70); }
  else if (name === 'hit') { tone(180, 0.16, 'square', 0.10, 70); }
  else if (name === 'crit') { tone(880, 0.2, 'square', 0.10, 220); }
  else if (name === 'miss') tone(520, 0.14, 'sine', 0.07, 240);
  else if (name === 'heal') { [523, 659, 784].forEach((f, i) => setTimeout(() => tone(f, 0.16, 'sine', 0.09), i * 80)); }
  else if (name === 'die') tone(300, 0.35, 'sawtooth', 0.08, 60);
  else if (name === 'turn') { tone(440, 0.12, 'triangle', 0.09); setTimeout(() => tone(587, 0.16, 'triangle', 0.09), 110); }
  else if (name === 'win') { [523, 659, 784, 1046].forEach((f, i) => setTimeout(() => tone(f, 0.28, 'triangle', 0.11), i * 140)); }
  else if (name === 'lose') { [392, 330, 262, 196].forEach((f, i) => setTimeout(() => tone(f, 0.3, 'triangle', 0.10), i * 170)); }
}

// ---------- movement / range ----------
function reachable(u) {
  const best = new Map(); best.set(key(u.x, u.y), { x: u.x, y: u.y, cost: 0, path: [{ x: u.x, y: u.y }] });
  const queue = [best.get(key(u.x, u.y))];
  while (queue.length) {
    queue.sort((a, b) => a.cost - b.cost);
    const cur = queue.shift();
    for (const [dx, dy] of [[1,0],[-1,0],[0,1],[0,-1]]) {
      const nx = cur.x + dx, ny = cur.y + dy;
      if (nx < 0 || ny < 0 || nx >= COLS || ny >= ROWS) continue;
      const c = terrAt(nx, ny).cost; if (c > 50) continue;
      const occ = unitAt(nx, ny);
      if (occ && occ.side !== u.side) continue;              // cannot pass through foes
      const nc = cur.cost + c; if (nc > u.mov) continue;
      const k = key(nx, ny), old = best.get(k);
      if (!old || nc < old.cost) { const node = { x: nx, y: ny, cost: nc, path: [...cur.path, { x: nx, y: ny }] }; best.set(k, node); queue.push(node); }
    }
  }
  for (const [k, v] of [...best]) { const occ = unitAt(v.x, v.y); if (occ && occ !== u) best.delete(k); }
  return best;
}
function rangeTilesFrom(x, y, minR, maxR) {
  const s = new Set();
  for (let tx = 0; tx < COLS; tx++) for (let ty = 0; ty < ROWS; ty++) {
    const d = Math.abs(tx - x) + Math.abs(ty - y);
    if (d >= minR && d <= maxR) s.add(key(tx, ty));
  }
  return s;
}
function threatTiles(u) {  // every tile u could attack after moving (for display)
  const s = new Set();
  for (const node of reachable(u).values())
    for (const k of rangeTilesFrom(node.x, node.y, u.minR, u.maxR)) s.add(k);
  return s;
}
function targetsFrom(u, x, y, friendly) {
  return units.filter(t => t.hp > 0 && t !== u && (friendly ? t.side === u.side : t.side !== u.side)
    && Math.abs(t.x - x) + Math.abs(t.y - y) >= u.minR && Math.abs(t.x - x) + Math.abs(t.y - y) <= u.maxR);
}
function forecast(att, def) {
  const t = terrAt(def.x, def.y);
  const dmg = Math.max(1, att.atk - def.def - t.def);
  const hit = clamp(95 - t.avo, 55, 100);
  const canCounter = def.hp > 0 && inRange(def, att);
  const ct = terrAt(att.x, att.y);
  return { dmg, hit, crit: 10, counter: canCounter ? Math.max(1, def.atk - att.def - ct.def) : 0,
           counterHit: canCounter ? clamp(95 - ct.avo, 55, 100) : 0 };
}

// ---------- animation helpers ----------
function animate(dur, update, done) { anim = { t: 0, dur, update, done }; }
function moveAlong(u, path, done) {
  if (path.length < 2) { u.rx = u.x; u.ry = u.y; done && done(); return; }
  const segs = path.length - 1, dur = segs * 0.16;
  sfx('move');
  animate(dur, k => {
    const pos = k * segs, i = Math.min(segs - 1, Math.floor(pos)), f = pos - i;
    u.rx = path[i].x + (path[i + 1].x - path[i].x) * f;
    u.ry = path[i].y + (path[i + 1].y - path[i].y) * f;
    if (path[i + 1].x !== path[i].x) u.face = path[i + 1].x > path[i].x ? 1 : -1;
  }, () => { u.rx = u.x; u.ry = u.y; done && done(); });
}
function burst(x, y, color, n, speed) {
  for (let i = 0; i < (n || 14); i++) {
    const a = rnd() * 6.283, s = (speed || 90) * (0.4 + rnd() * 0.9);
    particles.push({ x, y, vx: Math.cos(a) * s, vy: Math.sin(a) * s - 40, t: 0, life: 0.45 + rnd() * 0.4, color, r: 2 + rnd() * 3.5 });
  }
}
const tileCenter = (x, y) => ({ x: BX + x * TILE + TILE / 2, y: BY + y * TILE + TILE / 2 });
function floater(x, y, text, color, big) { const c = tileCenter(x, y); floaters.push({ x: c.x, y: c.y - 34, text, color, t: 0, big: !!big }); }

// ---------- combat ----------
function strike(att, def, done) {
  const f = forecast(att, def);
  const ranged = dist(att, def) > 1;
  const a = tileCenter(att.rx, att.ry), b = tileCenter(def.rx, def.ry);
  att.face = def.x >= att.x ? 1 : -1;
  if (ranged) projectiles.push({ x: a.x, y: a.y - 18, tx: b.x, ty: b.y - 18, t: 0, dur: 0.34, color: att.weapon === 'bow' ? '#ffe9b0' : '#c9a8ff', kind: att.weapon });
  animate(ranged ? 0.38 : 0.34, k => {
    if (!ranged) { const l = Math.sin(k * Math.PI) * 0.38; att.rx = att.x + (def.x - att.x) * l; att.ry = att.y + (def.y - att.y) * l; }
  }, () => {
    att.rx = att.x; att.ry = att.y;
    if (rnd() * 100 >= f.hit) { floater(def.x, def.y, 'MISS', '#ffffff'); sfx('miss'); log(att.name + ' missed ' + def.name + '.'); done && done(); return; }
    const crit = rnd() * 100 < f.crit;
    const dmg = crit ? Math.round(f.dmg * 1.6) : f.dmg;
    def.hp = Math.max(0, def.hp - dmg);
    flashUnit = def; flashT = 0.25; shake = crit ? 7 : 3.5;
    floater(def.x, def.y, (crit ? 'CRIT ' : '') + '-' + dmg, crit ? '#ffd76a' : '#ff6b5e', crit);
    burst(b.x, b.y - 16, crit ? '#ffd76a' : '#ff8a7a', crit ? 26 : 15);
    sfx(crit ? 'crit' : 'hit');
    log(att.name + ' hits ' + def.name + ' for ' + dmg + (crit ? ' (critical!)' : '') + '.');
    if (def.hp <= 0) {
      burst(b.x, b.y - 14, def.side === 'hero' ? '#7ec8ff' : '#ffb0a0', 30, 130);
      floater(def.x, def.y, 'DOWN!', '#ffffff', true); sfx('die');
      log(def.name + ' is down!');
      if (att.side === 'hero') stats.kills++;
    }
    done && done();
  });
}
function combat(att, def, done) {
  strike(att, def, () => {
    if (def.hp > 0 && inRange(def, att) && !checkEnd()) {
      setTimeout(() => { if (!anim) strike(def, att, () => { checkEnd(); done && done(); }); else done && done(); }, 160);
    } else { checkEnd(); done && done(); }
  });
}
function checkEnd() {
  if (screen !== 'play') return true;
  if (alive('foe').length === 0) {
    if (stageIdx >= STAGES.length - 1) { screen = 'clear'; sfx('win'); }
    else { screen = 'victory'; sfx('win'); }
    say(screen === 'clear' ? 'Campaign clear!' : 'Victory!');
    return true;
  }
  if (alive('hero').length === 0) { screen = 'defeat'; sfx('lose'); say('Defeat.'); return true; }
  return false;
}
function finishAction(u) {
  u.acted = true; selected = null; mode = 'idle'; moveTiles.clear(); attackTiles.clear(); origin = null;
  if (phase === 'player' && alive('hero').every(h => h.acted) && screen === 'play') endPlayerPhase();
}
function endPlayerPhase() {
  if (screen !== 'play' || phase !== 'player') return;
  selected = null; mode = 'idle'; moveTiles.clear(); attackTiles.clear();
  phase = 'enemy'; banner = { text: 'Enemy Phase', sub: 'Turn ' + turn, t: 0 }; sfx('turn');
  say('Enemy phase.');
  setTimeout(enemyStep, 750);
}
function startPlayerPhase() {
  turn++; stats.turns = turn; phase = 'player';
  for (const u of units) {
    u.acted = false;
    if (u.hp > 0 && terrAt(u.x, u.y).heal) { const h = Math.min(terrAt(u.x, u.y).heal, u.maxHp - u.hp); if (h > 0) { u.hp += h; floater(u.x, u.y, '+' + h, '#8affa8'); } }
  }
  banner = { text: 'Player Phase', sub: 'Turn ' + turn + ' — ' + stage().objective, t: 0 }; sfx('turn');
  say('Player phase, turn ' + turn + '.');
}

// ---------- enemy AI ----------
function enemyStep() {
  if (screen !== 'play' || phase !== 'enemy') return;
  const next = alive('foe').find(u => !u.acted);
  if (!next) { startPlayerPhase(); return; }
  const u = next, reach = reachable(u);
  let best = null;
  for (const node of reach.values()) {
    for (const t of targetsFrom(u, node.x, node.y, false)) {
      const f = forecast({ ...u, x: node.x, y: node.y }, t);
      let score = f.dmg * 3 + (f.dmg >= t.hp ? 60 : 0) + (t.heal ? 14 : 0) - f.counter * 1.6
        + terrAt(node.x, node.y).def * 2 - node.cost * 0.4 + rnd() * 2;
      if (!best || score > best.score) best = { node, target: t, score };
    }
  }
  if (!best) {  // advance toward nearest hero, preferring cover
    let bestScore = -1e9, bestNode = reach.get(key(u.x, u.y));
    for (const node of reach.values()) {
      const nearest = Math.min(...alive('hero').map(h => Math.abs(h.x - node.x) + Math.abs(h.y - node.y)));
      const score = -nearest * 4 + terrAt(node.x, node.y).def * 2.5 - node.cost * 0.3 + rnd();
      if (score > bestScore) { bestScore = score; bestNode = node; }
    }
    best = { node: bestNode, target: null };
  }
  const from = { x: u.x, y: u.y };
  u.x = best.node.x; u.y = best.node.y;
  moveAlong(u, best.node.path, () => {
    u.acted = true;
    if (best.target && best.target.hp > 0) combat(u, best.target, () => setTimeout(enemyStep, 240));
    else setTimeout(enemyStep, 200);
  });
  void from;
}

// ---------- player actions ----------
function selectUnit(u) {
  selected = u; mode = 'idle'; origin = { x: u.x, y: u.y };
  moveTiles = reachable(u);
  attackTiles = threatTiles(u);
  cursor = { x: u.x, y: u.y }; sfx('select');
  say(u.name + ', ' + u.label + ', HP ' + u.hp + ' of ' + u.maxHp + '. Blue tiles: move. Red tiles: attack reach.');
}
function deselect() { selected = null; mode = 'idle'; moveTiles.clear(); attackTiles.clear(); origin = null; }
function afterMove() {
  mode = 'moved';
  attackTiles = rangeTilesFrom(selected.x, selected.y, selected.minR, selected.maxR);
}
function doWait() { if (selected) { log(selected.name + ' waits.'); finishAction(selected); } }
function doUndo() {
  if (!selected || !origin) return;
  selected.x = origin.x; selected.y = origin.y; selected.rx = origin.x; selected.ry = origin.y;
  selectUnit(selected);
}
function doHeal(target) {
  const u = selected, amount = Math.min(u.heal, target.maxHp - target.hp);
  target.hp += amount; stats.heals++;
  floater(target.x, target.y, '+' + amount, '#8affa8', true);
  const c = tileCenter(target.x, target.y); burst(c.x, c.y - 20, '#8affa8', 22, 70);
  sfx('heal'); log(u.name + ' heals ' + target.name + ' for ' + amount + '.');
  finishAction(u);
}
function clickTile(x, y) {
  if (screen !== 'play' || phase !== 'player' || anim || helpOpen) return;
  if (x < 0 || y < 0 || x >= COLS || y >= ROWS) return;
  cursor = { x, y };
  const clicked = unitAt(x, y);
  if (mode === 'target' && selected) {
    if (clicked && clicked.side === 'foe' && inRange(selected, clicked)) {
      const att = selected; mode = 'idle'; attackTiles.clear();
      combat(att, clicked, () => finishAction(att));
    } else if (clicked === selected) { mode = 'moved'; }
    return;
  }
  if (mode === 'heal' && selected) {
    if (clicked && clicked.side === 'hero' && clicked !== selected && inRange(selected, clicked) && clicked.hp < clicked.maxHp) doHeal(clicked);
    else if (clicked === selected) mode = 'moved';
    return;
  }
  if (selected && mode === 'idle') {
    const node = moveTiles.get(key(x, y));
    if (node && (!clicked || clicked === selected)) {
      const u = selected; u.x = x; u.y = y; moveTiles.clear();
      moveAlong(u, node.path, afterMove);
      return;
    }
  }
  if (mode === 'moved') return;  // must Attack / Heal / Wait / Undo first
  if (clicked && clicked.side === 'hero' && !clicked.acted) { selectUnit(clicked); return; }
  if (clicked && clicked.side === 'foe') {  // inspect enemy threat
    selected = clicked; mode = 'inspect'; moveTiles = reachable(clicked); attackTiles = threatTiles(clicked); sfx('select');
    say(clicked.name + ', HP ' + clicked.hp + '. Red tiles show its threat range.');
    return;
  }
  deselect();
}
function pressButton(id) {
  ensureAudio();
  if (id === 'start') { stats = { kills: 0, turns: 1, heals: 0 }; loadStage(0); screen = 'play'; sfx('turn'); }
  else if (id === 'help') helpOpen = true;
  else if (id === 'closeHelp') helpOpen = false;
  else if (id === 'sound') { muted = !muted; if (!muted) sfx('select'); }
  else if (id === 'endTurn') endPlayerPhase();
  else if (id === 'attack' && selected) { mode = 'target'; sfx('select'); say('Choose a target in the red tiles.'); }
  else if (id === 'heal' && selected) { mode = 'heal'; sfx('select'); say('Choose an ally to heal.'); }
  else if (id === 'wait') doWait();
  else if (id === 'undo') doUndo();
  else if (id === 'next') { loadStage(stageIdx + 1); screen = 'play'; }
  else if (id === 'retry') { loadStage(stageIdx); screen = 'play'; }
  else if (id === 'title') { screen = 'title'; previewStage = -1; }
}
function toLogical(e) {
  const r = canvas.getBoundingClientRect();
  return { x: (e.clientX - r.left) / r.width * W, y: (e.clientY - r.top) / r.height * H };
}
canvas.addEventListener('pointermove', e => {
  const p = toLogical(e);
  hover = { x: Math.floor((p.x - BX) / TILE), y: Math.floor((p.y - BY) / TILE) };
});
canvas.addEventListener('pointerdown', e => {
  ensureAudio();
  const p = toLogical(e);
  for (const b of buttons) if (b.enabled !== false && p.x >= b.x && p.x <= b.x + b.w && p.y >= b.y && p.y <= b.y + b.h) { pressButton(b.id); return; }
  if (helpOpen) { helpOpen = false; return; }
  clickTile(Math.floor((p.x - BX) / TILE), Math.floor((p.y - BY) / TILE));
});
window.addEventListener('keydown', e => {
  ensureAudio();
  const k = e.key.toLowerCase();
  if (k === 'm') { muted = !muted; return; }
  if (k === 'h') { helpOpen = !helpOpen; return; }
  if (helpOpen) { if (k === 'escape' || k === 'enter') helpOpen = false; return; }
  if (screen === 'title' && (k === 'enter' || k === ' ')) { pressButton('start'); return; }
  if ((screen === 'victory') && k === 'enter') { pressButton('next'); return; }
  if ((screen === 'defeat') && k === 'enter') { pressButton('retry'); return; }
  if ((screen === 'clear') && k === 'enter') { pressButton('title'); return; }
  if (screen !== 'play') return;
  if (k === 'arrowleft' || k === 'a') cursor.x = clamp(cursor.x - 1, 0, COLS - 1);
  else if (k === 'arrowright' || k === 'd') cursor.x = clamp(cursor.x + 1, 0, COLS - 1);
  else if (k === 'arrowup' || k === 'w') cursor.y = clamp(cursor.y - 1, 0, ROWS - 1);
  else if (k === 'arrowdown' || k === 's') cursor.y = clamp(cursor.y + 1, 0, ROWS - 1);
  else if (k === 'enter' || k === ' ') { e.preventDefault(); clickTile(cursor.x, cursor.y); }
  else if (k === 'escape') { if (mode === 'target' || mode === 'heal') mode = 'moved'; else if (mode === 'moved') doUndo(); else deselect(); }
  else if (k === 'e') endPlayerPhase();
  else if (k === 'tab') {
    e.preventDefault();
    const ready = alive('hero').filter(u => !u.acted);
    if (ready.length && mode !== 'moved' && mode !== 'target' && mode !== 'heal') selectUnit(ready[(ready.indexOf(selected) + 1) % ready.length]);
  }
});

// ---------- drawing helpers ----------
const FONT = '"Segoe UI", system-ui, -apple-system, sans-serif';
function rr(x, y, w, h, r) { ctx.beginPath(); ctx.roundRect(x, y, w, h, r); }
function text(s, x, y, size, color, align, weight) {
  ctx.font = (weight || 600) + ' ' + size + 'px ' + FONT;
  ctx.fillStyle = color; ctx.textAlign = align || 'left'; ctx.textBaseline = 'middle';
  ctx.fillText(s, x, y);
}
function panel(x, y, w, h, fill) {
  ctx.save(); ctx.shadowColor = 'rgba(0,0,0,.45)'; ctx.shadowBlur = 14; ctx.shadowOffsetY = 4;
  rr(x, y, w, h, 14); ctx.fillStyle = fill || 'rgba(16,24,44,.92)'; ctx.fill(); ctx.restore();
  rr(x, y, w, h, 14); ctx.strokeStyle = 'rgba(255,215,106,.55)'; ctx.lineWidth = 2; ctx.stroke();
}
function button(id, x, y, w, h, label, opts) {
  opts = opts || {};
  const enabled = opts.enabled !== false;
  buttons.push({ id, x, y, w, h, enabled });
  const grad = ctx.createLinearGradient(x, y, x, y + h);
  if (!enabled) { grad.addColorStop(0, '#3a4256'); grad.addColorStop(1, '#2b3244'); }
  else if (opts.primary) { grad.addColorStop(0, '#f6c453'); grad.addColorStop(1, '#dd9430'); }
  else if (opts.danger) { grad.addColorStop(0, '#d65a4e'); grad.addColorStop(1, '#a83a32'); }
  else { grad.addColorStop(0, '#33507e'); grad.addColorStop(1, '#233a5f'); }
  rr(x, y, w, h, 10); ctx.fillStyle = grad; ctx.fill();
  ctx.strokeStyle = enabled ? 'rgba(255,255,255,.55)' : 'rgba(255,255,255,.18)'; ctx.lineWidth = 1.5; ctx.stroke();
  text(label, x + w / 2, y + h / 2 + 1, opts.size || 17, enabled ? (opts.primary ? '#3a2405' : '#ffffff') : '#8b93a3', 'center', 800);
}

// ---------- terrain rendering ----------
function drawTile(x, y, time) {
  const px = BX + x * TILE, py = BY + y * TILE, t = tileAt(x, y), st = stage();
  ctx.fillStyle = st.grass[(x + y) % 2]; ctx.fillRect(px, py, TILE, TILE);
  // deterministic speckles / flowers
  for (let i = 0; i < 5; i++) {
    const hx = hash2(x, y, i * 3 + stageIdx), hy = hash2(y, x, i * 7 + 1);
    ctx.fillStyle = i === 0 && hx > 0.72 ? 'rgba(255,240,170,.9)' : 'rgba(0,0,0,.10)';
    ctx.beginPath(); ctx.arc(px + 6 + hx * 52, py + 6 + hy * 52, i === 0 && hx > 0.72 ? 2.4 : 1.6, 0, 6.29); ctx.fill();
  }
  if (t === 'R' || t === 'B') {
    ctx.fillStyle = t === 'B' ? '#9a6b42' : '#d9c08a'; ctx.fillRect(px, py + 10, TILE, TILE - 20);
    ctx.fillStyle = 'rgba(0,0,0,.16)';
    if (t === 'B') for (let i = 0; i < 4; i++) ctx.fillRect(px + 4 + i * 16, py + 10, 3, TILE - 20);
    else for (let i = 0; i < 6; i++) { ctx.beginPath(); ctx.arc(px + 8 + hash2(x, y, i) * 48, py + 18 + hash2(y, x, i) * 28, 2.2, 0, 6.29); ctx.fill(); }
  }
  if (t === 'W') {
    const g = ctx.createLinearGradient(px, py, px, py + TILE);
    g.addColorStop(0, '#3d9bd6'); g.addColorStop(1, '#2470b8');
    ctx.fillStyle = g; ctx.fillRect(px, py, TILE, TILE);
    ctx.strokeStyle = 'rgba(255,255,255,.55)'; ctx.lineWidth = 2;
    for (let i = 0; i < 3; i++) {
      const wy = py + 14 + i * 18, off = Math.sin(time * 2 + x * 1.7 + i * 2) * 4;
      ctx.beginPath(); ctx.moveTo(px + 8 + off, wy); ctx.quadraticCurveTo(px + 24 + off, wy - 5, px + 40 + off, wy); ctx.quadraticCurveTo(px + 50 + off, wy + 4, px + 58 + off, wy); ctx.stroke();
    }
  }
  if (t === 'F') {
    for (const [ox, oy, s] of [[20, 38, 1], [42, 30, 0.8], [32, 48, 0.7]]) {
      ctx.fillStyle = 'rgba(0,0,0,.22)'; ctx.beginPath(); ctx.ellipse(px + ox, py + oy + 14 * s, 15 * s, 5 * s, 0, 0, 6.29); ctx.fill();
      ctx.fillStyle = '#6b4a2b'; ctx.fillRect(px + ox - 3 * s, py + oy, 6 * s, 14 * s);
      for (const [cx, cy, r, col] of [[0, -12, 16, '#2e7d46'], [-10, -4, 12, '#359154'], [10, -4, 12, '#27703d'], [0, -22, 11, '#3da35f']]) {
        ctx.fillStyle = col; ctx.beginPath(); ctx.arc(px + ox + cx * s, py + oy + cy * s, r * s, 0, 6.29); ctx.fill();
      }
      ctx.fillStyle = 'rgba(255,255,255,.20)'; ctx.beginPath(); ctx.arc(px + ox - 6 * s, py + oy - 18 * s, 6 * s, 0, 6.29); ctx.fill();
    }
  }
  if (t === 'M') {
    ctx.fillStyle = 'rgba(0,0,0,.25)'; ctx.beginPath(); ctx.ellipse(px + 32, py + 54, 26, 7, 0, 0, 6.29); ctx.fill();
    ctx.fillStyle = '#7d8494'; ctx.beginPath(); ctx.moveTo(px + 4, py + 56); ctx.lineTo(px + 32, py + 8); ctx.lineTo(px + 60, py + 56); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#5d6474'; ctx.beginPath(); ctx.moveTo(px + 32, py + 8); ctx.lineTo(px + 60, py + 56); ctx.lineTo(px + 32, py + 56); ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.moveTo(px + 22, py + 25); ctx.lineTo(px + 32, py + 8); ctx.lineTo(px + 42, py + 25); ctx.lineTo(px + 36, py + 21); ctx.lineTo(px + 32, py + 27); ctx.lineTo(px + 27, py + 21); ctx.closePath(); ctx.fill();
  }
  if (t === 'T') {
    ctx.fillStyle = '#c9b896'; ctx.fillRect(px + 5, py + 22, TILE - 10, TILE - 26);
    ctx.fillStyle = '#a8946e'; ctx.fillRect(px + 5, py + 22, TILE - 10, 8);
    for (let i = 0; i < 4; i++) { ctx.fillStyle = '#b8a47e'; ctx.fillRect(px + 7 + i * 14, py + 12, 9, 12); }
    ctx.fillStyle = '#5a4630'; rr(px + 24, py + 38, 16, 22, 7); ctx.fill();
    ctx.strokeStyle = '#8a764f'; ctx.lineWidth = 2; ctx.strokeRect(px + 5, py + 22, TILE - 10, TILE - 26);
    ctx.fillStyle = stage().accent; ctx.beginPath(); ctx.moveTo(px + 32, py + 2); ctx.lineTo(px + 47, py + 7); ctx.lineTo(px + 32, py + 13); ctx.closePath(); ctx.fill();
    ctx.strokeStyle = '#4a3a24'; ctx.lineWidth = 2; ctx.beginPath(); ctx.moveTo(px + 32, py + 2); ctx.lineTo(px + 32, py + 22); ctx.stroke();
  }
  ctx.strokeStyle = 'rgba(20,40,25,.28)'; ctx.lineWidth = 1; ctx.strokeRect(px + 0.5, py + 0.5, TILE - 1, TILE - 1);
}

// ---------- unit rendering ----------
function drawUnit(u, cx, cy, scale, time, opts) {
  opts = opts || {};
  const s = (scale || 1) * (u.boss ? 1.18 : 1);
  const bobY = opts.still ? 0 : Math.sin(time * 3 + u.bob) * 1.6;
  const dim = u.acted && u.side === 'hero' && screen === 'play' && !opts.portrait;
  ctx.save(); ctx.translate(cx, cy + bobY); ctx.scale(u.face * s, s);
  if (dim) ctx.globalAlpha = 0.55;
  // shadow + team ring
  ctx.fillStyle = 'rgba(0,0,0,.30)'; ctx.beginPath(); ctx.ellipse(0, 24, 19, 6, 0, 0, 6.29); ctx.fill();
  ctx.strokeStyle = u.side === 'hero' ? '#57b6ff' : '#ff6b5e'; ctx.lineWidth = 3;
  ctx.beginPath(); ctx.ellipse(0, 23, 19, 6.5, 0, 0, 6.29); ctx.stroke();
  const flash = flashUnit === u && flashT > 0;
  const body = flash ? '#ffffff' : u.color, trim = flash ? '#ffffff' : u.trim;
  // cape
  ctx.fillStyle = u.side === 'hero' ? '#274b7a' : '#5a1f24';
  ctx.beginPath(); ctx.moveTo(-8, -14); ctx.quadraticCurveTo(-20, 4, -15, 23); ctx.lineTo(-3, 23); ctx.quadraticCurveTo(-6, 2, -3, -12); ctx.closePath(); ctx.fill();
  // legs / boots
  ctx.fillStyle = '#3a3f4d'; ctx.fillRect(-9, 12, 7, 11); ctx.fillRect(3, 12, 7, 11);
  ctx.fillStyle = '#262a35'; ctx.fillRect(-10, 21, 9, 4); ctx.fillRect(2, 21, 9, 4);
  // torso armour
  const g = ctx.createLinearGradient(-13, -16, 13, 16);
  g.addColorStop(0, body); g.addColorStop(1, shade(body, -38));
  ctx.fillStyle = g; rr(-13, -15, 26, 29, 8); ctx.fill();
  ctx.strokeStyle = 'rgba(0,0,0,.35)'; ctx.lineWidth = 1.5; ctx.stroke();
  ctx.fillStyle = trim; ctx.fillRect(-13, 6, 26, 4);                       // belt
  ctx.beginPath(); ctx.arc(0, -6, 5.5, 0, 6.29); ctx.fill();              // crest gem
  ctx.fillStyle = 'rgba(255,255,255,.75)'; ctx.beginPath(); ctx.arc(-1.6, -7.6, 1.8, 0, 6.29); ctx.fill();
  // pauldrons
  ctx.fillStyle = shade(body, 22);
  ctx.beginPath(); ctx.arc(-13, -11, 7, 0, 6.29); ctx.fill();
  ctx.beginPath(); ctx.arc(13, -11, 7, 0, 6.29); ctx.fill();
  // head
  ctx.fillStyle = flash ? '#fff' : '#f2c79b'; ctx.beginPath(); ctx.arc(0, -25, 10.5, 0, 6.29); ctx.fill();
  ctx.fillStyle = '#2b2118';
  ctx.beginPath(); ctx.arc(3.6, -25, 1.5, 0, 6.29); ctx.fill();           // eye
  ctx.strokeStyle = '#8a5a3a'; ctx.lineWidth = 1.4;
  ctx.beginPath(); ctx.arc(4, -20.5, 3, 0.3, 2.2); ctx.stroke();          // smile / grimace
  // headgear by class
  if (u.cls === 'knight' || u.cls === 'brute' || u.cls === 'warlord') {
    ctx.fillStyle = u.cls === 'knight' ? '#c8d2e0' : '#4a4f5c';
    ctx.beginPath(); ctx.arc(0, -27, 11.5, Math.PI, 0); ctx.fill(); ctx.fillRect(-11.5, -28, 23, 4);
    ctx.fillStyle = trim; ctx.beginPath(); ctx.moveTo(-2, -38); ctx.quadraticCurveTo(8, -44, 13, -36); ctx.quadraticCurveTo(5, -35, -2, -33); ctx.closePath(); ctx.fill(); // plume
    if (u.boss) { ctx.fillStyle = '#ffd76a'; for (let i = -1; i <= 1; i++) { ctx.beginPath(); ctx.moveTo(i * 8 - 3, -36); ctx.lineTo(i * 8, -46); ctx.lineTo(i * 8 + 3, -36); ctx.closePath(); ctx.fill(); } }
  } else if (u.cls === 'mage' || u.cls === 'hexer') {
    ctx.fillStyle = body; ctx.beginPath(); ctx.moveTo(-14, -30); ctx.lineTo(3, -52); ctx.lineTo(13, -29); ctx.closePath(); ctx.fill();
    ctx.fillStyle = trim; ctx.beginPath(); ctx.ellipse(0, -29, 15, 4, 0, 0, 6.29); ctx.fill();
    ctx.fillStyle = '#ffe9a8'; ctx.beginPath(); ctx.arc(3, -52, 3, 0, 6.29); ctx.fill();
  } else if (u.cls === 'cleric') {
    ctx.fillStyle = '#e8c96a'; ctx.beginPath(); ctx.arc(0, -27, 11, Math.PI, 0); ctx.fill();
    ctx.fillStyle = '#fff6da'; ctx.fillRect(-11, -28, 22, 5);
    ctx.strokeStyle = '#ffd76a'; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.ellipse(0, -40, 8, 3, 0, 0, 6.29); ctx.stroke(); // halo
  } else {  // hood
    ctx.fillStyle = shade(body, -18);
    ctx.beginPath(); ctx.arc(-1, -26, 12, Math.PI * 0.95, Math.PI * 2.05); ctx.quadraticCurveTo(12, -16, 6, -14); ctx.lineTo(-9, -14); ctx.quadraticCurveTo(-13, -20, -13, -26); ctx.closePath(); ctx.fill();
  }
  drawWeapon(u, body, trim, time);
  ctx.restore();
  if (!opts.portrait) {  // HP bar + name
    const bw = 46, bx = cx - bw / 2, by = cy + 30 * s;
    ctx.fillStyle = 'rgba(8,12,22,.78)'; rr(bx - 1.5, by - 1.5, bw + 3, 9, 4); ctx.fill();
    const frac = clamp(u.hp / u.maxHp, 0, 1);
    ctx.fillStyle = frac > 0.5 ? '#5ad66a' : frac > 0.25 ? '#f2c94c' : '#ff6b5e';
    if (frac > 0) { rr(bx, by, bw * frac, 6, 3); ctx.fill(); }
    text(u.hp + '', cx, by - 9, 12, '#ffffff', 'center', 800);
    ctx.save(); ctx.shadowColor = 'rgba(0,0,0,.8)'; ctx.shadowBlur = 3;
    text(u.name, cx, cy - 46 * s, u.boss ? 15 : 13, u.side === 'hero' ? '#dff2ff' : '#ffd9d2', 'center', 800);
    ctx.restore();
  }
}
function shade(hex, amt) {
  const n = parseInt(hex.slice(1), 16);
  const r = clamp((n >> 16) + amt, 0, 255), g = clamp((n >> 8 & 255) + amt, 0, 255), b = clamp((n & 255) + amt, 0, 255);
  return 'rgb(' + r + ',' + g + ',' + b + ')';
}
function drawWeapon(u, body, trim, time) {
  ctx.save(); ctx.translate(15, -4); ctx.rotate(-0.5);
  ctx.lineCap = 'round';
  if (u.weapon === 'sword') {
    ctx.strokeStyle = '#e8eef6'; ctx.lineWidth = 4.5; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(4, -26); ctx.stroke();
    ctx.strokeStyle = '#8a6a2b'; ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(-5, -3); ctx.lineTo(6, 1); ctx.stroke();
    ctx.strokeStyle = '#5a4630'; ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(-2, 8); ctx.stroke();
  } else if (u.weapon === 'lance') {
    ctx.strokeStyle = '#8a6a42'; ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(-4, 14); ctx.lineTo(8, -34); ctx.stroke();
    ctx.fillStyle = '#e8eef6'; ctx.beginPath(); ctx.moveTo(8, -42); ctx.lineTo(13, -30); ctx.lineTo(4, -30); ctx.closePath(); ctx.fill();
    ctx.fillStyle = trim; ctx.beginPath(); ctx.moveTo(6, -28); ctx.lineTo(18, -22); ctx.lineTo(5, -18); ctx.closePath(); ctx.fill();
  } else if (u.weapon === 'axe') {
    ctx.strokeStyle = '#6b4a2b'; ctx.lineWidth = 4.5; ctx.beginPath(); ctx.moveTo(-2, 12); ctx.lineTo(3, -24); ctx.stroke();
    ctx.fillStyle = '#c8d2e0'; ctx.beginPath(); ctx.moveTo(3, -26); ctx.quadraticCurveTo(20, -22, 18, -6); ctx.quadraticCurveTo(9, -12, 3, -12); ctx.closePath(); ctx.fill();
  } else if (u.weapon === 'bow') {
    ctx.strokeStyle = '#7a4a2b'; ctx.lineWidth = 4;
    ctx.beginPath(); ctx.arc(2, -8, 19, -1.25, 1.25); ctx.stroke();
    ctx.strokeStyle = 'rgba(255,255,255,.85)'; ctx.lineWidth = 1.6;
    const top = { x: 2 + 19 * Math.cos(-1.25), y: -8 + 19 * Math.sin(-1.25) }, bot = { x: 2 + 19 * Math.cos(1.25), y: -8 + 19 * Math.sin(1.25) };
    ctx.beginPath(); ctx.moveTo(top.x, top.y); ctx.lineTo(0, -8); ctx.lineTo(bot.x, bot.y); ctx.stroke();
    ctx.strokeStyle = '#e8d8a8'; ctx.lineWidth = 2.5; ctx.beginPath(); ctx.moveTo(-8, -8); ctx.lineTo(16, -8); ctx.stroke();
  } else {  // staff / rod
    ctx.strokeStyle = '#6b4a2b'; ctx.lineWidth = 4; ctx.beginPath(); ctx.moveTo(-2, 14); ctx.lineTo(4, -30); ctx.stroke();
    const glow = 0.6 + Math.sin(time * 4 + u.bob) * 0.4;
    ctx.fillStyle = u.weapon === 'rod' ? '#ffe9a8' : '#c9a8ff';
    ctx.save(); ctx.shadowColor = ctx.fillStyle; ctx.shadowBlur = 12 * glow;
    ctx.beginPath(); ctx.arc(5, -35, 6, 0, 6.29); ctx.fill(); ctx.restore();
    ctx.fillStyle = '#ffffff'; ctx.beginPath(); ctx.arc(3.4, -37, 2, 0, 6.29); ctx.fill();
  }
  ctx.restore();
}

// ---------- board & HUD rendering ----------
function drawBoard(time) {
  // backdrop
  const g = ctx.createLinearGradient(0, 0, 0, H);
  g.addColorStop(0, stage().sky[0]); g.addColorStop(1, stage().sky[1]);
  ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
  // distant hills + clouds / stars
  ctx.fillStyle = 'rgba(255,255,255,.35)';
  for (let i = 0; i < 7; i++) { const cx = hash2(i, 3, stageIdx) * W, cy = 18 + hash2(i, 9, 1) * 46;
    ctx.beginPath(); ctx.ellipse(cx, cy, 46, 13, 0, 0, 6.29); ctx.ellipse(cx + 30, cy + 4, 34, 10, 0, 0, 6.29); ctx.fill(); }
  ctx.fillStyle = 'rgba(30,60,45,.35)';
  ctx.beginPath(); ctx.moveTo(0, 96);
  for (let x = 0; x <= W; x += 80) ctx.quadraticCurveTo(x + 40, 58 + hash2(x, 1, stageIdx) * 30, x + 80, 96);
  ctx.lineTo(W, 96); ctx.closePath(); ctx.fill();
  // board frame
  ctx.save(); ctx.shadowColor = 'rgba(0,0,0,.5)'; ctx.shadowBlur = 22; ctx.shadowOffsetY = 8;
  rr(BX - 10, BY - 10, COLS * TILE + 20, ROWS * TILE + 20, 16); ctx.fillStyle = '#3a2c1c'; ctx.fill(); ctx.restore();
  rr(BX - 10, BY - 10, COLS * TILE + 20, ROWS * TILE + 20, 16);
  ctx.strokeStyle = '#ffd76a'; ctx.lineWidth = 2.5; ctx.stroke();
  ctx.save(); rr(BX, BY, COLS * TILE, ROWS * TILE, 8); ctx.clip();
  if (shake > 0) ctx.translate((rnd() - 0.5) * shake, (rnd() - 0.5) * shake);
  for (let y = 0; y < ROWS; y++) for (let x = 0; x < COLS; x++) drawTile(x, y, time);
  // range overlays: red attack first, blue move on top
  const pulse = 0.44 + Math.sin(time * 5) * 0.09;
  if (selected && (mode === 'idle' || mode === 'inspect' || mode === 'moved' || mode === 'target' || mode === 'heal')) {
    ctx.fillStyle = 'rgba(255,62,45,' + pulse + ')';
    for (const k of attackTiles) { const [x, y] = k.split(',').map(Number); ctx.fillRect(BX + x * TILE + 1, BY + y * TILE + 1, TILE - 2, TILE - 2); }
    ctx.strokeStyle = 'rgba(255,120,100,.85)'; ctx.lineWidth = 1.6;
    for (const k of attackTiles) { const [x, y] = k.split(',').map(Number); if (!moveTiles.has(k)) ctx.strokeRect(BX + x * TILE + 2, BY + y * TILE + 2, TILE - 4, TILE - 4); }
    if (mode === 'idle' || mode === 'inspect') {
      ctx.fillStyle = 'rgba(70,150,255,.52)';
      for (const node of moveTiles.values()) ctx.fillRect(BX + node.x * TILE + 1, BY + node.y * TILE + 1, TILE - 2, TILE - 2);
      ctx.strokeStyle = 'rgba(190,225,255,.95)'; ctx.lineWidth = 2;
      for (const node of moveTiles.values()) ctx.strokeRect(BX + node.x * TILE + 2, BY + node.y * TILE + 2, TILE - 4, TILE - 4);
    }
    // path preview to hovered move tile
    if (mode === 'idle' && moveTiles.has(key(hover.x, hover.y))) {
      const path = moveTiles.get(key(hover.x, hover.y)).path;
      ctx.strokeStyle = '#ffffff'; ctx.lineWidth = 4; ctx.setLineDash([2, 9]); ctx.lineCap = 'round';
      ctx.beginPath(); path.forEach((p, i) => { const c = tileCenter(p.x, p.y); i ? ctx.lineTo(c.x, c.y) : ctx.moveTo(c.x, c.y); }); ctx.stroke(); ctx.setLineDash([]);
    }
  }
  // hover / cursor
  if (hover.x >= 0 && hover.x < COLS && hover.y >= 0 && hover.y < ROWS) {
    ctx.strokeStyle = 'rgba(255,255,255,.9)'; ctx.lineWidth = 2.5;
    ctx.strokeRect(BX + hover.x * TILE + 2, BY + hover.y * TILE + 2, TILE - 4, TILE - 4);
  }
  ctx.strokeStyle = '#ffd76a'; ctx.lineWidth = 3;
  const cxp = BX + cursor.x * TILE, cyp = BY + cursor.y * TILE, L = 15;
  for (const [sx, sy, dx, dy] of [[0,0,1,1],[TILE,0,-1,1],[0,TILE,1,-1],[TILE,TILE,-1,-1]]) {
    ctx.beginPath(); ctx.moveTo(cxp + sx + dx * L, cyp + sy); ctx.lineTo(cxp + sx, cyp + sy); ctx.lineTo(cxp + sx, cyp + sy + dy * L); ctx.stroke();
  }
  // units sorted by row
  const sorted = units.filter(u => u.hp > 0).sort((a, b) => a.ry - b.ry);
  for (const u of sorted) {
    const c = tileCenter(u.rx, u.ry);
    if (selected === u) {
      ctx.strokeStyle = '#ffd76a'; ctx.lineWidth = 3.5;
      ctx.beginPath(); ctx.ellipse(c.x, c.y + 24, 25 + Math.sin(time * 6) * 2.5, 9, 0, 0, 6.29); ctx.stroke();
    }
    if (mode === 'target' && u.side === 'foe' && selected && inRange(selected, u)) {
      ctx.strokeStyle = '#ff5040'; ctx.lineWidth = 3;
      ctx.beginPath(); ctx.arc(c.x, c.y - 8, 27 + Math.sin(time * 7) * 3, 0, 6.29); ctx.stroke();
    }
    drawUnit(u, c.x, c.y + 4, 0.92, time);
  }
  // projectiles, particles, floaters
  for (const p of projectiles) {
    ctx.save(); ctx.shadowColor = p.color; ctx.shadowBlur = 10; ctx.fillStyle = p.color;
    ctx.beginPath(); ctx.arc(p.x, p.y, p.kind === 'bow' ? 3.5 : 6, 0, 6.29); ctx.fill(); ctx.restore();
  }
  for (const p of particles) { ctx.globalAlpha = 1 - p.t / p.life; ctx.fillStyle = p.color; ctx.beginPath(); ctx.arc(p.x, p.y, p.r, 0, 6.29); ctx.fill(); }
  ctx.globalAlpha = 1;
  for (const f of floaters) {
    ctx.save(); ctx.globalAlpha = clamp(1.4 - f.t, 0, 1);
    ctx.shadowColor = 'rgba(0,0,0,.85)'; ctx.shadowBlur = 4;
    text(f.text, f.x, f.y - f.t * 46, f.big ? 30 : 22, f.color, 'center', 900); ctx.restore();
  }
  ctx.restore();
}
function drawTopBar(time) {
  panel(24, 14, W - 48, 62, 'rgba(13,20,38,.94)');
  text('⚑ EMBER BANNER', 44, 46, 25, '#ffd76a', 'left', 900);
  text(stage().name, 300, 36, 19, '#ffffff', 'left', 800);
  text(stage().objective, 300, 58, 14.5, '#a9c4e8', 'left', 600);
  // turn order strip: heroes then foes, acted dimmed
  let ix = 648;
  text('TURN ' + turn, ix, 32, 15, '#ffd76a', 'left', 900);
  text(phase === 'player' ? 'PLAYER PHASE' : 'ENEMY PHASE', ix, 56, 14, phase === 'player' ? '#7ec8ff' : '#ff9a8a', 'left', 800);
  ix = 792;
  for (const u of [...alive('hero'), ...alive('foe')]) {
    ctx.save(); ctx.globalAlpha = u.acted ? 0.35 : 1;
    ctx.fillStyle = u.side === 'hero' ? 'rgba(63,127,214,.5)' : 'rgba(192,69,62,.5)';
    rr(ix, 22, 30, 42, 7); ctx.fill();
    ctx.strokeStyle = selected === u ? '#ffd76a' : 'rgba(255,255,255,.35)'; ctx.lineWidth = selected === u ? 2.5 : 1; ctx.stroke();
    drawUnit(u, ix + 15, 40, 0.42, time, { portrait: true, still: true });
    ctx.fillStyle = 'rgba(0,0,0,.6)'; ctx.fillRect(ix + 3, 57, 24, 4);
    ctx.fillStyle = '#5ad66a'; ctx.fillRect(ix + 3, 57, 24 * clamp(u.hp / u.maxHp, 0, 1), 4);
    ctx.restore(); ix += 34;
  }
}

function drawSidePanel(time) {
  panel(PX, BY - 10, W - PX - 24, ROWS * TILE + 20, 'rgba(13,20,38,.94)');
  const x = PX + 20, w = W - PX - 64;
  let y = BY + 16;
  const focus = (selected && selected.side === 'hero' && mode !== 'inspect') ? selected
    : (hover.x >= 0 && unitAt(hover.x, hover.y)) || selected;
  if (focus) {
    ctx.fillStyle = focus.side === 'hero' ? 'rgba(63,127,214,.35)' : 'rgba(192,69,62,.35)';
    rr(x, y, 84, 96, 12); ctx.fill(); ctx.strokeStyle = 'rgba(255,215,106,.7)'; ctx.lineWidth = 2; ctx.stroke();
    drawUnit(focus, x + 42, y + 56, 1.05, time, { portrait: true });
    text(focus.name, x + 98, y + 18, 25, '#ffffff', 'left', 900);
    text(focus.label + (focus.boss ? ' ★ BOSS' : ''), x + 98, y + 44, 16, focus.side === 'hero' ? '#7ec8ff' : '#ff9a8a', 'left', 800);
    // HP bar
    ctx.fillStyle = 'rgba(255,255,255,.16)'; rr(x + 98, y + 58, w - 98, 14, 7); ctx.fill();
    const frac = clamp(focus.hp / focus.maxHp, 0, 1);
    ctx.fillStyle = frac > 0.5 ? '#5ad66a' : frac > 0.25 ? '#f2c94c' : '#ff6b5e';
    if (frac > 0) { rr(x + 98, y + 58, (w - 98) * frac, 14, 7); ctx.fill(); }
    text('HP ' + focus.hp + ' / ' + focus.maxHp, x + 98 + (w - 98) / 2, y + 66, 13, '#ffffff', 'center', 800);
    const rows = [['ATK', focus.atk], ['DEF', focus.def], ['MOV', focus.mov], ['RANGE', focus.minR + '–' + focus.maxR]];
    rows.forEach(([label, v], i) => {
      const rx = x + (i % 2) * (w / 2), ry = y + 116 + Math.floor(i / 2) * 30;
      ctx.fillStyle = 'rgba(255,255,255,.08)'; rr(rx, ry - 12, w / 2 - 8, 25, 7); ctx.fill();
      text(label, rx + 10, ry + 1, 14, '#a9c4e8', 'left', 800);
      text(v + '', rx + w / 2 - 20, ry + 1, 16, '#ffffff', 'right', 900);
    });
    y += 182;
  } else {
    text('Select a hero', x, y + 22, 24, '#ffffff', 'left', 900);
    text('Blue = move · Red = attack reach', x, y + 52, 15.5, '#a9c4e8', 'left', 600);
    text('Click an enemy to inspect its threat.', x, y + 76, 15.5, '#a9c4e8', 'left', 600);
    y += 104;
  }
  // terrain info
  const hx = hover.x >= 0 && hover.x < COLS ? hover.x : cursor.x, hy = hover.y >= 0 && hover.y < ROWS ? hover.y : cursor.y;
  const terr = terrAt(hx, hy);
  ctx.fillStyle = 'rgba(255,215,106,.13)'; rr(x, y, w, 40, 9); ctx.fill();
  text('⬢ ' + terr.name, x + 12, y + 21, 16.5, '#ffd76a', 'left', 800);
  text('DEF +' + terr.def + ' · AVO +' + terr.avo + (terr.heal ? ' · heals ' + terr.heal : '') + (terr.cost > 50 ? ' · impassable' : ' · cost ' + terr.cost),
    x + w - 12, y + 21, 14, '#e8eef6', 'right', 700);
  y += 52;
  // forecast
  const hoverUnit = unitAt(hx, hy);
  if (selected && selected.side === 'hero' && hoverUnit && hoverUnit.side === 'foe' && (mode === 'target' || (mode === 'moved' && inRange(selected, hoverUnit)) || (mode === 'idle' && attackTiles.has(key(hx, hy))))) {
    const from = mode === 'idle' ? null : selected;
    ctx.fillStyle = 'rgba(192,69,62,.28)'; rr(x, y, w, 74, 10); ctx.fill();
    ctx.strokeStyle = 'rgba(255,150,130,.8)'; ctx.lineWidth = 1.5; ctx.stroke();
    text('⚔ BATTLE FORECAST', x + 12, y + 17, 15, '#ffb0a0', 'left', 900);
    if (from) {
      const f = forecast(selected, hoverUnit);
      text(selected.name + ' → ' + hoverUnit.name + ':  ' + f.dmg + ' dmg · ' + f.hit + '% hit · ' + f.crit + '% crit', x + 12, y + 41, 15.5, '#ffffff', 'left', 700);
      text(f.counter ? 'Counter: ' + f.counter + ' dmg · ' + f.counterHit + '% hit' : 'No counterattack', x + 12, y + 62, 14.5, '#ffd9d2', 'left', 600);
    } else text('Move into range, then attack ' + hoverUnit.name + '.', x + 12, y + 46, 15.5, '#ffffff', 'left', 700);
    y += 86;
  }
  // action menu / phase controls
  if (phase === 'player' && selected && selected.side === 'hero' && mode === 'moved') {
    const foes = targetsFrom(selected, selected.x, selected.y, false);
    const allies = selected.heal ? targetsFrom(selected, selected.x, selected.y, true).filter(t => t.hp < t.maxHp) : [];
    button('attack', x, y, w / 2 - 6, 46, '⚔ Attack', { primary: foes.length > 0, enabled: foes.length > 0 });
    if (selected.heal) button('heal', x + w / 2 + 6, y, w / 2 - 6, 46, '✚ Heal', { enabled: allies.length > 0 });
    else button('wait', x + w / 2 + 6, y, w / 2 - 6, 46, 'Wait');
    y += 56;
    if (selected.heal) { button('wait', x, y, w / 2 - 6, 40, 'Wait'); button('undo', x + w / 2 + 6, y, w / 2 - 6, 40, '↩ Undo move'); y += 50; }
    else { button('undo', x, y, w, 40, '↩ Undo move'); y += 50; }
  } else if (phase === 'player' && selected && mode === 'target') {
    text('Choose a target in the red tiles!', x + w / 2, y + 18, 17, '#ffb0a0', 'center', 800); y += 44;
  } else if (phase === 'player' && selected && mode === 'heal') {
    text('Choose an ally to heal!', x + w / 2, y + 18, 17, '#8affa8', 'center', 800); y += 44;
  }
  // log
  const logY = BY + ROWS * TILE - 134;
  if (y < logY - 6) {  // forecast + action menu can fill the panel; log yields
    ctx.fillStyle = 'rgba(255,255,255,.07)'; rr(x, logY, w, 62, 9); ctx.fill();
    logLines.slice(0, 3).forEach((s, i) => text('· ' + s, x + 10, logY + 14 + i * 19, 13.5, i ? '#8fa5c4' : '#dbe7f7', 'left', 600));
  }
  if (phase === 'player') button('endTurn', x, logY + 72, w - 116, 44, 'End Turn  ⏵', { danger: true });
  else { ctx.fillStyle = 'rgba(192,69,62,.35)'; rr(x, logY + 72, w - 116, 44, 10); ctx.fill(); text('Enemy phase…', x + (w - 116) / 2, logY + 95, 17, '#ffb0a0', 'center', 800); }
  button('help', x + w - 104, logY + 72, 50, 44, '?', { size: 20 });
  button('sound', x + w - 48, logY + 72, 48, 44, muted ? '✕♪' : '♪', { size: 18 });
  // squad status
  const ready = alive('hero').filter(u => !u.acted).length;
  text('Heroes ready: ' + ready + '/' + alive('hero').length + '   ·   Foes left: ' + alive('foe').length,
    x + w / 2, BY + ROWS * TILE + 2, 14, '#a9c4e8', 'center', 700);
}
function drawBanner() {
  if (!banner || banner.t > 2.2) return;
  const k = banner.t < 0.25 ? banner.t / 0.25 : banner.t > 1.8 ? (2.2 - banner.t) / 0.4 : 1;
  ctx.save(); ctx.globalAlpha = clamp(k, 0, 1);
  const bw = 620, bx = (BX + COLS * TILE / 2) - bw / 2, by = BY + 190;
  const g = ctx.createLinearGradient(bx, by, bx + bw, by);
  g.addColorStop(0, 'rgba(13,20,38,0)'); g.addColorStop(0.18, 'rgba(13,20,38,.93)');
  g.addColorStop(0.82, 'rgba(13,20,38,.93)'); g.addColorStop(1, 'rgba(13,20,38,0)');
  ctx.fillStyle = g; ctx.fillRect(bx, by, bw, 92);
  ctx.fillStyle = '#ffd76a'; ctx.fillRect(bx + 90, by + 6, bw - 180, 2.5); ctx.fillRect(bx + 90, by + 84, bw - 180, 2.5);
  text(banner.text, BX + COLS * TILE / 2, by + 36, 34, '#ffffff', 'center', 900);
  text(banner.sub || '', BX + COLS * TILE / 2, by + 68, 17, '#ffd76a', 'center', 700);
  ctx.restore();
}

// ---------- screens ----------
function drawTitle(time) {
  loadStagePreview(time);
  ctx.fillStyle = 'rgba(8,13,26,.45)'; ctx.fillRect(0, 0, W, H);
  panel(290, 92, 700, 520, 'rgba(13,20,38,.90)');
  text('⚑', W / 2, 158, 44, '#ffd76a', 'center', 900);
  ctx.save(); ctx.shadowColor = 'rgba(255,170,60,.55)'; ctx.shadowBlur = 26;
  text('EMBER BANNER', W / 2, 222, 64, '#ffd76a', 'center', 900); ctx.restore();
  text('T A C T I C S', W / 2, 268, 30, '#ffffff', 'center', 800);
  text('Lead five heroes across three stages. Blue tiles move, red tiles strike —', W / 2, 318, 18, '#c9d9f2', 'center', 600);
  text('use forests and forts, guard your cleric, and rout every foe.', W / 2, 344, 18, '#c9d9f2', 'center', 600);
  // hero lineup
  const demo = [['knight','Alda'],['lancer','Bram'],['archer','Cora'],['mage','Dain'],['cleric','Elin']];
  demo.forEach(([cls, name], i) => {
    const u = makeUnit('hero', cls, name, 0, 0, 0); u.acted = false; u.bob = i * 1.1;
    drawUnit(u, W / 2 - 208 + i * 104, 428, 1.05, time, { portrait: true });
    text(name, W / 2 - 208 + i * 104, 478, 15, '#ffffff', 'center', 800);
    text(CLASSES[cls].label, W / 2 - 208 + i * 104, 498, 13, '#a9c4e8', 'center', 600);
  });
  buttons = [];  // board behind the title is scenery only
  button('start', W / 2 - 150, 524, 300, 56, '▶  Start Campaign', { primary: true, size: 21 });
  text('Mouse or keyboard · H = help · M = sound', W / 2, 596, 14, '#8fa5c4', 'center', 600);
}
let previewStage = -1;
function loadStagePreview(time) {
  if (previewStage !== 0 || units.length === 0) { const keep = stageIdx; loadStage(0); stageIdx = keep; previewStage = 0; banner = null; }
  drawBoard(time); drawTopBar(time); drawSidePanel(time);
}
function drawHelp() {
  ctx.fillStyle = 'rgba(6,10,20,.72)'; ctx.fillRect(0, 0, W, H);
  panel(300, 84, 680, 552, 'rgba(13,20,38,.97)');
  text('How to Play', W / 2, 128, 34, '#ffd76a', 'center', 900);
  const lines = [
    ['Goal', 'Rout every enemy on each of the 3 stages. If all heroes fall, you lose.'],
    ['Move', 'Click a hero: blue tiles are movement (forest costs 2, mountain 3, river blocks).'],
    ['Attack', 'Red tiles are attack reach. After moving, choose Attack / Heal / Wait.'],
    ['Forecast', 'Hover an enemy to see damage, hit %, crit and counterattack before you commit.'],
    ['Terrain', 'Forest DEF+2, Fort DEF+3 and heals 4 HP per turn. Terrain also boosts avoid.'],
    ['Classes', 'Knight & Lancer melee · Archer range 2–3 · Mage range 1–2 · Cleric heals allies.'],
    ['Enemy', 'Click any foe to inspect its full threat range before you advance.'],
    ['Keys', 'Arrows/WASD cursor · Enter select · Tab next hero · E end turn · Esc cancel.'],
  ];
  lines.forEach(([a, b], i) => {
    const y = 176 + i * 46;
    text(a, 348, y, 17, '#ffd76a', 'left', 900);
    text(b, 452, y, 15.5, '#e8eef6', 'left', 600);
  });
  button('closeHelp', W / 2 - 110, 556, 220, 50, 'Close', { primary: true, size: 19 });
}
function drawEndScreen(time) {
  drawBoard(time); drawTopBar(time); drawSidePanel(time);
  ctx.fillStyle = screen === 'defeat' ? 'rgba(40,8,10,.62)' : 'rgba(8,20,14,.55)';
  ctx.fillRect(0, 0, W, H);
  panel(340, 150, 600, 400, 'rgba(13,20,38,.95)');
  const win = screen !== 'defeat';
  text(win ? '★' : '✕', W / 2, 216, 46, win ? '#ffd76a' : '#ff8a7a', 'center', 900);
  text(screen === 'clear' ? 'CAMPAIGN CLEAR!' : screen === 'victory' ? 'VICTORY!' : 'DEFEAT',
    W / 2, 276, 52, win ? '#ffd76a' : '#ff8a7a', 'center', 900);
  text(screen === 'clear' ? 'Warlord Vex has fallen. The banner flies again!'
    : screen === 'victory' ? stage().name + ' is yours. The squad marches on…'
    : 'The squad has fallen… regroup and try again.',
    W / 2, 322, 18, '#e8eef6', 'center', 600);
  const rows = [['Turns taken', turn], ['Enemies routed', stats.kills], ['Heals cast', stats.heals],
                ['Heroes standing', alive('hero').length + ' / 5']];
  rows.forEach(([a, b], i) => {
    const y = 360 + i * 32;
    text(a, W / 2 - 170, y, 17, '#a9c4e8', 'left', 700);
    text(b + '', W / 2 + 170, y, 19, '#ffffff', 'right', 900);
  });
  buttons = [];
  if (screen === 'victory') button('next', W / 2 - 150, 478, 300, 54, '▶  Next Stage', { primary: true, size: 20 });
  else if (screen === 'defeat') button('retry', W / 2 - 150, 478, 300, 54, '↻  Retry Stage', { primary: true, size: 20 });
  else button('title', W / 2 - 150, 478, 300, 54, '⚑  Back to Title', { primary: true, size: 20 });
}

// ---------- main loop ----------
let lastT = performance.now();
function frame(now) {
  const dt = Math.min(0.05, (now - lastT) / 1000); lastT = now;
  const time = now / 1000;
  if (anim) { anim.t += dt; const k = clamp(anim.t / anim.dur, 0, 1); anim.update(k); if (k >= 1) { const d = anim.done; anim = null; d && d(); } }
  if (banner) banner.t += dt;
  if (flashT > 0) flashT -= dt;
  if (shake > 0) shake = Math.max(0, shake - dt * 26);
  floaters = floaters.filter(f => (f.t += dt) < 1.25);
  particles = particles.filter(p => { p.t += dt; p.x += p.vx * dt; p.y += p.vy * dt; p.vy += 260 * dt; return p.t < p.life; });
  projectiles = projectiles.filter(p => {
    p.t += dt; const k = clamp(p.t / p.dur, 0, 1);
    p.x += (p.tx - p.x) * 0.35; p.y += (p.ty - p.y) * 0.35 - Math.sin(k * Math.PI) * 2.2;
    return k < 1;
  });
  buttons = [];
  if (screen === 'title') drawTitle(time);
  else if (screen === 'play') { drawBoard(time); drawTopBar(time); drawSidePanel(time); drawBanner(); }
  else drawEndScreen(time);
  if (helpOpen) drawHelp();
  requestAnimationFrame(frame);
}

// ---------- screenshot staging (?shot=cover|play|title|end&seed=1) ----------
function stageShot(name) {
  stats = { kills: 0, turns: 1, heals: 0 };
  if (name === 'title') { screen = 'title'; loadStage(0); banner = null; return; }
  if (name === 'end') {
    loadStage(2); screen = 'clear'; turn = 7; stats = { kills: 21, turns: 7, heals: 4 }; banner = null;
    for (const u of units) if (u.side === 'foe') u.hp = 0;
    units[0].hp = 24; units[1].hp = 18; units[3].hp = 12;
    return;
  }
  if (name === 'play') {
    loadStage(1); screen = 'play'; turn = 3; banner = null;
    const pos = { Alda: [5, 3], Bram: [5, 5], Cora: [4, 4], Dain: [3, 3], Elin: [4, 6] };
    for (const u of units) if (pos[u.name]) { u.x = pos[u.name][0]; u.y = pos[u.name][1]; u.rx = u.x; u.ry = u.y; }
    units.find(u => u.name === 'Alda').hp = 21;
    units.find(u => u.name === 'Bram').acted = true;
    const cora = units.find(u => u.name === 'Cora');
    selectUnit(cora); mode = 'moved'; origin = { x: cora.x, y: cora.y };
    attackTiles = rangeTilesFrom(cora.x, cora.y, cora.minR, cora.maxR); moveTiles.clear();
    const raider = alive('foe')[1]; raider.x = 7; raider.y = 4; raider.rx = 7; raider.ry = 4; raider.hp = 17;
    hover = { x: 7, y: 4 }; cursor = { x: 7, y: 4 };
    floater(8, 3, '-8', '#ff6b5e'); burst(...Object.values(tileCenter(8, 3)), '#ff8a7a', 12);
    log('Cora takes aim at the Raider…'); log('Bram holds the road.');
    return;
  }
  // cover / start: mid-battle on stage 1, knight selected with full ranges shown
  loadStage(0); screen = 'play'; turn = 2; banner = null;
  const pos = { Alda: [4, 4], Bram: [4, 6], Cora: [3, 4], Dain: [3, 2], Elin: [3, 6] };
  for (const u of units) if (pos[u.name]) { u.x = pos[u.name][0]; u.y = pos[u.name][1]; u.rx = u.x; u.ry = u.y; }
  const foes = alive('foe');
  foes[0].x = 7; foes[0].y = 3; foes[1].x = 7; foes[1].y = 5; foes[5].x = 8; foes[5].y = 4;
  for (const u of foes) { u.rx = u.x; u.ry = u.y; }
  foes[0].hp = 14; foes[1].hp = 23;
  units.find(u => u.name === 'Bram').hp = 19;
  units.find(u => u.name === 'Bram').acted = true;
  const alda = units.find(u => u.name === 'Alda');
  selectUnit(alda);
  hover = { x: 7, y: 5 }; cursor = { x: 4, y: 4 };
  floater(7, 3, '-9', '#ff6b5e', true);
  const c = tileCenter(7, 3); burst(c.x, c.y - 14, '#ffb0a0', 16);
  log('Dain scorches the Raider for 9.'); log('Enemy phase repelled — your move!');
}
if (SHOT) stageShot(SHOT);
else { loadStage(0); banner = null; screen = 'title'; }
requestAnimationFrame(frame);
