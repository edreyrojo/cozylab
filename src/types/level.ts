export type ZoneType = 'mesada' | 'repisa_alta' | 'gabinete_interno' | 'gradilla' | 'escritorio_personal' | 'tablero' | 'pizarron' | 'vitrina' | 'piso';
export type Material = 'vidrio' | 'plastico' | 'papel' | 'metal';

export interface ZoneDef {
  id: string; type: ZoneType; label: string;
  x: number; y: number; w: number; h: number;
  /** Sala a la que pertenece; si falta, es la sala principal. */
  room?: string;
  /** Gabinete con puerta que se abre/cierra al tocarla. */
  door?: boolean;
}

/** Una sala del nivel. Las salas se deslizan horizontalmente. */
export interface RoomDef {
  id: string; label: string;
  /** Contexto visual: main, patio, prep, office, cold, terrace... */
  kind?: string;
}
/** Zona calculada en ejecución (ej. el espacio de la gradilla una vez colocada). */
export interface ZoneRect extends ZoneDef { hostUid?: string; }

/** Un objeto que ofrece una zona propia (la gradilla ofrece huecos para tubos). */
export interface HostDef {
  type: ZoneType; label: string; w: number; h: number;
  slots: { ox: number; oy: number }[];
}
export interface ItemDef {
  id: string; name: string;
  sprite: string; altSprite?: string;
  material: Material;
  valid: ZoneType[];
  invalidMsg?: string;
  stackable?: boolean;
  count?: number;
  hosts?: HostDef;
  /** Objeto que acompaña a la protagonista y reaparece en otros capítulos. */
  traveling?: boolean;
  /** Si existe, es un objeto personal: muestra este mensaje al colocarse bien. */
  message?: string;
}
export interface BoxDef { id: string; x: number; y: number; items: string[]; }
export interface EndingDef { title: string; message: string; date?: string; }
export interface LevelDef {
  id: number; title: string; subtitle: string; ready: boolean;
  /** Caja de mudanza de cartón (niñez/aula) o contenedor plástico de laboratorio. */
  boxStyle?: 'carton' | 'plastico';
  /** Salas del nivel, en orden de deslizamiento. */
  rooms?: RoomDef[];
  zones: ZoneDef[]; boxes: BoxDef[]; items: ItemDef[]; ending: EndingDef;
}
