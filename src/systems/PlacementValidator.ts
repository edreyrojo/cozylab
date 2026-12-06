import type { ItemDef, ZoneRect } from '../types/level';

export interface Verdict { ok: boolean; msg: string; }

/** Lógica pura de zonas: qué zona hay bajo un punto y si un objeto es válido ahí. */
export class PlacementValidator {
  constructor(private zones: ZoneRect[]) {}

  /** Las zonas dinámicas (`extra`, ej. gradilla) tienen prioridad; luego la más pequeña. */
  zoneAt(x: number, y: number, extra: ZoneRect[] = []): ZoneRect | null {
    const hit = (z: ZoneRect) => x >= z.x && x <= z.x + z.w && y >= z.y && y <= z.y + z.h;
    const dyn = extra.find(hit);
    if (dyn) return dyn;
    const c = this.zones.filter(hit).sort((a, b) => a.w * a.h - b.w * b.h);
    return c[0] ?? null;
  }

  evaluate(def: ItemDef, zone: ZoneRect | null): Verdict {
    if (!zone) return { ok: false, msg: 'Eso no es una superficie.' };
    if (def.valid.includes(zone.type)) return { ok: true, msg: '' };
    return { ok: false, msg: def.invalidMsg ?? `¡Ojo! ${def.name} no va en ${zone.label}.` };
  }
}
