/**
 * Lista central de sprites del juego.
 * Para usar tus PNG de Aseprite: ponlos en public/assets/sprites/<clave>.png
 * (mismo nombre que la clave) y cambia USE_REAL_SPRITES a true.
 * Si falta algún PNG, se usa automáticamente el placeholder de esa clave.
 */
export const USE_REAL_SPRITES = false;

export const ASSET_KEYS: string[] = [
  // Cajas
  'caja_cerrada', 'caja_abierta',
  // Nivel 1
  'bata_doblada', 'bata_colgada', 'gafas', 'libreta', 'marcadores', 'calculadora', 'micropipeta', 'taza', 'polaroid',
  // Nivel 2
  'erlenmeyer', 'probeta', 'tubo', 'gradilla', 'piseta', 'balanza', 'peluche', 'postit'
];

export const spritePath = (key: string): string => `assets/sprites/${key}.png`;
