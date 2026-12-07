export interface SavedItem { x: number; y: number; angle: number; alt: boolean; hostUid?: string; slot?: number; }
export interface LevelSave { items: Record<string, SavedItem>; doors: Record<string, boolean>; }
interface Onboarding { welcomeSeen: boolean; tutorialDone: boolean; }
interface SaveData {
  version: 1; unlocked: number; completed: number[]; muted: boolean; reduceMotion: boolean;
  levels: Record<string, LevelSave>; onboarding: Onboarding;
}

const KEY = 'cozylab.save.v1';
const fresh = (): SaveData => ({
  version: 1, unlocked: 1, completed: [], muted: false, reduceMotion: false, levels: {},
  onboarding: { welcomeSeen: false, tutorialDone: false }
});

/** Progreso y posiciones finales en localStorage. */
export class SaveManager {
  private static cache?: SaveData;

  private static get d(): SaveData {
    if (!this.cache) {
      try {
        const raw = localStorage.getItem(KEY);
        this.cache = raw ? { ...fresh(), ...JSON.parse(raw) } : fresh();
      } catch { this.cache = fresh(); }
    }
    return this.cache!;
  }
  private static flush(): void {
    try { localStorage.setItem(KEY, JSON.stringify(this.d)); } catch { /* modo privado o cuota */ }
  }

  static get unlocked(): number { return this.d.unlocked; }
  static isCompleted(id: number): boolean { return this.d.completed.includes(id); }
  static complete(id: number): void {
    if (!this.d.completed.includes(id)) this.d.completed.push(id);
    this.d.unlocked = Math.max(this.d.unlocked, id + 1);
    // Completar un capítulo ya es experiencia suficiente: no volvemos a
    // mostrar la bienvenida ni el tutorial del Nivel 1.
    this.d.onboarding = { welcomeSeen: true, tutorialDone: true };
    this.flush();
  }
  static get muted(): boolean { return this.d.muted; }
  static set muted(v: boolean) { this.d.muted = v; this.flush(); }

  // Preferencia de accesibilidad: desactiva animaciones decorativas.
  static get reduceMotion(): boolean { return this.d.reduceMotion ?? false; }
  static set reduceMotion(v: boolean) { this.d.reduceMotion = v; this.flush(); }

  // ---------- Primera experiencia ----------
  static get welcomeSeen(): boolean { return this.d.onboarding?.welcomeSeen ?? false; }
  static set welcomeSeen(v: boolean) {
    this.d.onboarding = { welcomeSeen: v, tutorialDone: this.d.onboarding?.tutorialDone ?? false };
    this.flush();
  }
  static get tutorialDone(): boolean { return this.d.onboarding?.tutorialDone ?? false; }
  static set tutorialDone(v: boolean) {
    this.d.onboarding = { welcomeSeen: this.d.onboarding?.welcomeSeen ?? false, tutorialDone: v };
    this.flush();
  }
  static get hasExperience(): boolean {
    if (this.d.completed.length > 0) return true;
    return Object.values(this.d.levels).some(s => Object.keys(s.items ?? {}).length > 0);
  }
  static get shouldShowWelcome(): boolean { return !this.welcomeSeen && !this.hasExperience; }
  static get shouldShowTutorial(): boolean { return !this.tutorialDone && !this.hasExperience; }

  static getLevel(id: number): LevelSave | undefined { return this.d.levels[String(id)]; }
  static hasProgress(id: number): boolean {
    const s = this.d.levels[String(id)];
    return !!s && Object.keys(s.items).length > 0;
  }
  static saveLevel(id: number, s: LevelSave): void { this.d.levels[String(id)] = s; this.flush(); }
  static resetLevel(id: number): void { delete this.d.levels[String(id)]; this.flush(); }
  static resetAll(): void { this.cache = fresh(); this.flush(); }
}
