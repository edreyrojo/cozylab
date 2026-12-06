import Phaser from 'phaser';

export const GAME_W = 180;
export const GAME_H = 320;
/** Distancia virtual a la que el objeto flota sobre el dedo mientras se arrastra. */
export const TOUCH_OFFSET = 32;

export const COLORS = {
  wall: 0xf6efdc, panel: 0xe9dcc0, ink: 0x4b4453, mint: 0xa8dcc6, mintD: 0x6fbf9f,
  blue: 0x9cc7e8, terra: 0xd99a7e, pink: 0xf2a7b8, pinkD: 0xd98aa0, red: 0xd85c5c, cream: 0xfff8e7
};

export const PIXEL_FONT = '"VT323", "Courier New", Courier, monospace';

export function textStyle(color = '#4b4453', size = 10, bold = false): Phaser.Types.GameObjects.Text.TextStyle {
  return {
    fontFamily: PIXEL_FONT,
    fontSize: `${size}px`,
    color,
    fontStyle: bold ? 'bold' : 'normal',
    // Un pelín de sombra ayuda a que el texto se lea sobre cualquier superficie.
    shadow: { offsetX: 1, offsetY: 1, color: '#00000022', blur: 0, fill: true }
  };
}

/** La lista de escenas se añade en main.ts para evitar imports circulares. */
export const gameConfig: Phaser.Types.Core.GameConfig = {
  type: Phaser.AUTO,
  parent: 'game',
  width: GAME_W,
  height: GAME_H,
  backgroundColor: '#f6efdc',
  pixelArt: true,
  antialias: false,
  roundPixels: true,
  audio: { noAudio: true }, // el audio es procedural (AudioManager)
  input: { activePointers: 2 },
  scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH }
};
