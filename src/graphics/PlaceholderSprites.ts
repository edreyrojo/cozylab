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
    '............', '............'],
  // Nivel 1: rincón de los descubrimientos.
  frasco_hojas: [
    '............', '...kkkkkk...', '...kggggk...', '..kggggggk..', '..kgmggmgk..',
    '..kggggggk..', '..kgmggggk..', '..kggggggk..', '..kgmggggk..', '..kkkkkkkk..',
    '...kttttk...', '...kkkkkk...', '............', '............'],
  frasco_piedras: [
    '............', '...kkkkkk...', '...kggggk...', '..kggggggk..', '..kgtggtgk..',
    '..kggggggk..', '..kgtggggk..', '..kggggggk..', '..kgtggtgk..', '..kkkkkkkk..',
    '...kttttk...', '...kkkkkk...', '............', '............'],
  vaso_crayones: [
    '............', '..r..b..y...', '..r..b..y...', '..r..b..y...', '..r..b..y...',
    '...kkkkkk...', '...kEEEEk...', '...kEkkEk...', '...kEEEEk...', '...kkkkkk...',
    '............', '............'],
  dibujo_celula: [
    '............', '.wwwwwwwwww.', '.wwkkwwwwww.', '.wkyykwwmmw.', '.wkyykwwmmw.',
    '.wwkkwwwmmw.', '.wwwwwwwmmw.', '.wwwwwwwwww.', '.kkkkkkkkkk.', '............'],
  lampara_noche: [
    '..kkkk....', '.kyyyyk...', '.kywwyk...', '.kyyyyk...', '..kkkk....',
    '...kk.....', '...kk.....', '...kk.....', '...kk.....', '..kkkk....',
    '.kmmmmk...', '.kkkkkk...', '..........', '..........'],
  mochila: [
    '............', '...kkkkkk...', '..kbbbbbbk..', '.kb......bk.', '.kbbbbbbbbk.',
    '.kbbwwwwbbk.', '.kbbwwwwbbk.', '.kbbbbbbbbk.', '.kbbbbbbbbk.', '..kkkkkkkk..',
    '............', '............'],
  // Nivel 3: salón de ciencias.
  pila_cuadernos: [
    '............', '..kkkkkkkk..', '..kmmmmmmk..', '..kkkkkkkk..', '..kbbbbbbk..',
    '..kkkkkkkk..', '..kyyyyyyk..', '..kkkkkkkk..', '............', '............',
    '............', '............'],
  caja_plumones: [
    '............', '.kkkkkkkkkk.', '.kwwwwwwwwk.', '.kwrbbgywwk.', '.kwrbbgywwk.',
    '.kwrbbgywwk.', '.kwwwwwwwwk.', '.kkkkkkkkkk.', '............', '............',
    '............', '............'],
  borrador_pizarron: [
    '............', '............', '..kkkkkkkk..', '..kttttttk..', '..ktEEEEtk..',
    '..kttttttk..', '..kkkkkkkk..', '............', '............', '............',
    '............', '............'],
  maqueta_celula: [
    '............', '...kkkkkk...', '..kmmmmmmk..', '.kmmmyymmmk.', '.kmmyyyymmk.',
    '.kmmmyymmmk.', '.kmmymmymmk.', '..kmmmmmmk..', '...kkkkkk...', '............',
    '............', '............'],
  folder_planeacion: [
    '............', '.kkkkkkkkkk.', '.kbbbbbbbbk.', '.kbwwwwwwbk.', '.kbwkkkkwbk.',
    '.kbwwwwwwbk.', '.kbbbbbbbbk.', '.kkkkkkkkkk.', '............', '............',
    '............', '............'],
  minicentrifuga: [
    '............', '...kkkkkk...', '..kbbbbbbk..', '..kbwwwwbk..', '..kbwyywbk..',
    '..kbwwwwbk..', '..kbbbbbbk..', '..kkkkkkkk..', '..kEkkkkEk..', '...kkkkkk...',
    '............', '............'],
  espectrofotometro: [
    '............', '..kkkkkkkk..', '..kmmmmmmk..', '..kmwyywmk..', '..kmwwwwmk..',
    '..kmmmmmmk..', '..kkkkkkkk..', '..kEkkkkEk..', '..kkkkkkkk..', '............',
    '............', '............'],
  carta_final: [
    '............', '.kkkkkkkkkk.', '.kwwwwwwwwk.', '.kwwwwwwwwk.', '.kkkkwwkkkk.',
    '.kwwwppwwwk.', '.kwwwppwwwk.', '.kwwwwwwwwk.', '.kkkkkkkkkk.', '............',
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

function drawCartonBox(scene: Phaser.Scene, key: string, open: boolean): void {
  const tex = scene.textures.createCanvas(key, 32, 24)!;
  const ctx = tex.getContext();
  const r = (x: number, y: number, w: number, h: number, c: string) => { ctx.fillStyle = c; ctx.fillRect(x, y, w, h); };
  const ink = PAL.k;
  if (open) {
    r(0, 10, 32, 14, ink); r(1, 11, 30, 12, PAL.t);
    r(3, 11, 26, 5, '#8a5a47');                         // interior
    r(1, 15, 30, 1, '#c47e5f');
    r(0, 2, 7, 10, ink); r(1, 3, 5, 8, '#ecc3ab');      // solapa izquierda
    r(25, 2, 7, 10, ink); r(26, 3, 5, 8, '#ecc3ab');    // solapa derecha
    r(7, 0, 18, 4, ink); r(8, 1, 16, 2, '#ecc3ab');     // solapa trasera
    r(15, 11, 2, 8, '#f7f3e9');                         // cinta
    r(4, 18, 8, 3, '#f7f3e9'); r(5, 19, 5, 1, ink);     // etiqueta
  } else {
    r(0, 5, 32, 19, ink); r(1, 6, 30, 17, PAL.t);
    r(1, 6, 30, 6, '#ecc3ab');                          // tapa
    r(1, 12, 30, 2, '#c47e5f');                         // pliegue
    r(14, 6, 4, 17, '#f7f3e9');                         // cinta
    r(1, 6, 2, 17, '#c47e5f'); r(29, 6, 2, 17, '#b56f52');
    r(4, 8, 8, 5, '#f7f3e9'); r(5, 9, 5, 1, ink); r(5, 11, 3, 1, ink); // etiqueta
  }
  tex.refresh();
}

function drawPlasticBox(scene: Phaser.Scene, key: string, open: boolean): void {
  const tex = scene.textures.createCanvas(key, 32, 24)!;
  const ctx = tex.getContext();
  const r = (x: number, y: number, w: number, h: number, c: string) => { ctx.fillStyle = c; ctx.fillRect(x, y, w, h); };
  const ink = PAL.k;
  if (open) {
    r(0, 11, 32, 13, ink); r(1, 12, 30, 11, '#9cc7e8');
    r(3, 12, 26, 4, '#4b6f8f');                         // interior
    r(2, 16, 28, 1, '#bee9e8');
    r(1, 3, 30, 6, ink); r(2, 4, 28, 4, '#bee9e8');     // tapa levantada
    r(4, 12, 2, 10, '#5fa8d3'); r(26, 12, 2, 10, '#5fa8d3');
  } else {
    r(1, 4, 30, 19, ink); r(2, 5, 28, 17, '#9cc7e8');
    r(1, 2, 30, 5, ink); r(2, 3, 28, 3, '#bee9e8');     // tapa
    r(5, 7, 4, 2, '#5fa8d3'); r(23, 7, 4, 2, '#5fa8d3'); // pestillos
    r(5, 13, 22, 1, '#7fb3d1'); r(5, 17, 22, 1, '#7fb3d1');
    r(3, 5, 2, 17, '#bee9e8'); r(27, 5, 2, 17, '#5fa8d3');
  }
  tex.refresh();
}

function drawHudIcons(scene: Phaser.Scene): void {
  const make = (key: string, draw: (ctx: CanvasRenderingContext2D) => void) => {
    if (scene.textures.exists(key)) return;
    const tex = scene.textures.createCanvas(key, 16, 16)!;
    const ctx = tex.getContext();
    draw(ctx);
    tex.refresh();
  };
  const ink = PAL.k;
  const r = (ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, c: string) => {
    ctx.fillStyle = c; ctx.fillRect(x, y, w, h);
  };

  make('hud_menu', ctx => {
    r(ctx, 3, 4, 10, 2, ink); r(ctx, 3, 7, 10, 2, ink); r(ctx, 3, 10, 10, 2, ink);
    r(ctx, 1, 4, 1, 2, ink); r(ctx, 2, 5, 1, 1, ink);
  });

  make('hud_reset', ctx => {
    const ring = [
      '.....kkkkkk.....', '...kk......kk...', '..k..........k..', '.k............k.',
      '.k............k.', 'k..............k', 'k..............k', 'k..............k',
      '.k............k.', '.k............k.', '..k..........k..', '...kk......kk...',
      '.....kkkkkk.....', '................', '................', '................'
    ];
    ring.forEach((row, y) => [...row].forEach((ch, x) => { if (ch === 'k') r(ctx, x, y, 1, 1, ink); }));
    r(ctx, 11, 1, 2, 1, ink); r(ctx, 10, 2, 2, 1, ink); r(ctx, 12, 2, 2, 2, ink);
  });

  const speaker = (ctx: CanvasRenderingContext2D) => {
    r(ctx, 2, 6, 4, 4, ink); r(ctx, 6, 4, 2, 8, ink); r(ctx, 8, 3, 1, 10, ink);
  };
  make('hud_sound_on', ctx => {
    speaker(ctx);
    r(ctx, 11, 5, 1, 1, ink); r(ctx, 12, 6, 1, 1, ink); r(ctx, 13, 7, 1, 2, ink);
    r(ctx, 12, 9, 1, 1, ink); r(ctx, 11, 10, 1, 1, ink);
  });
  make('hud_sound_off', ctx => {
    speaker(ctx);
    r(ctx, 11, 5, 1, 1, ink); r(ctx, 12, 6, 1, 1, ink); r(ctx, 13, 7, 1, 1, ink);
    r(ctx, 14, 8, 1, 1, ink); r(ctx, 13, 9, 1, 1, ink); r(ctx, 12, 10, 1, 1, ink); r(ctx, 11, 11, 1, 1, ink);
  });
}

/** Genera las texturas que aún no existan (así los PNG reales tienen prioridad). */
export function generatePlaceholderSprites(scene: Phaser.Scene): void {
  Object.entries(MAPS).forEach(([key, rows]) => { if (!scene.textures.exists(key)) fromMap(scene, key, rows); });
  if (!scene.textures.exists('caja_cerrada')) drawCartonBox(scene, 'caja_cerrada', false);
  if (!scene.textures.exists('caja_abierta')) drawCartonBox(scene, 'caja_abierta', true);
  if (!scene.textures.exists('caja_plastico_cerrada')) drawPlasticBox(scene, 'caja_plastico_cerrada', false);
  if (!scene.textures.exists('caja_plastico_abierta')) drawPlasticBox(scene, 'caja_plastico_abierta', true);
  drawHudIcons(scene);
}
