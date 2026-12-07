import Phaser from 'phaser';
import { GAME_W, GAME_H, RENDER_SCALE, textStyle } from '../config/gameConfig';
import { E_DRAWINGS } from '../data/eDrawings';
import { audio } from '../systems/AudioManager';

const BG = 0xf6efdc;
const CREAM = 0xfff8e7;
const INK = 0x4b4453;
const HEADER = 0x3f7f73;
const FOOTER = 0xeadcbf;

/** Galería de los dibujos de E., desbloqueada al terminar los cinco capítulos. */
export class GalleryScene extends Phaser.Scene {
  constructor() { super('Gallery'); }

  create(): void {
    this.cameras.main.setZoom(RENDER_SCALE).centerOn(GAME_W / 2, GAME_H / 2);
    audio.stopAmbient();

    this.add.rectangle(0, 0, GAME_W, GAME_H, BG).setOrigin(0).setInteractive();
    this.add.rectangle(0, 0, GAME_W, 50, HEADER).setOrigin(0);
    this.add.rectangle(0, 50, GAME_W, 2, 0x2f5f57).setOrigin(0);
    this.add.text(90, 14, 'El cuaderno de E.', textStyle('#fff8e7', 14, true)).setOrigin(0.5);
    this.add.text(90, 32, 'Seis dibujos para Mimo.', textStyle('#bfe6d9', 9)).setOrigin(0.5);

    E_DRAWINGS.forEach((d, i) => {
      const x = 6 + (i % 2) * 88;
      const y = 58 + Math.floor(i / 2) * 72;
      this.add.rectangle(x + 2, y + 2, 80, 68, INK, 0.12).setOrigin(0);
      this.add.rectangle(x, y, 80, 68, CREAM).setOrigin(0).setStrokeStyle(1, INK);
      this.add.text(x + 5, y + 4, `L${d.level}`, textStyle('#b98a9a', 7, true));
      this.add.image(x + 40, y + 7, d.sprite).setOrigin(0.5, 0);
      this.add.text(x + 40, y + 33, d.title, textStyle('#4b4453', 8, true)).setOrigin(0.5, 0);
      this.add.text(x + 6, y + 44, d.note, {
        ...textStyle('#5c5566', 7), wordWrap: { width: 68 }, lineSpacing: 1
      });
    });

    this.add.rectangle(0, 274, GAME_W, 46, FOOTER).setOrigin(0);
    this.add.rectangle(0, 274, GAME_W, 1, INK, 0.2).setOrigin(0);
    const back = this.add.rectangle(90, 292, 120, 22, HEADER)
      .setStrokeStyle(1, INK)
      .setInteractive({ useHandCursor: true });
    const backText = this.add.text(90, 292, 'Volver al menú', textStyle('#fff8e7', 10, true))
      .setOrigin(0.5).setInteractive({ useHandCursor: true });
    const goMenu = () => { audio.unlock(); audio.place('papel'); this.scene.start('Menu'); };
    back.on('pointerdown', goMenu);
    backText.on('pointerdown', goMenu);
    this.add.text(90, 314, 'Para Mimo, con cariño — E.', textStyle('#a85a72', 8)).setOrigin(0.5);

    this.input.on('pointerdown', () => { audio.unlock(); audio.startAmbient(); });
    this.input.keyboard?.on('keydown-ESC', goMenu);
  }
}
