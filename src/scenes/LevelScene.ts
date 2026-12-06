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

// Paleta de muebles: 3-4 tonos por material para dar volumen sin salir del pastel.
const WOOD = { base: 0xd2a577, light: 0xebc79d, mid: 0xb5805a, dark: 0x9b6b45, deep: 0x6b4a33, grain: 0xb5805a };
const METAL = { base: 0x8fb8d4, light: 0xb7d9ec, mid: 0x9cc7e8, dark: 0x4b6f8f, deep: 0x35505f, panel: 0x6f8fa5, back: 0x7fa8bd };
const FLOOR = { base: 0xdccfb4, a: 0xd8c59e, b: 0xceba91, seam: 0xa89873, baseboard: 0x8a7458, baseLight: 0xe8d7b4, baseDark: 0x6f5c45 };
const INK = 0x4b4453;

interface Placed {
  uid: string; def: ItemDef; img: Phaser.GameObjects.Image; ok: boolean;
  angle: number; alt: boolean; hostUid?: string; slot?: number; pulse?: Phaser.Tweens.Tween;
  shadow?: Phaser.GameObjects.Ellipse;
}
interface DragData {
  kind: 'tray' | 'placed'; uid: string; img: Phaser.GameObjects.Image; homeX: number; homeY: number;
  icon?: Phaser.GameObjects.Image; kids?: { p: Placed; bx: number; by: number }[];
}
interface Door {
  img: Phaser.GameObjects.Image; hint: Phaser.GameObjects.Text;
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
    this.level.zones.forEach(z => this.drawZoneBase(z));
    this.level.zones.forEach(z => {
      this.drawZoneArt(z);
      this.drawZoneLabel(z);
      if (z.door) this.makeDoor(z);
    });
  }

  private drawZoneBase(z: ZoneDef): void {
    const s = ZSTYLE[z.type];
    if (z.type !== 'piso') {
      this.add.rectangle(z.x + 2, z.y + 2, z.w, z.h, INK, 0.08)
        .setOrigin(0).setDepth(0.8);
    }
    this.add.rectangle(z.x, z.y, z.w, z.h, s.fill).setOrigin(0).setDepth(1);
  }

  private drawZoneLabel(z: ZoneDef): void {
    const door = !!z.door;
    const x = z.x + (door ? 12 : 3);
    const yOff = z.type === 'mesada' || z.type === 'escritorio_personal' || z.type === 'piso' ? 5 : 2;
    this.add.text(x, z.y + yOff, z.label, textStyle(door ? '#eaf6ff' : '#4b4453', 10))
      .setDepth(2);
  }

  private drawZoneArt(z: ZoneDef): void {
    switch (z.type) {
      case 'repisa_alta': this.drawShelf(z); break;
      case 'gabinete_interno': this.drawCabinet(z); break;
      case 'escritorio_personal': this.drawDesk(z); break;
      case 'piso': this.drawFloor(z); break;
      case 'mesada': this.drawBench(z); break;
      default: break;
    }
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

  /** Estante de madera con balda gruesa, veta y soportes en L. */
  private drawShelf(z: ZoneDef): void {
    const g = this.add.graphics().setDepth(1.3);
    // Panel de fondo cálido para separar el estante de la pared.
    g.fillStyle(0xf3e2c8, 0.92).fillRect(z.x, z.y, z.w, z.h);
    // Juntas verticales del fondo de madera.
    for (let x = z.x + 24; x < z.x + z.w - 8; x += 26) {
      g.fillStyle(0xdcc7a8, 0.55).fillRect(x, z.y + 4, 1, z.h - 12);
    }
    g.fillStyle(0xdcc7a8, 0.35).fillRect(z.x + 1, z.y + 4, 1, z.h - 12);
    g.fillStyle(0xffffff, 0.25).fillRect(z.x + 2, z.y + 4, 1, z.h - 12);
    g.fillStyle(INK, 0.06).fillRect(z.x, z.y, z.w, 3);
    g.fillStyle(0xffffff, 0.4).fillRect(z.x, z.y + 3, z.w, 1);

    const py = z.y + z.h - 7;
    // Balda: canto oscuro, madera y brillo superior.
    g.fillStyle(WOOD.deep, 1).fillRect(z.x, py, z.w, 7);
    g.fillStyle(WOOD.base, 1).fillRect(z.x, py, z.w, 5);
    g.fillStyle(WOOD.light, 1).fillRect(z.x, py, z.w, 1);
    g.fillStyle(WOOD.grain, 1).fillRect(z.x, py + 4, z.w, 1);
    for (let x = z.x + 6; x < z.x + z.w - 4; x += 15) {
      g.fillStyle(WOOD.grain, 0.65).fillRect(x, py + 2, 6, 1);
    }
    g.fillStyle(WOOD.deep, 1).fillRect(z.x, py, 2, 7);
    g.fillStyle(WOOD.deep, 1).fillRect(z.x + z.w - 2, py, 2, 7);

    // Soportes en L debajo de la balda.
    for (let x = z.x + 14; x < z.x + z.w - 8; x += 36) {
      g.fillStyle(WOOD.deep, 1).fillRect(x, py + 5, 2, 7);
      g.fillStyle(WOOD.grain, 1).fillRect(x + 2, py + 5, 2, 2);
      g.fillStyle(WOOD.dark, 1).fillRect(x + 2, py + 7, 2, 5);
    }
    g.fillStyle(INK, 0.07).fillRect(z.x + 2, py + 10, z.w - 4, 2);
  }

  /** Mesada de laboratorio con canto frontal y veta. */
  private drawBench(z: ZoneDef): void {
    const g = this.add.graphics().setDepth(1.3);
    g.fillStyle(0xd9b183, 1).fillRect(z.x, z.y, z.w, z.h);
    g.fillStyle(WOOD.dark, 1).fillRect(z.x, z.y, z.w, 3);
    g.fillStyle(WOOD.light, 0.75).fillRect(z.x, z.y, z.w, 1);
    g.fillStyle(WOOD.light, 0.45).fillRect(z.x, z.y + 3, 2, z.h - 3);
    g.fillStyle(WOOD.dark, 0.55).fillRect(z.x + z.w - 2, z.y + 3, 2, z.h - 3);

    g.lineStyle(1, WOOD.grain, 0.3);
    for (let y = z.y + 9; y < z.y + z.h - 6; y += 10) {
      g.beginPath(); g.moveTo(z.x + 3, y); g.lineTo(z.x + z.w - 3, y); g.strokePath();
    }
    g.fillStyle(WOOD.dark, 1).fillRect(z.x, z.y + z.h - 5, z.w, 5);
    g.fillStyle(WOOD.light, 0.65).fillRect(z.x, z.y + z.h - 5, z.w, 1);
    g.fillStyle(WOOD.deep, 1).fillRect(z.x, z.y + z.h - 1, z.w, 1);
    g.fillStyle(INK, 0.12).fillRect(z.x + 2, z.y + z.h + 1, z.w - 4, 3);
  }

  /** Escritorio de madera con canto, cajón y tapete. */
  private drawDesk(z: ZoneDef): void {
    const g = this.add.graphics().setDepth(1.3);
    g.fillStyle(WOOD.base, 1).fillRect(z.x, z.y, z.w, z.h);
    g.fillStyle(WOOD.dark, 1).fillRect(z.x, z.y, z.w, 3);
    g.fillStyle(WOOD.light, 0.8).fillRect(z.x, z.y, z.w, 1);
    g.fillStyle(WOOD.light, 0.5).fillRect(z.x, z.y + 3, 2, z.h - 4);
    g.fillStyle(WOOD.dark, 0.6).fillRect(z.x + z.w - 2, z.y + 3, 2, z.h - 4);

    g.lineStyle(1, WOOD.grain, 0.32);
    for (let y = z.y + 20; y < z.y + z.h - 8; y += 12) {
      g.beginPath(); g.moveTo(z.x + 3, y); g.lineTo(z.x + z.w - 3, y); g.strokePath();
    }

    // Tapete de escritorio con doble pespunte.
    const mw = Math.min(38, z.w - 16), mh = 25;
    const mx = z.x + 8, my = z.y + 18;
    g.fillStyle(0xf2a7b8, 0.42).fillRect(mx, my, mw, mh);
    g.lineStyle(1, 0xd98aa0, 0.75); g.strokeRect(mx, my, mw, mh);
    g.lineStyle(1, 0xffffff, 0.35); g.strokeRect(mx + 2, my + 2, mw - 4, mh - 4);
    g.fillStyle(0xffffff, 0.2).fillRect(mx + 2, my + 2, mw - 4, 2);
    // Cuadrícula sutil del tapete.
    g.lineStyle(1, 0xffffff, 0.18);
    for (let x = mx + 7; x < mx + mw - 4; x += 6) {
      g.beginPath(); g.moveTo(x, my + 5); g.lineTo(x, my + mh - 4); g.strokePath();
    }
    for (let y = my + 7; y < my + mh - 4; y += 6) {
      g.beginPath(); g.moveTo(mx + 5, y); g.lineTo(mx + mw - 4, y); g.strokePath();
    }

    // Lámpara de escritorio en la esquina.
    const lx = z.x + z.w - 18, ly = z.y + 27;
    g.fillStyle(0xf5d77e, 0.16).fillCircle(lx + 4, ly + 12, 7);
    g.fillStyle(WOOD.deep, 1).fillRect(lx, ly + 20, 10, 2);
    g.fillStyle(METAL.dark, 1).fillRect(lx + 4, ly + 12, 2, 8);
    g.fillStyle(METAL.dark, 1).fillTriangle(lx - 2, ly + 12, lx + 10, ly + 12, lx + 4, ly + 5);
    g.fillStyle(0xf5d77e, 1).fillTriangle(lx, ly + 11, lx + 8, ly + 11, lx + 4, ly + 7);
    g.fillStyle(0xffffff, 0.6).fillRect(lx + 3, ly + 8, 2, 2);

    // Canto frontal y cajón.
    g.fillStyle(WOOD.dark, 1).fillRect(z.x, z.y + z.h - 6, z.w, 6);
    g.fillStyle(WOOD.light, 0.6).fillRect(z.x, z.y + z.h - 6, z.w, 1);
    g.fillStyle(WOOD.deep, 1).fillRect(z.x, z.y + z.h - 1, z.w, 1);
    const dw = Math.min(34, z.w - 22);
    const dx = z.x + (z.w - dw) / 2;
    g.fillStyle(WOOD.base, 1).fillRect(dx, z.y + z.h - 9, dw, 4);
    g.fillStyle(WOOD.deep, 1).fillRect(dx + dw / 2 - 3, z.y + z.h - 7, 6, 1);
    g.fillStyle(INK, 0.12).fillRect(z.x + 2, z.y + z.h + 1, z.w - 4, 3);
  }

  /** Suelo de tablones con zócalo y alfombra pixelada. */
  private drawFloor(z: ZoneDef): void {
    const g = this.add.graphics().setDepth(1.2);
    const rowH = 6;
    for (let row = 0; row * rowH < z.h; row++) {
      const y = z.y + row * rowH;
      const h = Math.min(rowH, z.h - row * rowH);
      g.fillStyle(row % 2 ? FLOOR.a : FLOOR.b, 1).fillRect(z.x, y, z.w, h);
      g.fillStyle(FLOOR.seam, 0.5).fillRect(z.x, y + h - 1, z.w, 1);
      const off = (row % 2) * 18;
      for (let x = z.x + off + 6; x < z.x + z.w; x += 36) {
        g.fillStyle(FLOOR.seam, 0.32).fillRect(x, y, 1, h);
      }
      g.fillStyle(0xb9a57c, 0.45).fillRect(z.x + 6 + (row % 3) * 9, y + 2, 8, 1);
    }
    // Zócalo contra la pared.
    g.fillStyle(FLOOR.baseboard, 1).fillRect(z.x, z.y, z.w, 2);
    g.fillStyle(FLOOR.baseLight, 1).fillRect(z.x, z.y + 2, z.w, 2);
    g.fillStyle(FLOOR.baseDark, 0.4).fillRect(z.x, z.y + 4, z.w, 1);
    g.fillStyle(INK, 0.08).fillRect(z.x, z.y, z.w, 6);

    if (z.h >= 20) {
      const rw = Math.min(78, z.w * 0.52), rh = Math.min(16, z.h - 8);
      const cx = z.x + z.w / 2, cy = z.y + z.h / 2 + 3;
      this.add.rectangle(cx + 1, cy + 1, rw + 2, rh + 2, INK, 0.14).setDepth(1.4);
      this.add.rectangle(cx, cy, rw, rh, 0xeaa6b6).setStrokeStyle(1, 0xb96f82).setDepth(1.45);
      this.add.rectangle(cx, cy, rw - 6, rh - 6, 0xf6c6d0).setStrokeStyle(1, 0xd98aa0).setDepth(1.5);
      const rg = this.add.graphics().setDepth(1.55);
      rg.fillStyle(0xfff3e2, 0.9);
      for (let x = cx - rw / 2 + 7; x <= cx + rw / 2 - 7; x += 9) {
        rg.fillRect(x, cy - 2, 2, 2);
        rg.fillRect(x, cy + 2, 2, 2);
      }
      rg.fillStyle(0xfff3e2, 0.75);
      for (let x = cx - rw / 2 + 3; x < cx + rw / 2 - 3; x += 4) {
        rg.fillRect(x, cy - rh / 2 - 1, 1, 1);
        rg.fillRect(x, cy + rh / 2, 1, 1);
      }
    }
  }

  /** Interior del casillero: marco grueso, fondo con profundidad y balda. */
  private drawCabinet(z: ZoneDef): void {
    const g = this.add.graphics().setDepth(1.3);
    g.fillStyle(METAL.deep, 1).fillRect(z.x, z.y, z.w, z.h);
    g.fillStyle(METAL.panel, 1).fillRect(z.x + 2, z.y + 2, z.w - 4, z.h - 4);
    g.fillStyle(METAL.light, 0.3).fillRect(z.x + 2, z.y + 2, 2, z.h - 4);
    g.fillStyle(METAL.deep, 0.55).fillRect(z.x + z.w - 4, z.y + 2, 2, z.h - 4);
    g.fillStyle(METAL.deep, 0.45).fillRect(z.x + 4, z.y + 3, z.w - 8, 5);
    g.fillStyle(METAL.back, 1).fillRect(z.x + 5, z.y + 7, z.w - 10, z.h - 13);
    g.lineStyle(1, METAL.dark, 0.55).strokeRect(z.x + 5, z.y + 7, z.w - 10, z.h - 13);

    g.lineStyle(1, METAL.dark, 0.18);
    for (let x = z.x + 8; x < z.x + z.w - 8; x += 5) {
      g.beginPath(); g.moveTo(x, z.y + 8); g.lineTo(x, z.y + z.h - 7); g.strokePath();
    }

    // Balda interior.
    const sy = z.y + z.h * 0.55;
    g.fillStyle(METAL.light, 1).fillRect(z.x + 4, sy, z.w - 8, 2);
    g.fillStyle(METAL.dark, 1).fillRect(z.x + 4, sy + 2, z.w - 8, 1);
    g.fillStyle(METAL.deep, 0.35).fillRect(z.x + 4, sy + 3, z.w - 8, 2);
    g.fillStyle(METAL.deep, 0.4).fillRect(z.x + 3, z.y + z.h - 7, z.w - 6, 4);
  }



  private makeDoor(z: ZoneDef): void {
    const key = `door-${this.level.id}-${z.id}-${z.w}x${z.h}`;
    this.ensureDoorTexture(key, z.w, z.h);
    const img = this.add.image(z.x, z.y, key).setOrigin(0).setDepth(50)
      .setInteractive({ useHandCursor: true });
    const hint = this.add.text(z.x + z.w / 2, z.y + z.h / 2 - 14, 'toca para abrir',
      textStyle('#2f4f66', 10)).setOrigin(0.5).setDepth(51);
    const label = this.add.text(z.x + z.w / 2, z.y + 5, z.label, textStyle('#33556f', 10))
      .setOrigin(0.5, 0).setDepth(51.5);
    this.doors.set(z.id, { img, hint, label, zone: z, open: false });
    img.on('pointerdown', () => {
      if (!this.drag.busy) {
        audio.unlock();
        this.setDoor(z.id, !this.doors.get(z.id)!.open, true);
        this.save();
      }
    });
  }

  /** Textura de puerta metálica con bisagras, manija y placa de rótulo. */
  private ensureDoorTexture(key: string, w: number, h: number): void {
    if (this.textures.exists(key)) return;
    const tex = this.textures.createCanvas(key, w, h);
    if (!tex) return;
    const ctx = tex.getContext();
    const px = (x: number, y: number, ww: number, hh: number, color: string) => {
      ctx.fillStyle = color; ctx.fillRect(x, y, ww, hh);
    };

    px(0, 0, w, h, '#4b6f8f');
    px(1, 1, w - 2, h - 2, '#8fb8d4');
    px(1, 1, w - 2, 1, '#b7d9ec');
    px(1, h - 2, w - 2, 1, '#6f9cbb');
    px(w - 2, 1, 1, h - 2, '#35505f');

    // Panel hundido.
    const px0 = 6, py0 = 20, pw = w - 12, ph = h - 28;
    px(px0, py0, pw, ph, '#9cc7e8');
    px(px0, py0, pw, 1, '#cfe8f5');
    px(px0, py0, 1, ph, '#cfe8f5');
    px(px0, py0 + ph - 1, pw, 1, '#6f9cbb');
    px(px0 + pw - 1, py0, 1, ph, '#35505f');

    // Vetas verticales sutiles del metal.
    ctx.globalAlpha = 0.16;
    for (let x = 3; x < w - 3; x += 5) px(x, 2, 1, h - 4, '#35505f');
    ctx.globalAlpha = 1;

    // Línea de apoyo del rótulo (el texto se dibuja encima).
    px(8, 17, w - 16, 1, '#6f9cbb');

    // Manija y bisagras.
    const hx = w - 12, hy = Math.round(h / 2) - 5;
    px(hx, hy, 4, 10, '#4b6f8f');
    px(hx + 1, hy + 1, 2, 8, '#f6efdc');
    px(hx + 1, hy + 1, 1, 8, '#ffffff');
    px(2, Math.round(h * 0.2), 2, 6, '#35505f');
    px(2, Math.round(h * 0.72), 2, 6, '#35505f');

    // Rejillas inferiores.
    ctx.globalAlpha = 0.5;
    for (let i = 0; i < 3; i++) px(8, h - 13 + i * 2, Math.min(20, w - 16), 1, '#6f9cbb');
    ctx.globalAlpha = 1;
    tex.refresh();
  }

  private setDoor(id: string, open: boolean, animate: boolean): void {
    const d = this.doors.get(id)!;
    d.open = open;
    const apply = (t: number) => {
      const closed = t > 0.5;
      d.img.scaleX = t;
      d.hint.setVisible(closed);
      d.label.setVisible(closed);
    };
    const target = open ? 0.12 : 1;
    if (animate) {
      audio.cajon();
      this.tweens.addCounter({ from: open ? 1 : 0.12, to: target, duration: 180, onUpdate: tw => apply(tw.getValue() ?? target) });
    } else apply(target);
    const r = new Phaser.Geom.Rectangle(d.zone.x, d.zone.y, d.zone.w, d.zone.h);
    this.placed.forEach(p => {
      if (r.contains(p.img.x, p.img.y)) {
        p.img.setVisible(open);
        p.shadow?.setVisible(open);
        if (p.img.input) p.img.input.enabled = open;
      }
    });
  }

  private drawBoxes(): void {
    this.add.rectangle(0, 258, GAME_W, 62, COLORS.panel).setOrigin(0).setDepth(1);
    this.add.rectangle(0, 258, GAME_W, 1, COLORS.ink, 0.4).setOrigin(0).setDepth(2);
    this.trayHint = this.add.text(GAME_W / 2, 288, '', { ...textStyle('#4b4453', 10), align: 'center' }).setOrigin(0.5).setDepth(3);
    this.level.boxes.forEach(b => {
      const img = this.add.image(b.x, b.y, 'caja_cerrada').setDepth(5).setInteractive({ useHandCursor: true });
      img.on('pointerdown', () => this.openBox(b.id));
      const label = this.add.text(b.x, b.y + 11, '', textStyle('#4b4453', 10)).setOrigin(0.5, 0).setDepth(5);
      this.boxes.set(b.id, { img, label });
    });
  }

  private drawHud(): void {
    this.add.rectangle(0, 0, GAME_W, 18, COLORS.mint).setOrigin(0).setDepth(60);
    const btn = (x: number, label: string, fn: () => void, ox = 0) => {
      const t = this.add.text(x, 9, label, { ...textStyle('#4b4453', 10, true), padding: { x: 4, y: 2 } })
        .setOrigin(ox, 0.5).setDepth(61).setInteractive({ useHandCursor: true });
      t.on('pointerdown', () => { if (!this.drag.busy) { audio.unlock(); fn(); } });
      return t;
    };
    btn(2, '< Menu', () => this.scene.start('Menu'));
    this.progressText = this.add.text(GAME_W / 2, 9, `Nivel ${this.level.id}`, textStyle('#4b4453', 10))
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
    const t = this.add.text(GAME_W / 2, 34, msg, { ...textStyle('#fffaf0', 10), align: 'center', wordWrap: { width: 150 }, backgroundColor: bg, padding: { x: 5, y: 4 } })
      .setOrigin(0.5, 0).setDepth(200);
    this.tweens.add({ targets: t, alpha: 0, delay: ms, duration: 300, onComplete: () => t.destroy() });
    this.toastObj = t;
  }

  private floatMsg(x: number, y: number, msg: string): void {
    const t = this.add.text(Phaser.Math.Clamp(x, 70, 110), Math.max(y - 26, 42), msg,
      { ...textStyle('#fffaf0', 10), align: 'center', wordWrap: { width: 132 }, backgroundColor: '#d98aa0', padding: { x: 5, y: 4 } })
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
      ...textStyle('#4b4453', 10), backgroundColor: '#fff8e7ee', padding: { x: 4, y: 2 }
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
    p.shadow = this.add.ellipse(0, 0, 1, 1, 0x2e2a36, 0.18).setDepth(9.5);
    this.placed.set(uid, p);
    this.updateItemShadow(p);
    return p;
  }

  private settle(p: Placed): void {
    p.img.setDepth(10 + p.img.y / 1000);
    this.updateItemShadow(p);
  }

  /** Sombra de contacto que asienta cada objeto sobre el mueble. */
  private updateItemShadow(p: Placed): void {
    if (!p.shadow) return;
    const a = Phaser.Math.DegToRad(p.img.angle);
    const c = Math.abs(Math.cos(a)), s = Math.abs(Math.sin(a));
    const bw = p.img.displayWidth * c + p.img.displayHeight * s;
    const bh = p.img.displayWidth * s + p.img.displayHeight * c;
    p.shadow.setDisplaySize(Math.max(8, bw * 0.62), Math.max(3, bh * 0.14));
    p.shadow.setPosition(p.img.x, p.img.y + bh / 2 - 1);
    p.shadow.setVisible(p.img.visible);
  }

  private startPlacedDrag(p: Placed, ptr: Phaser.Input.Pointer): void {
    if (this.drag.busy || !p.img.visible) return;
    audio.unlock();
    p.pulse?.stop(); p.img.setAlpha(1).clearTint();
    p.shadow?.setVisible(false);
    const kids = p.def.hosts ? [...this.placed.values()].filter(q => q.hostUid === p.uid).map(q => ({ p: q, bx: q.img.x, by: q.img.y })) : undefined;
    kids?.forEach(k => k.p.shadow?.setVisible(false));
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
    this.updateItemShadow(p);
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
