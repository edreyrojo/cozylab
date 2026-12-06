import type { LevelDef } from '../../types/level';

// Carga automática de todos los JSON de esta carpeta: basta con añadir levelN.json.
const mods = import.meta.glob<LevelDef>('./*.json', { eager: true, import: 'default' });
export const LEVELS: LevelDef[] = Object.values(mods).sort((a, b) => a.id - b.id);
