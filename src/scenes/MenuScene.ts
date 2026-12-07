import Phaser from 'phaser';
import { GAME_W, GAME_H, RENDER_SCALE, textStyle } from '../config/gameConfig';
import { LEVELS } from '../data/levels';
import { SaveManager } from '../systems/SaveManager';
import { audio } from '../systems/AudioManager';

type ChapterState = 'completed' | 'current' | 'open' | 'locked';

// Paleta propia del menú: verde profundo, crema y acentos pastel.
const MENU = {
  header: 0x3f7f73,
  headerDeep: 0x2f5f57,
  headerLight: 0x8fd6bf,
  cream: 0xfff8e7,
  body: 0xf6efdc,
  footer: 0xeadcbf,
  mint: 0xa8dcc6,
  mintDeep: 0x6fbf9f,
  coral: 0xe39a86,
  blue: 0x9cc7e8,
  gold: 0xf5d77e,
  ink: 0x4b4453,
  muted: 0xcbbfa8
};

const STATE_STYLE: Record<ChapterState, {
  accent: number;
  text: string;
  button: number;
  cta: number;
  ctaText: string;
}> = {
  completed: { accent: MENU.mintDeep, text: '#2f5f57', button: MENU.mint, cta: MENU.mint, ctaText: '#2f5f57' },
  current: { accent: MENU.coral, text: '#b96f55', button: MENU.coral, cta: MENU.header, ctaText: '#fff8e7' },
  open: { accent: MENU.blue, text: '#4b6f8f', button: MENU.cream, cta: MENU.header, ctaText: '#fff8e7' },
  locked: { accent: MENU.muted, text: '#7a6f80', button: MENU.muted, cta: MENU.muted, ctaText: '#7a6f80' }
};

/**
 * Menú principal: portada, progreso, selector de capítulos y una tarjeta con
 * la acción principal. La idea es que continuar sea siempre un solo toque.
 */
export class MenuScene extends Phaser.Scene {
  private selectedId = 1;
  private helpOpen = false;
  private selector: { id: number; rect: Phaser.GameObjects.Rectangle; underline: Phaser.GameObjects.Rectangle }[] = [];
  private detailBand?: Phaser.GameObjects.Rectangle;
  private detailNumber?: Phaser.GameObjects.Text;
  private detailTitle?: Phaser.GameObjects.Text;
  private detailSubtitle?: Phaser.GameObjects.Text;
  private detailStatus?: Phaser.GameObjects.Text;
  private ctaBg?: Phaser.GameObjects.Rectangle;
  private ctaText?: Phaser.GameObjects.Text;
  private soundIcon?: Phaser.GameObjects.Image;
  private kika?: Phaser.GameObjects.Image;
  private kikaBob?: Phaser.Tweens.Tween;
  private kikaNote?: Phaser.GameObjects.Text;

  constructor() { super('Menu'); }

  create(): void {
    this.cameras.main.setZoom(RENDER_SCALE).centerOn(GAME_W / 2, GAME_H / 2);
    this.selector = [];
    this.helpOpen = false;
    this.selectedId = this.currentId();

    this.add.rectangle(0, 0, GAME_W, GAME_H, MENU.body).setOrigin(0);
    this.buildHeader();
    this.buildSelector();
    this.buildDetail();
    this.buildFooter();

    this.input.on('pointerdown', () => { audio.unlock(); audio.startAmbient(); });
    this.input.keyboard?.on('keydown-ENTER', () => this.startSelected());
    this.input.keyboard?.on('keydown-LEFT', () => this.moveSelection(-1));
    this.input.keyboard?.on('keydown-RIGHT', () => this.moveSelection(1));

    this.renderSelected();

    // Primera vez: una bienvenida breve. No vuelve a salir cuando ya hay
    // experiencia (capítulos completados o progreso guardado).
    if (SaveManager.shouldShowWelcome) {
      this.time.delayedCall(250, () => this.showWelcome());
    }
  }

  // ---------- Encabezado ----------
  private buildHeader(): void {
    const g = this.add.graphics();
    g.fillStyle(MENU.header, 1).fillRect(0, 0, GAME_W, 96);
    g.fillStyle(MENU.headerDeep, 1).fillRect(0, 92, GAME_W, 4);

    // Sol suave y estrellitas: le dan aire de mañana de laboratorio.
    g.fillStyle(0xf5d77e, 0.1).fillCircle(158, 22, 20);
    g.fillStyle(0xf5d77e, 0.12).fillCircle(158, 22, 11);
    g.fillStyle(0xffffff, 0.55);
    [[16, 14], [28, 30], [166, 48], [10, 52], [138, 10], [70, 8]].forEach(([x, y]) => g.fillRect(x, y, 2, 2));

    // Repisa con recuerdos del recorrido y Kika cuidando el menú.
    g.fillStyle(MENU.headerDeep, 1).fillRect(56, 74, 86, 2);
    g.fillStyle(MENU.headerLight, 0.7).fillRect(56, 74, 86, 1);
    this.add.ellipse(72, 75, 20, 3, 0x2e2a36, 0.16);
    this.add.ellipse(90, 75, 20, 3, 0x2e2a36, 0.16);
    this.add.ellipse(108, 75, 20, 3, 0x2e2a36, 0.16);
    this.add.ellipse(126, 75, 20, 3, 0x2e2a36, 0.16);
    this.add.image(72, 74, 'microscopio_juguete').setOrigin(0.5, 1).setScale(1);
    this.add.image(90, 74, 'erlenmeyer').setOrigin(0.5, 1).setScale(1);
    this.add.image(108, 74, 'plantita').setOrigin(0.5, 1).setScale(1);
    this.kika = this.add.image(126, 74, 'peluche').setOrigin(0.5, 1).setScale(1)
      .setInteractive({ useHandCursor: true });
    this.kika.on('pointerdown', () => {
      audio.unlock();
      if (Math.random() < 0.5) audio.meow(); else audio.purr();
      if (!SaveManager.reduceMotion) {
        this.tweens.add({
          targets: this.kika, scaleX: 1.12, scaleY: 0.88,
          duration: 90, yoyo: true, ease: 'Quad.easeOut'
        });
      }
      this.showKikaNote();
    });
    this.setupKikaBob();

    this.add.text(GAME_W / 2, 16, 'COZY LAB', textStyle('#fff8e7', 24, true)).setOrigin(0.5);
    this.add.text(GAME_W / 2, 38, 'Unpacking', textStyle('#bfe6d9', 12)).setOrigin(0.5);

    const total = LEVELS.filter(l => l.ready).length;
    const done = LEVELS.filter(l => l.ready && SaveManager.isCompleted(l.id)).length;
    const allDone = total > 0 && done === total;
    this.add.text(GAME_W / 2, 83, allDone ? '¡HISTORIA COMPLETA!' : `${done} / ${total} CAPÍTULOS`, textStyle(allDone ? '#f5d77e' : '#e6f7ef', 9, true)).setOrigin(0.5);
  }

  // ---------- Selector de capítulos ----------
  private buildSelector(): void {
    const ready = LEVELS.filter(l => l.ready);

    this.add.rectangle(12, 108, 3, 9, MENU.mintDeep).setOrigin(0, 0.5);
    this.add.text(18, 102, 'CAPÍTULOS', textStyle('#5c5566', 9, true));

    ready.forEach((lv, i) => {
      const x = 26 + i * 32;
      const y = 128;
      const state = this.stateOf(lv.id);
      const style = STATE_STYLE[state];

      const rect = this.add.rectangle(x, y, 28, 28, style.button)
        .setStrokeStyle(1, MENU.ink)
        .setInteractive({ useHandCursor: true });
      this.add.text(x, y, String(lv.id), textStyle(state === 'current' ? '#4b4453' : style.text, 13, true)).setOrigin(0.5);

      if (state === 'completed') {
        const chk = this.add.graphics();
        chk.lineStyle(2, 0x2f5f57, 1);
        chk.beginPath();
        chk.moveTo(x + 5, y + 5); chk.lineTo(x + 7, y + 7); chk.lineTo(x + 11, y + 2);
        chk.strokePath();
      } else if (state === 'locked') {
        const lock = this.add.graphics();
        lock.fillStyle(0x7a6f80, 1).fillRect(x + 6, y + 6, 7, 5);
        lock.lineStyle(1, 0x7a6f80, 1).strokeRect(x + 7, y + 3, 5, 4);
      }

      const underline = this.add.rectangle(x, 146, 18, 3, MENU.gold).setVisible(false);
      rect.on('pointerdown', () => this.selectLevel(lv.id));
      this.selector.push({ id: lv.id, rect, underline });
    });
  }

  // ---------- Tarjeta del capítulo ----------
  private buildDetail(): void {
    const x = 10, y = 154, w = 160, h = 84;
    this.add.rectangle(x + 2, y + 2, w, h, MENU.ink, 0.12).setOrigin(0);
    this.add.rectangle(x, y, w, h, MENU.cream).setOrigin(0).setStrokeStyle(1, MENU.ink);
    this.detailBand = this.add.rectangle(x, y, 4, h, MENU.mintDeep).setOrigin(0);
    this.add.rectangle(56, y + 10, 1, h - 20, MENU.ink, 0.15).setOrigin(0);

    this.add.text(34, 164, 'CAPÍTULO', textStyle('#7a6f80', 9, true)).setOrigin(0.5, 0);
    this.detailNumber = this.add.text(34, 176, '01', textStyle('#2f5f57', 28, true)).setOrigin(0.5, 0);

    this.detailTitle = this.add.text(64, 162, '', {
      ...textStyle('#4b4453', 11, true), wordWrap: { width: 98 }, lineSpacing: 1
    });
    this.detailSubtitle = this.add.text(64, 194, '', {
      ...textStyle('#5c5566', 9), wordWrap: { width: 98 }, lineSpacing: 1
    });
    this.detailStatus = this.add.text(64, 214, '', {
      ...textStyle('#5c5566', 9, true), wordWrap: { width: 98 }
    });

    this.add.rectangle(91, 259, 124, 24, MENU.ink, 0.16);
    this.ctaBg = this.add.rectangle(90, 257, 124, 24, MENU.header)
      .setStrokeStyle(1, MENU.ink)
      .setInteractive({ useHandCursor: true });
    this.ctaText = this.add.text(90, 257, 'Continuar', textStyle('#fff8e7', 11, true)).setOrigin(0.5)
      .setInteractive({ useHandCursor: true });
    this.ctaBg.on('pointerdown', () => this.startSelected());
    this.ctaText.on('pointerdown', () => this.startSelected());
  }

  // ---------- Pie ----------
  private buildFooter(): void {
    this.add.rectangle(0, 274, GAME_W, 46, MENU.footer).setOrigin(0);
    this.add.rectangle(0, 274, GAME_W, 1, MENU.ink, 0.2).setOrigin(0);

    const toggleSound = () => {
      audio.unlock();
      audio.startAmbient();
      audio.muted = !audio.muted;
      audio.place('plastico');
      this.soundIcon?.setTexture(audio.muted ? 'hud_sound_off' : 'hud_sound_on');
    };
    const soundBg = this.add.rectangle(24, 291, 26, 26, MENU.cream)
      .setStrokeStyle(1, MENU.ink)
      .setInteractive({ useHandCursor: true });
    this.soundIcon = this.add.image(24, 291, audio.muted ? 'hud_sound_off' : 'hud_sound_on').setScale(1.25);
    soundBg.on('pointerdown', toggleSound);
    this.add.text(38, 291, 'Sonido', textStyle('#5c5566', 9)).setOrigin(0, 0.5)
      .setInteractive({ useHandCursor: true }).on('pointerdown', toggleSound);

    const openHelp = () => { audio.unlock(); audio.carton(); this.showHelp(); };
    const helpBg = this.add.rectangle(78, 291, 26, 26, MENU.cream)
      .setStrokeStyle(1, MENU.ink)
      .setInteractive({ useHandCursor: true });
    this.add.text(78, 291, '?', textStyle('#4b4453', 14, true)).setOrigin(0.5);
    helpBg.on('pointerdown', openHelp);
    this.add.text(92, 291, 'Ayuda', textStyle('#5c5566', 9)).setOrigin(0, 0.5)
      .setInteractive({ useHandCursor: true }).on('pointerdown', openHelp);

    const allDone = LEVELS.filter(l => l.ready).every(l => SaveManager.isCompleted(l.id));
    const galleryBg = this.add.rectangle(132, 291, 26, 26, MENU.cream)
      .setStrokeStyle(1, MENU.ink)
      .setInteractive({ useHandCursor: true });
    this.add.text(132, 291, 'E.', textStyle(allDone ? '#3f7f73' : '#9b8fa0', 13, true)).setOrigin(0.5);
    const galleryLabel = this.add.text(146, 291, 'Cuaderno', textStyle(allDone ? '#5c5566' : '#9b8fa0', 8))
      .setOrigin(0, 0.5).setInteractive({ useHandCursor: true });
    const openGallery = () => {
      audio.unlock();
      audio.place('papel');
      if (!allDone) {
        this.showMenuNote('Completa los 5 capítulos para abrir el cuaderno de E.');
        return;
      }
      audio.stopAmbient();
      this.scene.start('Gallery');
    };
    galleryBg.on('pointerdown', openGallery);
    galleryLabel.on('pointerdown', openGallery);

    this.add.text(GAME_W / 2, 313, 'Hecho con cariño para Mimo — E.', textStyle('#a85a72', 8)).setOrigin(0.5);
  }

  // ---------- Estado y selección ----------
  private currentId(): number {
    const ready = LEVELS.filter(l => l.ready && l.id <= SaveManager.unlocked);
    const next = ready.find(l => !SaveManager.isCompleted(l.id));
    return (next ?? ready[ready.length - 1])?.id ?? LEVELS[0]?.id ?? 1;
  }

  private stateOf(id: number): ChapterState {
    const lv = LEVELS.find(l => l.id === id);
    if (!lv || !lv.ready || id > SaveManager.unlocked) return 'locked';
    if (SaveManager.isCompleted(id)) return 'completed';
    if (id === this.currentId()) return 'current';
    return 'open';
  }

  private selectLevel(id: number): void {
    if (this.helpOpen) return;
    this.selectedId = id;
    audio.unlock();
    audio.place('papel');
    this.renderSelected();
  }

  private moveSelection(dir: number): void {
    if (this.helpOpen) return;
    const ready = LEVELS.filter(l => l.ready);
    if (!ready.length) return;
    const idx = Math.max(0, ready.findIndex(l => l.id === this.selectedId));
    const next = ready[Phaser.Math.Clamp(idx + dir, 0, ready.length - 1)];
    if (next) this.selectLevel(next.id);
  }

  private renderSelected(): void {
    const lv = LEVELS.find(l => l.id === this.selectedId);
    if (!lv) return;

    const state = this.stateOf(lv.id);
    const style = STATE_STYLE[state];
    const progress = SaveManager.hasProgress(lv.id);

    const label = !lv.ready ? 'Próximamente'
      : state === 'locked' ? 'Bloqueado'
      : state === 'completed' ? 'Volver a jugar'
      : state === 'current' ? (progress ? 'Continuar' : 'Empezar capítulo')
      : 'Jugar';

    const status = !lv.ready ? 'Próximamente'
      : state === 'completed' ? 'Completado'
      : state === 'current' ? (progress ? 'En curso' : 'Siguiente capítulo')
      : state === 'open' ? 'Desbloqueado'
      : 'Completa el capítulo anterior';

    this.detailBand?.setFillStyle(style.accent);
    this.detailNumber?.setText(String(lv.id).padStart(2, '0')).setColor(style.text);
    this.detailTitle?.setText(lv.title);
    this.detailSubtitle?.setText(lv.subtitle);
    this.detailStatus?.setText(status).setColor(style.text);

    // El bloque puede ocupar una o dos líneas por texto: lo apilamos y, si
    // sobra aire, lo centramos para que la tarjeta no quede desequilibrada.
    if (this.detailTitle && this.detailSubtitle && this.detailStatus) {
      const gap = 3;
      const blockH = this.detailTitle.height + gap + this.detailSubtitle.height + gap + this.detailStatus.height;
      const top = 162 + Math.max(0, Math.min(10, (68 - blockH) / 2));
      this.detailTitle.setY(top);
      this.detailSubtitle.setY(top + this.detailTitle.height + gap);
      this.detailStatus.setY(this.detailSubtitle.y + this.detailSubtitle.height + gap);
    }

    this.ctaBg?.setFillStyle(style.cta);
    this.ctaText?.setText(label).setColor(style.ctaText);

    this.selector.forEach(b => {
      const selected = b.id === this.selectedId;
      b.rect.setStrokeStyle(selected ? 2 : 1, selected ? MENU.gold : MENU.ink);
      b.underline.setVisible(selected);
    });
  }

  private startSelected(): void {
    if (this.helpOpen) return;
    const lv = LEVELS.find(l => l.id === this.selectedId);
    if (!lv || !lv.ready || lv.id > SaveManager.unlocked) {
      audio.unlock();
      audio.error();
      this.cameras.main.shake(130, 0.004);
      return;
    }
    audio.unlock();
    audio.carton();
    // "Volver a jugar" debe empezar de cero: el save de un nivel completado
    // haría que el nivel se completara solo al cargarlo.
    if (SaveManager.isCompleted(lv.id)) SaveManager.resetLevel(lv.id);
    audio.stopAmbient();
    this.scene.start('Level', { levelId: lv.id });
  }

  private setupKikaBob(): void {
    this.kikaBob?.remove();
    this.kikaBob = undefined;
    if (!this.kika) return;
    if (SaveManager.reduceMotion) { this.kika.setY(74); return; }
    this.kikaBob = this.tweens.add({
      targets: this.kika, y: 73, duration: 1800, yoyo: true, repeat: -1, ease: 'Sine.easeInOut'
    });
  }

  private showKikaNote(): void {
    const notes = [
      'Mimo, Kika te manda un ronroneo.',
      'Kika dice: respira, lo estás haciendo bien.',
      'E. + Mimo + Kika.',
      'Kika aprobó este laboratorio.',
      'Un mimo para ti. — E.',
      'Kika se acurruca en tu regazo.'
    ];
    this.showMenuNote(notes[Math.floor(Math.random() * notes.length)]);
  }

  private showMenuNote(msg: string): void {
    this.kikaNote?.destroy();
    const note = this.add.text(90, 92, msg, {
      ...textStyle('#4b4453', 8),
      backgroundColor: '#fff8e7ee',
      padding: { x: 4, y: 2 },
      wordWrap: { width: 150 },
      align: 'center'
    }).setOrigin(0.5, 1).setDepth(60);
    this.kikaNote = note;
    if (SaveManager.reduceMotion) {
      this.time.delayedCall(2300, () => note.destroy());
      return;
    }
    note.setAlpha(0);
    this.tweens.add({ targets: note, alpha: 1, y: 90, duration: 160, ease: 'Quad.easeOut' });
    this.time.delayedCall(2300, () => {
      if (!note.active) return;
      this.tweens.add({ targets: note, alpha: 0, y: 84, duration: 220, onComplete: () => note.destroy() });
    });
  }

  // ---------- Bienvenida de primera vez ----------
  private showWelcome(): void {
    if (this.helpOpen || !SaveManager.shouldShowWelcome) return;
    this.helpOpen = true;

    const c = this.add.container(0, 0).setDepth(100);
    const block = this.add.rectangle(0, 0, GAME_W, GAME_H, 0x2e2a36, 0.72).setOrigin(0).setInteractive();
    const shadow = this.add.rectangle(92, 162, 168, 224, MENU.ink, 0.18);
    const panel = this.add.rectangle(90, 160, 168, 224, MENU.cream)
      .setStrokeStyle(1, MENU.ink)
      .setInteractive();
    const band = this.add.rectangle(90, 75, 168, 54, MENU.header);
    const bandLine = this.add.rectangle(90, 101, 168, 1, MENU.headerLight, 0.5);
    const title = this.add.text(90, 60, 'Para Mimo', textStyle('#fff8e7', 15, true)).setOrigin(0.5);
    const subtitle = this.add.text(90, 80, 'Un pequeño laboratorio para ti. — E.', textStyle('#bfe6d9', 9)).setOrigin(0.5);

    const steps = [
      'Abre una caja.',
      'Arrastra cada objeto a su lugar.',
      'Verde/OK = sí. Rojo/X = no.'
    ];
    const stepTexts: Phaser.GameObjects.GameObject[] = [];
    steps.forEach((line, i) => {
      const y = 120 + i * 26;
      const badge = this.add.circle(26, y, 7, MENU.mint).setStrokeStyle(1, MENU.ink);
      const num = this.add.text(26, y, String(i + 1), textStyle('#2f5f57', 8, true)).setOrigin(0.5);
      const text = this.add.text(40, y - 6, line, {
        ...textStyle('#4b4453', 10), wordWrap: { width: 120 }, lineSpacing: 1
      });
      stepTexts.push(badge, num, text);
    });
    const note = this.add.text(90, 196, 'Kika te espera dentro. — E.', textStyle('#6f6579', 8)).setOrigin(0.5);

    const ctaShadow = this.add.rectangle(91, 227, 132, 24, MENU.ink, 0.16);
    const cta = this.add.rectangle(90, 225, 132, 24, MENU.header)
      .setStrokeStyle(1, MENU.ink)
      .setInteractive({ useHandCursor: true });
    const ctaText = this.add.text(90, 225, 'Empezar capítulo 1', textStyle('#fff8e7', 10, true)).setOrigin(0.5)
      .setInteractive({ useHandCursor: true });
    const skip = this.add.text(90, 252, 'Saltar introducción', textStyle('#b96f55', 9))
      .setOrigin(0.5).setInteractive({ useHandCursor: true });

    let closed = false;
    const closeWelcome = () => {
      if (closed) return;
      closed = true;
      this.helpOpen = false;
      SaveManager.welcomeSeen = true;
      c.destroy();
    };
    const start = () => {
      if (closed) return;
      SaveManager.welcomeSeen = true;
      audio.unlock();
      audio.carton();
      audio.stopAmbient();
      closeWelcome();
      this.scene.start('Level', { levelId: 1 });
    };
    cta.on('pointerdown', start);
    ctaText.on('pointerdown', start);
    skip.on('pointerdown', () => { audio.unlock(); audio.place('papel'); closeWelcome(); });
    block.on('pointerdown', closeWelcome);
    this.input.keyboard?.once('keydown-ENTER', start);
    this.input.keyboard?.once('keydown-ESC', closeWelcome);

    c.add([block, shadow, panel, band, bandLine, title, subtitle, ...stepTexts, note, ctaShadow, cta, ctaText, skip]);
  }

  // ---------- Ayuda ----------
  private showHelp(): void {
    if (this.helpOpen) return;
    this.helpOpen = true;

    const c = this.add.container(0, 0).setDepth(100);
    const block = this.add.rectangle(0, 0, GAME_W, GAME_H, 0x2e2a36, 0.72).setOrigin(0).setInteractive();
    const shadow = this.add.rectangle(92, 160, 176, 252, MENU.ink, 0.18);
    const panel = this.add.rectangle(90, 158, 172, 252, MENU.cream)
      .setStrokeStyle(1, MENU.ink)
      .setInteractive();
    const title = this.add.text(90, 46, 'Cómo jugar', textStyle('#4b4453', 16, true)).setOrigin(0.5);

    const lines = [
      '1. Abre una caja.',
      '2. Arrastra el objeto.',
      '3. La sombra marca dónde cae.',
      '4. Toca para girar.',
      '5. Verde/OK = sí; rojo/X = no.',
      '6. Abre puertas tocándolas.'
    ];
    const body = this.add.text(24, 64, lines.join('\n'), {
      ...textStyle('#4b4453', 10), lineSpacing: 4, wordWrap: { width: 144 }
    });
    const info = this.add.text(90, 164, 'El progreso se guarda solo.', textStyle('#6f6579', 9)).setOrigin(0.5);
    const divider = this.add.rectangle(90, 176, 148, 1, MENU.ink, 0.15).setOrigin(0.5);

    // Instalación como app (PWA). En iPhone se muestra la ruta manual.
    const standalone = window.matchMedia?.('(display-mode: standalone)').matches
      || (navigator as unknown as { standalone?: boolean }).standalone === true;
    const installBg = this.add.rectangle(90, 190, 148, 20, MENU.mint)
      .setStrokeStyle(1, MENU.ink)
      .setInteractive({ useHandCursor: true });
    const installText = this.add.text(90, 190, standalone ? 'App instalada' : 'Instalar en el teléfono',
      textStyle('#2f5f57', 9, true)).setOrigin(0.5).setInteractive({ useHandCursor: true });
    const install = async () => {
      audio.unlock();
      if (standalone) return;
      const prompt = (window as unknown as {
        __installPrompt?: { prompt(): Promise<void>; userChoice: Promise<{ outcome: string }> };
      }).__installPrompt;
      if (prompt) {
        installText.setText('Abriendo instalación...');
        await prompt.prompt();
        const choice = await prompt.userChoice;
        (window as unknown as { __installPrompt?: unknown }).__installPrompt = undefined;
        installText.setText(choice.outcome === 'accepted' ? 'Instalada. ¡A jugar!' : 'Instalar en el teléfono');
        audio.place('plastico');
        return;
      }
      installText.setText('Compartir → Añadir a inicio');
      audio.place('papel');
    };
    installBg.on('pointerdown', install);
    installText.on('pointerdown', install);

    // Preferencia de accesibilidad.
    let motion = SaveManager.reduceMotion;
    const motionBg = this.add.rectangle(90, 214, 148, 18, MENU.cream)
      .setStrokeStyle(1, MENU.ink)
      .setInteractive({ useHandCursor: true });
    const motionText = this.add.text(90, 214, `Movimiento: ${motion ? 'reducido' : 'normal'}`,
      textStyle('#5c5566', 9, true)).setOrigin(0.5).setInteractive({ useHandCursor: true });
    const toggleMotion = () => {
      motion = !motion;
      SaveManager.reduceMotion = motion;
      motionText.setText(`Movimiento: ${motion ? 'reducido' : 'normal'}`);
      this.setupKikaBob();
      audio.place('plastico');
    };
    motionBg.on('pointerdown', toggleMotion);
    motionText.on('pointerdown', toggleMotion);

    // Borrar el progreso pide un segundo toque para evitar accidentes.
    let closed = false;
    let armed = false;
    let disarm: Phaser.Time.TimerEvent | undefined;
    const reset = this.add.text(90, 238, 'Borrar progreso', {
      ...textStyle('#b96f55', 10), padding: { x: 8, y: 4 }
    }).setOrigin(0.5).setInteractive({ useHandCursor: true });
    reset.on('pointerdown', () => {
      audio.unlock();
      if (!armed) {
        armed = true;
        reset.setText('¿Seguro? Se borra todo').setColor('#d85c5c');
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

    const close = this.add.text(90, 264, '¡A ordenar!', {
      ...textStyle('#fff8e7', 11, true), backgroundColor: '#3f7f73', padding: { x: 12, y: 5 }
    }).setOrigin(0.5).setInteractive({ useHandCursor: true });

    const closeHelp = () => {
      if (closed) return;
      closed = true;
      this.helpOpen = false;
      disarm?.remove();
      c.destroy();
    };
    close.on('pointerdown', () => { audio.unlock(); audio.place('papel'); closeHelp(); });
    block.on('pointerdown', closeHelp);
    this.input.keyboard?.once('keydown-ESC', closeHelp);

    c.add([block, shadow, panel, title, body, info, divider, installBg, installText, motionBg, motionText, reset, close]);
  }
}
