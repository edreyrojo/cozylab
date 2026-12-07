import Phaser from 'phaser';
import { COLORS, GAME_W, GAME_H, RENDER_SCALE, textStyle } from '../config/gameConfig';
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
  tablero: { fill: 0xd9a066, line: 0x7d5133 },
  pizarron: { fill: 0x7d5133, line: 0xb5835a },
  vitrina: { fill: 0xf7f3e9, line: 0x8fa1ad },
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
  img: Phaser.GameObjects.Image; zone: ZoneDef; open: boolean;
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
  private boxKeys = { closed: 'caja_cerrada', open: 'caja_abierta' };
  private done = false;
  private resetArmed = false;
  private tutorialStep = 0; // 0 = apagado, 1 = abrir caja, 2 = arrastrar, 3 = girar
  private tutorialCard?: Phaser.GameObjects.Container;
  private tutorialText?: Phaser.GameObjects.Text;
  private tutorialStepText?: Phaser.GameObjects.Text;
  private tutorialRing?: Phaser.GameObjects.Ellipse;
  private tutorialPlacedUid?: string;

  constructor() { super('Level'); }

  init(data: { levelId: number }): void {
    this.level = LEVELS.find(l => l.id === data.levelId)!;
    this.defs = new Map(); this.remaining = new Map(); this.boxes = new Map(); this.placed = new Map();
    this.doors = new Map(); this.curBox = undefined; this.trayIcons = []; this.toastObj = undefined;
    this.dragLabel = undefined; this.progressText = undefined;
    this.done = false; this.resetArmed = false;
    this.tutorialStep = 0; this.tutorialCard = undefined; this.tutorialText = undefined;
    this.tutorialStepText = undefined; this.tutorialRing = undefined; this.tutorialPlacedUid = undefined;
  }

  create(): void {
    this.cameras.main.setZoom(RENDER_SCALE).centerOn(GAME_W / 2, GAME_H / 2);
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
    const showTutorial = this.level.id === 1 && SaveManager.shouldShowTutorial;
    if (!this.placed.size) {
      this.time.delayedCall(2800, () => {
        if (!this.placed.size && this.tutorialStep === 0) {
          this.toast('Abre una caja y arrastra los objetos. Toca las puertas para abrirlas.', 3800);
        }
      });
    }
    if (showTutorial) this.time.delayedCall(600, () => this.startTutorial());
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
    if (this.level.id === 1) this.drawWindow();
    this.level.zones.forEach(z => this.drawZoneBase(z));
    this.level.zones.forEach(z => {
      this.drawZoneArt(z);
      if (z.door) this.makeDoor(z);
    });
  }

  private drawZoneBase(z: ZoneDef): void {
    const s = ZSTYLE[z.type];
    if (z.type !== 'piso') {
      this.add.rectangle(z.x + 2, z.y + 2, z.w, z.h, INK, 0.08)
        .setOrigin(0).setDepth(0.8);
    }
    // Ventanas y repisas flotantes: la pared se ve detrás.
    if (!((this.level.id === 1 || this.level.id === 2 || this.level.id === 4 || this.level.id === 5) && z.type === 'repisa_alta')) {
      this.add.rectangle(z.x, z.y, z.w, z.h, s.fill).setOrigin(0).setDepth(1);
    }
  }

  private drawZoneArt(z: ZoneDef): void {
    switch (z.type) {
      case 'repisa_alta': this.drawShelf(z); break;
      case 'gabinete_interno': this.drawCabinet(z); break;
      case 'escritorio_personal': this.drawDesk(z); break;
      case 'tablero': this.drawCorkBoard(z); break;
      case 'pizarron': this.drawChalkTray(z); break;
      case 'vitrina': this.drawVitrina(z); break;
      case 'piso': this.drawFloor(z); break;
      case 'mesada': this.drawBench(z); break;
      default: break;
    }
  }

  /** Línea del piso del nivel, para que patas y bases se apoyen ahí. */
  private floorY(): number {
    const piso = this.level.zones.find(z => z.type === 'piso');
    // Los muebles se apoyan delante del zócalo, sobre los tablones.
    return piso ? piso.y + 5 : GAME_H - 100;
  }

  /** Detalles decorativos que hacen que el cuarto se sienta habitado. */
  private drawAmbience(): void {
    if (this.level.id === 2) { this.drawTileWall(); return; }
    if (this.level.id === 3) { this.drawClassroomDecor(); return; }
    if (this.level.id === 4) { this.drawModernLabWall(); return; }
    if (this.level.id === 5) { this.drawLuminousLabWall(); return; }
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

  /** Pared moderna blanca/gris azulado del laboratorio de maestría. */
  private drawModernLabWall(): void {
    const g = this.add.graphics().setDepth(0);
    g.fillStyle(0xedf2f4, 1).fillRect(0, 20, GAME_W, 170);
    g.lineStyle(1, 0xd3dce0, 0.65);
    for (let x = 30; x < GAME_W; x += 36) {
      g.beginPath(); g.moveTo(x, 22); g.lineTo(x, 188); g.strokePath();
    }
    for (let y = 56; y < 190; y += 38) {
      g.beginPath(); g.moveTo(0, y); g.lineTo(GAME_W, y); g.strokePath();
    }
    g.fillStyle(0xb8c7cf, 0.3).fillRect(0, 168, GAME_W, 22);
    g.fillStyle(0x84c7ae, 0.7).fillRect(0, 166, GAME_W, 2);
    g.fillStyle(0xffffff, 0.3).fillRect(0, 168, GAME_W, 1);
  }

  /** Pared luminosa y cálida del laboratorio propio. */
  private drawLuminousLabWall(): void {
    const g = this.add.graphics().setDepth(0);
    g.fillStyle(0xf7f3e9, 1).fillRect(0, 20, GAME_W, 170);
    g.fillStyle(0xf1e8d8, 0.65).fillRect(0, 120, GAME_W, 70);
    g.lineStyle(1, 0xe4d8c4, 0.55);
    for (let x = 26; x < GAME_W; x += 38) {
      g.beginPath(); g.moveTo(x, 22); g.lineTo(x, 188); g.strokePath();
    }
    g.fillStyle(0xf4d35e, 0.08).fillRect(4, 20, 150, 120);
    g.fillStyle(0x84c7ae, 0.55).fillRect(0, 166, GAME_W, 2);
    g.fillStyle(0xdfb48c, 0.35).fillRect(0, 168, GAME_W, 20);
  }

  /** Pared de azulejos blancos y menta del laboratorio universitario. */
  private drawTileWall(): void {
    const g = this.add.graphics().setDepth(0);
    const tile = 12;
    // Azulejos solo hasta la línea del piso; debajo queda la zona de cajas.
    for (let y = 20; y < 190; y += tile) {
      for (let x = 0; x < GAME_W; x += tile) {
        const alt = ((x / tile) + (y / tile)) % 2 === 0;
        g.fillStyle(alt ? 0xedf2f4 : 0xe3f0ec, 1).fillRect(x, y, tile, tile);
        g.lineStyle(1, 0xd3dce0, 0.55);
        g.strokeRect(x, y, tile, tile);
      }
    }
    g.fillStyle(COLORS.mintD, 0.3).fillRect(0, 20, GAME_W, 3);
  }

  /** Pizarrón verde con esquema de célula y ventana escolar. */
  private drawClassroomDecor(): void {
    const g = this.add.graphics().setDepth(0.6);
    // Pizarrón.
    const bx = 4, by = 24, bw = 120, bh = 50;
    g.fillStyle(INK, 0.1).fillRect(bx - 2, by - 2, bw + 4, bh + 4);
    g.fillStyle(0x7d5133, 1).fillRect(bx, by, bw, bh);
    g.fillStyle(0xb5835a, 1).fillRect(bx + 2, by + 2, bw - 4, bh - 4);
    g.fillStyle(0x4f7a5a, 1).fillRect(bx + 4, by + 4, bw - 8, bh - 8);
    g.fillStyle(0x3f6a4a, 0.45).fillRect(bx + 4, by + 4, bw - 8, 3);
    g.lineStyle(1, 0xf7f3e9, 0.8);
    g.strokeCircle(bx + 60, by + 25, 18);
    g.fillStyle(0xf7f3e9, 0.8).fillCircle(bx + 60, by + 25, 6);
    g.lineStyle(1, 0xf7f3e9, 0.65);
    g.strokeCircle(bx + 49, by + 18, 3);
    g.strokeCircle(bx + 72, by + 17, 2);
    g.strokeCircle(bx + 73, by + 32, 3);
    g.strokeCircle(bx + 48, by + 33, 2);
    g.beginPath(); g.moveTo(bx + 42, by + 40); g.lineTo(bx + 50, by + 36); g.strokePath();
    g.fillStyle(0xf7f3e9, 0.18).fillRect(bx + 8, by + 9, 18, 3);
    g.fillStyle(0xf7f3e9, 0.12).fillRect(bx + 84, by + 36, 26, 2);

    // Ventana escolar.
    const wx = 128, wy = 24, ww = 44, wh = 46;
    g.fillStyle(INK, 0.1).fillRect(wx - 2, wy - 2, ww + 4, wh + 4);
    g.fillStyle(0xbee9e8, 1).fillRect(wx, wy, ww, wh);
    g.fillStyle(0xd9f2f2, 0.8).fillRect(wx + 3, wy + 3, ww - 6, 14);
    g.fillStyle(0xf4d35e, 0.9).fillCircle(wx + 32, wy + 12, 4);
    g.fillStyle(0xffffff, 0.8).fillRect(wx + 8, wy + 14, 9, 2);
    g.lineStyle(3, 0xf7f3e9, 1); g.strokeRect(wx, wy, ww, wh);
    g.lineStyle(1, 0xb5835a, 1); g.strokeRect(wx + 1, wy + 1, ww - 2, wh - 2);
    g.fillStyle(0xf7f3e9, 1).fillRect(wx + Math.floor(ww / 2) - 1, wy, 2, wh);
    g.fillRect(wx, wy + Math.floor(wh / 2) - 1, ww, 2);
    g.fillStyle(0x7d5133, 1).fillRect(wx - 3, wy + wh, ww + 6, 3);
    g.fillStyle(0xdfb48c, 1).fillRect(wx - 3, wy + wh, ww + 6, 1);
  }

  /** Ventana soleada del cuarto infantil, a la derecha del escritorio. */
  private drawWindow(): void {
    const x = 124, y = 88, w = 48, h = 68;
    const g = this.add.graphics().setDepth(0.6);
    g.fillStyle(INK, 0.12).fillRect(x - 2, y - 2, w + 4, h + 4);
    g.fillStyle(0xbee9e8, 1).fillRect(x, y, w, h);
    g.fillStyle(0xd9f2f2, 0.75).fillRect(x + 3, y + 3, w - 6, 28);
    g.fillStyle(0xf4d35e, 1).fillCircle(x + 34, y + 18, 5);
    g.fillStyle(0xf4d35e, 0.2).fillCircle(x + 34, y + 18, 9);
    g.fillStyle(0xffffff, 0.8).fillRect(x + 9, y + 17, 10, 3);
    g.fillStyle(0xffffff, 0.8).fillRect(x + 12, y + 14, 6, 3);
    g.fillStyle(0xffffff, 0.6).fillRect(x + 30, y + 30, 9, 2);

    // Marco y cruceta.
    g.lineStyle(3, 0xf7f3e9, 1); g.strokeRect(x, y, w, h);
    g.lineStyle(1, 0xb5835a, 1); g.strokeRect(x + 1, y + 1, w - 2, h - 2);
    g.fillStyle(0xf7f3e9, 1).fillRect(x + Math.floor(w / 2) - 1, y, 2, h);
    g.fillRect(x, y + Math.floor(h / 2), w, 2);

    // Cortinas interiores.
    g.fillStyle(0xf2a6b3, 1).fillRect(x + 3, y + 3, 7, h - 6);
    g.fillStyle(0xd98a9c, 1).fillRect(x + 9, y + 3, 1, h - 6);
    g.fillStyle(0xf2a6b3, 1).fillRect(x + w - 10, y + 3, 7, h - 6);
    g.fillStyle(0xd98a9c, 1).fillRect(x + w - 10, y + 3, 1, h - 6);

    // Varilla y alféizar.
    g.fillStyle(0xb5835a, 1).fillRect(x - 3, y - 3, w + 6, 2);
    g.fillStyle(0x7d5133, 1).fillRect(x - 3, y - 3, 2, 2);
    g.fillRect(x + w + 1, y - 3, 2, 2);
    g.fillStyle(0x7d5133, 1).fillRect(x - 3, y + h, w + 6, 3);
    g.fillStyle(0xdfb48c, 1).fillRect(x - 3, y + h, w + 6, 1);

    // Luz cálida sobre la pared.
    g.fillStyle(0xf4d35e, 0.06).fillRect(x + 4, y + h + 4, w - 8, 30);
  }

  /** Tablero de corcho con marco de madera, chinchetas y textura. */
  private drawCorkBoard(z: ZoneDef): void {
    const g = this.add.graphics().setDepth(1.3);
    g.fillStyle(0x7d5133, 1).fillRect(z.x, z.y, z.w, z.h);
    g.fillStyle(0xdfb48c, 1).fillRect(z.x + 1, z.y + 1, z.w - 2, z.h - 2);
    g.fillStyle(0xd9a066, 1).fillRect(z.x + 4, z.y + 4, z.w - 8, z.h - 8);
    g.lineStyle(1, 0xb5835a, 0.8).strokeRect(z.x + 4, z.y + 4, z.w - 8, z.h - 8);

    g.fillStyle(0xb5835a, 0.45);
    for (let yy = z.y + 7; yy < z.y + z.h - 4; yy += 4) {
      for (let xx = z.x + 7 + (yy % 8 === 0 ? 2 : 0); xx < z.x + z.w - 4; xx += 5) {
        g.fillRect(xx, yy, 1, 1);
      }
    }

    const pins = [0xd85c5c, 0x5fa8d3, 0xf4d35e, 0x84c7ae];
    for (let i = 0; i < 4; i++) {
      const px = z.x + 9 + i * 9, py = z.y + 7 + (i % 2) * 4;
      g.fillStyle(0xffffff, 1).fillRect(px, py, 2, 2);
      g.fillStyle(pins[i], 1).fillRect(px + 1, py + 1, 1, 1);
    }
  }

  /** Vitrina de logros del laboratorio propio: estantes abiertos y luz cálida. */
  private drawVitrina(z: ZoneDef): void {
    const g = this.add.graphics().setDepth(1.3);
    const fy = this.floorY();

    g.fillStyle(INK, 0.1).fillRect(z.x + 2, z.y + 2, z.w, z.h);
    g.fillStyle(0x7d5133, 1).fillRect(z.x, z.y, z.w, z.h);
    g.fillStyle(0xf7f3e9, 1).fillRect(z.x + 2, z.y + 2, z.w - 4, z.h - 4);
    g.fillStyle(0xdff2f2, 1).fillRect(z.x + 4, z.y + 4, z.w - 8, z.h - 8);
    g.fillStyle(0xbee9e8, 0.3).fillRect(z.x + 4, z.y + 4, z.w - 8, 12);
    g.fillStyle(0xdfb48c, 1).fillRect(z.x + 1, z.y + 2, 2, z.h - 4);
    g.fillRect(z.x + z.w - 3, z.y + 2, 2, z.h - 4);

    for (const sy of [z.y + 26, z.y + 50]) {
      g.fillStyle(0xdfb48c, 1).fillRect(z.x + 4, sy, z.w - 8, 2);
      g.fillStyle(0x7d5133, 0.6).fillRect(z.x + 4, sy + 2, z.w - 8, 1);
    }
    g.fillStyle(0xf4d35e, 0.16).fillRect(z.x + 6, z.y + 5, z.w - 12, 6);
    g.fillStyle(0xffffff, 0.16).fillRect(z.x + 8, z.y + 7, 2, z.h - 14);
    g.fillStyle(0xffffff, 0.1).fillRect(z.x + z.w - 8, z.y + 7, 1, z.h - 14);

    if (fy > z.y + z.h) {
      const baseH = fy - (z.y + z.h);
      g.fillStyle(0x7d5133, 1).fillRect(z.x + 2, z.y + z.h, z.w - 4, baseH);
      g.fillStyle(0x5f3e2a, 1).fillRect(z.x + 2, z.y + z.h, z.w - 4, 1);
      g.fillStyle(0xdfb48c, 0.25).fillRect(z.x + 6, z.y + z.h + 2, 2, Math.max(1, baseH - 3));
      this.add.rectangle(z.x + z.w / 2, fy + 1, z.w * 0.8, 3, 0x2e2a36, 0.16).setDepth(1.25);
    }
  }

  /** Ventanal luminoso con alféizar para las plantas del laboratorio propio. */
  private drawWindowSill(z: ZoneDef): void {
    const g = this.add.graphics().setDepth(1.3);
    const wx = z.x, wy = z.y - 6, ww = z.w, wh = z.h - 2;

    g.fillStyle(0xbee9e8, 1).fillRect(wx, wy, ww, wh);
    g.fillStyle(0xd9f2f2, 0.8).fillRect(wx + 3, wy + 3, ww - 6, 12);
    g.fillStyle(0xf4d35e, 0.85).fillCircle(wx + ww - 22, wy + 10, 5);
    g.fillStyle(0xf4d35e, 0.16).fillCircle(wx + ww - 22, wy + 10, 11);
    g.fillStyle(0xffffff, 0.8).fillRect(wx + 14, wy + 10, 16, 2);
    g.fillStyle(0xffffff, 0.6).fillRect(wx + 52, wy + 18, 10, 2);
    g.fillStyle(0xffffff, 0.45).fillRect(wx + 90, wy + 8, 12, 2);

    g.lineStyle(3, 0xf7f3e9, 1); g.strokeRect(wx, wy, ww, wh);
    g.lineStyle(1, 0xb5835a, 1); g.strokeRect(wx + 1, wy + 1, ww - 2, wh - 2);
    g.fillStyle(0xf7f3e9, 1).fillRect(wx + Math.floor(ww / 2) - 1, wy, 2, wh);
    g.fillStyle(0xf7f3e9, 1).fillRect(wx, wy + Math.floor(wh / 2), ww, 2);

    g.fillStyle(0x7d5133, 1).fillRect(wx - 3, wy + wh, ww + 6, 4);
    g.fillStyle(0xdfb48c, 1).fillRect(wx - 3, wy + wh, ww + 6, 1);
    g.fillStyle(0xf4d35e, 0.06).fillRect(wx + 4, wy + wh + 5, ww - 8, 34);
  }

  /** Repisa del pizarrón: madera cálida, polvo de gis y borde frontal. */
  private drawChalkTray(z: ZoneDef): void {
    const g = this.add.graphics().setDepth(1.3);
    const backY = z.y + z.h - 16;
    const frontY = z.y + z.h - 8;
    const inset = 4;

    g.fillStyle(0x7d5133, 0.18).fillRect(z.x + 2, z.y + z.h - 3, z.w - 4, 4);
    g.fillStyle(0xdfb48c, 1);
    g.beginPath();
    g.moveTo(z.x + inset, backY);
    g.lineTo(z.x + z.w - inset, backY);
    g.lineTo(z.x + z.w, frontY);
    g.lineTo(z.x, frontY);
    g.closePath(); g.fillPath();
    g.lineStyle(1, 0xb5835a, 0.7);
    for (let i = 1; i <= 2; i++) {
      const t = i / 3;
      const yy = backY + (frontY - backY) * t;
      const pad = inset * (1 - t) + 6;
      g.beginPath(); g.moveTo(z.x + pad, yy); g.lineTo(z.x + z.w - pad, yy); g.strokePath();
    }
    g.lineStyle(1, 0x7d5133, 0.9);
    g.beginPath(); g.moveTo(z.x + inset, backY); g.lineTo(z.x, frontY); g.strokePath();
    g.beginPath(); g.moveTo(z.x + z.w - inset, backY); g.lineTo(z.x + z.w, frontY); g.strokePath();
    g.fillStyle(0x7d5133, 1).fillTriangle(z.x, backY, z.x + inset, backY, z.x, frontY);
    g.fillStyle(0x7d5133, 1).fillTriangle(z.x + z.w, backY, z.x + z.w - inset, backY, z.x + z.w, frontY);

    g.fillStyle(0xb5835a, 1).fillRect(z.x, frontY, z.w, z.y + z.h - frontY);
    g.fillStyle(0xdfb48c, 0.7).fillRect(z.x, frontY, z.w, 1);
    g.fillStyle(0x7d5133, 1).fillRect(z.x, z.y + z.h - 1, z.w, 1);
    g.fillStyle(0xe8f0e8, 0.5).fillRect(z.x + 5, frontY + 2, z.w - 10, 1);

    // Tizas y polvo de gis sobre la repisa.
    g.fillStyle(0xf7f3e9, 1).fillRect(z.x + 8, frontY - 2, 7, 2);
    g.fillStyle(0xf2a6b3, 1).fillRect(z.x + 17, frontY - 2, 6, 2);
    g.fillStyle(0xf4d35e, 1).fillRect(z.x + 25, frontY - 2, 5, 2);
    g.fillStyle(0xffffff, 0.25).fillRect(z.x + 48, frontY + 3, 26, 1);
  }

  /** Librero didáctico del salón: madera cálida y tres niveles. */
  private drawClassShelf(z: ZoneDef): void {
    const g = this.add.graphics().setDepth(1.3);
    const backY = z.y + z.h - 16;
    const frontY = z.y + z.h - 8;
    const inset = 4;

    g.fillStyle(0xc99a6b, 1).fillRect(z.x, z.y, z.w, z.h);
    g.fillStyle(0x7d5133, 1).fillRect(z.x, z.y, 3, z.h);
    g.fillRect(z.x + z.w - 3, z.y, 3, z.h);
    g.fillStyle(0xb5835a, 0.5).fillRect(z.x + 3, z.y, 1, z.h - 8);
    g.fillStyle(0xffffff, 0.18).fillRect(z.x + 4, z.y + 3, 1, z.h - 14);

    g.fillStyle(0xdfb48c, 1);
    g.beginPath();
    g.moveTo(z.x + inset, backY);
    g.lineTo(z.x + z.w - inset, backY);
    g.lineTo(z.x + z.w, frontY);
    g.lineTo(z.x, frontY);
    g.closePath(); g.fillPath();
    g.lineStyle(1, 0x7d5133, 0.85);
    g.beginPath(); g.moveTo(z.x + inset, backY); g.lineTo(z.x, frontY); g.strokePath();
    g.beginPath(); g.moveTo(z.x + z.w - inset, backY); g.lineTo(z.x + z.w, frontY); g.strokePath();
    g.fillStyle(0x7d5133, 1).fillTriangle(z.x, backY, z.x + inset, backY, z.x, frontY);
    g.fillStyle(0x7d5133, 1).fillTriangle(z.x + z.w, backY, z.x + z.w - inset, backY, z.x + z.w, frontY);

    g.fillStyle(0xb5835a, 1).fillRect(z.x, frontY, z.w, z.y + z.h - frontY);
    g.fillStyle(0xdfb48c, 0.7).fillRect(z.x, frontY, z.w, 1);
    g.fillStyle(0x7d5133, 1).fillRect(z.x, z.y + z.h - 1, z.w, 1);
    g.fillStyle(0x7d5133, 0.08).fillRect(z.x + 2, backY + 1, z.w - 4, 4);

    if (z.id === 'estante3') {
      const fy = this.floorY();
      g.fillStyle(0x7d5133, 1).fillRect(z.x + 2, z.y + z.h, z.w - 4, fy - (z.y + z.h));
      g.fillStyle(0x5f3e2a, 1).fillRect(z.x + 2, z.y + z.h, z.w - 4, 1);
      g.fillStyle(0xdfb48c, 0.35).fillRect(z.x + 5, z.y + z.h + 1, 2, Math.max(1, fy - z.y - z.h - 2));
    }
  }

  /** Repisa pintada del cuarto infantil: estante flotante mint con canto terracota. */
  private drawChildShelf(z: ZoneDef): void {
    const g = this.add.graphics().setDepth(1.3);
    const backY = z.y + z.h - 16;
    const frontY = z.y + z.h - 8;
    const inset = 4;

    g.fillStyle(0x7d5133, 0.1).fillRect(z.x + 2, z.y + z.h - 3, z.w - 4, 4);

    // Plano superior pintado.
    g.fillStyle(0xa9e0c9, 1);
    g.beginPath();
    g.moveTo(z.x + inset, backY);
    g.lineTo(z.x + z.w - inset, backY);
    g.lineTo(z.x + z.w, frontY);
    g.lineTo(z.x, frontY);
    g.closePath(); g.fillPath();
    g.lineStyle(1, 0x84c7ae, 0.7);
    for (let i = 1; i <= 2; i++) {
      const t = i / 3;
      const yy = backY + (frontY - backY) * t;
      const pad = inset * (1 - t) + 5;
      g.beginPath(); g.moveTo(z.x + pad, yy); g.lineTo(z.x + z.w - pad, yy); g.strokePath();
    }
    g.lineStyle(1, 0x5e9b84, 0.9);
    g.beginPath(); g.moveTo(z.x + inset, backY); g.lineTo(z.x, frontY); g.strokePath();
    g.beginPath(); g.moveTo(z.x + z.w - inset, backY); g.lineTo(z.x + z.w, frontY); g.strokePath();
    g.fillStyle(0x5e9b84, 1).fillTriangle(z.x, backY, z.x + inset, backY, z.x, frontY);
    g.fillStyle(0x5e9b84, 1).fillTriangle(z.x + z.w, backY, z.x + z.w - inset, backY, z.x + z.w, frontY);

    // Canto frontal terracota con una línea amarilla.
    g.fillStyle(0xd98a6c, 1).fillRect(z.x, frontY, z.w, z.y + z.h - frontY);
    g.fillStyle(0xf4d35e, 1).fillRect(z.x + 4, frontY + 2, z.w - 8, 1);
    g.fillStyle(0x7d5133, 1).fillRect(z.x, z.y + z.h - 1, z.w, 1);

    for (let x = z.x + 12; x < z.x + z.w - 8; x += 28) {
      const by = z.y + z.h;
      g.fillStyle(0x7d5133, 1).fillRect(x, by, 2, 6);
      g.fillStyle(0xb5835a, 1).fillRect(x + 2, by, 4, 2);
      g.fillStyle(0x7d5133, 1).fillRect(x + 2, by + 2, 2, 4);
    }
  }

  /** Estante metálico del laboratorio, atornillado sobre la mesada. */
  private drawLabShelf(z: ZoneDef): void {
    const g = this.add.graphics().setDepth(1.3);
    const backY = z.y + z.h - 16;
    const frontY = z.y + z.h - 8;
    const inset = 5;

    g.fillStyle(0x5f7a88, 0.18).fillRect(z.x + 2, z.y + z.h - 3, z.w - 4, 4);
    g.fillStyle(0xedf2f4, 1);
    g.beginPath();
    g.moveTo(z.x + inset, backY);
    g.lineTo(z.x + z.w - inset, backY);
    g.lineTo(z.x + z.w, frontY);
    g.lineTo(z.x, frontY);
    g.closePath(); g.fillPath();
    g.lineStyle(1, 0xb8c7cf, 0.8);
    for (let i = 1; i <= 2; i++) {
      const t = i / 3;
      const yy = backY + (frontY - backY) * t;
      const pad = inset * (1 - t) + 5;
      g.beginPath(); g.moveTo(z.x + pad, yy); g.lineTo(z.x + z.w - pad, yy); g.strokePath();
    }
    g.lineStyle(1, 0x8fa1ad, 0.9);
    g.beginPath(); g.moveTo(z.x + inset, backY); g.lineTo(z.x, frontY); g.strokePath();
    g.beginPath(); g.moveTo(z.x + z.w - inset, backY); g.lineTo(z.x + z.w, frontY); g.strokePath();
    g.fillStyle(0x8fa1ad, 1).fillTriangle(z.x, backY, z.x + inset, backY, z.x, frontY);
    g.fillStyle(0x8fa1ad, 1).fillTriangle(z.x + z.w, backY, z.x + z.w - inset, backY, z.x + z.w, frontY);

    g.fillStyle(0xb8c7cf, 1).fillRect(z.x, frontY, z.w, z.y + z.h - frontY);
    g.fillStyle(0xffffff, 0.55).fillRect(z.x, frontY, z.w, 1);
    g.fillStyle(0x84c7ae, 0.8).fillRect(z.x + 4, frontY + 2, z.w - 8, 1);
    g.fillStyle(0x5f7a88, 1).fillRect(z.x, z.y + z.h - 1, z.w, 1);

    for (let x = z.x + 12; x < z.x + z.w - 8; x += 30) {
      const by = z.y + z.h;
      g.fillStyle(0x5f7a88, 1).fillRect(x, by, 2, 6);
      g.fillStyle(0x8fa1ad, 1).fillRect(x + 2, by, 5, 2);
      g.fillStyle(0x5f7a88, 1).fillRect(x + 2, by + 2, 2, 4);
    }
  }

  /** Repisa alta en 3/4: plano superior claro, canto medio y soportes oscuros. */
  private drawShelf(z: ZoneDef): void {
    if (this.level.id === 1) { this.drawChildShelf(z); return; }
    if (this.level.id === 2 || this.level.id === 4) { this.drawLabShelf(z); return; }
    if (this.level.id === 3) { this.drawClassShelf(z); return; }
    if (this.level.id === 5) { this.drawWindowSill(z); return; }
    const g = this.add.graphics().setDepth(1.3);
    // Fondo panelado de la pared.
    g.fillStyle(0xf3e2c8, 0.96).fillRect(z.x, z.y, z.w, z.h);
    for (let x = z.x + 24; x < z.x + z.w - 8; x += 26) {
      g.fillStyle(0xdcc7a8, 0.55).fillRect(x, z.y + 4, 1, z.h - 14);
    }
    g.fillStyle(0xdcc7a8, 0.35).fillRect(z.x + 1, z.y + 4, 1, z.h - 14);
    g.fillStyle(0xffffff, 0.25).fillRect(z.x + 2, z.y + 4, 1, z.h - 14);
    g.fillStyle(INK, 0.07).fillRect(z.x, z.y, z.w, 3);
    g.fillStyle(0xffffff, 0.4).fillRect(z.x, z.y + 3, z.w, 1);

    const backY = z.y + z.h - 18;
    const frontY = z.y + z.h - 8;
    const inset = 4;

    // Plano superior escorzado.
    g.fillStyle(WOOD.light, 1);
    g.beginPath();
    g.moveTo(z.x + inset, backY);
    g.lineTo(z.x + z.w - inset, backY);
    g.lineTo(z.x + z.w, frontY);
    g.lineTo(z.x, frontY);
    g.closePath(); g.fillPath();

    g.lineStyle(1, WOOD.grain, 0.4);
    for (let i = 1; i <= 2; i++) {
      const t = i / 3;
      const y = backY + (frontY - backY) * t;
      const pad = inset * (1 - t) + 5;
      g.beginPath(); g.moveTo(z.x + pad, y); g.lineTo(z.x + z.w - pad, y); g.strokePath();
    }

    // Contornos coloreados del tablero.
    g.lineStyle(1, WOOD.deep, 0.8);
    g.beginPath(); g.moveTo(z.x + inset, backY); g.lineTo(z.x + z.w - inset, backY); g.strokePath();
    g.lineStyle(1, WOOD.dark, 0.9);
    g.beginPath(); g.moveTo(z.x + inset, backY); g.lineTo(z.x, frontY); g.strokePath();
    g.beginPath(); g.moveTo(z.x + z.w - inset, backY); g.lineTo(z.x + z.w, frontY); g.strokePath();

    // Laterales del estante.
    g.fillStyle(WOOD.dark, 1).fillTriangle(z.x, backY, z.x + inset, backY, z.x, frontY);
    g.fillStyle(WOOD.dark, 1).fillTriangle(z.x + z.w, backY, z.x + z.w - inset, backY, z.x + z.w, frontY);

    // Canto frontal grueso.
    const fasciaH = z.y + z.h - frontY;
    g.fillStyle(WOOD.base, 1).fillRect(z.x, frontY, z.w, fasciaH);
    g.fillStyle(WOOD.light, 0.6).fillRect(z.x, frontY, z.w, 1);
    g.fillStyle(WOOD.dark, 1).fillRect(z.x, z.y + z.h - 1, z.w, 1);

    // Soportes en L oscuros, por debajo.
    for (let x = z.x + 14; x < z.x + z.w - 8; x += 36) {
      const by = z.y + z.h;
      g.fillStyle(WOOD.deep, 1).fillRect(x, by, 3, 7);
      g.fillStyle(WOOD.dark, 1).fillRect(x + 3, by, 5, 2);
      g.fillStyle(WOOD.deep, 1).fillRect(x + 3, by + 2, 2, 5);
      g.fillStyle(WOOD.grain, 0.7).fillRect(x + 1, by + 1, 1, 5);
    }
    g.fillStyle(INK, 0.08).fillRect(z.x + 2, z.y + z.h + 5, z.w - 4, 2);
  }

  /** Mesada universitaria: superficie gris resistente, cajón y patas metálicas. */
  private drawLabBench(z: ZoneDef): void {
    const g = this.add.graphics().setDepth(1.3);
    const fy = this.floorY();
    const inset = 6;
    const topBottom = z.y + z.h;
    const frontH = 16;
    const frontBottom = topBottom + frontH;

    g.fillStyle(0x3f4f5a, 1).fillRect(z.x, z.y, z.w, z.h);
    g.fillStyle(0x6f7f8a, 1);
    g.beginPath();
    g.moveTo(z.x + inset, z.y);
    g.lineTo(z.x + z.w - inset, z.y);
    g.lineTo(z.x + z.w, topBottom);
    g.lineTo(z.x, topBottom);
    g.closePath(); g.fillPath();
    g.lineStyle(1, 0x8fa1ad, 0.5);
    for (let i = 1; i <= 2; i++) {
      const t = i / 3;
      const yy = z.y + z.h * t;
      const pad = inset * (1 - t) + 6;
      g.beginPath(); g.moveTo(z.x + pad, yy); g.lineTo(z.x + z.w - pad, yy); g.strokePath();
    }
    g.lineStyle(1, 0x3f4f5a, 0.9);
    g.beginPath(); g.moveTo(z.x + inset, z.y); g.lineTo(z.x + z.w - inset, z.y); g.strokePath();
    g.beginPath(); g.moveTo(z.x + inset, z.y); g.lineTo(z.x, topBottom); g.strokePath();
    g.beginPath(); g.moveTo(z.x + z.w - inset, z.y); g.lineTo(z.x + z.w, topBottom); g.strokePath();

    // Frente y cajón inferior.
    g.fillStyle(0x4f5f6a, 1).fillRect(z.x, topBottom, z.w, frontH);
    g.fillStyle(0x8fa1ad, 0.8).fillRect(z.x, topBottom, z.w, 1);
    g.fillStyle(0x3f4f5a, 1).fillRect(z.x, frontBottom - 1, z.w, 1);
    g.fillStyle(0x84c7ae, 0.8).fillRect(z.x + 6, topBottom + 1, z.w - 12, 1);
    const dw = 42, dx = z.x + (z.w - dw) / 2, dy = topBottom + 4, dh = frontH - 7;
    g.fillStyle(0x5f6f7a, 1).fillRect(dx, dy, dw, dh);
    g.fillStyle(0x8fa1ad, 0.5).fillRect(dx, dy, dw, 1);
    g.fillStyle(0x2f3f4a, 0.8).fillRect(dx, dy + dh - 1, dw, 1);
    g.fillStyle(0xd3dce0, 1).fillRect(dx + Math.floor(dw / 2) - 5, dy + Math.floor(dh / 2), 10, 1);

    const legW = 7;
    if (fy > frontBottom) {
      g.fillStyle(0x2f3f4a, 0.3).fillRect(z.x + legW + 4, frontBottom, z.w - 2 * legW - 8, fy - frontBottom);
      const leg = (x: number) => {
        g.fillStyle(0x5f6f7a, 1).fillRect(x, frontBottom, legW, fy - frontBottom);
        g.fillStyle(0x8fa1ad, 0.55).fillRect(x, frontBottom, 1, fy - frontBottom);
        g.fillStyle(0x3f4f5a, 0.9).fillRect(x + legW - 1, frontBottom, 1, fy - frontBottom);
      };
      leg(z.x + 4);
      leg(z.x + z.w - legW - 4);
      g.fillStyle(0x4f5f6a, 1).fillRect(z.x + legW + 5, fy - 3, z.w - 2 * legW - 10, 3);
      g.fillStyle(0x3f4f5a, 1).fillRect(z.x + legW + 5, fy - 1, z.w - 2 * legW - 10, 1);
      this.add.rectangle(z.x + z.w / 2, fy + 1, z.w * 0.85, 4, 0x2e2a36, 0.2).setDepth(1.25);
    }
  }

  /** Mesada principal del laboratorio propio, con gabinetes debajo. */
  private drawFinalBench(z: ZoneDef): void {
    const g = this.add.graphics().setDepth(1.3);
    const fy = this.floorY();
    const inset = 6;
    const topBottom = z.y + z.h;
    const frontH = 16;
    const frontBottom = topBottom + frontH;

    g.fillStyle(0x7d5133, 1).fillRect(z.x, z.y, z.w, z.h);
    g.fillStyle(0xdfb48c, 1);
    g.beginPath();
    g.moveTo(z.x + inset, z.y);
    g.lineTo(z.x + z.w - inset, z.y);
    g.lineTo(z.x + z.w, topBottom);
    g.lineTo(z.x, topBottom);
    g.closePath(); g.fillPath();
    g.lineStyle(1, 0xb5835a, 0.45);
    for (let i = 1; i <= 3; i++) {
      const t = i / 4;
      const yy = z.y + z.h * t;
      const pad = inset * (1 - t) + 5;
      g.beginPath(); g.moveTo(z.x + pad, yy); g.lineTo(z.x + z.w - pad, yy); g.strokePath();
    }
    g.lineStyle(1, 0x7d5133, 0.85);
    g.beginPath(); g.moveTo(z.x + inset, z.y); g.lineTo(z.x + z.w - inset, z.y); g.strokePath();
    g.beginPath(); g.moveTo(z.x + inset, z.y); g.lineTo(z.x, topBottom); g.strokePath();
    g.beginPath(); g.moveTo(z.x + z.w - inset, z.y); g.lineTo(z.x + z.w, topBottom); g.strokePath();

    // Frente con puertas de gabinete.
    g.fillStyle(0xb5835a, 1).fillRect(z.x, topBottom, z.w, frontH);
    g.fillStyle(0xdfb48c, 0.8).fillRect(z.x, topBottom, z.w, 1);
    g.fillStyle(0x7d5133, 1).fillRect(z.x, frontBottom - 1, z.w, 1);
    const doorW = (z.w - 30) / 2;
    [z.x + 10, z.x + z.w - 10 - doorW].forEach(dx => {
      g.fillStyle(0xc99a6b, 1).fillRect(dx, topBottom + 3, doorW, frontH - 6);
      g.fillStyle(0xdfb48c, 1).fillRect(dx, topBottom + 3, doorW, 1);
      g.fillStyle(0x7d5133, 0.7).fillRect(dx, topBottom + frontH - 4, doorW, 1);
      g.fillStyle(0x7d5133, 1).fillRect(dx + doorW - 5, topBottom + 7, 2, 3);
    });

    if (fy > frontBottom) {
      g.fillStyle(0x7d5133, 1).fillRect(z.x, frontBottom, z.w, fy - frontBottom);
      g.fillStyle(0x5f3e2a, 1).fillRect(z.x, frontBottom, z.w, 1);
      g.fillStyle(0xdfb48c, 0.25).fillRect(z.x + 4, frontBottom + 2, z.w - 8, 2);
      this.add.rectangle(z.x + z.w / 2, fy + 1, z.w * 0.85, 4, 0x2e2a36, 0.16).setDepth(1.25);
    }
  }

  /** Mesada de maestría: superficie clara, zona de bioseguridad y cajón. */
  private drawMasterBench(z: ZoneDef): void {
    const g = this.add.graphics().setDepth(1.3);
    const fy = this.floorY();
    const inset = 6;
    const topBottom = z.y + z.h;
    const frontH = 16;
    const frontBottom = topBottom + frontH;

    g.fillStyle(0x5f7a88, 1).fillRect(z.x, z.y, z.w, z.h);
    g.fillStyle(0xdfe8ec, 1);
    g.beginPath();
    g.moveTo(z.x + inset, z.y);
    g.lineTo(z.x + z.w - inset, z.y);
    g.lineTo(z.x + z.w, topBottom);
    g.lineTo(z.x, topBottom);
    g.closePath(); g.fillPath();
    g.lineStyle(1, 0xb8c7cf, 0.6);
    for (let i = 1; i <= 2; i++) {
      const t = i / 3;
      const yy = z.y + z.h * t;
      const pad = inset * (1 - t) + 6;
      g.beginPath(); g.moveTo(z.x + pad, yy); g.lineTo(z.x + z.w - pad, yy); g.strokePath();
    }
    g.lineStyle(1, 0x8fa1ad, 0.9);
    g.beginPath(); g.moveTo(z.x + inset, z.y); g.lineTo(z.x + z.w - inset, z.y); g.strokePath();
    g.beginPath(); g.moveTo(z.x + inset, z.y); g.lineTo(z.x, topBottom); g.strokePath();
    g.beginPath(); g.moveTo(z.x + z.w - inset, z.y); g.lineTo(z.x + z.w, topBottom); g.strokePath();

    // Zona delimitada de bioseguridad.
    const zoneX = z.x + z.w - 56;
    g.fillStyle(0xbee9e8, 0.18).fillRect(zoneX, z.y + 9, 42, 20);
    g.lineStyle(1, 0x84c7ae, 0.8).strokeRect(zoneX, z.y + 9, 42, 20);
    g.fillStyle(0x84c7ae, 0.5).fillRect(zoneX + 3, z.y + 12, 14, 1);
    g.fillStyle(0x84c7ae, 0.35).fillRect(zoneX + 3, z.y + 15, 22, 1);

    g.fillStyle(0xb8c7cf, 1).fillRect(z.x, topBottom, z.w, frontH);
    g.fillStyle(0xedf2f4, 0.8).fillRect(z.x, topBottom, z.w, 1);
    g.fillStyle(0x5f7a88, 1).fillRect(z.x, frontBottom - 1, z.w, 1);
    g.fillStyle(0x84c7ae, 0.85).fillRect(z.x + 6, topBottom + 1, z.w - 12, 1);
    const dw = 44, dx = z.x + (z.w - dw) / 2, dy = topBottom + 4, dh = frontH - 7;
    g.fillStyle(0xc9d6dc, 1).fillRect(dx, dy, dw, dh);
    g.fillStyle(0xffffff, 0.5).fillRect(dx, dy, dw, 1);
    g.fillStyle(0x5f7a88, 0.8).fillRect(dx, dy + dh - 1, dw, 1);
    g.fillStyle(0x5f7a88, 1).fillRect(dx + Math.floor(dw / 2) - 5, dy + Math.floor(dh / 2), 10, 1);

    const legW = 7;
    if (fy > frontBottom) {
      g.fillStyle(0x2f3f4a, 0.25).fillRect(z.x + legW + 4, frontBottom, z.w - 2 * legW - 8, fy - frontBottom);
      const leg = (x: number) => {
        g.fillStyle(0x8fa1ad, 1).fillRect(x, frontBottom, legW, fy - frontBottom);
        g.fillStyle(0xedf2f4, 0.6).fillRect(x, frontBottom, 1, fy - frontBottom);
        g.fillStyle(0x5f7a88, 0.9).fillRect(x + legW - 1, frontBottom, 1, fy - frontBottom);
      };
      leg(z.x + 4);
      leg(z.x + z.w - legW - 4);
      g.fillStyle(0xb8c7cf, 1).fillRect(z.x + legW + 5, fy - 3, z.w - 2 * legW - 10, 3);
      g.fillStyle(0x5f7a88, 1).fillRect(z.x + legW + 5, fy - 1, z.w - 2 * legW - 10, 1);
      this.add.rectangle(z.x + z.w / 2, fy + 1, z.w * 0.85, 4, 0x2e2a36, 0.2).setDepth(1.25);
    }
  }

  /** Mesada 3/4: tablero escorzado, frente con cajones y patas hasta el piso. */
  private drawBench(z: ZoneDef): void {
    if (this.level.id === 2) { this.drawLabBench(z); return; }
    if (this.level.id === 4) { this.drawMasterBench(z); return; }
    if (this.level.id === 5) { this.drawFinalBench(z); return; }
    const g = this.add.graphics().setDepth(1.3);
    const fy = this.floorY();
    const inset = 5;
    const topBottom = z.y + z.h;
    const frontH = 16;
    const frontBottom = topBottom + frontH;

    // Fondo de madera oscura para que el trapecio no deje ver el color base.
    g.fillStyle(WOOD.dark, 1).fillRect(z.x, z.y, z.w, z.h);

    // Plano superior.
    g.fillStyle(WOOD.light, 1);
    g.beginPath();
    g.moveTo(z.x + inset, z.y);
    g.lineTo(z.x + z.w - inset, z.y);
    g.lineTo(z.x + z.w, topBottom);
    g.lineTo(z.x, topBottom);
    g.closePath(); g.fillPath();

    g.lineStyle(1, WOOD.grain, 0.35);
    for (let i = 1; i <= 2; i++) {
      const t = i / 3;
      const y = z.y + z.h * t;
      const pad = inset * (1 - t) + 6;
      g.beginPath(); g.moveTo(z.x + pad, y); g.lineTo(z.x + z.w - pad, y); g.strokePath();
    }
    g.lineStyle(1, WOOD.deep, 0.8);
    g.beginPath(); g.moveTo(z.x + inset, z.y); g.lineTo(z.x + z.w - inset, z.y); g.strokePath();
    g.lineStyle(1, WOOD.dark, 0.9);
    g.beginPath(); g.moveTo(z.x + inset, z.y); g.lineTo(z.x, topBottom); g.strokePath();
    g.beginPath(); g.moveTo(z.x + z.w - inset, z.y); g.lineTo(z.x + z.w, topBottom); g.strokePath();

    // Frente y cajones.
    g.fillStyle(WOOD.base, 1).fillRect(z.x, topBottom, z.w, frontH);
    g.fillStyle(WOOD.light, 0.55).fillRect(z.x, topBottom, z.w, 1);
    g.fillStyle(WOOD.dark, 1).fillRect(z.x, frontBottom - 1, z.w, 1);
    const dw = (z.w - 44) / 2;
    const dy = topBottom + 3;
    const dh = frontH - 6;
    [z.x + 14, z.x + z.w - 14 - dw].forEach(dx => {
      g.fillStyle(WOOD.mid, 1).fillRect(dx, dy, dw, dh);
      g.fillStyle(WOOD.light, 0.35).fillRect(dx, dy, dw, 1);
      g.fillStyle(WOOD.deep, 0.65).fillRect(dx, dy + dh - 1, dw, 1);
      g.fillStyle(WOOD.deep, 1).fillRect(dx + Math.floor(dw / 2) - 4, dy + Math.floor(dh / 2), 8, 1);
    });

    // Patas y hueco bajo la mesa.
    const legW = 7;
    if (fy > frontBottom) {
      g.fillStyle(0x4b4453, 0.4).fillRect(z.x + legW + 4, frontBottom, z.w - 2 * legW - 8, fy - frontBottom);
      g.fillStyle(0x2e2a36, 0.24).fillRect(z.x + legW + 4, frontBottom, z.w - 2 * legW - 8, 6);
      const leg = (x: number) => {
        g.fillStyle(WOOD.dark, 1).fillRect(x, frontBottom, legW, fy - frontBottom);
        g.fillStyle(WOOD.light, 0.45).fillRect(x, frontBottom, 1, fy - frontBottom);
        g.fillStyle(WOOD.deep, 0.8).fillRect(x + legW - 1, frontBottom, 1, fy - frontBottom);
      };
      leg(z.x + 4);
      leg(z.x + z.w - legW - 4);
      // Pata central: asoma entre el gabinete y el escritorio delanteros.
      const midX = z.x + Math.floor(z.w / 2) - 3;
      g.fillStyle(WOOD.dark, 1).fillRect(midX, frontBottom, 6, fy - frontBottom);
      g.fillStyle(WOOD.light, 0.4).fillRect(midX, frontBottom, 1, fy - frontBottom);
      g.fillStyle(WOOD.deep, 0.8).fillRect(midX + 5, frontBottom, 1, fy - frontBottom);
      g.fillStyle(WOOD.base, 1).fillRect(z.x + legW + 5, fy - 3, z.w - 2 * legW - 10, 3);
      g.fillStyle(WOOD.dark, 1).fillRect(z.x + legW + 5, fy - 1, z.w - 2 * legW - 10, 1);
      this.add.rectangle(z.x + z.w / 2, fy + 1, z.w * 0.9, 4, 0x2e2a36, 0.14).setDepth(1.25);
    }
  }

  /** Escritorio de profesora: madera cálida, dos cajones y patas al piso. */
  private drawTeacherDesk(z: ZoneDef): void {
    const g = this.add.graphics().setDepth(1.3);
    const fy = this.floorY();
    const inset = 6;
    const topBottom = z.y + z.h;
    const frontH = 16;
    const frontBottom = topBottom + frontH;

    g.fillStyle(0x7d5133, 1).fillRect(z.x, z.y, z.w, z.h);
    g.fillStyle(0xdfb48c, 1);
    g.beginPath();
    g.moveTo(z.x + inset, z.y);
    g.lineTo(z.x + z.w - inset, z.y);
    g.lineTo(z.x + z.w, topBottom);
    g.lineTo(z.x, topBottom);
    g.closePath(); g.fillPath();
    g.lineStyle(1, 0xb5835a, 0.45);
    for (let i = 1; i <= 3; i++) {
      const t = i / 4;
      const yy = z.y + z.h * t;
      const pad = inset * (1 - t) + 5;
      g.beginPath(); g.moveTo(z.x + pad, yy); g.lineTo(z.x + z.w - pad, yy); g.strokePath();
    }
    g.lineStyle(1, 0x7d5133, 0.85);
    g.beginPath(); g.moveTo(z.x + inset, z.y); g.lineTo(z.x + z.w - inset, z.y); g.strokePath();
    g.beginPath(); g.moveTo(z.x + inset, z.y); g.lineTo(z.x, topBottom); g.strokePath();
    g.beginPath(); g.moveTo(z.x + z.w - inset, z.y); g.lineTo(z.x + z.w, topBottom); g.strokePath();

    g.fillStyle(0xb5835a, 1).fillRect(z.x, topBottom, z.w, frontH);
    g.fillStyle(0xdfb48c, 1).fillRect(z.x, topBottom, z.w, 1);
    g.fillStyle(0x7d5133, 1).fillRect(z.x, frontBottom - 1, z.w, 1);
    const dw = 34, dh = frontH - 6, dy = topBottom + 3;
    [z.x + 12, z.x + z.w - 12 - dw].forEach(dx => {
      g.fillStyle(0xc99a6b, 1).fillRect(dx, dy, dw, dh);
      g.fillStyle(0xdfb48c, 1).fillRect(dx, dy, dw, 1);
      g.fillStyle(0x7d5133, 0.7).fillRect(dx, dy + dh - 1, dw, 1);
      g.fillStyle(0x7d5133, 1).fillRect(dx + Math.floor(dw / 2) - 4, dy + Math.floor(dh / 2), 8, 1);
    });

    const legW = 7;
    if (fy > frontBottom) {
      g.fillStyle(0x7d5133, 0.3).fillRect(z.x + legW + 4, frontBottom, z.w - 2 * legW - 8, fy - frontBottom);
      const leg = (x: number) => {
        g.fillStyle(0x9b6b45, 1).fillRect(x, frontBottom, legW, fy - frontBottom);
        g.fillStyle(0xdfb48c, 0.5).fillRect(x, frontBottom, 1, fy - frontBottom);
        g.fillStyle(0x7d5133, 0.85).fillRect(x + legW - 1, frontBottom, 1, fy - frontBottom);
      };
      leg(z.x + 4);
      leg(z.x + z.w - legW - 4);
      g.fillStyle(0xb5835a, 1).fillRect(z.x + legW + 5, fy - 3, z.w - 2 * legW - 10, 3);
      g.fillStyle(0x7d5133, 1).fillRect(z.x + legW + 5, fy - 1, z.w - 2 * legW - 10, 1);
      this.add.rectangle(z.x + z.w / 2, fy + 1, z.w * 0.85, 4, 0x2e2a36, 0.18).setDepth(1.25);
    }
  }

  /** Escritorio infantil: madera clara, cajón lateral y patas al piso. */
  private drawChildDesk(z: ZoneDef): void {
    const g = this.add.graphics().setDepth(1.3);
    const fy = this.floorY();
    const inset = 6;
    const topBottom = z.y + z.h;
    const frontH = 16;
    const frontBottom = topBottom + frontH;

    g.fillStyle(0x7d5133, 1).fillRect(z.x, z.y, z.w, z.h);
    g.fillStyle(0xdfb48c, 1);
    g.beginPath();
    g.moveTo(z.x + inset, z.y);
    g.lineTo(z.x + z.w - inset, z.y);
    g.lineTo(z.x + z.w, topBottom);
    g.lineTo(z.x, topBottom);
    g.closePath(); g.fillPath();

    g.lineStyle(1, 0xb5835a, 0.45);
    for (let i = 1; i <= 3; i++) {
      const t = i / 4;
      const yy = z.y + z.h * t;
      const pad = inset * (1 - t) + 5;
      g.beginPath(); g.moveTo(z.x + pad, yy); g.lineTo(z.x + z.w - pad, yy); g.strokePath();
    }
    g.lineStyle(1, 0x7d5133, 0.85);
    g.beginPath(); g.moveTo(z.x + inset, z.y); g.lineTo(z.x + z.w - inset, z.y); g.strokePath();
    g.beginPath(); g.moveTo(z.x + inset, z.y); g.lineTo(z.x, topBottom); g.strokePath();
    g.beginPath(); g.moveTo(z.x + z.w - inset, z.y); g.lineTo(z.x + z.w, topBottom); g.strokePath();

    // Frente y cajón lateral derecho.
    g.fillStyle(0xb5835a, 1).fillRect(z.x, topBottom, z.w, frontH);
    g.fillStyle(0xdfb48c, 1).fillRect(z.x, topBottom, z.w, 1);
    g.fillStyle(0x7d5133, 1).fillRect(z.x, frontBottom - 1, z.w, 1);
    const dw = 30, dx = z.x + z.w - dw - 8, dy = topBottom + 3, dh = frontH - 6;
    g.fillStyle(0xc99a6b, 1).fillRect(dx, dy, dw, dh);
    g.fillStyle(0xdfb48c, 1).fillRect(dx, dy, dw, 1);
    g.fillStyle(0x7d5133, 0.7).fillRect(dx, dy + dh - 1, dw, 1);
    g.fillStyle(0x7d5133, 1).fillRect(dx + Math.floor(dw / 2) - 4, dy + Math.floor(dh / 2), 8, 1);
    g.fillStyle(0xf4d35e, 1).fillRect(dx + 4, dy + 2, 2, 2); // estrellita pintada

    const legW = 7;
    if (fy > frontBottom) {
      g.fillStyle(0x7d5133, 0.3).fillRect(z.x + legW + 4, frontBottom, z.w - 2 * legW - 8, fy - frontBottom);
      const leg = (x: number) => {
        g.fillStyle(0x9b6b45, 1).fillRect(x, frontBottom, legW, fy - frontBottom);
        g.fillStyle(0xdfb48c, 0.5).fillRect(x, frontBottom, 1, fy - frontBottom);
        g.fillStyle(0x7d5133, 0.85).fillRect(x + legW - 1, frontBottom, 1, fy - frontBottom);
      };
      leg(z.x + 4);
      leg(z.x + z.w - legW - 4);
      g.fillStyle(0xb5835a, 1).fillRect(z.x + legW + 5, fy - 3, z.w - 2 * legW - 10, 3);
      g.fillStyle(0x7d5133, 1).fillRect(z.x + legW + 5, fy - 1, z.w - 2 * legW - 10, 1);
      this.add.rectangle(z.x + z.w / 2, fy + 1, z.w * 0.8, 4, 0x2e2a36, 0.18).setDepth(1.25);
    }
  }

  /** Escritorio 3/4: tablero escorzado, frente grueso, cajón y patas al piso. */
  private drawDesk(z: ZoneDef): void {
    if (this.level.id === 1) { this.drawChildDesk(z); return; }
    if (this.level.id === 3) { this.drawTeacherDesk(z); return; }
    const g = this.add.graphics().setDepth(1.3);
    const fy = this.floorY();
    const inset = 4;
    const topBottom = z.y + z.h;
    const frontH = 16;
    const frontBottom = topBottom + frontH;

    // Fondo de madera oscura para que el trapecio no deje ver el color base.
    g.fillStyle(WOOD.dark, 1).fillRect(z.x, z.y, z.w, z.h);

    // Plano superior.
    g.fillStyle(WOOD.light, 1);
    g.beginPath();
    g.moveTo(z.x + inset, z.y);
    g.lineTo(z.x + z.w - inset, z.y);
    g.lineTo(z.x + z.w, topBottom);
    g.lineTo(z.x, topBottom);
    g.closePath(); g.fillPath();

    g.lineStyle(1, WOOD.grain, 0.4);
    for (let i = 1; i <= 3; i++) {
      const t = i / 4;
      const y = z.y + z.h * t;
      const pad = inset * (1 - t) + 5;
      g.beginPath(); g.moveTo(z.x + pad, y); g.lineTo(z.x + z.w - pad, y); g.strokePath();
    }
    g.lineStyle(1, WOOD.deep, 0.8);
    g.beginPath(); g.moveTo(z.x + inset, z.y); g.lineTo(z.x + z.w - inset, z.y); g.strokePath();
    g.lineStyle(1, WOOD.dark, 0.9);
    g.beginPath(); g.moveTo(z.x + inset, z.y); g.lineTo(z.x, topBottom); g.strokePath();
    g.beginPath(); g.moveTo(z.x + z.w - inset, z.y); g.lineTo(z.x + z.w, topBottom); g.strokePath();

    // Tapete.
    const mw = Math.min(30, z.w - 24);
    const mh = Math.max(10, Math.min(18, z.h - 20));
    const mx = z.x + 8;
    const my = z.y + Math.max(8, Math.floor(z.h * 0.3));
    g.fillStyle(0xf2a7b8, 0.42).fillRect(mx, my, mw, mh);
    g.lineStyle(1, 0xd98aa0, 0.75); g.strokeRect(mx, my, mw, mh);
    g.lineStyle(1, 0xffffff, 0.35); g.strokeRect(mx + 2, my + 2, mw - 4, mh - 4);
    g.lineStyle(1, 0xffffff, 0.16);
    for (let x = mx + 6; x < mx + mw - 4; x += 6) {
      g.beginPath(); g.moveTo(x, my + 5); g.lineTo(x, my + mh - 4); g.strokePath();
    }
    for (let y = my + 7; y < my + mh - 4; y += 6) {
      g.beginPath(); g.moveTo(mx + 5, y); g.lineTo(mx + mw - 4, y); g.strokePath();
    }

    // Lámpara.
    const lx = z.x + z.w - 17;
    const ly = z.y + Math.max(10, Math.floor(z.h * 0.34));
    g.fillStyle(0xf5d77e, 0.16).fillCircle(lx + 4, ly + 12, 7);
    g.fillStyle(WOOD.deep, 1).fillRect(lx, ly + 20, 10, 2);
    g.fillStyle(METAL.dark, 1).fillRect(lx + 4, ly + 12, 2, 8);
    g.fillStyle(METAL.dark, 1).fillTriangle(lx - 2, ly + 12, lx + 10, ly + 12, lx + 4, ly + 5);
    g.fillStyle(0xf5d77e, 1).fillTriangle(lx, ly + 11, lx + 8, ly + 11, lx + 4, ly + 7);
    g.fillStyle(0xffffff, 0.6).fillRect(lx + 3, ly + 8, 2, 2);

    // Frente grueso con cajón.
    g.fillStyle(WOOD.base, 1).fillRect(z.x, topBottom, z.w, frontH);
    g.fillStyle(WOOD.light, 0.55).fillRect(z.x, topBottom, z.w, 1);
    g.fillStyle(WOOD.dark, 1).fillRect(z.x, frontBottom - 1, z.w, 1);
    const dw = Math.min(36, z.w - 24);
    const dx = z.x + (z.w - dw) / 2;
    const dy = topBottom + 3;
    const dh = frontH - 6;
    g.fillStyle(WOOD.mid, 1).fillRect(dx, dy, dw, dh);
    g.fillStyle(WOOD.light, 0.35).fillRect(dx, dy, dw, 1);
    g.fillStyle(WOOD.deep, 0.65).fillRect(dx, dy + dh - 1, dw, 1);
    g.fillStyle(WOOD.deep, 1).fillRect(dx + Math.floor(dw / 2) - 4, dy + Math.floor(dh / 2), 8, 1);

    // Patas y hueco oscuro hasta el piso.
    const legW = 7;
    if (fy > frontBottom) {
      g.fillStyle(0x4b4453, 0.4).fillRect(z.x + legW + 4, frontBottom, z.w - 2 * legW - 8, fy - frontBottom);
      g.fillStyle(0x2e2a36, 0.24).fillRect(z.x + legW + 4, frontBottom, z.w - 2 * legW - 8, 6);
      const leg = (x: number) => {
        g.fillStyle(WOOD.dark, 1).fillRect(x, frontBottom, legW, fy - frontBottom);
        g.fillStyle(WOOD.light, 0.45).fillRect(x, frontBottom, 1, fy - frontBottom);
        g.fillStyle(WOOD.deep, 0.8).fillRect(x + legW - 1, frontBottom, 1, fy - frontBottom);
      };
      leg(z.x + 4);
      leg(z.x + z.w - legW - 4);
      g.fillStyle(WOOD.base, 1).fillRect(z.x + legW + 5, fy - 3, z.w - 2 * legW - 10, 3);
      g.fillStyle(WOOD.dark, 1).fillRect(z.x + legW + 5, fy - 1, z.w - 2 * legW - 10, 1);
      this.add.rectangle(z.x + z.w / 2, fy + 1, z.w * 0.85, 4, 0x2e2a36, 0.22).setDepth(1.25);
    }
  }

  /** Suelo 3/4: tablones con juntas convergentes, zócalo y alfombra. */
  private drawFloor(z: ZoneDef): void {
    const g = this.add.graphics().setDepth(1.2);
    const child = this.level.id === 1;
    const lab = this.level.id === 2;
    const classRoom = this.level.id === 3;
    const master = this.level.id === 4;
    const finalLab = this.level.id === 5;
    const warm = child || classRoom || finalLab;
    const cool = lab || master;
    const a = warm ? 0xdfb48c : cool ? 0xd3dce0 : FLOOR.a;
    const b = warm ? 0xd2a577 : cool ? 0xc3ced4 : FLOOR.b;
    const seam = warm ? 0x9b6b45 : cool ? 0x9aaab3 : FLOOR.seam;
    const floorTop = z.y + 5;
    const rows = Math.ceil((z.h - 5) / 6);
    for (let row = 0; row < rows; row++) {
      const y = floorTop + row * 6;
      const h = Math.min(6, z.y + z.h - y);
      g.fillStyle(row % 2 ? a : b, 1).fillRect(z.x, y, z.w, h);
      g.fillStyle(seam, 0.45).fillRect(z.x, y + h - 1, z.w, 1);
      g.fillStyle(0xb9a57c, 0.4).fillRect(z.x + 6 + (row % 3) * 11, y + 2, 9, 1);
    }

    // Juntas convergentes: atrás estrechas, delante abiertas.
    const topY = floorTop + 3, botY = z.y + z.h;
    for (let i = 1; i < 9; i++) {
      const t = i / 9;
      const xTop = z.x + z.w * (0.08 + t * 0.84);
      const xBot = z.x + z.w * t;
      g.lineStyle(1, seam, 0.35);
      g.beginPath(); g.moveTo(xTop, topY); g.lineTo(xBot, botY); g.strokePath();
    }
    g.fillStyle(FLOOR.baseLight, 0.35).fillRect(z.x, z.y + z.h - 1, z.w, 1);

    // Zócalo y sombra marcada pared-suelo.
    g.fillStyle(warm ? 0x7d5133 : cool ? 0x8fa1ad : FLOOR.baseDark, 1).fillRect(z.x, z.y, z.w, 2);
    g.fillStyle(warm ? 0xdfb48c : cool ? 0xd3dce0 : FLOOR.baseLight, 1).fillRect(z.x, z.y + 2, z.w, 2);
    g.fillStyle(warm ? 0x7d5133 : cool ? 0x6f8a9a : FLOOR.baseDark, 0.55).fillRect(z.x, z.y + 4, z.w, 1);
    g.fillStyle(INK, 0.16).fillRect(z.x, z.y + 5, z.w, 4);

    if (z.h >= 20 && !lab && !classRoom && !master) {
      const rw = Math.min(78, z.w * 0.52), rh = Math.min(15, z.h - 10);
      const cx = z.x + z.w / 2, cy = z.y + z.h / 2 + 3;
      const topY2 = cy - rh / 2, botY2 = cy + rh / 2;
      const backW = rw * 0.86;

      const shadow = this.add.graphics().setDepth(1.38);
      shadow.fillStyle(0x2e2a36, 0.14);
      shadow.beginPath();
      shadow.moveTo(cx - backW / 2 + 2, topY2 + 2);
      shadow.lineTo(cx + backW / 2 + 2, topY2 + 2);
      shadow.lineTo(cx + rw / 2 + 2, botY2 + 2);
      shadow.lineTo(cx - rw / 2 + 2, botY2 + 2);
      shadow.closePath(); shadow.fillPath();

      const rg = this.add.graphics().setDepth(1.45);
      const rugPath = () => {
        rg.beginPath();
        rg.moveTo(cx - backW / 2, topY2);
        rg.lineTo(cx + backW / 2, topY2);
        rg.lineTo(cx + rw / 2, botY2);
        rg.lineTo(cx - rw / 2, botY2);
        rg.closePath();
      };
      rg.fillStyle(0xeaa6b6, 1); rugPath(); rg.fillPath();
      rg.lineStyle(1, 0xb96f82, 1); rugPath(); rg.strokePath();

      rg.lineStyle(1, 0xf6c6d0, 0.9);
      rg.beginPath();
      rg.moveTo(cx - (backW - 8) / 2, topY2 + 3);
      rg.lineTo(cx + (backW - 8) / 2, topY2 + 3);
      rg.lineTo(cx + (rw - 8) / 2, botY2 - 3);
      rg.lineTo(cx - (rw - 8) / 2, botY2 - 3);
      rg.closePath(); rg.strokePath();

      rg.fillStyle(0xfff3e2, 0.9);
      for (let x = cx - backW / 2 + 6; x <= cx + backW / 2 - 6; x += 9) {
        rg.fillRect(x, topY2 + 2, 2, 2);
        rg.fillRect(x, botY2 - 4, 2, 2);
      }
      for (let x = cx - rw / 2 + 3; x < cx + rw / 2 - 3; x += 4) {
        rg.fillRect(x, topY2 - 1, 1, 1);
        rg.fillRect(x, botY2, 1, 1);
      }
    }
  }

  /** Casillero 3/4: tapa visible, lateral, interior profundo y base en el piso. */
  private drawCabinet(z: ZoneDef): void {
    const g = this.add.graphics().setDepth(1.3);
    const fy = this.floorY();
    const topH = 5;
    const topY = z.y - topH;

    // Cara superior azul clara.
    g.fillStyle(METAL.light, 1).fillRect(z.x, topY, z.w, topH);
    g.fillStyle(METAL.base, 0.9).fillRect(z.x, topY + topH - 1, z.w, 1);
    g.fillStyle(METAL.deep, 1).fillRect(z.x, topY, z.w, 1);
    g.lineStyle(1, METAL.dark, 0.9); g.strokeRect(z.x, topY, z.w, topH);

    // Lateral derecho visible.
    g.fillStyle(METAL.dark, 1).fillRect(z.x + z.w, topY + 1, 3, z.h + topH - 1);
    g.fillStyle(METAL.light, 0.3).fillRect(z.x + z.w, topY + 1, 1, z.h + topH - 1);
    g.fillStyle(METAL.deep, 1).fillRect(z.x + z.w + 2, topY + 1, 1, z.h + topH - 1);

    // Interior.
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

    if (this.level.id === 2) {
      // Balda superior y gancho para la bata.
      const topShelf = z.y + 22;
      g.fillStyle(METAL.light, 1).fillRect(z.x + 4, topShelf, z.w - 8, 2);
      g.fillStyle(METAL.dark, 1).fillRect(z.x + 4, topShelf + 2, z.w - 8, 1);
      g.fillStyle(0xd3dce0, 1).fillRect(z.x + z.w - 14, z.y + 30, 2, 9);
      g.fillRect(z.x + z.w - 16, z.y + 37, 4, 2);
      g.fillStyle(0x8fa1ad, 1).fillRect(z.x + z.w - 16, z.y + 39, 4, 1);
    }

    // Base que descansa sobre el piso.
    if (fy > z.y + z.h) {
      const baseH = fy - (z.y + z.h);
      g.fillStyle(METAL.dark, 1).fillRect(z.x + 2, z.y + z.h, z.w - 4, baseH);
      g.fillStyle(METAL.deep, 1).fillRect(z.x + 2, z.y + z.h, z.w - 4, 1);
      g.fillStyle(METAL.light, 0.3).fillRect(z.x + 4, z.y + z.h + 1, 2, Math.max(1, baseH - 2));
      this.add.rectangle(z.x + z.w / 2, fy + 1, z.w * 0.85, 4, 0x2e2a36, 0.2).setDepth(1.25);
    }
  }



  private makeDoor(z: ZoneDef): void {
    const key = `door-${this.level.id}-${z.id}-${z.w}x${z.h}`;
    this.ensureDoorTexture(key, z.w, z.h);
    const img = this.add.image(z.x, z.y, key).setOrigin(0).setDepth(50)
      .setInteractive({ useHandCursor: true });
    this.doors.set(z.id, { img, zone: z, open: false });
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
      d.img.scaleX = t;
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
    this.boxKeys = this.level.boxStyle === 'plastico'
      ? { closed: 'caja_plastico_cerrada', open: 'caja_plastico_abierta' }
      : { closed: 'caja_cerrada', open: 'caja_abierta' };
    this.level.boxes.forEach(b => {
      const img = this.add.image(b.x, b.y, this.boxKeys.closed).setDepth(5).setInteractive({ useHandCursor: true });
      img.on('pointerdown', () => this.openBox(b.id));
      const label = this.add.text(b.x, b.y + 12, '', textStyle('#4b4453', 10)).setOrigin(0.5, 0).setDepth(5);
      this.boxes.set(b.id, { img, label });
    });
  }

  private drawHud(): void {
    this.add.rectangle(0, 0, GAME_W, 18, COLORS.mint).setOrigin(0).setDepth(60);
    const icon = (key: string, x: number, fn: () => void) => {
      const img = this.add.image(x, 9, key).setDepth(61).setInteractive({ useHandCursor: true });
      img.on('pointerdown', () => { if (!this.drag.busy) { audio.unlock(); fn(); } });
      return img;
    };
    icon('hud_menu', 10, () => this.scene.start('Menu'));
    this.progressText = this.add.text(GAME_W / 2, 9, `Nivel ${this.level.id}`, textStyle('#4b4453', 10))
      .setOrigin(0.5).setDepth(61);
    const snd = icon('hud_sound_on', 170, () => {
      audio.muted = !audio.muted;
      snd.setTexture(audio.muted ? 'hud_sound_off' : 'hud_sound_on');
    });
    snd.setTexture(audio.muted ? 'hud_sound_off' : 'hud_sound_on');
    icon('hud_reset', 146, () => this.resetLevel());
  }

  private updateProgress(): void {
    if (!this.progressText) return;
    const placed = [...this.placed.values()].filter(p => p.ok).length;
    const total = this.placed.size + [...this.remaining.values()].reduce((n, l) => n + l.length, 0);
    this.progressText.setText(total ? `Nivel ${this.level.id} · ${placed}/${total}` : `Nivel ${this.level.id}`);
  }

  // ---------- Tutorial de primera vez ----------
  private startTutorial(): void {
    if (this.tutorialStep !== 0 || this.level.id !== 1 || !SaveManager.shouldShowTutorial) return;
    if (this.placed.size > 0) { SaveManager.tutorialDone = true; return; }
    this.tutorialStep = this.curBox ? 2 : 1;
    this.buildTutorialCard();
    this.setTutorialStep(this.tutorialStep);
  }

  private buildTutorialCard(): void {
    if (this.tutorialCard) return;
    const c = this.add.container(0, 0).setDepth(210);
    const shadow = this.add.rectangle(92, 198, 164, 52, INK, 0.16);
    const panel = this.add.rectangle(90, 196, 164, 52, COLORS.cream).setStrokeStyle(1, INK);
    const accent = this.add.rectangle(8, 170, 4, 52, COLORS.mintD).setOrigin(0);
    this.tutorialStepText = this.add.text(18, 176, '1/3', textStyle('#2f5f57', 9, true));
    this.tutorialText = this.add.text(36, 176, '', {
      ...textStyle('#4b4453', 10), wordWrap: { width: 124 }, lineSpacing: 1
    });
    const skip = this.add.text(164, 211, 'Saltar tutorial', {
      ...textStyle('#b96f55', 9), padding: { x: 4, y: 2 }
    }).setOrigin(1, 0).setInteractive({ useHandCursor: true });
    skip.on('pointerdown', () => { audio.unlock(); audio.place('papel'); this.finishTutorial(true); });

    const pointer = this.add.graphics();
    pointer.fillStyle(COLORS.cream, 1).fillTriangle(84, 221, 96, 221, 90, 227);
    pointer.lineStyle(1, INK, 1).strokeTriangle(84, 221, 96, 221, 90, 227);

    c.add([shadow, panel, accent, this.tutorialStepText, this.tutorialText, skip, pointer]);
    this.tutorialCard = c;
  }

  private setTutorialStep(step: number): void {
    if (!this.tutorialCard || !this.tutorialText || !this.tutorialStepText) return;
    this.tutorialStep = step;
    const labels = [
      '',
      'Toca una caja para abrirla.',
      'Arrastra el objeto y suelta en la sombra verde.',
      '¡Bien! Toca el objeto colocado para girarlo.'
    ];
    this.tutorialStepText.setText(`${step}/3`);
    this.tutorialText.setText(labels[step] ?? '');

    if (step === 1) {
      const box = this.boxes.get('caja1')?.img;
      if (box) this.showTutorialRing(box.x, box.y, 42, 32);
    } else if (step === 2) {
      const icon = this.trayIcons[0];
      if (icon) this.showTutorialRing(icon.x, icon.y, 30, 30);
    } else if (step === 3) {
      const placed = this.tutorialPlacedUid ? this.placed.get(this.tutorialPlacedUid) : undefined;
      if (placed) this.showTutorialRing(placed.img.x, placed.img.y, 30, 30);
      else this.finishTutorial(true);
    }
  }

  private showTutorialRing(x: number, y: number, w: number, h: number): void {
    if (this.tutorialRing) {
      this.tweens.killTweensOf(this.tutorialRing);
      this.tutorialRing.destroy();
    }
    const ring = this.add.ellipse(x, y, w, h, 0x000000, 0)
      .setStrokeStyle(2, 0xf5d77e, 1)
      .setDepth(70);
    this.tutorialRing = ring;
    this.tweens.add({
      targets: ring,
      scaleX: 1.15,
      scaleY: 1.15,
      alpha: 0.35,
      yoyo: true,
      repeat: -1,
      duration: 650,
      ease: 'Sine.easeInOut'
    });
  }

  private advanceTutorial(step: number, placedUid?: string): void {
    if (this.tutorialStep === 0 || step <= this.tutorialStep) return;
    if (step === 3 && placedUid) this.tutorialPlacedUid = placedUid;
    if (step > 3) { this.finishTutorial(); return; }
    this.setTutorialStep(step);
  }

  private finishTutorial(skipped = false): void {
    const wasActive = this.tutorialStep > 0;
    this.tutorialStep = 0;
    this.tutorialCard?.destroy();
    this.tutorialCard = undefined;
    this.tutorialText = undefined;
    this.tutorialStepText = undefined;
    if (this.tutorialRing) {
      this.tweens.killTweensOf(this.tutorialRing);
      this.tutorialRing.destroy();
      this.tutorialRing = undefined;
    }
    SaveManager.tutorialDone = true;
    if (wasActive && !skipped) this.toast('¡Listo! El resto es a tu ritmo.', 1400);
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
      { ...textStyle('#4b4453', 10), align: 'center', wordWrap: { width: 132 }, backgroundColor: '#d98aa0', padding: { x: 5, y: 4 } })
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
    this.advanceTutorial(2);
  }

  private updateBoxes(): void {
    this.level.boxes.forEach(b => {
      const o = this.boxes.get(b.id)!;
      const n = this.remaining.get(b.id)!.length;
      o.img.setTexture(b.id === this.curBox && n > 0 ? this.boxKeys.open : this.boxKeys.closed).setAlpha(n ? 1 : 0.45);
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

  private showDragLabel(def: ItemDef, x = this.input.activePointer.worldX, y = this.input.activePointer.worldY): void {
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
    const extras = this.hostZones(selfUid);
    let zone = this.validator.zoneAt(x, y, extras);
    if (!zone) return { reject: 'Eso no es una superficie. Busca una zona del cuarto.' };
    let ev = this.validator.evaluate(def, zone);

    // Un host (la gradilla) tiene prioridad para sus objetos, pero no debe
    // tapar la superficie donde está apoyado. Si el objeto no encaja en el
    // host, probamos la zona normal que queda debajo.
    if (!ev.ok && zone.hostUid) {
      const underneath = this.validator.zoneAt(x, y);
      if (underneath) {
        const underEv = this.validator.evaluate(def, underneath);
        if (underEv.ok) { zone = underneath; ev = underEv; }
      }
    }

    const door = this.doors.get(zone.id);
    if (door && !door.open) return { reject: 'Primero abre la puerta: tócala.' };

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
    // Los hosts tienen huecos fijos: girarlos desalinearía sus objetos.
    const safeAngle = def.hosts ? 0 : angle;
    const p: Placed = { uid, def, img, ok: false, angle: safeAngle, alt };
    img.setScale(PLACE_SCALE).setAngle(safeAngle);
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
    else if (!p.def.hosts) { p.angle = (p.angle + 90) % 360; p.img.setAngle(p.angle); }
    this.updateItemShadow(p);
    audio.place(p.def.material);
    this.revalidateAll();
    this.save();
    if (this.tutorialStep === 3) this.finishTutorial();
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
    this.advanceTutorial(3, d.uid);
    if (this.tutorialStep === 3) {
      const placed = this.placed.get(this.tutorialPlacedUid ?? '');
      if (placed) this.showTutorialRing(placed.img.x, placed.img.y, 30, 30);
    }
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
    this.finishTutorial(true);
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
