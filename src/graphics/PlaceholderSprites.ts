import Phaser from 'phaser';

// Paleta pastel científica acogedora.
const PAL: Record<string, string> = {
  k: '#4b4453', w: '#fffaf0', c: '#f3e5c8', m: '#a8dcc6', M: '#6fbf9f', b: '#9cc7e8', B: '#5e9bc9',
  t: '#d99a7e', T: '#b96f55', g: 'rgba(214,238,246,0.85)', y: '#f5d77e', p: '#f2a7b8', r: '#d85c5c',
  e: '#8a8a99', E: '#c9c9d4'
};

// '.' = transparente. Cada fila es una fila de píxeles.
const MAPS: Record<string, string[]> = {
  bata_doblada: [
    '............', '............', '.kkkkkkkkkk.', '.kwwwwwwwwk.', '.kwwEwwEwwk.', '.kwwwwwwwwk.',
    '.kwwwwwwwwk.', '.kwEwwwwEwk.', '.kwwwwwwwwk.', '.kkkkkkkkkk.', '............', '............'],
  bata_colgada: [
    '.....kk.....', '....k..k....', '...kkkkkk...', '..kwwwwwwk..', '.kwwwwwwwwk.', '.kwwEwwEwwk.',
    '.kwwwwwwwwk.', '.kwwwwwwwwk.', '.kwwwwwwwwk.', '.kwwwwwwwwk.', '.kwwwwwwwwk.', '.kkkkkkkkkk.'],
  gafas: [
    '............', '............', '............', '.kkkk..kkkk.', 'kbbbbkkbbbbk', 'kbggbkkbggbk',
    'kbbbbkkbbbbk', '.kkkk..kkkk.', '............', '............', '............', '............'],
  libreta: [
    '............', '..kkkkkkkk..', '..kmmmmmmk..', '.kkmmmmmmk..', '.kemmwwmmk..', '.kkmmwwmmk..',
    '.kemmmmmmk..', '.kkmmmmmmk..', '..kmmmmmmk..', '..kkkkkkkk..', '............', '............'],
  marcadores: [
    '............', '.kk..kk..kk.', '.rr..bb..yy.', '.rr..bb..yy.', '.rr..bb..yy.', '.rr..bb..yy.',
    '.rr..bb..yy.', '.kk..kk..kk.', '............', '............', '............', '............'],
  calculadora: [
    '............', '..kkkkkkkk..', '..kmmmmmmk..', '..kkkkkkkk..', '..kEbEbEbk..', '..kEEEEEEk..',
    '..kEbEbEbk..', '..kEEEEEEk..', '..kEbEbErk..', '..kkkkkkkk..', '............', '............'],
  micropipeta: [
    '.....kk.....', '....kbbk....', '....kbbk....', '....kEEk....', '...kEEEEk...', '...kEEEEk...',
    '....kEEk....', '....kEEk....', '....kwwk....', '.....kk.....', '.....kk.....', '.....rr.....'],
  taza: [
    '............', '............', '..kkkkkkk...', '..kwwwwwkkk.', '..kwpwpwk.k.', '..kwwpwwk.k.',
    '..kwwwwwkkk.', '..kwwwwwk...', '...kwwwk....', '....kkk.....', '............', '............'],
  polaroid: [
    '............', '.kkkkkkkkkk.', '.kwwwwwwwwk.', '.kwbbbbbbwk.', '.kwbbyybbwk.', '.kwbbyybbwk.',
    '.kwbMMMMbwk.', '.kwMMMMMMwk.', '.kwwwwwwwwk.', '.kwwwwwwwwk.', '.kkkkkkkkkk.', '............'],
  erlenmeyer: [
    '....kkkk....', '....kggk....', '....kggk....', '...kggggk...', '..kggggggk..', '.kggbbbbggk.',
    '.kgbbbbbbgk.', '.kbbbbbbbbk.', '.kbbbbbbbbk.', '.kkkkkkkkkk.', '............', '............'],
  probeta: [
    '............', '....kkkk....', '....kggk....', '....kggk....', '....kbbk....', '....kbbk....',
    '....kbbk....', '....kbbk....', '....kbbk....', '...kkkkkk...', '............', '............'],
  tubo: [
    'kggk', 'kggk', 'kggk', 'kggk', 'kbbk', 'kbbk', 'kbbk', 'kbbk', 'kbbk', 'kbbk', '.kk.', '....'],
  gradilla: [
    '................', '.kkkkkkkkkkkkkk.', '.kttttttttttttk.', '.kTTTTTTTTTTTTk.', '.kkkkkkkkkkkkkk.',
    '..kt........tk..', '..kt........tk..', '..kt........tk..', '..kkkk....kkkk..', '................'],
  piseta: [
    '......kk....', '.....kwwk...', '......kk....', '....kkkkkk..', '...kbbbbbbk.', '...kbwwwwbk.',
    '...kbwwwwbk.', '...kbbbbbbk.', '...kbbbbbbk.', '...kbbbbbbk.', '....kkkkkk..', '............'],
  balanza: [
    '............', '..kkkkkkkk..', '.kEEEEEEEEk.', '..kkkkkkkk..', '.kkkkkkkkkk.', '.keEEEEEEek.',
    '.keEkmmkEek.', '.keEkmmkEek.', '.keEEEEEEek.', '.kkkkkkkkkk.', '............', '............'],
  peluche: [
    '.p...pp...p.', '..pppppppp..', '.pppppppppp.', '.ppkpppkppp.', '.pppppppppp.', '.pppkkkkppp.',
    '.pppppppppp.', '..pppppppp..', '.p...pp...p.', '............'],
  postit: [
    '............', '.yyyyyyyyyy.', '.yyyyyyyyyy.', '.ykkkkkkkky.', '.yyyyyyyyyy.', '.ykkkkkkyyy.',
    '.yyyyyyyyyy.', '.ykkkkkkkky.', '.yyyyyyyyyy.', '.yyyyyyyyyy.', '.yyyyyyyyyy.', '............'],
  // Nuevos objetos de la historia "De la lupa al microscopio".
  lupa: [
    '............', '...kkkk.....', '..kbbbbk....', '.kbbggbbk...', '.kbgwwgbk...',
    '.kbgwwgbk...', '.kbbggbbk...', '..kbbbbk....', '...kkkk.....', '....kk......',
    '...kkkk.....', '............'],
  frasco: [
    '............', '...kkkkkk...', '...kggggk...', '..kggggggk..', '..kgmggmgk..',
    '..kggggggk..', '..kgmggggk..', '..kggggggk..', '..kkkkkkkk..', '...kttttk...',
    '...kkkkkk...', '............'],
  microscopio_juguete: [
    '............', '....kk......', '...kppk.....', '...kppk.....', '....kk......',
    '...kmmk.....', '..kmmmmk....', '..kmmmmk....', '..kkkkkk....', '...kyyk.....',
    '..kkkkkk....', '............'],
  libro_animales: [
    '............', '.kkkkkkkkkk.', '.kmmmmmmmmk.', '.kmwwwwwwmk.', '.kmwyywwwwk.',
    '.kmwyywwwwk.', '.kmwwwwwwmk.', '.kmwwwwwwmk.', '.kmmmmmmmmk.', '.kkkkkkkkkk.',
    '............', '............'],
  audifonos: [
    '............', '...kkkkkk...', '..k......k..', '.k........k.', '.k........k.',
    'kk........kk', 'kek......kek', 'kek......kek', 'kk........kk', '.k........k.',
    '............', '............'],
  botella: [
    '............', '....kkk.....', '....kek.....', '...kbbbk....', '...kbwbk....',
    '...kbbbk....', '...kbbbk....', '...kbwbk....', '...kbbbk....', '...kkkkk....',
    '............', '............'],
  sellos: [
    '............', '...kkkk.....', '..kppppk....', '..kpyypk....', '..kppppk....',
    '...kkkk.....', '....kk......', '....kk......', '...kkkk.....', '...kkkk.....',
    '............', '............'],
  maqueta_adn: [
    '............', '..m......b..', '...m....b...', '....m..b....', '....mbbm....',
    '...m....b...', '..m......b..', '..m......b..', '...m....b...', '....mbbm....',
    '...m....b...', '............'],
  pipeta_set: [
    '............', '...kkkkkk...', '..kbbbbbbk..', '..k.k..k.k..', '..k.k..k.k..',
    '..k.k..k.k..', '..kyk..kpk..', '..k.k..k.k..', '..k.k..k.k..', '..kkkkkkkk..',
    '............', '............'],
  puntas: [
    '............', '..kkkkkkkk..', '..kyyyyyyk..', '..k.k.k.k.k.', '..kyyyyyyk..',
    '..k.k.k.k.k.', '..kyyyyyyk..', '..kkkkkkkk..', '............', '............',
    '............', '............'],
  petri: [
    '............', '...kkkkkk...', '..kgggggggk.', '.kggwggggggk', '.kgggwgggggk',
    '.kggggwggggk', '.kggggggwggk', '..kgggggggk.', '...kkkkkk...', '............',
    '............', '............'],
  vortex: [
    '............', '...kkkk.....', '..kbbbbk....', '..kbbbbk....', '..kkkkkk....',
    '...kwwk.....', '...kwwk.....', '..kkkkkk....', '..kmmmmk....', '..kkkkkk....',
    '............', '............'],
  hielera: [
    '............', '..kkkkkkkk..', '.kbbbbbbbbk.', '.kbbbbbbbbk.', '.kbwbwbwbbk.',
    '.kbbbbbbbbk.', '.kkkkkkkkkk.', '..kkkkkkkk..', '............', '............',
    '............', '............'],
  cronometro: [
    '............', '...kkkkkk...', '..kbbbbbbk..', '..kbwwwwbk..', '..kbwkkwbk..',
    '..kbwwwwbk..', '..kbwkkwbk..', '..kbwwwwbk..', '..kbbbbbbk..', '...kkkkkk...',
    '............', '............'],
  laptop: [
    '............', '.kkkkkkkkkk.', '.kbbbbbbbbk.', '.kbwwwwwwbk.', '.kbwbbbbwbk.',
    '.kbwwwwwwbk.', '.kbbbbbbbbk.', '.kkkkkkkkkk.', '..kkkkkkkk..', '............',
    '............', '............'],
  microscopio: [
    '............', '....kk......', '...kbbk.....', '..kkbbkk....', '..k.bb.k....',
    '..k.bb.k....', '...kbbk.....', '...kbbk.....', '..kkkkkk....', '.kmmmmmmk...',
    '.kkkkkkkk...', '............'],
  incubadora: [
    '............', '..kkkkkkkk..', '..kmmmmmmk..', '..kmwwwwmk..', '..kmwbbwmk..',
    '..kmwwwwmk..', '..kmmmmmmk..', '..kkkkkkkk..', '..k.k..k.k..', '..kkkkkkkk..',
    '............', '............'],
  tesis: [
    '............', '..kkkkkkkk..', '..kmmmmmmk..', '..kmyyyyMk..', '..kmwwwwmk..',
    '..kmwwwwmk..', '..kmwwwwmk..', '..kmmmmmmk..', '..kkkkkkkk..', '............',
    '............', '............'],
  placa: [
    '............', '..kkkkkkkk..', '..kyyyyyyk..', '..kykkkkyk..', '..kykyykyk..',
    '..kykkkkyk..', '..kyyyyyyk..', '..kkkkkkkk..', '............', '............',
    '............', '............'],
  plantita: [
    '............', '....m.m.....', '...mMm.m....', '..mMmmMm....', '...mMm......',
    '....k.......', '...kkk......', '..ktttk.....', '..ktttk.....', '...kkk......',
    '............', '............']
};

function fromMap(scene: Phaser.Scene, key: string, rows: string[]): void {
  const w = Math.max(...rows.map(r => r.length));
  const tex = scene.textures.createCanvas(key, w, rows.length)!;
  const ctx = tex.getContext();
  rows.forEach((row, y) => [...row].forEach((ch, x) => {
    const c = PAL[ch];
    if (c) { ctx.fillStyle = c; ctx.fillRect(x, y, 1, 1); }
  }));
  tex.refresh();
}

function drawBox(scene: Phaser.Scene, key: string, open: boolean): void {
  const tex = scene.textures.createCanvas(key, 28, 20)!;
  const ctx = tex.getContext();
  const r = (x: number, y: number, w: number, h: number, c: string) => { ctx.fillStyle = c; ctx.fillRect(x, y, w, h); };
  const ink = PAL.k;
  if (open) {
    r(0, 8, 28, 12, ink); r(1, 9, 26, 10, PAL.t);
    r(3, 9, 22, 4, '#8a5a47');                       // interior oscuro
    r(0, 0, 6, 10, ink); r(1, 1, 4, 8, '#ecc3ab');   // solapa izquierda
    r(22, 0, 6, 10, ink); r(23, 1, 4, 8, '#ecc3ab'); // solapa derecha
  } else {
    r(0, 4, 28, 16, ink); r(1, 5, 26, 14, PAL.t);
    r(1, 5, 26, 5, '#ecc3ab');                       // tapa
    r(12, 5, 4, 14, PAL.c);                          // cinta
  }
  tex.refresh();
}

/** Genera las texturas que aún no existan (así los PNG reales tienen prioridad). */
export function generatePlaceholderSprites(scene: Phaser.Scene): void {
  Object.entries(MAPS).forEach(([key, rows]) => { if (!scene.textures.exists(key)) fromMap(scene, key, rows); });
  if (!scene.textures.exists('caja_cerrada')) drawBox(scene, 'caja_cerrada', false);
  if (!scene.textures.exists('caja_abierta')) drawBox(scene, 'caja_abierta', true);
}
