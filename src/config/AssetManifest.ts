/**
 * Lista central de sprites del juego.
 * Los PNG viven en public/sprites/<clave>.png y se generan con
 * `npm run sprites`. Para usar tu arte de Aseprite, reemplaza el PNG y listo.
 * Si falta alguno, se usa automáticamente el placeholder procedural.
 */
export const USE_REAL_SPRITES = true;

export const ASSET_KEYS: string[] = [
  // Cajas
  'caja_cerrada', 'caja_abierta',
  // Nivel 1
  'bata_doblada', 'bata_colgada', 'gafas', 'libreta', 'cuaderno', 'marcadores', 'calculadora', 'micropipeta', 'taza', 'polaroid',
  // Nivel 2
  'erlenmeyer', 'schott', 'probeta', 'tubo', 'gradilla', 'piseta', 'balanza', 'peluche', 'postit',
  // Historia: de la lupa al microscopio
  'lupa', 'frasco', 'microscopio_juguete', 'libro_animales', 'audifonos', 'botella',
  'sellos', 'maqueta_adn', 'pipeta_set', 'puntas', 'petri', 'vortex', 'hielera',
  'cronometro', 'laptop', 'microscopio', 'incubadora', 'tesis', 'placa', 'plantita',
  // Nivel 1: rincón de la infancia
  'frasco_hojas', 'frasco_piedras', 'vaso_crayones', 'dibujo_celula', 'lampara_noche', 'mochila',
  'pila_cuadernos', 'caja_plumones', 'borrador_pizarron', 'maqueta_celula', 'folder_planeacion', 'minicentrifuga',
  'espectrofotometro', 'carta_final',
  // Dibujos de infancia firmados "E."
  'dibujo_laboratorio', 'dibujo_cohete', 'dibujo_kika',
  'dibujo_hoja', 'dibujo_adn', 'dibujo_nosotros',
  // Peluches
  'armadillo',
  // UI global y cajas de laboratorio
  'caja_plastico_cerrada', 'caja_plastico_abierta',
  'hud_menu', 'hud_reset', 'hud_sound_on', 'hud_sound_off'
];

export const spritePath = (key: string): string => `sprites/${key}.png`;
