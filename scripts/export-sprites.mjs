/**
 * Exporta los sprites base a PNG 1x en public/sprites/.
 *
 * Los mapas viven en src/graphics/spriteMaps.json y las cajas/iconos del HUD se
 * dibujan aquí con rectángulos, igual que en el juego. Así el proyecto deja de
 * depender de texturas generadas en runtime y puedes reemplazar cualquier PNG
 * por tu arte de Aseprite sin tocar código.
 *
 * Uso:
 *   npm run sprites        crea solo los PNG que falten
 *   npm run sprites:force  regenera todos (sobrescribe arte personalizado)
 *   npm run sprites:check  verifica que no falte ninguno (CI)
 */
import fs from 'node:fs';
import path from 'node:path';
import zlib from 'node:zlib';
import { fileURLToPath } from 'node:url';
import { detailScale2 } from '../src/graphics/spriteDetail.mjs';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const outDir = path.join(root, 'public', 'sprites');
const source = JSON.parse(fs.readFileSync(path.join(root, 'src', 'graphics', 'spriteMaps.json'), 'utf8'));
const PAL = source.palette;
const MAPS = source.maps;
const HI_RES = new Set(source.hiRes ?? []);

// ---------- Búfer RGBA ----------
function canvas(w, h) {
  return { w, h, data: new Uint8ClampedArray(w * h * 4) };
}

function parseColor(c) {
  if (c.startsWith('#')) {
    return [parseInt(c.slice(1, 3), 16), parseInt(c.slice(3, 5), 16), parseInt(c.slice(5, 7), 16), 255];
  }
  const m = c.match(/rgba?\(([^)]+)\)/);
  if (!m) throw new Error(`color no soportado: ${c}`);
  const [r, g, b, a = '1'] = m[1].split(',').map(s => s.trim());
  return [Number(r), Number(g), Number(b), Math.round(Number(a) * 255)];
}

function rect(buf, x, y, w, h, color) {
  const [r, g, b, a] = parseColor(color);
  const x0 = Math.max(0, x), y0 = Math.max(0, y);
  const x1 = Math.min(buf.w, x + w), y1 = Math.min(buf.h, y + h);
  for (let py = y0; py < y1; py++) {
    for (let px = x0; px < x1; px++) {
      const i = (py * buf.w + px) * 4;
      buf.data[i] = r; buf.data[i + 1] = g; buf.data[i + 2] = b; buf.data[i + 3] = a;
    }
  }
}

function fromMap(rows) {
  const w = Math.max(...rows.map(r => r.length));
  const buf = canvas(w, rows.length);
  rows.forEach((row, y) => [...row].forEach((ch, x) => {
    const color = PAL[ch];
    if (color) rect(buf, x, y, 1, 1, color);
  }));
  return buf;
}

// ---------- Cajas ----------
function cartonBox(open) {
  const buf = canvas(32, 24);
  const ink = PAL.k;
  if (open) {
    rect(buf, 0, 10, 32, 14, ink); rect(buf, 1, 11, 30, 12, PAL.t);
    rect(buf, 3, 11, 26, 5, '#8a5a47');
    rect(buf, 1, 15, 30, 1, '#c47e5f');
    rect(buf, 0, 2, 7, 10, ink); rect(buf, 1, 3, 5, 8, '#ecc3ab');
    rect(buf, 25, 2, 7, 10, ink); rect(buf, 26, 3, 5, 8, '#ecc3ab');
    rect(buf, 7, 0, 18, 4, ink); rect(buf, 8, 1, 16, 2, '#ecc3ab');
    rect(buf, 15, 11, 2, 8, '#f7f3e9');
    rect(buf, 4, 18, 8, 3, '#f7f3e9'); rect(buf, 5, 19, 5, 1, ink);
  } else {
    rect(buf, 0, 5, 32, 19, ink); rect(buf, 1, 6, 30, 17, PAL.t);
    rect(buf, 1, 6, 30, 6, '#ecc3ab');
    rect(buf, 1, 12, 30, 2, '#c47e5f');
    rect(buf, 14, 6, 4, 17, '#f7f3e9');
    rect(buf, 1, 6, 2, 17, '#c47e5f'); rect(buf, 29, 6, 2, 17, '#b56f52');
    rect(buf, 4, 8, 8, 5, '#f7f3e9'); rect(buf, 5, 9, 5, 1, ink); rect(buf, 5, 11, 3, 1, ink);
  }
  return buf;
}

function plasticBox(open) {
  const buf = canvas(32, 24);
  const ink = PAL.k;
  if (open) {
    rect(buf, 0, 11, 32, 13, ink); rect(buf, 1, 12, 30, 11, '#9cc7e8');
    rect(buf, 3, 12, 26, 4, '#4b6f8f');
    rect(buf, 2, 16, 28, 1, '#bee9e8');
    rect(buf, 1, 3, 30, 6, ink); rect(buf, 2, 4, 28, 4, '#bee9e8');
    rect(buf, 4, 12, 2, 10, '#5fa8d3'); rect(buf, 26, 12, 2, 10, '#5fa8d3');
  } else {
    rect(buf, 1, 4, 30, 19, ink); rect(buf, 2, 5, 28, 17, '#9cc7e8');
    rect(buf, 1, 2, 30, 5, ink); rect(buf, 2, 3, 28, 3, '#bee9e8');
    rect(buf, 5, 7, 4, 2, '#5fa8d3'); rect(buf, 23, 7, 4, 2, '#5fa8d3');
    rect(buf, 5, 13, 22, 1, '#7fb3d1'); rect(buf, 5, 17, 22, 1, '#7fb3d1');
    rect(buf, 3, 5, 2, 17, '#bee9e8'); rect(buf, 27, 5, 2, 17, '#5fa8d3');
  }
  return buf;
}

// ---------- Iconos del HUD ----------
function hudIcons() {
  const ink = PAL.k;
  const menu = canvas(16, 16);
  rect(menu, 3, 4, 10, 2, ink); rect(menu, 3, 7, 10, 2, ink); rect(menu, 3, 10, 10, 2, ink);
  rect(menu, 1, 4, 1, 2, ink); rect(menu, 2, 5, 1, 1, ink);

  const reset = canvas(16, 16);
  const ring = [
    '.....kkkkkk.....', '...kk......kk...', '..k..........k..', '.k............k.',
    '.k............k.', 'k..............k', 'k..............k', 'k..............k',
    '.k............k.', '.k............k.', '..k..........k..', '...kk......kk...',
    '.....kkkkkk.....', '................', '................', '................'
  ];
  ring.forEach((row, y) => [...row].forEach((ch, x) => { if (ch === 'k') rect(reset, x, y, 1, 1, ink); }));
  rect(reset, 11, 1, 2, 1, ink); rect(reset, 10, 2, 2, 1, ink); rect(reset, 12, 2, 2, 2, ink);

  const speaker = (buf) => {
    rect(buf, 2, 6, 4, 4, ink); rect(buf, 6, 4, 2, 8, ink); rect(buf, 8, 3, 1, 10, ink);
  };
  const soundOn = canvas(16, 16);
  speaker(soundOn);
  rect(soundOn, 11, 5, 1, 1, ink); rect(soundOn, 12, 6, 1, 1, ink); rect(soundOn, 13, 7, 1, 2, ink);
  rect(soundOn, 12, 9, 1, 1, ink); rect(soundOn, 11, 10, 1, 1, ink);

  const soundOff = canvas(16, 16);
  speaker(soundOff);
  rect(soundOff, 11, 5, 1, 1, ink); rect(soundOff, 12, 6, 1, 1, ink); rect(soundOff, 13, 7, 1, 1, ink);
  rect(soundOff, 14, 8, 1, 1, ink); rect(soundOff, 13, 9, 1, 1, ink); rect(soundOff, 12, 10, 1, 1, ink); rect(soundOff, 11, 11, 1, 1, ink);

  return { hud_menu: menu, hud_reset: reset, hud_sound_on: soundOn, hud_sound_off: soundOff };
}

// ---------- Codificador PNG ----------
const CRC_TABLE = (() => {
  const table = new Uint32Array(256);
  for (let n = 0; n < 256; n++) {
    let c = n;
    for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
    table[n] = c >>> 0;
  }
  return table;
})();

function crc32(buf) {
  let c = 0xffffffff;
  for (const byte of buf) c = CRC_TABLE[(c ^ byte) & 0xff] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
}

function chunk(type, data) {
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length, 0);
  const typeBuf = Buffer.from(type, 'ascii');
  const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(Buffer.concat([typeBuf, data])), 0);
  return Buffer.concat([len, typeBuf, data, crc]);
}

function encodePng(buf) {
  const { w, h } = buf;
  const signature = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4);
  ihdr[8] = 8; ihdr[9] = 6; ihdr[10] = 0; ihdr[11] = 0; ihdr[12] = 0;

  const stride = w * 4;
  const raw = Buffer.alloc((stride + 1) * h);
  const pixels = Buffer.from(buf.data.buffer, buf.data.byteOffset, buf.data.byteLength);
  for (let y = 0; y < h; y++) {
    raw[y * (stride + 1)] = 0; // filtro None
    pixels.copy(raw, y * (stride + 1) + 1, y * stride, (y + 1) * stride);
  }
  return Buffer.concat([signature, chunk('IHDR', ihdr), chunk('IDAT', zlib.deflateSync(raw, { level: 9 })), chunk('IEND', Buffer.alloc(0))]);
}

// ---------- Exportación ----------
const flags = new Set(process.argv.slice(2));
const force = flags.has('--force');
const check = flags.has('--check');
const unknown = [...flags].filter(f => f !== '--force' && f !== '--check');
if (unknown.length) {
  console.error(`Flags no reconocidos: ${unknown.join(', ')}`);
  console.error('Uso: node scripts/export-sprites.mjs [--force|--check]');
  process.exit(1);
}

fs.mkdirSync(outDir, { recursive: true });

const sprites = new Map();
Object.entries(MAPS).forEach(([key, rows]) =>
  sprites.set(key, fromMap(HI_RES.has(key) ? rows : detailScale2(rows))));
sprites.set('caja_cerrada', cartonBox(false));
sprites.set('caja_abierta', cartonBox(true));
sprites.set('caja_plastico_cerrada', plasticBox(false));
sprites.set('caja_plastico_abierta', plasticBox(true));
Object.entries(hudIcons()).forEach(([key, buf]) => sprites.set(key, buf));

// ASSET_KEYS es lo que precarga el juego. Debe coincidir exactamente con lo
// que este script puede generar, o el fallback procedural no cubriría la clave.
const manifestText = fs.readFileSync(path.join(root, 'src', 'config', 'AssetManifest.ts'), 'utf8');
const keysBlock = manifestText.match(/ASSET_KEYS[^=]*=\s*\[([\s\S]*?)\];/);
if (!keysBlock) {
  console.error('No se encontró ASSET_KEYS en src/config/AssetManifest.ts');
  process.exit(1);
}
const manifestKeys = [...keysBlock[1].matchAll(/'([^']+)'/g)].map(m => m[1]);
const expected = new Set(sprites.keys());
const missingFromExport = manifestKeys.filter(k => !expected.has(k));
const extraInExport = [...expected].filter(k => !manifestKeys.includes(k));
if (missingFromExport.length || extraInExport.length) {
  if (missingFromExport.length) console.error(`ASSET_KEYS sin generador: ${missingFromExport.join(', ')}`);
  if (extraInExport.length) console.error(`Sprites generados fuera de ASSET_KEYS: ${extraInExport.join(', ')}`);
  process.exit(1);
}

if (check) {
  const missing = manifestKeys.filter(k => !fs.existsSync(path.join(outDir, `${k}.png`)));
  if (missing.length) {
    console.error(`Faltan ${missing.length} PNG: ${missing.join(', ')}`);
    console.error('Ejecuta `npm run sprites` para crear solo los que faltan.');
    process.exit(1);
  }
  console.log(`OK: ${manifestKeys.length} PNG presentes y ASSET_KEYS alineado con el generador.`);
  process.exit(0);
}

let created = 0;
let kept = 0;
for (const [key, buf] of sprites) {
  const file = path.join(outDir, `${key}.png`);
  if (!force && fs.existsSync(file)) {
    kept++;
    continue;
  }
  fs.writeFileSync(file, encodePng(buf));
  created++;
}

console.log(
  force
    ? `Regenerados ${created} PNG en public/sprites.`
    : `Creados ${created} PNG; conservados ${kept} existentes.`
);
