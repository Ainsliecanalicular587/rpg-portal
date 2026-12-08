// Original 16×16 pixel characters, drawn in code (no image files).
// Every character = the base body below + patches [row, col, 'pixels'] ('_' keeps what is there) + colours.

const BASE = [
  '................',
  '................',
  '....KKKKKKKK....',
  '...KSSSSSSSSK...',
  '..KSSSSSSSSSSK..',
  '..KSSSSSSSSSSK..',
  '..KSSESSSSESSK..',
  '..KSSESSSSESSK..',
  '..KScSSSSSScSK..',
  '...KSSSmmSSSK...',
  '....KKKKKKKK....',
  '...KBBBBBBBBK...',
  '..KSKBBBBBBKSK..',
  '..KSKBBBBBBKSK..',
  '...KKbbbbbbKK...',
  '....KDDKKDDK....',
];

export const SKINS = [
  { name: 'Light', S: '#f7d2b0', s: '#e0b08c' },
  { name: 'Tan', S: '#d9a066', s: '#b8804a' },
  { name: 'Brown', S: '#a86b3c', s: '#86512b' },
  { name: 'Dark', S: '#6e4326', s: '#52301a' },
];

const COMMON = { K: '#141a2b', E: '#141a2b', c: '#ff9b9b', m: '#a2493f', D: '#4a3426', W: '#eef1f6', w: '#9aa7bd', Y: '#ffd166', R: '#e0474c' };
const col = (r, c, ch, n) => Array.from({ length: n }, (_, i) => [r + i, c, ch]);
const hair = [[3, 3, 'KHHHHHHHHK'], [4, 2, 'KHHHHHHHHHHK'], [5, 2, 'KHH'], [5, 11, 'HHK']];

export const CHARACTERS = [
  { id: 'hero', name: 'Adventurer', colors: { H: '#7a4a2a', B: '#3b6fd6', b: '#2a4f9e' },
    patches: [...hair, [12, 5, 'BBYYBB']] },
  { id: 'knight', name: 'Knight', colors: { B: '#3b6fd6', b: '#2a4f9e' },
    patches: [[0, 6, 'KRRK'], [1, 5, 'KRRRRK'], [3, 3, 'KWWWWWWWWK'], [4, 2, 'KWWWWWWWWWWK'], [5, 2, 'KWwwwwwwwwWK'], [6, 2, 'KWKYKKKKYKWK'],
      [7, 2, 'KWWWWWWWWWWK'], [8, 2, 'KWwWWWWWWwWK'], [9, 3, 'KWWWWWWWWK'], [12, 3, 'W'], [12, 12, 'W'], [13, 3, 'W'], [13, 12, 'W'], [12, 5, 'BBYYBB'],
      ...col(2, 14, 'W', 7), [9, 13, 'YYY'], [10, 14, 'D']] },
  { id: 'wizard', name: 'Wizard', colors: { H: '#7b5bd6', B: '#7b5bd6', b: '#5a3fa8', G: '#72e0b4' },
    patches: [[0, 7, 'KK'], [1, 6, 'KHHK'], [2, 5, 'KHHYHK'], [3, 3, 'KHHHHHHHHK'], [4, 1, 'KHHHHHHHHHHHHK'], [9, 3, 'KWWWWWWWWK'], [10, 4, 'KWWWWWWK'],
      [11, 5, 'WWWWWW'], [13, 5, 'YYYYYY'], [0, 13, 'KGK'], [1, 13, 'KGK'], ...col(2, 14, 'D', 13)] },
  { id: 'rogue', name: 'Rogue', colors: { H: '#2f6b4f', B: '#3d4a5c', b: '#2a3340' },
    patches: [[1, 4, 'KKKKKKKK'], [2, 3, 'KHHHHHHHHK'], [3, 2, 'KHHHHHHHHHHK'], [4, 2, 'KHHSSSSSSHHK'], [5, 2, 'KHSSSSSSSSHK'],
      [6, 2, 'KH'], [6, 12, 'HK'], [7, 2, 'KH'], [7, 12, 'HK'], [8, 2, 'KH'], [8, 12, 'HK'], [10, 4, 'KRRRRRRK'],
      [8, 14, 'W'], [9, 14, 'W'], [10, 14, 'W'], [11, 13, 'YYY'], [12, 14, 'D']] },
  { id: 'ninja', name: 'Ninja', colors: { H: '#232a3d', B: '#232a3d', b: '#151a27' },
    patches: [[3, 3, 'KHHHHHHHHK'], [4, 2, 'KRRRRRRRRRRK'], [5, 2, 'KHHHHHHHHHHK'], [6, 2, 'KHSESSSSESHK'], [7, 2, 'KHSSSSSSSSHK'],
      [8, 2, 'KHHHHHHHHHHK'], [9, 3, 'KHHHHHHHHK'], [4, 14, 'RR'], [5, 14, 'R'], [13, 5, 'RRRRRR']] },
  { id: 'viking', name: 'Viking', colors: { B: '#8a5a3a', b: '#5e3c26', I: '#f3e6c4', O: '#d9772b' },
    patches: [[3, 3, 'KWWWWWWWWK'], [4, 2, 'KWWWWWWWWWWK'], [5, 2, 'KYYYYYYYYYYK'], [1, 1, 'I'], [1, 14, 'I'], [2, 1, 'II'], [2, 13, 'II'], [3, 1, 'I'], [3, 14, 'I'],
      [8, 3, 'O'], [8, 12, 'O'], [9, 3, 'KOOOOOOOOK'], [10, 4, 'KOOOOOOK'], [11, 5, 'KOOOOK'],
      ...col(4, 14, 'D', 11), [4, 15, 'W'], [5, 15, 'W'], [6, 15, 'W']] },
  { id: 'robot', name: 'Robot', robot: true, colors: { S: '#b8c4d6', s: '#8d9ab0', E: '#5ee0ff', m: '#3a4d74', B: '#6f7f99', b: '#4e5c74', c: '#b8c4d6' },
    patches: [[0, 7, 'RR'], [1, 7, 'KK'], [6, 4, 'EE'], [6, 10, 'EE'], [7, 4, 'EE'], [7, 10, 'EE'], [9, 5, 'mmmmmm'], [6, 1, 'W'], [6, 14, 'W'], [12, 6, 'YRRY']] },
  { id: 'cyclist', name: 'Cyclist', colors: { H: '#3b82f6', h: '#2a5fb8', G: '#141a2b', B: '#e0474c', b: '#a83232' },
    patches: [[3, 3, 'KHHWHHWHHK'], [4, 2, 'KHHHHHHHHHHK'], [5, 2, 'KhhhhhhhhhhK'], [6, 4, 'GGG'], [6, 9, 'GGG'], [7, 5, 'S'], [7, 10, 'S'], [12, 5, 'WWWWWW']] },
  { id: 'astronaut', name: 'Astronaut', colors: { V: '#ffbf47', B: '#e8edf5', b: '#b9c3d6', U: '#3b82f6' },
    patches: [[3, 3, 'KWWWWWWWWK'], [4, 2, 'KWVVVVVVVVWK'], [5, 2, 'KWVWVVVVVVWK'], [6, 2, 'KWVVWVVVVVWK'], [7, 2, 'KWVVVVVVVVWK'], [8, 2, 'KWWVVVVVVWWK'], [9, 3, 'KWWWWWWWWK'],
      [12, 3, 'W'], [12, 12, 'W'], [13, 3, 'W'], [13, 12, 'W'], [12, 6, 'RRUU']] },
  { id: 'mechanic', name: 'Mechanic', colors: { H: '#e0474c', h: '#a83232', B: '#2f5fb3', b: '#22457f' },
    patches: [[3, 3, 'KHHHHHHHHK'], [4, 2, 'KHHHHWWHHHHK'], [5, 1, 'KhhhhhhhhhhhhK'], [8, 11, 'D'], [11, 5, 'Y'], [11, 10, 'Y'],
      [9, 13, 'W_W'], [10, 13, 'WWW'], [11, 14, 'W'], [12, 14, 'W'], [13, 14, 'W']] },
  { id: 'pirate', name: 'Pirate', colors: { H: '#232a3d', B: '#c0392b', b: '#8e2a20', D: '#3a2a20' },
    patches: [[1, 3, 'KKKKKKKKKK'], [2, 2, 'KHHHHWWHHHHK'], [3, 1, 'KHHHHHHHHHHHHK'], [4, 2, 'KKKKKKKKKKKK'], [6, 9, 'KKK'], [7, 9, 'KKK'],
      [9, 4, 'DD'], [9, 10, 'DD'], [10, 5, 'DDDDDD'], [12, 6, 'Y'], [12, 9, 'Y'],
      [6, 15, 'W'], [7, 14, 'W'], [8, 14, 'W'], [9, 14, 'W'], [10, 13, 'YYY'], [11, 14, 'D']] },
  { id: 'elf', name: 'Elf', colors: { H: '#f2d16b', B: '#3f9a5a', b: '#2c6e40', G: '#72e0b4' },
    patches: [...hair, [4, 3, 'GGGGGGGGGG'], [6, 3, 'H'], [6, 12, 'H'], [7, 3, 'H'], [7, 12, 'H'],
      [4, 0, 'K'], [5, 0, 'KS'], [6, 1, 'K'], [4, 15, 'K'], [5, 14, 'SK'], [6, 14, 'K'], [13, 5, 'DDDDDD']] },
  { id: 'boxer', name: 'Boxer', colors: { H: '#2b1d14', B: '#f2f2f2', b: '#e0474c' },
    patches: [[3, 3, 'KHHHHHHHHK'], [4, 2, 'KHHHHHHHHHHK'], [5, 2, 'KRRRRRRRRRRK'], [5, 14, 'R'], [6, 14, 'RR'],
      [11, 2, 'KK'], [12, 1, 'KRRK'], [13, 1, 'KRRK'], [14, 2, 'KK'], [11, 12, 'KK'], [12, 11, 'KRRK'], [13, 11, 'KRRK'], [14, 12, 'KK']] },
];

export function grid(charId) {
  const ch = CHARACTERS.find(c => c.id === charId) || CHARACTERS[0];
  const g = BASE.map(r => r.split(''));
  for (const [r, c, s] of ch.patches) [...s].forEach((p, i) => { if (p !== '_' && g[r] && c + i < 16) g[r][c + i] = p; });
  return g.map(r => r.join(''));
}

export function spriteSVG(charId, skin = 1, px = 64) {
  const ch = CHARACTERS.find(c => c.id === charId) || CHARACTERS[0];
  const pal = { ...COMMON, ...(SKINS[skin] || SKINS[1]), ...ch.colors };
  if (!pal.h) pal.h = pal.H; // shade falls back to main colour
  let rects = '';
  grid(ch.id).forEach((row, y) => {
    for (let x = 0; x < 16;) {
      const p = row[x];
      let n = 1;
      while (x + n < 16 && row[x + n] === p) n++;
      if (p !== '.' && pal[p]) rects += `<rect x="${x}" y="${y}" width="${n}" height="1" fill="${pal[p]}"/>`;
      x += n;
    }
  });
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 16 16" width="${px}" height="${px}" shape-rendering="crispEdges" aria-hidden="true">${rects}</svg>`;
}
