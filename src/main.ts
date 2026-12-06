import Phaser from 'phaser';
import { registerSW } from 'virtual:pwa-register';
import { gameConfig } from './config/gameConfig';
import { BootScene } from './scenes/BootScene';
import { MenuScene } from './scenes/MenuScene';
import { LevelScene } from './scenes/LevelScene';
import { PolaroidModalScene } from './scenes/PolaroidModalScene';

registerSW({ immediate: true });

const game = new Phaser.Game({ ...gameConfig, scene: [BootScene, MenuScene, LevelScene, PolaroidModalScene] });

// Útil para depurar desde la consola del navegador en desarrollo.
if (import.meta.env.DEV) (window as unknown as { __GAME__: Phaser.Game }).__GAME__ = game;
