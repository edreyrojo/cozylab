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
  'erlenmeyer', 'probeta', 'tubo', 'gradilla', 'piseta', 'balanza', 'peluche', 'postit',
  // Historia: de la lupa al microscopio
  'lupa', 'frasco', 'microscopio_juguete', 'libro_animales', 'audifonos', 'botella',
  'sellos', 'maqueta_adn', 'pipeta_set', 'puntas', 'petri', 'vortex', 'hielera',
  'cronometro', 'laptop', 'microscopio', 'incubadora', 'tesis', 'placa', 'plantita',
  // Nivel 1: rincón de la infancia
  'frasco_hojas', 'frasco_piedras', 'vaso_crayones', 'dibujo_celula', 'lampara_noche', 'mochila',
  'pila_cuadernos', 'caja_plumones', 'borrador_pizarron', 'maqueta_celula', 'folder_planeacion', 'minicentrifuga',
  'espectrofotometro', 'carta_final',
  // UI global y cajas de laboratorio
  'caja_plastico_cerrada', 'caja_plastico_abierta',
  'hud_menu', 'hud_reset', 'hud_sound_on', 'hud_sound_off'
];

export const spritePath = (key: string): string => `assets/sprites/${key}.png`;
