import Phaser from 'phaser';
import { TOUCH_OFFSET } from '../config/gameConfig';

export interface DragHooks<T> {
  onTap(d: T): void;
  /** x,y = punto real de caída (donde está la sombra), no la posición del dedo. */
  onDrop(d: T, x: number, y: number): void;
  /** Devuelve true si soltar aquí sería válido (colorea la sombra). */
  preview(d: T, x: number, y: number): boolean;
  onMove?(d: T, objX: number, objY: number): void;
}

const LIFT = 10; // el sprite flota 10 px sobre su sombra
const MOVE_THRESHOLD = 4;

/**
 * Arrastre táctil con offset: el sprite flota TOUCH_OFFSET px sobre el dedo y una
 * sombra marca el punto real de caída, para que el dedo no tape el destino.
 */
export class DragSystem<T> {
  private cur?: { obj: Phaser.GameObjects.Image; data: T; sx: number; sy: number; pid: number; moved: boolean; scale: number };
  private shadow: Phaser.GameObjects.Ellipse;

  constructor(private scene: Phaser.Scene, private hooks: DragHooks<T>) {
    this.shadow = scene.add.ellipse(0, 0, 20, 8, 0x000000, 0.3).setDepth(90).setVisible(false);
    scene.input.on('pointermove', this.move, this);
    scene.input.on('pointerup', this.up, this);
    scene.input.on('pointerupoutside', this.up, this);
  }

  get busy(): boolean { return !!this.cur; }

  begin(obj: Phaser.GameObjects.Image, data: T, p: Phaser.Input.Pointer, baseScale: number): void {
    if (this.cur) return;
    this.cur = { obj, data, sx: p.worldX, sy: p.worldY, pid: p.id, moved: false, scale: baseScale };
  }

  private move(p: Phaser.Input.Pointer): void {
    const c = this.cur;
    if (!c || p.id !== c.pid) return;
    if (!c.moved) {
      if (Phaser.Math.Distance.Between(p.worldX, p.worldY, c.sx, c.sy) < MOVE_THRESHOLD) return;
      c.moved = true;
      c.obj.setDepth(100).setScale(c.scale * 1.15);
      this.shadow.setVisible(true);
    }
    c.obj.setPosition(p.worldX, p.worldY - TOUCH_OFFSET);
    const dx = p.worldX, dy = p.worldY - TOUCH_OFFSET + LIFT;
    this.shadow.setPosition(dx, dy);
    this.shadow.setFillStyle(this.hooks.preview(c.data, dx, dy) ? 0x6fbf9f : 0xd85c5c, 0.5);
    this.hooks.onMove?.(c.data, c.obj.x, c.obj.y);
  }

  private up(p: Phaser.Input.Pointer): void {
    const c = this.cur;
    if (!c || p.id !== c.pid) return;
    this.cur = undefined;
    this.shadow.setVisible(false);
    if (!c.moved) this.hooks.onTap(c.data);
    else this.hooks.onDrop(c.data, p.worldX, p.worldY - TOUCH_OFFSET + LIFT);
  }

  destroy(): void {
    this.scene.input.off('pointermove', this.move, this);
    this.scene.input.off('pointerup', this.up, this);
    this.scene.input.off('pointerupoutside', this.up, this);
    this.shadow.destroy();
  }
}
