import Phaser from 'phaser';
import { COLORS, GAME_W, GAME_H, textStyle } from '../config/gameConfig';
import { LEVELS } from '../data/levels';
import { SaveManager } from '../systems/SaveManager';
import { audio } from '../systems/AudioManager';

export class MenuScene extends Phaser.Scene {
  constructor() { super('Menu'); }

  create(): void {
    this.add.rectangle(0, 0, GAME_W, GAME_H, COLORS.wall).setOrigin(0);
    this.add.rectangle(0, 0, GAME_W, 96, COLORS.mint).setOrigin(0);
    // Estrellitas decorativas del encabezado.
    const deco = this.add.graphics();
    deco.fillStyle(0xffffff, 0.5);
    [[18, 12], [160, 20], [26, 78], [150, 82], [88, 58]].forEach(([x, y]) => deco.fillRect(x, y, 2, 2));

    this.add.text(GAME_W / 2, 18, 'COZY LAB', textStyle('#4b4453', 20, true)).setOrigin(0.5);
    this.add.text(GAME_W / 2, 40, 'Unpacking', textStyle('#4b4453', 12)).setOrigin(0.5);
    this.add.image(GAME_W / 2, 70, 'erlenmeyer').setScale(3);
    this.input.on('pointerdown', () => audio.unlock());

    const help = this.add.text(GAME_W - 8, 9, '?', {
      ...textStyle('#4b4453', 12, true), padding: { x: 5, y: 3 }
    }).setOrigin(1, 0).setInteractive({ useHandCursor: true });
    help.on('pointerdown', () => { audio.unlock(); audio.carton(); this.showHelp(); });

    LEVELS.forEach((lv, i) => {
      const y = 126 + i * 40;
      const open = lv.ready && lv.id <= SaveManager.unlocked;
      const done = SaveManager.isCompleted(lv.id);
      const progress = SaveManager.hasProgress(lv.id);
      const r = this.add.rectangle(GAME_W / 2, y, 156, 34, done ? COLORS.mint : COLORS.cream)
        .setStrokeStyle(1, COLORS.ink).setAlpha(open ? 1 : 0.55);
      this.add.text(GAME_W / 2, y - 7, `${lv.id}. ${lv.title}`, {
        ...textStyle('#4b4453', 8, true), wordWrap: { width: 148 }, align: 'center'
      }).setOrigin(0.5);
      const sub = !lv.ready ? 'Próximamente'
        : !open ? 'Bloqueado'
        : done ? 'Completado'
        : progress ? 'En curso · toca para seguir'
        : lv.subtitle;
      this.add.text(GAME_W / 2, y + 8, sub, textStyle(done ? '#3f7f68' : '#6b6475', 7)).setOrigin(0.5);
      if (open) {
        r.setInteractive({ useHandCursor: true });
        r.on('pointerdown', () => { audio.unlock(); audio.carton(); this.scene.start('Level', { levelId: lv.id }); });
      }
    });

    const snd = this.add.text(GAME_W / 2, 294, audio.muted ? 'Sonido: NO' : 'Sonido: SI', {
      ...textStyle('#4b4453', 8, true), padding: { x: 8, y: 6 }
    }).setOrigin(0.5).setInteractive({ useHandCursor: true });
    snd.on('pointerdown', () => { audio.unlock(); audio.muted = !audio.muted; snd.setText(audio.muted ? 'Sonido: NO' : 'Sonido: SI'); });
    this.add.text(GAME_W / 2, 312, 'Hecho con cariño', textStyle('#d98aa0', 7)).setOrigin(0.5);
  }

  private showHelp(): void {
    const c = this.add.container(0, 0).setDepth(100);
    const block = this.add.rectangle(0, 0, GAME_W, GAME_H, 0x2e2a36, 0.66).setOrigin(0).setInteractive();
    const panel = this.add.rectangle(GAME_W / 2, 132, 158, 174, COLORS.cream).setStrokeStyle(1, COLORS.ink);
    const title = this.add.text(GAME_W / 2, 54, 'Cómo jugar', textStyle('#4b4453', 14, true)).setOrigin(0.5);
    const lines = [
      '1. Toca una caja para abrirla.',
      '2. Arrastra el objeto a su sitio.',
      '   La sombra marca dónde va a caer.',
      '3. Toca un objeto colocado para girarlo.',
      '4. Los objetos en rojo no van ahí.',
      '5. Algunas puertas se abren tocándolas.'
    ];
    const body = this.add.text(28, 74, lines.join('\n'), {
      ...textStyle('#4b4453', 8), lineSpacing: 5, wordWrap: { width: 126 }
    });
    const close = this.add.text(GAME_W / 2, 198, '¡A ordenar!', {
      ...textStyle('#4b4453', 10, true), backgroundColor: '#a8dcc6', padding: { x: 10, y: 5 }
    }).setOrigin(0.5).setInteractive({ useHandCursor: true });
    let closed = false;
    const closeHelp = () => { if (closed) return; closed = true; c.destroy(); };
    close.on('pointerdown', () => { audio.unlock(); audio.place('papel'); closeHelp(); });
    block.on('pointerdown', closeHelp);
    this.input.keyboard?.once('keydown-ESC', closeHelp);
    c.add([block, panel, title, body, close]);
  }
}
