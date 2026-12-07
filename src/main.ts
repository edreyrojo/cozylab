import Phaser from 'phaser';
import { registerSW } from 'virtual:pwa-register';
import { gameConfig } from './config/gameConfig';
import { BootScene } from './scenes/BootScene';
import { MenuScene } from './scenes/MenuScene';
import { LevelScene } from './scenes/LevelScene';
import { PolaroidModalScene } from './scenes/PolaroidModalScene';
import { GalleryScene } from './scenes/GalleryScene';

registerSW({ immediate: true });

// Guardamos el evento de instalación para ofrecerlo desde el menú.
window.addEventListener('beforeinstallprompt', event => {
  event.preventDefault();
  (window as unknown as { __installPrompt?: Event }).__installPrompt = event;
});
window.addEventListener('appinstalled', () => {
  (window as unknown as { __installPrompt?: Event }).__installPrompt = undefined;
});

const game = new Phaser.Game({
  ...gameConfig,
  scene: [BootScene, MenuScene, LevelScene, PolaroidModalScene, GalleryScene]
});

// Útil para depurar desde la consola del navegador en desarrollo.
if (import.meta.env.DEV) (window as unknown as { __GAME__: Phaser.Game }).__GAME__ = game;
