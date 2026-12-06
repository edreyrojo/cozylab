import Phaser from 'phaser';
import { COLORS, GAME_W, GAME_H, textStyle } from '../config/gameConfig';
import type { ItemDef, LevelDef, ZoneDef, ZoneRect, ZoneType } from '../types/level';
import { LEVELS } from '../data/levels';
import { DragSystem } from '../systems/DragSystem';
import { PlacementValidator } from '../systems/PlacementValidator';
import { audio } from '../systems/AudioManager';
import { SaveManager, SavedItem } from '../systems/SaveManager';

const PLACE_SCALE = 2;
const ZSTYLE: Record<ZoneType, { fill: number; line: number }> = {
  mesada: { fill: 0xeedcbc, line: 0xb8956a },
  repisa_alta: { fill: 0xf0c9b3, line: 0xb96f55 },
  gabinete_interno: { fill: 0xcfe3f0, line: 0x5e9bc9 },
  gradilla: { fill: 0xffffff, line: 0xffffff },
  escritorio_personal: { fill: 0xf9dfe5, line: 0xd98aa0 },
  piso: { fill: 0xdccfb4, line: 0xa89873 }
};
const hex = (n: number) => '#' + n.toString(16).padStart(6, '0');

interface Placed {
  uid: string; def: ItemDef; img: Phaser.GameObjects.Image; ok: boolean;
  angle: number; alt: boolean; hostUid?: string; slot?: number; pulse?: Phaser.Tweens.Tween;
}
interface DragData {
  kind: 'tray' | 'placed'; uid: string; img: Phaser.GameObjects.Image; homeX: number; homeY: number;
  icon?: Phaser.GameObjects.Image; kids?: { p: Placed; bx: number; by: number }[];
}
interface Door {
  rect: Phaser.GameObjects.Rectangle; inset: Phaser.GameObjects.Rectangle;
  knob: Phaser.GameObjects.Rectangle; hint: Phaser.GameObjects.Text;
  label: Phaser.GameObjects.Text; zone: ZoneDef; open: boolean;
}
type Res = { reject: string } | { x: number; y: number; ok: boolean; msg: string; hostUid?: string; slot?: number };

export class LevelScene extends Phaser.Scene {
  private level!: LevelDef;
  private validator!: PlacementValidator;
  private drag!: DragSystem<DragData>;
  private defs = new Map<string, ItemDef>();
  private remaining = new Map<string, string[]>();
  private boxes = new Map<string, { img: Phaser.GameObjects.Image; label: Phaser.GameObjects.Text }>();
  private placed = new Map<string, Placed>();
  private doors = new Map<string, Door>();
  private curBox?: string;
  private trayIcons: Phaser.GameObjects.Image[] = [];
  private trayHint!: Phaser.GameObjects.Text;
  private toastObj?: Phaser.GameObjects.Text;
  private dragLabel?: Phaser.GameObjects.Text;
  private progressText?: Phaser.GameObjects.Text;
  private done = false;
  private resetArmed = false;

  constructor() { super('Level'); }

  init(data: { levelId: number }): void {
    this.level = LEVELS.find(l => l.id === data.levelId)!;
    this.defs = new Map(); this.remaining = new Map(); this.boxes = new Map(); this.placed = new Map();
    this.doors = new Map(); this.curBox = undefined; this.trayIcons = []; this.toastObj = undefined;
    this.dragLabel = undefined; this.progressText = undefined;
    this.done = false; this.resetArmed = false;
  }

  create(): void {
    const L = this.level;
    // La capa de fondo también captura clics: así nunca se cuela un botón
    // del menú que haya quedado activo detrás de la escena del nivel.
    this.add.rectangle(0, 0, GAME_W, GAME_H, COLORS.wall).setOrigin(0).setInteractive();
    if (this.scene.isActive('Menu')) this.scene.stop('Menu');
    L.items.forEach(i => this.defs.set(i.id, i));
    // Contador global por definición: los uid son únicos aunque el mismo
    // objeto aparezca en más de una caja.
    const counters = new Map<string, number>();
    L.boxes.forEach(b => this.remaining.set(b.id, b.items.flatMap(id => {
      const d = this.defs.get(id)!;
      return Array.from({ length: d.count ?? 1 }, () => {
        const n = counters.get(id) ?? 0;
        counters.set(id, n + 1);
        return `${id}#${n}`;
      });
    })));

    this.drawRoom();
    this.drawBoxes();
    this.drawHud();
    this.validator = new PlacementValidator(L.zones);
    this.drag = new DragSystem<DragData>(this, {
      onTap: d => this.onTap(d),
      onDrop: (d, x, y) => this.onDrop(d, x, y),
      preview: (d, x, y) => this.preview(d, x, y),
      onMove: (d, ox, oy) => {
        d.kids?.forEach(k => k.p.img.setPosition(k.bx + ox - d.homeX, k.by + oy - d.homeY).setDepth(99));
        this.moveDragLabel(ox, oy);
      }
    });
    this.restore();
    this.updateBoxes();
    this.renderTray();
    this.updateProgress();
    this.input.on('pointerdown', () => audio.unlock());
    this.bindKeyboard();
    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => this.drag.destroy());
    this.toast(`Nivel ${L.id}: ${L.title}`, 2500);
    if (!this.placed.size) {
      this.time.delayedCall(2800, () => {
        if (!this.placed.size) this.toast('Abre una caja y arrastra los objetos a su sitio', 3400);
      });
    }
    this.time.delayedCall(300, () => this.checkComplete());
  }

  private bindKeyboard(): void {
    const kb = this.input.keyboard;
    if (!kb) return;
    kb.on('keydown-ESC', () => { if (!this.drag.busy) this.scene.start('Menu'); });
    kb.on('keydown-R', () => { if (!this.drag.busy) this.resetLevel(); });
  }

  private resetLevel(): void {
    if (!this.resetArmed) {
      this.resetArmed = true;
      this.toast('Toca R otra vez para reiniciar el nivel');
      this.time.delayedCall(2500, () => { this.resetArmed = false; });
      return;
    }
    SaveManager.resetLevel(this.level.id);
    this.scene.restart({ levelId: this.level.id });
  }

  // ---------- Dibujo ----------
  private defOf(uid: string): ItemDef { return this.defs.get(uid.split('#')[0])!; }

  private drawRoom(): void {
    this.drawAmbience();
    this.level.zones.forEach(z => {
      const s = ZSTYLE[z.type];
      this.add.rectangle(z.x, z.y, z.w, z.h, s.fill).setOrigin(0).setStrokeStyle(1, s.line).setDepth(1);
      this.add.text(z.x + 3, z.y + 2, z.label, textStyle(hex(s.line), 7)).setDepth(2);
      if (z.door) this.makeDoor(z);
    });
    this.drawSurfaceDetails();
  }

  /** Detalles decorativos que hacen que el cuarto se sienta habitado. */
  private drawAmbience(): void {
    const g = this.add.graphics().setDepth(0);
    // Papel tapiz de puntitos.
    g.fillStyle(0xe8dcc6, 0.5);
    for (let y = 22; y < 256; y += 8) {
      for (let x = 4 + ((y / 8) % 2) * 4; x < GAME_W; x += 8) g.fillRect(x, y, 1, 1);
    }
    // Guirnalda de luces.
    g.lineStyle(1, 0x4b4453, 0.28);
    g.beginPath(); g.moveTo(0, 21); g.lineTo(GAME_W, 21); g.strokePath();
    const bulbColors = [COLORS.mintD, COLORS.pink, 0xf5d77e, COLORS.blue, COLORS.terra];
    for (let i = 0; i < 8; i++) {
      const x = 8 + i * 23;
      g.fillStyle(bulbColors[i % bulbColors.length], 0.9);
      g.fillRect(x, 21, 2, 3);
      g.fillStyle(0x4b4453, 0.25);
      g.fillRect(x, 24, 2, 1);
    }
  }

  private drawSurfaceDetails(): void {
    const g = this.add.graphics().setDepth(1.5);
    this.level.zones.forEach(z => {
      if (z.type === 'mesada') {
        g.lineStyle(1, 0xb8956a, 0.22);
        for (let y = z.y + 8; y < z.y + z.h - 2; y += 9) {
          g.beginPath(); g.moveTo(z.x + 2, y); g.lineTo(z.x + z.w - 2, y); g.strokePath();
        }
        g.lineStyle(1, 0xffffff, 0.35);
        g.beginPath(); g.moveTo(z.x + 2, z.y + 1); g.lineTo(z.x + z.w - 2, z.y + 1); g.strokePath();
      } else if (z.type === 'escritorio_personal') {
        g.fillStyle(0xf2a7b8, 0.22);
        g.fillRect(z.x + 7, z.y + 9, Math.min(36, z.w - 14), 24);
        g.lineStyle(1, 0xd98aa0, 0.45);
        g.strokeRect(z.x + 7, z.y + 9, Math.min(36, z.w - 14), 24);
      } else if (z.type === 'repisa_alta') {
        g.lineStyle(1, 0xffffff, 0.3);
        g.beginPath(); g.moveTo(z.x + 2, z.y + 2); g.lineTo(z.x + z.w - 2, z.y + 2); g.strokePath();
        g.lineStyle(1, 0xb96f55, 0.35);
        for (let x = z.x + 18; x < z.x + z.w - 8; x += 38) {
          g.beginPath(); g.moveTo(x, z.y + z.h - 1); g.lineTo(x + 4, z.y + z.h + 3); g.strokePath();
        }
      } else if (z.type === 'gabinete_interno') {
        g.lineStyle(1, 0x5e9bc9, 0.3);
        g.beginPath(); g.moveTo(z.x + 3, z.y + z.h * 0.55); g.lineTo(z.x + z.w - 3, z.y + z.h * 0.55); g.strokePath();
      } else if (z.type === 'piso') {
        g.lineStyle(1, 0xa89873, 0.3);
        for (let y = z.y + 7; y < z.y + z.h; y += 7) {
          g.beginPath(); g.moveTo(z.x, y); g.lineTo(z.x + z.w, y); g.strokePath();
        }
        for (let x = 12; x < z.x + z.w; x += 18) {
          const y0 = z.y + 7 * (Math.floor((x - z.x) / 18) % 3);
          g.beginPath(); g.moveTo(x, y0); g.lineTo(x, Math.min(y0 + 7, z.y + z.h)); g.strokePath();
        }
        if (z.h >= 20) {
          const cx = z.x + z.w / 2, cy = z.y + z.h / 2 + 2;
          this.add.rectangle(cx, cy, Math.min(74, z.w * 0.5), 14, 0xf2c6cf, 0.85)
            .setStrokeStyle(1, 0xc98fa0).setDepth(1.7);
          this.add.rectangle(cx, cy, Math.min(62, z.w * 0.42), 2, 0xfff8e7, 0.7).setDepth(1.8);
        }
      }
    });
  }

  private makeDoor(z: ZoneDef): void {
    const rect = this.add.rectangle(z.x, z.y, z.w, z.h, 0x8fb8d4).setOrigin(0).setStrokeStyle(1, 0x4b6f8f).setDepth(50).setInteractive({ useHandCursor: true });
    const inset = this.add.rectangle(z.x + z.w / 2, z.y + z.h / 2, z.w - 10, z.h - 10, 0x9cc7e8, 0.35)
      .setStrokeStyle(1, 0x6f9cbb, 0.65).setDepth(50.2);
    const knob = this.add.rectangle(z.x + z.w - 8, z.y + z.h / 2, 3, 8, COLORS.cream).setDepth(51);
    const hint = this.add.text(z.x + z.w / 2, z.y + z.h / 2 - 14, 'toca para abrir', textStyle('#fffaf0', 7)).setOrigin(0.5).setDepth(51);
    const label = this.add.text(z.x + 3, z.y + 2, z.label, textStyle('#33556f', 7)).setDepth(51.5);
    this.doors.set(z.id, { rect, inset, knob, hint, label, zone: z, open: false });
    rect.on('pointerdown', () => { if (!this.drag.busy) { audio.unlock(); this.setDoor(z.id, !this.doors.get(z.id)!.open, true); this.save(); } });
  }

  private setDoor(id: string, open: boolean, animate: boolean): void {
    const d = this.doors.get(id)!;
    d.open = open;
    const apply = (t: number) => {
      const closed = t > 0.5;
      d.rect.scaleX = t;
      d.inset.scaleX = t;
      d.inset.x = d.zone.x + (d.zone.w / 2) * t;
      d.inset.setVisible(closed);
      d.knob.x = d.zone.x + d.zone.w * t - 8 * t;
      d.knob.setVisible(closed); d.hint.setVisible(closed); d.label.setVisible(closed);
    };
    const target = open ? 0.12 : 1;
    if (animate) {
      audio.cajon();
      this.tweens.addCounter({ from: open ? 1 : 0.12, to: target, duration: 180, onUpdate: tw => apply(tw.getValue() ?? target) });
    } else apply(target);
    const r = new Phaser.Geom.Rectangle(d.zone.x, d.zone.y, d.zone.w, d.zone.h);
    this.placed.forEach(p => {
      if (r.contains(p.img.x, p.img.y)) { p.img.setVisible(open); if (p.img.input) p.img.input.enabled = open; }
    });
  }

  private drawBoxes(): void {
    this.add.rectangle(0, 258, GAME_W, 62, COLORS.panel).setOrigin(0).setDepth(1);
    this.add.rectangle(0, 258, GAME_W, 1, COLORS.ink, 0.4).setOrigin(0).setDepth(2);
    this.trayHint = this.add.text(GAME_W / 2, 288, '', { ...textStyle('#4b4453', 8), align: 'center' }).setOrigin(0.5).setDepth(3);
    this.level.boxes.forEach(b => {
      const img = this.add.image(b.x, b.y, 'caja_cerrada').setDepth(5).setInteractive({ useHandCursor: true });
      img.on('pointerdown', () => this.openBox(b.id));
      const label = this.add.text(b.x, b.y + 12, '', textStyle('#4b4453', 7)).setOrigin(0.5, 0).setDepth(5);
      this.boxes.set(b.id, { img, label });
    });
  }

  private drawHud(): void {
    this.add.rectangle(0, 0, GAME_W, 18, COLORS.mint).setOrigin(0).setDepth(60);
    const btn = (x: number, label: string, fn: () => void, ox = 0) => {
      const t = this.add.text(x, 9, label, { ...textStyle('#4b4453', 8, true), padding: { x: 4, y: 4 } })
        .setOrigin(ox, 0.5).setDepth(61).setInteractive({ useHandCursor: true });
      t.on('pointerdown', () => { if (!this.drag.busy) { audio.unlock(); fn(); } });
      return t;
    };
    btn(2, '< Menu', () => this.scene.start('Menu'));
    this.progressText = this.add.text(GAME_W / 2, 9, `Nivel ${this.level.id}`, textStyle('#4b4453', 8))
      .setOrigin(0.5).setDepth(61);
    const snd = btn(GAME_W - 2, audio.muted ? 'MUDO' : 'SON', () => { audio.muted = !audio.muted; snd.setText(audio.muted ? 'MUDO' : 'SON'); }, 1);
    btn(GAME_W - 38, 'R', () => this.resetLevel(), 1);
  }

  private updateProgress(): void {
    if (!this.progressText) return;
    const placed = [...this.placed.values()].filter(p => p.ok).length;
    const total = this.placed.size + [...this.remaining.values()].reduce((n, l) => n + l.length, 0);
    this.progressText.setText(total ? `Nivel ${this.level.id} · ${placed}/${total}` : `Nivel ${this.level.id}`);
  }

  private toast(msg: string, ms = 2300, bg = '#4b4453'): void {
    if (this.toastObj) { this.tweens.killTweensOf(this.toastObj); this.toastObj.destroy(); }
    const t = this.add.text(GAME_W / 2, 34, msg, { ...textStyle('#fffaf0', 8), align: 'center', wordWrap: { width: 146 }, backgroundColor: bg, padding: { x: 4, y: 3 } })
      .setOrigin(0.5, 0).setDepth(200);
    this.tweens.add({ targets: t, alpha: 0, delay: ms, duration: 300, onComplete: () => t.destroy() });
    this.toastObj = t;
  }

  private floatMsg(x: number, y: number, msg: string): void {
    const t = this.add.text(Phaser.Math.Clamp(x, 66, 114), Math.max(y - 26, 40), msg,
      { ...textStyle('#fffaf0', 7), align: 'center', wordWrap: { width: 112 }, backgroundColor: '#d98aa0', padding: { x: 4, y: 3 } })
      .setOrigin(0.5).setDepth(210);
    this.tweens.add({ targets: t, y: t.y - 14, duration: 2600, ease: 'Sine.easeOut' });
    this.tweens.add({ targets: t, alpha: 0, delay: 2300, duration: 600, onComplete: () => t.destroy() });
  }

  // ---------- Cajas y bandeja ----------
  private openBox(id: string): void {
    if (this.drag.busy) return;
    audio.unlock(); audio.carton();
    this.curBox = id;
    this.updateBoxes();
    this.tweens.add({ targets: this.boxes.get(id)!.img, scaleY: 0.88, duration: 80, yoyo: true });
    this.renderTray();
  }

  private updateBoxes(): void {
    this.level.boxes.forEach(b => {
      const o = this.boxes.get(b.id)!;
      const n = this.remaining.get(b.id)!.length;
      o.img.setTexture(b.id === this.curBox && n > 0 ? 'caja_abierta' : 'caja_cerrada').setAlpha(n ? 1 : 0.45);
      o.label.setText(n ? `${n} ${n === 1 ? 'objeto' : 'objetos'}` : 'vacía');
    });
  }

  private renderTray(): void {
    this.trayIcons.forEach(i => i.destroy());
    this.trayIcons = [];
    const list = this.curBox ? this.remaining.get(this.curBox) ?? [] : [];
    this.trayHint.setText(!this.curBox ? 'Toca una caja para abrirla' : list.length ? '' : 'Esta caja ya está vacía').setVisible(!list.length);
    list.forEach((uid, i) => {
      const def = this.defOf(uid);
      const x = 20 + (i % 6) * 28, y = 274 + Math.floor(i / 6) * 27;
      const f = this.textures.getFrame(def.sprite);
      const icon = this.add.image(x, y, def.sprite).setScale(f.width > 13 ? 1.5 : 2).setDepth(10);
      icon.setInteractive(this.hitArea(f, 4));
      icon.on('pointerdown', (p: Phaser.Input.Pointer) => {
        if (this.drag.busy) return;
        audio.unlock();
        icon.setAlpha(0.3);
        const img = this.add.image(x, y, def.sprite).setScale(PLACE_SCALE).setDepth(100);
        this.drag.begin(img, { kind: 'tray', uid, img, homeX: x, homeY: y, icon }, p, PLACE_SCALE);
        this.showDragLabel(def, x, y);
      });
      this.trayIcons.push(icon);
    });
    this.updateProgress();
  }

  /** Zona táctil centrada, algo más generosa que el sprite pero sin invadir vecinos. */
  private hitArea(f: Phaser.Textures.Frame, pad: number): Phaser.Types.Input.InputConfiguration {
    const w = Math.max(f.width, Math.min(f.width + pad, 12));
    const h = Math.max(f.height, Math.min(f.height + pad, 14));
    return {
      hitArea: new Phaser.Geom.Rectangle((f.width - w) / 2, (f.height - h) / 2, w, h),
      hitAreaCallback: Phaser.Geom.Rectangle.Contains,
      useHandCursor: true
    };
  }

  private showDragLabel(def: ItemDef, x = this.input.activePointer.x, y = this.input.activePointer.y): void {
    this.dragLabel?.destroy();
    this.dragLabel = this.add.text(0, 0, def.name, {
      ...textStyle('#4b4453', 8), backgroundColor: '#fff8e7ee', padding: { x: 3, y: 2 }
    }).setOrigin(0.5, 1).setDepth(102);
    this.moveDragLabel(x, y);
  }

  private moveDragLabel(x: number, y: number): void {
    if (!this.dragLabel) return;
    this.dragLabel.setPosition(Phaser.Math.Clamp(x, 38, GAME_W - 38), Math.max(y - 16, 26));
  }

  private hideDragLabel(): void {
    this.dragLabel?.destroy();
    this.dragLabel = undefined;
  }

  private buzz(pattern: number | number[]): void {
    try { navigator.vibrate?.(pattern); } catch { /* algunos navegadores no lo permiten */ }
  }

  // ---------- Colocación ----------
  private hostZones(except?: string): ZoneRect[] {
    const out: ZoneRect[] = [];
    this.placed.forEach(q => {
      const h = q.def.hosts;
      if (h && q.ok && q.uid !== except)
        out.push({ id: q.uid + ':host', type: h.type, label: h.label, x: q.img.x - h.w / 2, y: q.img.y - h.h / 2, w: h.w, h: h.h, hostUid: q.uid });
    });
    return out;
  }

  private resolve(def: ItemDef, x: number, y: number, selfUid: string): Res {
    const zone = this.validator.zoneAt(x, y, this.hostZones(selfUid));
    if (!zone) return { reject: 'Eso no es una superficie. Busca una zona del cuarto.' };
    const door = this.doors.get(zone.id);
    if (door && !door.open) return { reject: 'Primero abre la puerta: tócala.' };
    const ev = this.validator.evaluate(def, zone);

    if (ev.ok && zone.hostUid) {
      const host = this.placed.get(zone.hostUid)!;
      const slots = host.def.hosts!.slots;
      const used = new Set<number | undefined>([...this.placed.values()].filter(q => q.uid !== selfUid && q.hostUid === host.uid).map(q => q.slot));
      const free = slots.map((_, i) => i).filter(i => !used.has(i));
      if (!free.length) return { reject: 'Ya no cabe nada más ahí.' };
      free.sort((a, b) => Math.abs(host.img.x + slots[a].ox - x) - Math.abs(host.img.x + slots[b].ox - x));
      const s = free[0];
      return { x: host.img.x + slots[s].ox, y: host.img.y + slots[s].oy, ok: true, msg: '', hostUid: host.uid, slot: s };
    }

    const f = this.textures.getFrame(def.sprite);
    const hw = (f.width * PLACE_SCALE) / 2, hh = (f.height * PLACE_SCALE) / 2;
    let nx = zone.w > 2 * hw ? Phaser.Math.Clamp(x, zone.x + hw, zone.x + zone.w - hw) : zone.x + zone.w / 2;
    let ny = zone.h > 2 * hh ? Phaser.Math.Clamp(y, zone.y + hh, zone.y + zone.h - hh) : zone.y + zone.h / 2;
    if (ev.ok && def.stackable) {
      const peers = [...this.placed.values()].filter(q => q.uid !== selfUid && q.def.id === def.id && Math.abs(q.img.x - nx) < 14 && Math.abs(q.img.y - ny) < 18);
      if (peers.length) { nx = peers[0].img.x; ny = Math.min(...peers.map(q => q.img.y)) - 5; }
    }
    return { x: nx, y: ny, ok: ev.ok, msg: ev.msg };
  }

  private preview(d: DragData, x: number, y: number): boolean {
    const r = this.resolve(this.defOf(d.uid), x, y, d.uid);
    return !('reject' in r) && r.ok;
  }

  private makePlaced(uid: string, img: Phaser.GameObjects.Image, angle: number, alt: boolean): Placed {
    const def = this.defOf(uid);
    const f = this.textures.getFrame(def.sprite);
    const p: Placed = { uid, def, img, ok: false, angle, alt };
    img.setScale(PLACE_SCALE).setAngle(angle);
    if (alt && def.altSprite) img.setTexture(def.altSprite);
    img.setInteractive(this.hitArea(f, 2));
    img.on('pointerdown', (ptr: Phaser.Input.Pointer) => this.startPlacedDrag(p, ptr));
    this.placed.set(uid, p);
    return p;
  }

  private settle(p: Placed): void { p.img.setDepth(10 + p.img.y / 1000); }

  private startPlacedDrag(p: Placed, ptr: Phaser.Input.Pointer): void {
    if (this.drag.busy || !p.img.visible) return;
    audio.unlock();
    p.pulse?.stop(); p.img.setAlpha(1).clearTint();
    const kids = p.def.hosts ? [...this.placed.values()].filter(q => q.hostUid === p.uid).map(q => ({ p: q, bx: q.img.x, by: q.img.y })) : undefined;
    this.drag.begin(p.img, { kind: 'placed', uid: p.uid, img: p.img, homeX: p.img.x, homeY: p.img.y, kids }, ptr, PLACE_SCALE);
    this.showDragLabel(p.def, p.img.x, p.img.y);
  }

  private onTap(d: DragData): void {
    this.hideDragLabel();
    if (d.kind === 'tray') { d.img.destroy(); d.icon?.setAlpha(1); return; }
    const p = this.placed.get(d.uid)!;
    if (p.hostUid) this.tweens.add({ targets: p.img, y: p.img.y - 3, yoyo: true, duration: 70 });
    else if (p.def.altSprite) { p.alt = !p.alt; p.img.setTexture(p.alt ? p.def.altSprite : p.def.sprite); }
    else { p.angle = (p.angle + 90) % 360; p.img.setAngle(p.angle); }
    audio.place(p.def.material);
    this.revalidateAll();
    this.save();
  }

  private onDrop(d: DragData, x: number, y: number): void {
    this.hideDragLabel();
    const def = this.defOf(d.uid);
    const res = this.resolve(def, x, y, d.uid);
    if ('reject' in res) {
      this.toast(res.reject); audio.error(); this.buzz(18);
      this.tweens.add({
        targets: d.img, x: d.homeX, y: d.homeY, scale: PLACE_SCALE, duration: 170,
        onComplete: () => {
          if (d.kind === 'tray') { d.img.destroy(); d.icon?.setAlpha(1); }
          else this.settle(this.placed.get(d.uid)!);
          d.kids?.forEach(k => { k.p.img.setPosition(k.bx, k.by); this.settle(k.p); });
          this.revalidateAll();
        }
      });
      return;
    }
    let p = this.placed.get(d.uid);
    if (d.kind === 'tray') {
      p = this.makePlaced(d.uid, d.img, 0, false);
      this.remaining.forEach(l => { const i = l.indexOf(d.uid); if (i >= 0) l.splice(i, 1); });
      this.updateBoxes(); this.renderTray();
    }
    p!.hostUid = res.hostUid; p!.slot = res.slot;
    const dx = res.x - d.homeX, dy = res.y - d.homeY;
    d.kids?.forEach(k => { k.p.img.setPosition(k.bx + dx, k.by + dy); this.settle(k.p); });
    p!.img.setPosition(res.x, res.y).setScale(PLACE_SCALE);
    this.settle(p!);
    this.tweens.add({ targets: p!.img, scaleY: PLACE_SCALE * 0.85, duration: 60, yoyo: true });
    this.revalidateAll();
    audio.place(def.material);
    this.buzz(res.ok ? 8 : 20);
    if (res.ok && def.message) this.floatMsg(res.x, res.y, def.message);
    else if (!res.ok) { this.toast(res.msg); audio.error(); }
    this.updateProgress();
    this.save();
    this.checkComplete();
  }

  /** Recalcula la validez de todos los objetos según su posición actual. */
  private revalidateAll(): void {
    const list = [...this.placed.values()].sort((a, b) => Number(!!b.def.hosts) - Number(!!a.def.hosts));
    list.forEach(p => {
      const z = this.validator.zoneAt(p.img.x, p.img.y, this.hostZones(p.uid));
      this.mark(p, !!z && this.validator.evaluate(p.def, z).ok);
    });
  }

  private mark(p: Placed, ok: boolean): void {
    p.ok = ok;
    p.pulse?.stop(); p.pulse = undefined;
    if (ok) p.img.clearTint().setAlpha(1);
    else {
      p.img.setTint(0xff9a9a).setAlpha(1);
      p.pulse = this.tweens.add({ targets: p.img, alpha: 0.55, yoyo: true, repeat: -1, duration: 420 });
    }
  }

  private checkComplete(): void {
    if (this.done || this.drag.busy || this.placed.size === 0) return;
    let left = 0;
    this.remaining.forEach(l => { left += l.length; });
    if (left > 0 || [...this.placed.values()].some(p => !p.ok)) return;
    this.done = true;
    SaveManager.complete(this.level.id);
    audio.victoria();
    this.buzz([20, 40, 30]);
    this.celebrate();
    this.toast('¡Todo en su sitio!', 1600);
    this.time.delayedCall(1100, () => this.scene.launch('Polaroid', { levelId: this.level.id }));
  }

  /** Confeti pixelero al completar el nivel. */
  private celebrate(): void {
    const colors = [COLORS.mint, COLORS.pink, COLORS.blue, 0xf5d77e, COLORS.terra];
    for (let i = 0; i < 22; i++) {
      const r = this.add.rectangle(GAME_W / 2, GAME_H / 2 - 30, 2, 2, colors[i % colors.length])
        .setDepth(150).setAngle(Phaser.Math.Between(0, 45));
      const dx = Phaser.Math.Between(-70, 70);
      const dy = Phaser.Math.Between(-60, 10);
      this.tweens.add({
        targets: r, x: GAME_W / 2 + dx, y: GAME_H / 2 - 30 + dy, angle: Phaser.Math.Between(180, 540),
        alpha: 0, duration: Phaser.Math.Between(650, 1050), ease: 'Cubic.easeOut', onComplete: () => r.destroy()
      });
    }
  }

  // ---------- Persistencia ----------
  private save(): void {
    const items: Record<string, SavedItem> = {};
    this.placed.forEach(p => { items[p.uid] = { x: p.img.x, y: p.img.y, angle: p.angle, alt: p.alt, hostUid: p.hostUid, slot: p.slot }; });
    const doors: Record<string, boolean> = {};
    this.doors.forEach((d, id) => { doors[id] = d.open; });
    SaveManager.saveLevel(this.level.id, { items, doors });
  }

  private restore(): void {
    const s = SaveManager.getLevel(this.level.id);
    if (s) {
      Object.entries(s.items).forEach(([uid, it]) => {
        if (!this.defs.has(uid.split('#')[0])) return;
        this.remaining.forEach(l => { const i = l.indexOf(uid); if (i >= 0) l.splice(i, 1); });
        const p = this.makePlaced(uid, this.add.image(it.x, it.y, this.defOf(uid).sprite), it.angle, it.alt);
        p.hostUid = it.hostUid; p.slot = it.slot;
        this.settle(p);
      });
    }
    this.revalidateAll();
    this.doors.forEach((_, id) => this.setDoor(id, s?.doors[id] ?? false, false));
  }
}
