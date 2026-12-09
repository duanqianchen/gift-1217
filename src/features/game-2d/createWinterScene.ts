import * as Phaser from 'phaser';
import {
  paintWinterVillage,
  VILLAGE_HEIGHT,
  VILLAGE_WIDTH,
} from './paintWinterVillage';

export function createWinterScene(
  parent: HTMLElement,
  onRendered: () => void,
  onError: () => void,
) {
  let texture: Phaser.Textures.CanvasTexture | undefined;

  const game = new Phaser.Game({
    type: Phaser.CANVAS,
    parent,
    width: VILLAGE_WIDTH,
    height: VILLAGE_HEIGHT,
    backgroundColor: '#142830',
    pixelArt: true,
    banner: false,
    audio: { noAudio: true },
    input: { keyboard: false, mouse: false, touch: false, gamepad: false },
    fps: { target: 30, limit: 30 },
    scene: {
      create(this: Phaser.Scene) {
        try {
          const village = this.textures.createCanvas(
            'winter-village',
            VILLAGE_WIDTH,
            VILLAGE_HEIGHT,
          );
          if (!village) throw new Error('Could not create the village texture');

          texture = village;
          paintWinterVillage(village.context, false);
          village.refresh();
          this.add.image(0, 0, village).setOrigin(0);
          this.game.events.once(Phaser.Core.Events.POST_RENDER, onRendered);
        } catch {
          queueMicrotask(onError);
        }
      },
    },
  });

  return {
    setLights(lightsOn: boolean) {
      if (!texture) return;
      paintWinterVillage(texture.context, lightsOn);
      texture.refresh();
    },
    destroy() {
      game.destroy(true);
    },
  };
}
