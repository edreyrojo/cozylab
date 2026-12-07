import Phaser from 'phaser';
import { COLORS, GAME_W, GAME_H, RENDER_SCALE, textStyle } from '../config/gameConfig';
import { LEVELS } from '../data/levels';
import { SaveManager } from '../systems/SaveManager';
import { audio } from '../systems/AudioManager';

/** Pantalla de cierre: foto polaroid con nota de diario de laboratorio. */
export class PolaroidModalScene extends Phaser.Scene {
  constructor() { super('Polaroid'); }

  create(data: { levelId: number }): void {
    this.cameras.main.setZoom(RENDER_SCALE).centerOn(GAME_W / 2, GAME_H / 2);
    const L = LEVELS.find(l => l.id === data.levelId)!;
    const next = LEVELS.find(l => l.id === L.id + 1 && l.ready);
    const finalLevel = L.id === LEVELS.length;
    const cx = GAME_W / 2;
    this.add.rectangle(0, 0, GAME_W, GAME_H, 0x2e2a36, 0.8).setOrigin(0).setInteractive();
    this.input.on('pointerdown', () => audio.unlock());

    const parts: Phaser.GameObjects.GameObject[] = [];
    parts.push(this.add.rectangle(cx + 3, 139, 130, 198, 0x000000, 0.25));
    parts.push(this.add.rectangle(cx, 136, 130, 198, 0xfffaf0).setStrokeStyle(1, COLORS.ink));
    parts.push(this.add.rectangle(cx, 89, 112, 92, COLORS.blue).setStrokeStyle(1, COLORS.ink));
    parts.push(this.add.rectangle(cx, 117, 112, 36, COLORS.mint));

    if (finalLevel) {
      // El último recuerdo es el dibujo de E., Mimo y Kika.
      parts.push(this.add.image(cx, 100, 'dibujo_nosotros').setScale(2.2));
      parts.push(this.add.text(cx, 131, 'E. + Mimo + Kika', textStyle('#4b4453', 8, true)).setOrigin(0.5, 0));
    } else {
      // Hasta seis recuerdos en una rejilla de 3 columnas dentro de la foto.
      const stars = L.items.filter(i => i.message).slice(0, 6);
      const rows = Math.ceil(stars.length / 3);
      const scale = stars.length > 3 ? 1.25 : 1.5;
      stars.forEach((it, i) => {
        const row = Math.floor(i / 3);
        const col = i % 3;
        const rowCols = Math.min(3, stars.length - row * 3);
        const x = cx + (col - (rowCols - 1) / 2) * 30;
        const y = rows === 1 ? 102 : 88 + row * 24;
        parts.push(this.add.image(x, y, it.sprite).setScale(scale));
      });
    }

    parts.push(this.add.text(cx, 147, L.ending.title, textStyle('#4b4453', 10, true)).setOrigin(0.5, 0));
    parts.push(this.add.text(cx, 163, L.ending.message, {
      ...textStyle('#4b4453', 10), wordWrap: { width: 122 }, align: 'center', lineSpacing: 2
    }).setOrigin(0.5, 0));
    if (L.ending.date) parts.push(this.add.text(cx, 222, L.ending.date, textStyle('#a85a72', 9)).setOrigin(0.5, 0));
    if (!SaveManager.reduceMotion) {
      this.tweens.add({ targets: parts, alpha: { from: 0, to: 1 }, duration: 350 });
    }
    const btn = (y: number, label: string, fn: () => void) => {
      const r = this.add.rectangle(cx, y, 124, 22, COLORS.mint).setStrokeStyle(1, COLORS.ink).setInteractive({ useHandCursor: true });
      this.add.text(cx, y, label, textStyle('#4b4453', 11, true)).setOrigin(0.5);
      r.on('pointerdown', () => { audio.unlock(); audio.place('papel'); fn(); });
    };

    const goMenu = () => { this.scene.stop('Level'); this.scene.start('Menu'); };
    const goGallery = () => { this.scene.stop('Level'); this.scene.start('Gallery'); };
    if (next) {
      const goNext = () => {
        // Si el siguiente capítulo ya estaba completado, se rejuega desde cero.
        if (SaveManager.isCompleted(next.id)) SaveManager.resetLevel(next.id);
        this.scene.start('Level', { levelId: next.id });
      };
      btn(252, 'Siguiente nivel', goNext);
      this.input.keyboard?.on('keydown-ENTER', goNext);
    } else {
      if (finalLevel) {
        const cheer = this.add.text(cx, 20, '¡Lo lograste!', textStyle('#fff8e7', 16, true)).setOrigin(0.5);
        if (!SaveManager.reduceMotion) {
          this.tweens.add({ targets: cheer, alpha: { from: 0, to: 1 }, y: 24, duration: 450 });
        }
        btn(252, 'Ver cuaderno de E.', goGallery);
      } else {
        this.add.rectangle(cx, 252, 132, 20, COLORS.panel).setStrokeStyle(1, COLORS.ink);
        this.add.text(cx, 252, 'Más niveles, próximamente', textStyle('#4b4453', 9)).setOrigin(0.5);
      }
    }
    btn(278, 'Menú', goMenu);
    this.input.keyboard?.on('keydown-ESC', goMenu);
  }
}
