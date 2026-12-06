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

    this.add.text(GAME_W / 2, 18, 'COZY LAB', textStyle('#4b4453', 22, true)).setOrigin(0.5);
    this.add.text(GAME_W / 2, 41, 'Unpacking', textStyle('#4b4453', 14)).setOrigin(0.5);
    this.add.image(GAME_W / 2, 66, 'erlenmeyer').setScale(3);
    const total = LEVELS.filter(l => l.ready).length;
    const doneCount = LEVELS.filter(l => SaveManager.isCompleted(l.id)).length;
    const allDone = total > 0 && doneCount === total;
    this.add.text(GAME_W / 2, 94, allDone ? `¡${doneCount} / ${total} capítulos completados!` : `${doneCount} / ${total} capítulos completados`, textStyle(allDone ? '#b5835a' : '#5c5566', 9)).setOrigin(0.5);
    this.input.on('pointerdown', () => audio.unlock());

    const help = this.add.text(GAME_W - 7, 7, '?', {
      ...textStyle('#4b4453', 14, true), padding: { x: 5, y: 3 }
    }).setOrigin(1, 0).setInteractive({ useHandCursor: true });
    help.on('pointerdown', () => { audio.unlock(); audio.carton(); this.showHelp(); });

    LEVELS.forEach((lv, i) => {
      const y = 118 + i * 34;
      const open = lv.ready && lv.id <= SaveManager.unlocked;
      const done = SaveManager.isCompleted(lv.id);
      const progress = SaveManager.hasProgress(lv.id);
      const r = this.add.rectangle(GAME_W / 2, y, 168, 32, done ? COLORS.mint : COLORS.cream)
        .setStrokeStyle(1, COLORS.ink).setAlpha(open ? 1 : 0.55);
      this.add.text(GAME_W / 2, y - 7, `${lv.id}. ${lv.title}`, {
        ...textStyle('#4b4453', 10, true), wordWrap: { width: 160 }, align: 'center'
      }).setOrigin(0.5);
      const sub = !lv.ready ? 'Próximamente'
        : !open ? 'Bloqueado'
        : done ? 'Completado'
        : progress ? 'En curso · toca para seguir'
        : lv.subtitle;
      this.add.text(GAME_W / 2, y + 8, sub, textStyle(done ? '#3f7f68' : '#5c5566', 10)).setOrigin(0.5);
      if (done) {
        // Palomita de capítulo completado, dibujada en píxeles.
        const chk = this.add.graphics();
        chk.lineStyle(2, 0x3f7f68, 1);
        const sx = GAME_W / 2 + 74;
        chk.beginPath(); chk.moveTo(sx - 5, y); chk.lineTo(sx - 1, y + 4); chk.lineTo(sx + 5, y - 5); chk.strokePath();
      }
      if (open) {
        r.setInteractive({ useHandCursor: true });
        r.on('pointerdown', () => { audio.unlock(); audio.carton(); this.scene.start('Level', { levelId: lv.id }); });
      }
    });

    const snd = this.add.text(GAME_W / 2, 294, audio.muted ? 'Sonido: NO' : 'Sonido: SI', {
      ...textStyle('#4b4453', 10, true), padding: { x: 8, y: 5 }
    }).setOrigin(0.5).setInteractive({ useHandCursor: true });
    snd.on('pointerdown', () => { audio.unlock(); audio.muted = !audio.muted; snd.setText(audio.muted ? 'Sonido: NO' : 'Sonido: SI'); });
    this.add.text(GAME_W / 2, 313, 'Hecho con cariño', textStyle('#d98aa0', 9)).setOrigin(0.5);
  }

  private showHelp(): void {
    const c = this.add.container(0, 0).setDepth(100);
    const block = this.add.rectangle(0, 0, GAME_W, GAME_H, 0x2e2a36, 0.66).setOrigin(0).setInteractive();
    const panel = this.add.rectangle(GAME_W / 2, 134, 168, 186, COLORS.cream).setStrokeStyle(1, COLORS.ink);
    const title = this.add.text(GAME_W / 2, 52, 'Cómo jugar', textStyle('#4b4453', 16, true)).setOrigin(0.5);
    const lines = [
      '1. Abre una caja.',
      '2. Arrastra el objeto.',
      '3. La sombra marca dónde cae.',
      '4. Toca para girar.',
      '5. Rojo = no va ahí.',
      '6. Abre puertas tocándolas.'
    ];
    const body = this.add.text(24, 72, lines.join('\n'), {
      ...textStyle('#4b4453', 10), lineSpacing: 6, wordWrap: { width: 138 }
    });
    const close = this.add.text(GAME_W / 2, 210, '¡A ordenar!', {
      ...textStyle('#4b4453', 11, true), backgroundColor: '#a8dcc6', padding: { x: 10, y: 5 }
    }).setOrigin(0.5).setInteractive({ useHandCursor: true });

    // Borrar el progreso pide un segundo toque para evitar accidentes.
    let closed = false;
    let armed = false;
    let disarm: Phaser.Time.TimerEvent | undefined;
    const reset = this.add.text(GAME_W / 2, 186, 'Borrar progreso', {
      ...textStyle('#b96f55', 9), padding: { x: 8, y: 4 }
    }).setOrigin(0.5).setInteractive({ useHandCursor: true });
    reset.on('pointerdown', () => {
      audio.unlock();
      if (!armed) {
        armed = true;
        reset.setText('¿Seguro? Toca otra vez').setColor('#d85c5c');
        disarm = this.time.delayedCall(3000, () => {
          armed = false;
          if (!closed) reset.setText('Borrar progreso').setColor('#b96f55');
        });
        return;
      }
      disarm?.remove();
      SaveManager.resetAll();
      audio.muted = false;
      audio.carton();
      this.scene.restart();
    });

    const closeHelp = () => {
      if (closed) return;
      closed = true;
      disarm?.remove();
      c.destroy();
    };
    close.on('pointerdown', () => { audio.unlock(); audio.place('papel'); closeHelp(); });
    block.on('pointerdown', closeHelp);
    this.input.keyboard?.once('keydown-ESC', closeHelp);
    c.add([block, panel, title, body, reset, close]);
  }
}
