import Phaser from 'phaser';
import spriteData from './spriteMaps.json';
import { detailScale2 } from './spriteDetail.mjs';

// Paleta pastel científica acogedora.
const PAL: Record<string, string> = spriteData.palette;

// '.' = transparente. Cada fila es una fila de píxeles.
const MAPS: Record<string, string[]> = spriteData.maps;

// Los mapas base son 1x; se detallan a 2x y se dibujan a 1x para conservar su
// tamaño en el mundo. Los mapas ya dibujados a 2x se listan en `hiRes`.
const HI_RES = new Set<string>((spriteData as { hiRes?: string[] }).hiRes ?? []);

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
  Object.entries(MAPS).forEach(([key, rows]) => {
    if (scene.textures.exists(key)) return;
    fromMap(scene, key, HI_RES.has(key) ? rows : detailScale2(rows));
  });
  if (!scene.textures.exists('caja_cerrada')) drawCartonBox(scene, 'caja_cerrada', false);
  if (!scene.textures.exists('caja_abierta')) drawCartonBox(scene, 'caja_abierta', true);
  if (!scene.textures.exists('caja_plastico_cerrada')) drawPlasticBox(scene, 'caja_plastico_cerrada', false);
  if (!scene.textures.exists('caja_plastico_abierta')) drawPlasticBox(scene, 'caja_plastico_abierta', true);
  drawHudIcons(scene);
}
