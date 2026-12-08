// The evolving hero: one character whose gear upgrades with each rank of the life scale.
// Drawn in code on a 32×32 grid (no image files). Outlines are added automatically.

export const HERO_SKINS = [
  { name: 'Light', S: '#f6d0ae', s: '#dcaa86', p: '#f3a3a0' },
  { name: 'Tan', S: '#d8a066', s: '#b57f4b', p: '#e58c78' },
  { name: 'Brown', S: '#a86b3c', s: '#84512b', p: '#c46a52' },
  { name: 'Dark', S: '#6e4326', s: '#52301a', p: '#8a4b36' },
];

const BASE_PAL = {
  K: '#0e1120', E: '#141a2b', W: '#f6f8fc', m: '#8e3f35',
  H: '#5b3a22', h: '#3e2716', i: '#7d5434',            // hair
  B: '#5a3b26', n: '#3b2618',                          // boots
  O: '#9a6a3c', o: '#6e4724',                          // wood
  M: '#c9d3e3', g: '#8794ab', G: '#ffffff',            // steel
  Y: '#f2c14e', y: '#b9852a', z: '#ffe59a',            // gold
  R: '#e0474c', U: '#4fa3ff', u: '#1f5fb8',             // gems / glow eyes
  j: '#8a5a2b', J: '#5e3a1a',                          // anime iris
  V: '#ffe27a', v: '#fff6c9',                          // light (no outline)
};
const NO_OUTLINE = new Set(['V', 'v']);

// Eye styles (cells for the left eye; x 12–14, y 9–11).
export const EYES = [
  { id: 'bright', name: 'Bright', cells: [[13, 10, 'E'], [14, 10, 'E'], [13, 11, 'E'], [14, 11, 'E'], [13, 10, 'W']] },
  { id: 'dot', name: 'Simple', cells: [[14, 10, 'E'], [14, 11, 'E']] },
  { id: 'classic', name: 'Classic', mirror: true, cells: [[12, 10, 'W'], [13, 10, 'E'], [14, 10, 'W'], [12, 11, 'W'], [13, 11, 'E'], [14, 11, 'W']] },
  { id: 'anime', name: 'Anime', brows: false, cells: [[13, 9, 'E'], [14, 9, 'E'], [12, 9, 'E'], [13, 10, 'W'], [14, 10, 'j'], [13, 11, 'j'], [14, 11, 'J']] },
  { id: 'focused', name: 'Focused', cells: [[12, 10, 's'], [13, 10, 's'], [14, 10, 's'], [13, 11, 'E'], [14, 11, 'E'], [12, 9, 'h'], [13, 9, 'h'], [14, 10, 'h']] },
  { id: 'heroic', name: 'Heroic', mirror: true, brows: false, cells: [[12, 9, 'E'], [13, 9, 'E'], [14, 9, 'E'], [12, 10, 'W'], [13, 10, 'E'], [14, 10, 'E'], [12, 11, 'W'], [13, 11, 'j'], [14, 11, 'E']] },
  { id: 'happy', name: 'Cheerful', mirror: true, cells: [[12, 11, 'E'], [13, 10, 'E'], [14, 10, 'E'], [14, 11, 'E']] },
  { id: 'mystic', name: 'Mystic', cells: [[13, 10, 'W'], [14, 10, 'U'], [13, 11, 'U'], [14, 11, 'u'], [12, 10, 'E'], [12, 11, 'E']] },
];


function canvas() {
  const g = Array.from({ length: 32 }, () => Array(32).fill(null));
  const set = (x, y, k) => { if (x >= 0 && x < 32 && y >= 0 && y < 32) g[y][x] = k; };
  const rect = (x, y, w, h, k) => { for (let j = 0; j < h; j++) for (let i = 0; i < w; i++) set(x + i, y + j, k); };
  const sym = (x, y, w, h, k) => { rect(x, y, w, h, k); rect(31 - x - w + 1, y, w, h, k); };
  const px = (pts, k) => pts.forEach(([x, y]) => set(x, y, k));
  const spx = (pts, k) => pts.forEach(([x, y]) => { set(x, y, k); set(31 - x, y, k); });
  // shaded box: light top-left, dark right and bottom
  const box = (x, y, w, h, [mid, dark, light]) => {
    rect(x, y, w, h, mid);
    if (dark) { rect(x + w - 1, y, 1, h, dark); rect(x, y + h - 1, w, 1, dark); }
    if (light) { rect(x, y, 1, h - 1, light); rect(x, y, w - 1, 1, light); }
  };
  return { g, set, rect, sym, px, spx, box };
}

// ---------------------------------------------------------------- body parts
function cape(d, [mid, dark], tattered) {
  d.rect(8, 16, 16, 13, mid);
  d.rect(20, 16, 4, 13, dark);
  d.rect(8, 28, 16, 1, dark);
  if (tattered) d.px([[8, 28], [10, 28], [13, 28], [18, 28], [21, 28], [23, 28], [9, 27]], null);
}
function legs(d, [mid, dark], bare) {
  d.rect(12, 24, 3, 5, mid); d.rect(17, 24, 3, 5, mid);
  d.rect(14, 24, 1, 5, dark); d.rect(19, 24, 1, 5, dark);
  if (bare) { d.rect(12, 28, 3, 2, 'S'); d.rect(17, 28, 3, 2, 'S'); d.px([[14, 29], [19, 29]], 's'); }
  else { d.rect(11, 27, 4, 3, 'B'); d.rect(17, 27, 4, 3, 'B'); d.rect(11, 29, 4, 1, 'n'); d.rect(17, 29, 4, 1, 'n'); d.px([[11, 27], [17, 27]], 'i'); }
}
function torso(d, tones) { d.box(11, 16, 10, 8, tones); }
function arms(d, [mid, dark, light], gloves) {
  d.rect(9, 16, 2, 6, mid); d.rect(21, 16, 2, 6, mid);
  d.px([[9, 16], [9, 17]], light || mid); d.rect(22, 16, 1, 6, dark);
  const hand = gloves || ['S', 's'];
  d.rect(9, 22, 2, 2, hand[0]); d.rect(21, 22, 2, 2, hand[0]); d.px([[10, 23], [22, 23]], hand[1]);
}
function head(d) {
  d.rect(11, 6, 10, 9, 'S');
  d.rect(12, 5, 8, 1, 'S');
  d.rect(12, 15, 8, 1, 's');                 // jaw shadow / neck
  d.rect(20, 7, 1, 7, 's');
  d.rect(14, 15, 4, 1, 's');
  // eyes: left eye drawn, right eye mirrored or shifted by 4
  for (const [x, y, k] of d.eye.cells) { d.set(x, y, k); d.set(d.eye.mirror ? 31 - x : x + 4, y, k); }
  d.px([[12, 12], [19, 12]], 'p');
  d.px([[15, 13], [16, 13]], 'm');
  d.set(11, 14, null); d.set(20, 14, null);
}
function hair(d, messy) {
  d.rect(11, 4, 10, 4, 'H');
  d.rect(10, 6, 1, 5, 'H'); d.rect(21, 6, 1, 5, 'H');
  d.px([[11, 8], [12, 8], [14, 8], [17, 8], [19, 8], [20, 8], [11, 9], [20, 9]], 'H');
  d.rect(18, 4, 3, 3, 'h'); d.rect(21, 7, 1, 4, 'h');
  d.px([[13, 5], [14, 5], [15, 4], [12, 6]], 'i');
  if (messy) d.px([[10, 4], [13, 3], [17, 3], [21, 4], [22, 6]], 'H');
}
function brows(d, k = 'h') { if (d.eye.brows === false) return; d.rect(13, 9, 2, 1, k); d.rect(17, 9, 2, 1, k); }
function belt(d, k = 'L', buckle = 'Y') { d.rect(11, 22, 10, 1, k); d.rect(15, 22, 2, 1, buckle); }

// ---------------------------------------------------------------- weapons & extras
function stick(d) { d.rect(23, 9, 1, 19, 'O'); d.rect(24, 9, 1, 19, 'o'); d.px([[23, 8], [22, 9]], 'O'); }
function hammer(d) { d.rect(23, 13, 1, 13, 'O'); d.rect(24, 13, 1, 13, 'o'); d.box(21, 9, 6, 4, ['g', 'K', 'M']); }
function sword(d, len = 13, glow) {
  const top = 22 - len;
  d.rect(23, top, 2, len, 'M'); d.rect(24, top, 1, len, 'g'); d.set(23, top - 1, 'M');
  if (glow) { d.rect(22, top, 1, len, 'v'); d.rect(25, top, 1, len, 'v'); d.set(23, top - 2, 'v'); d.rect(23, top + 1, 1, len - 2, 'G'); }
  d.rect(21, 22, 6, 1, 'Y'); d.px([[21, 22]], 'z'); d.px([[26, 22]], 'y');
  d.rect(23, 23, 2, 3, 'L'); d.rect(23, 26, 2, 1, 'Y');
}
function shield(d, [mid, dark, light], emblem) {
  d.rect(3, 15, 8, 9, mid); d.rect(4, 24, 6, 1, mid); d.rect(5, 25, 4, 1, mid); d.rect(6, 26, 2, 1, dark);
  d.rect(10, 15, 1, 10, dark); d.rect(3, 15, 8, 1, light); d.rect(3, 15, 1, 9, light);
  d.rect(3, 15, 8, 1, 'Y'); d.rect(3, 15, 1, 9, 'Y'); d.rect(10, 15, 1, 9, 'y');
  if (emblem) { d.rect(6, 17, 2, 1, emblem); d.rect(5, 18, 4, 1, emblem); d.rect(4, 19, 6, 2, emblem); d.rect(5, 21, 4, 1, emblem); d.rect(6, 22, 2, 1, emblem); d.px([[6, 18], [5, 19]], 'z'); }
}
function scepter(d) { d.rect(23, 11, 1, 16, 'Y'); d.rect(24, 11, 1, 16, 'y'); d.box(22, 7, 4, 4, ['Y', 'y', 'z']); d.px([[23, 8], [24, 8], [23, 9]], 'R'); d.set(23, 8, 'G'); }
function crown(d, gem = 'R') {
  d.rect(11, 3, 10, 2, 'Y'); d.rect(11, 3, 10, 1, 'z'); d.rect(11, 4, 10, 1, 'y');
  d.px([[11, 2], [13, 1], [13, 2], [15, 2], [16, 0], [16, 1], [16, 2], [18, 1], [18, 2], [20, 2]], 'Y');
  d.px([[16, 0], [13, 1]], 'z'); d.px([[15, 3], [16, 3]], gem); d.px([[12, 3], [19, 3]], 'U');
}
function sparkles(d, pts) { pts.forEach(([x, y]) => { d.set(x, y, 'v'); d.set(x - 1, y, 'V'); d.set(x + 1, y, 'V'); d.set(x, y - 1, 'V'); d.set(x, y + 1, 'V'); }); }
function pauldrons(d, [mid, dark, light]) { d.box(7, 15, 5, 3, [mid, dark, light]); d.box(20, 15, 5, 3, [mid, dark, light]); }
function chain(d) { for (let y = 17; y < 22; y++) for (let x = 12; x < 20; x++) if ((x + y) % 2) d.set(x, y, 'g'); }

// ---------------------------------------------------------------- the 11 looks (one per rank)
export const LOOKS = [
  { level: 1, name: 'Wanderer', desc: 'Torn rags, bare feet and a walking stick.',
    pal: { T: '#8a6a4a', t: '#5e4630', u: '#a88660', P: '#6b5640', q: '#4a3b2b' },
    draw(d) { legs(d, ['P', 'q'], true); torso(d, ['T', 't', 'u']); d.px([[13, 23], [17, 23], [20, 21], [12, 19]], null); d.px([[16, 18], [17, 18], [14, 20]], 't'); arms(d, ['T', 't', 'u']); head(d); hair(d, true); brows(d); stick(d); } },
  { level: 10, name: 'Settler', desc: 'A clean tunic, a belt, boots and a mallet.',
    pal: { T: '#4f9a5c', t: '#34703f', u: '#6dbb78', P: '#7a5a3c', q: '#56402b', L: '#6a4529' },
    draw(d) { legs(d, ['P', 'q']); torso(d, ['T', 't', 'u']); d.rect(15, 16, 2, 3, 't'); belt(d, 'L', 'O'); arms(d, ['T', 't', 'u']); head(d); hair(d); brows(d); hammer(d); } },
  { level: 20, name: 'Journeyman', desc: 'Leather vest, headband and a short sword.',
    pal: { T: '#e8e1cf', t: '#b8ae96', u: '#ffffff', P: '#5a6b8a', q: '#3f4c66', L: '#8b5a32', l: '#5e3a1e', A: '#9c6a3a', a: '#6e4724', b: '#bd8a55', C: '#b5413b' },
    draw(d) { legs(d, ['P', 'q']); torso(d, ['T', 't', 'u']); d.box(11, 16, 3, 7, ['A', 'a', 'b']); d.box(18, 16, 3, 7, ['A', 'a', 'b']); belt(d, 'l', 'Y'); arms(d, ['T', 't', 'u'], ['L', 'l']); head(d); hair(d); brows(d); d.rect(11, 7, 10, 1, 'C'); d.px([[21, 7], [22, 8], [22, 9]], 'C'); sword(d, 9); } },
  { level: 30, name: 'Adept', desc: 'Leather armour, a travelling cloak and a proper sword.',
    pal: { A: '#9c6a3a', a: '#6e4724', b: '#bd8a55', P: '#4a5570', q: '#333c52', L: '#6e4724', l: '#4a2f17', C: '#3f6fd8', x: '#2a4c9e' },
    draw(d) { cape(d, ['C', 'x']); legs(d, ['P', 'q']); torso(d, ['A', 'a', 'b']); d.rect(12, 18, 8, 1, 'a'); d.rect(15, 16, 2, 6, 'a'); belt(d, 'l', 'Y'); arms(d, ['A', 'a', 'b'], ['L', 'l']); d.rect(9, 20, 2, 2, 'l'); d.rect(21, 20, 2, 2, 'l'); head(d); hair(d); brows(d); d.rect(11, 15, 10, 1, 'C'); sword(d, 12); } },
  { level: 40, name: 'Veteran', desc: 'Chainmail, a tabard, shoulder guards and a shield.',
    pal: { A: '#aab4c6', a: '#737f96', b: '#d5dceb', T: '#3f6fd8', t: '#2a4c9e', u: '#6b93ea', P: '#4a5570', q: '#333c52', L: '#6e4724', l: '#4a2f17', D: '#8b5a32', e: '#5e3a1e', f: '#b07a45' },
    draw(d) { legs(d, ['P', 'q']); torso(d, ['A', 'a', 'b']); chain(d); d.box(13, 17, 6, 7, ['T', 't', 'u']); d.rect(15, 18, 2, 4, 'Y'); belt(d, 'l', 'Y'); arms(d, ['A', 'a', 'b'], ['L', 'l']); head(d); hair(d); brows(d); pauldrons(d, ['A', 'a', 'b']); shield(d, ['D', 'e', 'f'], 'Y'); sword(d, 12); } },
  { level: 50, name: 'Master', desc: 'Full steel plate, a red cape and a longsword.',
    pal: { A: '#c9d3e3', a: '#8794ab', b: '#eef2f8', P: '#a3adc0', q: '#6f7a90', C: '#c0392b', x: '#8e2a20', L: '#5e3a1e' },
    draw(d) { cape(d, ['C', 'x']); legs(d, ['P', 'q']); d.rect(11, 27, 4, 3, 'a'); d.rect(17, 27, 4, 3, 'a'); torso(d, ['A', 'a', 'b']); d.rect(15, 16, 2, 7, 'b'); d.rect(12, 20, 8, 1, 'a'); belt(d, 'x', 'Y'); arms(d, ['A', 'a', 'b'], ['a', 'K']); head(d); hair(d); brows(d); pauldrons(d, ['A', 'a', 'b']); sword(d, 15); } },
  { level: 60, name: 'Champion', desc: 'Gold-trimmed plate, a plumed helm and a crested shield.',
    pal: { A: '#c9d3e3', a: '#8794ab', b: '#eef2f8', P: '#a3adc0', q: '#6f7a90', C: '#c0392b', x: '#8e2a20', L: '#5e3a1e', D: '#2f5fb3', e: '#22457f', f: '#4f84e0' },
    draw(d) { cape(d, ['C', 'x']); legs(d, ['P', 'q']); d.rect(11, 27, 4, 3, 'Y'); d.rect(17, 27, 4, 3, 'Y'); torso(d, ['A', 'a', 'b']); d.rect(11, 16, 10, 1, 'Y'); d.rect(15, 16, 2, 7, 'Y'); belt(d, 'y', 'R'); arms(d, ['A', 'a', 'b'], ['Y', 'y']); head(d); brows(d);
      d.rect(10, 3, 12, 4, 'A'); d.rect(10, 3, 12, 1, 'b'); d.rect(21, 3, 1, 8, 'a'); d.rect(10, 3, 1, 8, 'A'); d.rect(10, 6, 12, 1, 'Y'); d.rect(13, 0, 6, 3, 'R'); d.px([[14, 0], [15, 0]], 'z'); d.rect(18, 1, 2, 2, 'x');
      pauldrons(d, ['Y', 'y', 'z']); shield(d, ['D', 'e', 'f'], 'Y'); sword(d, 15); } },
  { level: 70, name: 'Lord', desc: 'Royal blue armour, a gold circlet and a purple mantle.',
    pal: { A: '#2f5fb3', a: '#22457f', b: '#5a8ae6', P: '#22457f', q: '#17305a', C: '#7b4bc4', x: '#53308f', L: '#3a2414' },
    draw(d) { cape(d, ['C', 'x']); legs(d, ['P', 'q']); d.rect(11, 27, 4, 3, 'y'); d.rect(17, 27, 4, 3, 'y'); torso(d, ['A', 'a', 'b']); d.rect(11, 16, 10, 1, 'Y'); d.px([[12, 17], [19, 17], [13, 18], [18, 18], [14, 19], [17, 19]], 'Y'); d.rect(15, 19, 2, 2, 'U'); d.px([[15, 19]], 'G'); belt(d, 'y', 'U'); arms(d, ['A', 'a', 'b'], ['Y', 'y']); head(d); hair(d); brows(d);
      d.rect(11, 6, 10, 1, 'Y'); d.px([[15, 5], [16, 5]], 'U'); d.px([[11, 6]], 'z'); pauldrons(d, ['Y', 'y', 'z']); sword(d, 15); } },
  { level: 80, name: 'Grandmaster', desc: 'Dark ornate armour, a fur mantle and an enchanted blade.',
    pal: { A: '#3a3f55', a: '#24283a', b: '#5c6380', P: '#2c3044', q: '#1b1e2c', C: '#2b2f45', x: '#1b1e2c', F: '#e8e1cf', L: '#3a2414' },
    draw(d) { cape(d, ['C', 'x']); legs(d, ['P', 'q']); d.rect(11, 27, 4, 3, 'a'); d.rect(17, 27, 4, 3, 'a'); torso(d, ['A', 'a', 'b']); d.rect(15, 16, 2, 7, 'U'); d.rect(12, 18, 8, 1, 'Y'); d.rect(12, 21, 8, 1, 'Y'); belt(d, 'a', 'U'); arms(d, ['A', 'a', 'b'], ['a', 'K']); head(d); hair(d); brows(d);
      d.rect(8, 15, 16, 2, 'F'); d.px([[9, 15], [12, 15], [19, 15], [22, 15]], 'W'); sword(d, 16, true); } },
  { level: 90, name: 'Sovereign', desc: 'A crown, golden armour, an ermine-trimmed royal cape and a scepter.',
    pal: { A: '#f2c14e', a: '#b9852a', b: '#ffe59a', P: '#b9852a', q: '#8a611c', C: '#c0392b', x: '#8e2a20', F: '#f6f8fc' },
    draw(d) { cape(d, ['C', 'x']); d.rect(8, 27, 16, 2, 'F'); d.px([[10, 27], [14, 28], [18, 27], [22, 28]], 'K'); legs(d, ['P', 'q']); d.rect(11, 27, 4, 3, 'x'); d.rect(17, 27, 4, 3, 'x'); torso(d, ['A', 'a', 'b']); d.rect(15, 16, 2, 7, 'C'); d.px([[15, 18], [16, 18]], 'U'); belt(d, 'x', 'R'); arms(d, ['A', 'a', 'b'], ['Y', 'y']); head(d); hair(d); brows(d);
      d.rect(8, 15, 16, 2, 'F'); d.px([[9, 16], [13, 15], [18, 16], [22, 15]], 'K'); crown(d); scepter(d); } },
  { level: 100, name: 'Legend', desc: 'Radiant golden armour, a shining crown and a legendary blade, with an aura.',
    pal: { A: '#ffd75e', a: '#d49a2a', b: '#fff2b8', P: '#d49a2a', q: '#a8761c', C: '#fff2b8', x: '#f2c14e', F: '#ffffff', L: '#8a611c' },
    draw(d) { sparkles(d, [[3, 4], [28, 3], [5, 28], [27, 13], [2, 16]]); d.rect(12, 0, 8, 1, 'V'); cape(d, ['C', 'x']); legs(d, ['P', 'q']); d.rect(11, 27, 4, 3, 'a'); d.rect(17, 27, 4, 3, 'a'); torso(d, ['A', 'a', 'b']); d.rect(15, 16, 2, 7, 'W'); d.px([[15, 18], [16, 18]], 'U'); d.rect(12, 20, 8, 1, 'a'); belt(d, 'a', 'U'); arms(d, ['A', 'a', 'b'], ['b', 'a']); head(d); hair(d); brows(d);
      pauldrons(d, ['A', 'a', 'b']); d.px([[7, 15], [24, 15]], 'W'); crown(d, 'U'); sword(d, 17, true); } },
];

export const lookFor = level => LOOKS.filter(l => level >= l.level).pop();

export function heroGrid(look, eyeId = 'bright') {
  const d = canvas();
  d.eye = EYES.find(e => e.id === eyeId) || EYES[0];
  look.draw(d);
  // automatic outline around everything except light effects
  const g = d.g, out = g.map(r => r.slice());
  for (let y = 0; y < 32; y++) for (let x = 0; x < 32; x++) {
    if (g[y][x]) continue;
    const n = [[x - 1, y], [x + 1, y], [x, y - 1], [x, y + 1]].some(([a, b]) => a >= 0 && a < 32 && b >= 0 && b < 32 && g[b][a] && !NO_OUTLINE.has(g[b][a]));
    if (n) out[y][x] = 'K';
  }
  return out;
}

export function heroSVG(level, skin = 1, px = 64, eyeId = 'bright') {
  const look = typeof level === 'object' ? level : lookFor(level);
  const pal = { ...BASE_PAL, ...(HERO_SKINS[skin] || HERO_SKINS[1]), ...look.pal };
  let rects = '';
  heroGrid(look, eyeId).forEach((row, y) => {
    for (let x = 0; x < 32;) {
      const k = row[x]; let n = 1;
      while (x + n < 32 && row[x + n] === k) n++;
      if (k && pal[k]) rects += `<rect x="${x}" y="${y}" width="${n}" height="1" fill="${pal[k]}"/>`;
      x += n;
    }
  });
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32" width="${px}" height="${px}" shape-rendering="crispEdges" aria-hidden="true">${rects}</svg>`;
}
