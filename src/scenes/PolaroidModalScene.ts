import Phaser from 'phaser';
import { COLORS, GAME_W, GAME_H, textStyle } from '../config/gameConfig';
import { LEVELS } from '../data/levels';
import { audio } from '../systems/AudioManager';

/** Pantalla de cierre: foto polaroid con nota de diario de laboratorio. */
export class PolaroidModalScene extends Phaser.Scene {
  constructor() { super('Polaroid'); }

  create(data: { levelId: number }): void {
    const L = LEVELS.find(l => l.id === data.levelId)!;
    const next = LEVELS.find(l => l.id === L.id + 1 && l.ready);
    const cx = GAME_W / 2;
    this.add.rectangle(0, 0, GAME_W, GAME_H, 0x2e2a36, 0.8).setOrigin(0).setInteractive();
    this.input.on('pointerdown', () => audio.unlock());

    const parts: Phaser.GameObjects.GameObject[] = [];
    parts.push(this.add.rectangle(cx + 3, 139, 130, 190, 0x000000, 0.25));
    parts.push(this.add.rectangle(cx, 136, 130, 190, 0xfffaf0).setStrokeStyle(1, COLORS.ink));
    parts.push(this.add.rectangle(cx, 89, 112, 92, COLORS.blue).setStrokeStyle(1, COLORS.ink));
    parts.push(this.add.rectangle(cx, 117, 112, 36, COLORS.mint));
    const stars = L.items.filter(i => i.message);
    stars.forEach((it, i) => parts.push(this.add.image(cx + (i - (stars.length - 1) / 2) * 34, 102, it.sprite).setScale(3)));
    parts.push(this.add.text(cx, 147, L.ending.title, textStyle('#4b4453', 10, true)).setOrigin(0.5, 0));
    parts.push(this.add.text(cx, 163, L.ending.message, {
      ...textStyle('#4b4453', 10), wordWrap: { width: 122 }, align: 'center', lineSpacing: 2
    }).setOrigin(0.5, 0));
    if (L.ending.date) parts.push(this.add.text(cx, 215, L.ending.date, textStyle('#d98aa0', 9)).setOrigin(0.5, 0));
    this.tweens.add({ targets: parts, alpha: { from: 0, to: 1 }, duration: 350 });

    const btn = (y: number, label: string, fn: () => void) => {
      const r = this.add.rectangle(cx, y, 124, 22, COLORS.mint).setStrokeStyle(1, COLORS.ink).setInteractive({ useHandCursor: true });
      this.add.text(cx, y, label, textStyle('#4b4453', 11, true)).setOrigin(0.5);
      r.on('pointerdown', () => { audio.unlock(); audio.place('papel'); fn(); });
    };

    const goMenu = () => { this.scene.stop('Level'); this.scene.start('Menu'); };
    if (next) {
      btn(252, 'Siguiente nivel', () => { this.scene.start('Level', { levelId: next.id }); });
      this.input.keyboard?.on('keydown-ENTER', () => this.scene.start('Level', { levelId: next.id }));
    } else {
      this.add.text(cx, 252, 'Más niveles, próximamente', textStyle('#f6efdc', 9)).setOrigin(0.5);
    }
    btn(278, 'Menú', goMenu);
    this.input.keyboard?.on('keydown-ESC', goMenu);
  }
}
