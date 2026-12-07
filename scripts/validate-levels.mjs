/**
 * Valida los JSON de niveles antes de compilar o desplegar.
 *
 * Comprueba ids, zonas, cajas, items, sprites, conteos, hosts, mensajes y
 * objetos que viajan. No sustituye a jugar los niveles, pero evita que un
 * error de datos llegue a producción.
 *
 * Uso: npm run validate
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const levelsDir = path.join(root, 'src', 'data', 'levels');
const errors = [];
const warnings = [];
const error = msg => errors.push(msg);
const warn = msg => warnings.push(msg);

const KNOWN_ZONES = new Set([
  'mesada', 'repisa_alta', 'gabinete_interno', 'gradilla',
  'escritorio_personal', 'tablero', 'pizarron', 'vitrina', 'piso'
]);
const UI_KEYS = new Set([
  'caja_cerrada', 'caja_abierta', 'caja_plastico_cerrada', 'caja_plastico_abierta',
  'hud_menu', 'hud_reset', 'hud_sound_on', 'hud_sound_off'
]);
const MATERIALS = new Set(['vidrio', 'plastico', 'papel', 'metal']);

const manifestText = fs.readFileSync(path.join(root, 'src', 'config', 'AssetManifest.ts'), 'utf8');
const keysBlock = manifestText.match(/ASSET_KEYS[^=]*=\s*\[([\s\S]*?)\];/);
if (!keysBlock) {
  console.error('No se encontró ASSET_KEYS en src/config/AssetManifest.ts');
  process.exit(1);
}
const assetKeys = new Set([...keysBlock[1].matchAll(/'([^']+)'/g)].map(m => m[1]));
const maps = JSON.parse(fs.readFileSync(path.join(root, 'src', 'graphics', 'spriteMaps.json'), 'utf8')).maps;
const mapKeys = new Set(Object.keys(maps));
const pngDir = path.join(root, 'public', 'sprites');
const pngs = new Set(fs.existsSync(pngDir)
  ? fs.readdirSync(pngDir).filter(f => f.endsWith('.png')).map(f => f.slice(0, -4))
  : []);

const files = fs.readdirSync(levelsDir)
  .filter(f => /^level\d+\.json$/.test(f))
  .sort((a, b) => Number(a.match(/\d+/)[0]) - Number(b.match(/\d+/)[0]));
if (!files.length) {
  console.error('No hay niveles en src/data/levels');
  process.exit(1);
}

const levels = files.map(file => ({ file, data: JSON.parse(fs.readFileSync(path.join(levelsDir, file), 'utf8')) }));
const levelIds = new Set();
const usedSprites = new Set();
const traveling = new Map();
const summary = [];

for (const { file, data: lv } of levels) {
  const tag = `L${lv.id ?? '?'} (${file})`;
  if (!Number.isInteger(lv.id) || lv.id < 1) error(`${tag}: id inválido.`);
  if (levelIds.has(lv.id)) error(`${tag}: id duplicado.`);
  levelIds.add(lv.id);
  if (typeof lv.title !== 'string' || !lv.title.trim()) error(`${tag}: falta title.`);
  if (typeof lv.subtitle !== 'string' || !lv.subtitle.trim()) error(`${tag}: falta subtitle.`);
  if (typeof lv.ready !== 'boolean') error(`${tag}: ready debe ser booleano.`);
  if (lv.boxStyle && !['carton', 'plastico'].includes(lv.boxStyle)) error(`${tag}: boxStyle inválido.`);
  if (!lv.ending || typeof lv.ending.title !== 'string' || typeof lv.ending.message !== 'string') {
    error(`${tag}: ending incompleto.`);
  }

  if (!Array.isArray(lv.zones) || !lv.zones.length) {
    error(`${tag}: no hay zonas.`);
    continue;
  }
  if (!Array.isArray(lv.boxes) || !lv.boxes.length) {
    error(`${tag}: no hay cajas.`);
    continue;
  }
  if (!Array.isArray(lv.items) || !lv.items.length) {
    error(`${tag}: no hay items.`);
    continue;
  }

  const rooms = Array.isArray(lv.rooms) && lv.rooms.length
    ? lv.rooms
    : [{ id: 'main', label: 'Principal', kind: 'main' }];
  const roomIds = new Set();
  for (const room of rooms) {
    const rtag = `${tag} sala "${room?.id ?? '?'}"`;
    if (!room || typeof room.id !== 'string' || !room.id.trim()) error(`${rtag}: id vacío.`);
    else if (roomIds.has(room.id)) error(`${rtag}: id duplicado.`);
    else roomIds.add(room.id);
    if (typeof room?.label !== 'string' || !room.label.trim()) error(`${rtag}: falta label.`);
    if (room?.kind !== undefined && typeof room.kind !== 'string') error(`${rtag}: kind inválido.`);
  }
  for (const room of rooms) {
    if (!room?.id) continue;
    const rz = lv.zones.filter(z => (z.room ?? 'main') === room.id);
    if (!rz.length) warn(`${tag}: la sala "${room.id}" no tiene zonas.`);
    else if (!rz.some(z => z.type === 'piso')) warn(`${tag}: la sala "${room.id}" no tiene piso.`);
  }

  const zoneIds = new Set();
  const zoneTypes = new Set();
  for (const z of lv.zones) {
    const ztag = `${tag} zona "${z.id ?? '?'}"`;
    if (!z.id || zoneIds.has(z.id)) error(`${ztag}: id vacío o duplicado.`);
    zoneIds.add(z.id);
    const rid = z.room ?? 'main';
    if (!roomIds.has(rid)) error(`${ztag}: room "${rid}" no existe en rooms.`);
    if (!KNOWN_ZONES.has(z.type)) error(`${ztag}: type "${z.type}" desconocido.`);
    zoneTypes.add(z.type);
    if (typeof z.label !== 'string' || !z.label.trim()) error(`${ztag}: falta label.`);
    if (![z.x, z.y, z.w, z.h].every(Number.isFinite) || z.w <= 0 || z.h <= 0) {
      error(`${ztag}: geometría inválida.`);
    } else if (z.x < 0 || z.y < 0 || z.x + z.w > 180 || z.y + z.h > 320) {
      error(`${ztag}: se sale del canvas 180×320.`);
    }
  }
  if (!zoneTypes.has('piso')) error(`${tag}: falta una zona de piso.`);

  const defs = new Map();
  const itemIds = new Set();
  for (const item of lv.items) {
    const itag = `${tag} item "${item.id ?? '?'}"`;
    if (!item.id || itemIds.has(item.id)) error(`${itag}: id vacío o duplicado.`);
    itemIds.add(item.id);
    defs.set(item.id, item);
    if (typeof item.name !== 'string' || !item.name.trim()) error(`${itag}: falta name.`);
    if (!MATERIALS.has(item.material)) error(`${itag}: material "${item.material}" inválido.`);
    if (!Array.isArray(item.valid) || !item.valid.length) error(`${itag}: valid vacío.`);
    if (typeof item.invalidMsg !== 'string' || !item.invalidMsg.trim()) error(`${itag}: falta invalidMsg.`);
    if (item.count !== undefined && (!Number.isInteger(item.count) || item.count < 1)) {
      error(`${itag}: count inválido.`);
    }
    if (item.stackable && !(item.count > 1)) error(`${itag}: stackable necesita count > 1.`);
    for (const s of [item.sprite, item.altSprite].filter(Boolean)) {
      if (!assetKeys.has(s)) error(`${itag}: sprite "${s}" no está en ASSET_KEYS.`);
      if (!mapKeys.has(s)) error(`${itag}: sprite "${s}" no tiene mapa base.`);
      if (!pngs.has(s)) error(`${itag}: falta public/sprites/${s}.png.`);
      usedSprites.add(s);
    }
    if (!item.sprite) error(`${itag}: falta sprite.`);
    if (item.message !== undefined && typeof item.message !== 'string') error(`${itag}: message inválido.`);
    if (item.traveling) {
      if (!traveling.has(item.id)) traveling.set(item.id, []);
      traveling.get(item.id).push(lv.id);
    }
    if (item.hosts) {
      const h = item.hosts;
      if (!KNOWN_ZONES.has(h.type)) error(`${itag}: host type "${h.type}" desconocido.`);
      if (!(h.w > 0) || !(h.h > 0) || !Array.isArray(h.slots) || !h.slots.length) {
        error(`${itag}: host incompleto.`);
      }
    }
  }

  const hostTypes = new Set(lv.items.filter(i => i.hosts).map(i => i.hosts.type));
  for (const item of lv.items) {
    for (const vt of item.valid ?? []) {
      if (!KNOWN_ZONES.has(vt)) error(`${tag} item "${item.id}": zona válida "${vt}" desconocida.`);
      if (!zoneTypes.has(vt) && !hostTypes.has(vt)) {
        error(`${tag} item "${item.id}": zona válida "${vt}" no existe en el nivel.`);
      }
    }
  }

  const boxIds = new Set();
  const boxOccurrences = new Map();
  let objectCount = 0;
  for (const box of lv.boxes) {
    const btag = `${tag} caja "${box.id ?? '?'}"`;
    if (!box.id || boxIds.has(box.id)) error(`${btag}: id vacío o duplicado.`);
    boxIds.add(box.id);
    if (!Number.isFinite(box.x) || !Number.isFinite(box.y) || box.x < 0 || box.x > 180 || box.y < 0 || box.y > 320) {
      error(`${btag}: posición fuera del canvas.`);
    }
    if (!Array.isArray(box.items) || !box.items.length) {
      error(`${btag}: no tiene objetos.`);
      continue;
    }
    let expanded = 0;
    for (const id of box.items) {
      const def = defs.get(id);
      if (!def) {
        error(`${btag}: item "${id}" no existe.`);
        continue;
      }
      expanded += def.count ?? 1;
      boxOccurrences.set(id, (boxOccurrences.get(id) ?? 0) + 1);
    }
    objectCount += expanded;
    if (expanded > 12) error(`${btag}: ${expanded} objetos; la bandeja admite 12 (2 filas de 6).`);
  }

  for (const item of lv.items) {
    if (!boxOccurrences.has(item.id)) error(`${tag} item "${item.id}": no aparece en ninguna caja.`);
  }
  const messages = lv.items.filter(i => i.message).length;
  if (messages > 6) error(`${tag}: ${messages} mensajes; la polaroid solo muestra 6.`);

  // Un mismo sprite para dos items distintos en el mismo nivel confunde al jugador.
  const bySprite = new Map();
  for (const item of lv.items) {
    for (const s of [item.sprite, item.altSprite].filter(Boolean)) {
      if (!bySprite.has(s)) bySprite.set(s, new Set());
      bySprite.get(s).add(item.id);
    }
  }
  for (const [sprite, ids] of bySprite) {
    if (ids.size > 1) error(`${tag}: el sprite "${sprite}" lo comparten ${[...ids].join(', ')}.`);
  }

  // Los hosts deben tener huecos suficientes para los objetos que solo caben ahí.
  for (const host of lv.items.filter(i => i.hosts)) {
    const candidates = lv.items.filter(i => i.id !== host.id && i.valid?.includes(host.hosts.type));
    const needed = candidates.reduce((n, i) => n + (i.count ?? 1), 0);
    if (needed > host.hosts.slots.length) {
      warn(`${tag}: "${host.id}" tiene ${host.hosts.slots.length} huecos y ${needed} objetos compatibles.`);
    }
  }

  summary.push({
    id: lv.id,
    title: lv.title,
    items: lv.items.length,
    objects: objectCount,
    boxes: lv.boxes.length,
    rooms: rooms.length,
    messages
  });
}

for (const [id, ids] of traveling) {
  if (ids.length < 2) error(`El objeto viajero "${id}" solo aparece en L${ids.join(', ')}.`);
}

const unused = [...assetKeys].filter(k => !usedSprites.has(k) && !UI_KEYS.has(k));
if (unused.length) warn(`Assets sin uso en niveles: ${unused.join(', ')}.`);

console.log(`Validando ${levels.length} niveles...`);
for (const s of summary) {
  console.log(`  L${s.id} ${s.title}: ${s.items} defs, ${s.objects} objetos, ${s.boxes} cajas, ${s.rooms} salas, ${s.messages} mensajes.`);
}
if (warnings.length) {
  console.log('\nAvisos:');
  for (const w of warnings) console.log(`  - ${w}`);
}
if (errors.length) {
  console.error('\nErrores:');
  for (const e of errors) console.error(`  - ${e}`);
  process.exit(1);
}
console.log('\nOK: niveles válidos.');
