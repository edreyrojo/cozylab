import Phaser from 'phaser';
import { ASSET_KEYS, USE_REAL_SPRITES, spritePath } from '../config/AssetManifest';
import { generatePlaceholderSprites } from '../graphics/PlaceholderSprites';

export class BootScene extends Phaser.Scene {
  constructor() { super('Boot'); }

  preload(): void {
    if (!USE_REAL_SPRITES) return;
    this.load.on('loaderror', () => { /* falta un PNG: se usará el placeholder */ });
    ASSET_KEYS.forEach(k => this.load.image(k, spritePath(k)));
  }

  create(): void {
    generatePlaceholderSprites(this);

    // La fuente pixel se carga por CSS. Esperamos a que esté lista para que
    // los textos de Phaser no se dibujen con la fuente de reserva.
    const startMenu = () => this.scene.start('Menu');
    if (document.fonts?.load) {
      document.fonts.load('16px VT323').then(startMenu).catch(startMenu);
    } else {
      startMenu();
    }
  }
}
