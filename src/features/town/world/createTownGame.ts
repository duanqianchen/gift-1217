import * as Phaser from 'phaser';
import { worldActors } from '../content';
import { outdoorDecorations } from './fixtures';
import {
  gateSize,
  houseSize,
  paintDecoration,
  paintHouse,
  paintTownGround,
} from './outsideArt';
import {
  drawCharacterSheet,
  randomFrom,
  spriteHeight,
  spriteWidth,
} from './pixelArt';
import { paintProp, paintRoom } from './roomArt';
import {
  normalizeLocation,
  roomSpawn,
  townMap,
  townReturn,
  worldPlayfield,
  type TownBuilding,
  type WorldActor,
  type WorldLocation,
  type WorldTarget,
} from './townMap';
import { moveAlong, walkable, type Playfield, type Point } from './walk';

export type { WorldLocation, WorldTarget } from './townMap';
export { normalizeLocation } from './townMap';

export interface TownGameOptions {
  initial: WorldLocation;
  getAxis(): Point;
  isPaused(): boolean;
  isGateReady(): boolean;
  getReducedMotion?(): boolean;
  isPropVisible?(id: string): boolean;
  onNearby(target: WorldTarget | null): void;
  onPosition(location: WorldLocation): void;
  onReady(): void;
  onError(error: unknown): void;
}

export interface TownGame {
  goTo(location: WorldLocation): void;
  destroy(): void;
}

interface PositionedTarget extends Point {
  action: WorldTarget;
  image?: Phaser.GameObjects.Image;
}

const worldKey = 'town-adventure';
const movementPerMillisecond = 0.157;
const interactionRadius = 39;
const walkFrames = [1, 0, 2, 0];
const gatePalette = { roof: '#52496d', wall: '#677391', theme: 'gate' };

function townAsset(reference?: string) {
  return reference &&
    /^assets\/town\/(?:[\w.-]+\/)*[\w.-]+\.(?:png|webp|jpe?g)$/i.test(
      reference,
    ) &&
    !reference.split('/').some((part) => part === '.' || part === '..')
    ? `${import.meta.env.BASE_URL}${reference}`
    : null;
}

function textureAssetKey(path: string) {
  return `town-file:${path}`;
}

function positionX(size: { width: number }) {
  return size.width / 2;
}

function frameFor(direction: number, index: number) {
  return direction * 4 + index;
}

function viewportSize(host: HTMLElement) {
  return {
    width: Math.max(1, Math.round(host.clientWidth)),
    height: Math.max(1, Math.round(host.clientHeight)),
  };
}

export function createTownGame(
  host: HTMLElement,
  options: TownGameOptions,
): TownGame {
  let disposed = false;
  let firstRender = true;
  let requestedLocation: WorldLocation | undefined;
  const random = randomFrom(1217);
  const flakes = Array.from({ length: 39 }, () => ({
    x: random(),
    y: random(),
    speed: 0.014 + random() * 0.029,
    alpha: 0.22 + random() * 0.37,
  }));

  class TownScene extends Phaser.Scene {
    private location = normalizeLocation(options.initial);
    private building: TownBuilding | undefined;
    private field!: Playfield;
    private actors: WorldActor[] = [];
    private targets: PositionedTarget[] = [];
    private villagers: { image: Phaser.GameObjects.Sprite; blink: boolean }[] =
      [];
    private player: Phaser.GameObjects.Sprite | undefined;
    private shadow: Phaser.GameObjects.Ellipse | undefined;
    private door: Phaser.GameObjects.Image | undefined;
    private snow: Phaser.GameObjects.Graphics | undefined;
    private outline: Phaser.GameObjects.Graphics | undefined;
    private nearby = '';
    private direction = 0;
    private lit = false;
    private elapsed = 0;
    private walkElapsed = 0;

    constructor() {
      super(worldKey);
    }

    init(data?: { location?: WorldLocation }) {
      this.location = normalizeLocation(
        requestedLocation ?? data?.location ?? options.initial,
      );
      requestedLocation = undefined;
      this.building = townMap.locations.find(
        ({ id }) => id === this.location.sceneId,
      );
      this.actors = this.building
        ? worldActors.filter((actor) =>
            actor.kind === 'npc'
              ? actor.id === this.building?.friendId
              : actor.sceneId === this.location.sceneId,
          )
        : [];
      const field = worldPlayfield(this.location.sceneId);
      this.field = {
        bounds: field.bounds,
        obstacles: [
          ...field.obstacles,
          ...this.actors
            .filter(({ kind }) => kind === 'npc')
            .map(({ x, y }) => ({ x: x - 7, y: y - 5, width: 14, height: 9 })),
        ],
      };
      if (!walkable(this.field, this.location))
        this.location = roomSpawn(this.location.sceneId);
      this.targets = [];
      this.villagers = [];
      this.player = undefined;
      this.shadow = undefined;
      this.door = undefined;
      this.snow = undefined;
      this.outline = undefined;
      this.nearby = '';
      this.direction = 0;
      this.walkElapsed = 0;
      this.elapsed = 0;
    }

    preload() {
      this.preloadFile(townMap.player.sprite, true);
      for (const actor of this.actors)
        this.preloadFile(actor.sprite, actor.kind === 'npc');
      if (this.building) {
        this.preloadFile(this.building.interior, false);
      } else {
        for (const building of townMap.locations)
          this.preloadFile(building.facade, false);
        this.preloadFile(townMap.gate.facade, false);
        this.preloadFile(townMap.gate.openFacade, false);
      }
    }

    private preloadFile(reference: string | undefined, spritesheet: boolean) {
      const path = townAsset(reference);
      if (!path) return;
      const key = textureAssetKey(path);
      if (this.textures.exists(key)) return;
      if (spritesheet) {
        this.load.spritesheet(key, path, {
          frameWidth: spriteWidth,
          frameHeight: spriteHeight,
        });
      } else {
        this.load.image(key, path);
      }
    }

    create() {
      if (disposed) return;
      try {
        this.lit = options.isGateReady();
        if (this.building) this.createRoom(this.building);
        else this.createTown();
        const { x, y } = this.location;
        this.shadow = this.add
          .ellipse(x, y - 0.5, 20, 6, 0x343853, 0.26)
          .setDepth(y - 0.15);
        this.player = this.add
          .sprite(x, y, this.characterTexture(townMap.player.sprite))
          .setOrigin(0.5, 0.93)
          .setScale(1.13)
          .setDepth(y);
        this.player.setFrame(0);
        this.outline = this.add.graphics().setDepth(3000);
        this.setCamera();
        options.onNearby(null);
        options.onPosition({ ...this.location });
        if (firstRender) {
          firstRender = false;
          this.game.events.once(Phaser.Core.Events.POST_RENDER, () => {
            if (!disposed) options.onReady();
          });
        }
      } catch (error) {
        this.sys.pause();
        if (!disposed) options.onError(error);
      }
    }

    private paintedTexture(
      key: string,
      width: number,
      height: number,
      painter: (ctx: CanvasRenderingContext2D) => void,
    ) {
      if (this.textures.exists(key)) return key;
      const texture = this.textures.createCanvas(key, width, height);
      if (!texture) throw new Error(`Cannot allocate town texture: ${key}`);
      texture.context.imageSmoothingEnabled = false;
      painter(texture.context);
      texture.refresh();
      return key;
    }

    private fileKey(reference?: string) {
      const path = townAsset(reference);
      if (!path) return null;
      const key = textureAssetKey(path);
      return this.textures.exists(key) ? key : null;
    }

    private characterTexture(
      reference = 'placeholder:player',
      palette?: string,
    ) {
      const file = this.fileKey(reference);
      if (file && this.textures.get(file).has('15')) return file;
      const key = `actor:${reference}:${palette ?? ''}`;
      if (!this.textures.exists(key)) {
        this.paintedTexture(key, spriteWidth * 4, spriteHeight * 4, (ctx) =>
          drawCharacterSheet(ctx, reference, palette),
        );
        const sheet = this.textures.get(key);
        for (let index = 0; index < 16; index += 1) {
          sheet.add(
            index,
            0,
            (index % 4) * spriteWidth,
            Math.floor(index / 4) * spriteHeight,
            spriteWidth,
            spriteHeight,
          );
        }
      }
      return key;
    }

    private houseTexture(building: TownBuilding) {
      return (
        this.fileKey(building.facade) ??
        this.paintedTexture(
          `house:${building.id}`,
          houseSize.width,
          houseSize.height,
          (ctx) => paintHouse(ctx, building),
        )
      );
    }

    private gateTexture() {
      const { facade, openFacade } = townMap.gate;
      return (
        this.fileKey(this.lit ? openFacade : facade) ??
        this.paintedTexture(
          `gate:${this.lit}`,
          gateSize.width,
          gateSize.height,
          (ctx) => paintHouse(ctx, gatePalette, true, this.lit),
        )
      );
    }

    private createTown() {
      const ground = this.paintedTexture(
        'town:ground',
        townMap.width,
        townMap.height,
        paintTownGround,
      );
      this.add.image(0, 0, ground).setOrigin(0).setDepth(-2);
      for (const building of townMap.locations) {
        this.add
          .image(
            building.x - positionX(houseSize),
            building.y - houseSize.anchor,
            this.houseTexture(building),
          )
          .setOrigin(0)
          .setDisplaySize(houseSize.width, houseSize.height)
          .setDepth(building.y);
        this.add
          .text(building.doorX, building.doorY + 31, building.label, {
            fontFamily: 'ui-monospace, monospace',
            fontSize: '12px',
            color: '#44566d',
            resolution: 2,
          })
          .setOrigin(0.5)
          .setDepth(-1);
        this.targets.push({
          x: building.doorX,
          y: building.doorY,
          action: {
            kind: 'portal',
            id: building.id,
            label: building.label,
            destination: roomSpawn(building.id),
          },
        });
      }
      const gate = townMap.gate;
      this.door = this.add
        .image(
          gate.x - positionX(gateSize),
          gate.y - gateSize.anchor,
          this.gateTexture(),
        )
        .setOrigin(0)
        .setDisplaySize(gateSize.width, gateSize.height)
        .setDepth(gate.y);
      this.targets.push({
        x: gate.x,
        y: gate.y + 15,
        action: { kind: 'gate', id: 'gift-house', label: gate.label },
      });
      for (const decoration of outdoorDecorations) {
        const key = `decor:${decoration.kind}:${decoration.height ?? 0}`;
        const shade = this.paintedTexture(key, 144, 130, (ctx) =>
          paintDecoration(ctx, decoration),
        );
        this.add
          .image(decoration.x - 72, decoration.y - 111, shade)
          .setOrigin(0)
          .setDepth(decoration.y);
      }
      this.snow = this.add.graphics().setDepth(2200);
    }

    private createRoom(building: TownBuilding) {
      const { width, height, exitX, exitY } = townMap.room;
      const interior =
        this.fileKey(building.interior) ??
        this.paintedTexture(`interior:${building.id}`, width, height, (ctx) =>
          paintRoom(ctx, building),
        );
      this.add
        .image(0, 0, interior)
        .setOrigin(0)
        .setDisplaySize(width, height)
        .setDepth(-2);
      this.targets.push({
        x: exitX,
        y: exitY,
        action: {
          kind: 'portal',
          id: `exit:${building.id}`,
          label: '返回小镇',
          destination: townReturn(building),
        },
      });
      for (const actor of this.actors) {
        const action = { kind: actor.kind, id: actor.id, label: actor.label };
        if (actor.kind === 'npc') {
          this.add
            .ellipse(actor.x, actor.y - 1, 23, 7, 0x3d334d, 0.36)
            .setDepth(actor.y - 0.1);
          const image = this.add
            .sprite(
              actor.x,
              actor.y,
              this.characterTexture(actor.sprite, actor.palette),
            )
            .setOrigin(0.5, 0.93)
            .setScale(1.13)
            .setDepth(actor.y);
          image.setFrame(0);
          this.villagers.push({
            image,
            blink: actor.idleAnimation !== 'still',
          });
          this.targets.push({ ...actor, action });
        } else {
          const key =
            this.fileKey(actor.sprite) ??
            this.paintedTexture(`prop:${building.theme}`, 28, 29, (ctx) =>
              paintProp(ctx, building.theme),
            );
          const image = this.add
            .image(actor.x, actor.y + 1, key)
            .setOrigin(0.5, 0.75)
            .setDisplaySize(28, 29)
            .setDepth(actor.y);
          this.targets.push({ ...actor, action, image });
        }
      }
    }

    setCamera() {
      if (!this.player) return;
      const camera = this.cameras.main;
      const { width, height } = this.building ? townMap.room : townMap;
      const zoom = this.building
        ? Math.max(1.03, Math.min(camera.width / width, camera.height / height))
        : Math.max(1.08, Math.min(1.33, camera.width / 675));
      camera.setRoundPixels(true);
      camera.setZoom(zoom);
      // A fitted room stays centered on any axis that cannot scroll.
      const gutterX = Math.max(0, (camera.displayWidth - width) / 2);
      const gutterY = Math.max(0, (camera.displayHeight - height) / 2);
      camera.setBounds(
        -gutterX,
        -gutterY,
        width + 2 * gutterX,
        height + 2 * gutterY,
      );
      camera.centerOn(this.player.x, this.player.y);
      camera.startFollow(this.player, true, 0.14, 0.14);
      this.game.canvas.setAttribute(
        'aria-label',
        this.building?.label ?? '冬日小镇',
      );
    }

    travel(location: WorldLocation) {
      requestedLocation = location;
      if (this.sys.isActive()) this.scene.restart({ location });
    }

    update(_time: number, deltaMilliseconds: number) {
      if (disposed || !this.player || !this.shadow) return;
      this.elapsed += deltaMilliseconds;
      const paused = options.isPaused();
      const axis = paused ? { x: 0, y: 0 } : options.getAxis();
      const magnitude = Math.hypot(axis.x, axis.y);
      const motion = options.getReducedMotion?.() ?? false;
      let frame = this.elapsed % 2800 > 2650 && !motion ? 3 : 0;
      if (magnitude > 0.05) {
        const speed =
          (Math.min(deltaMilliseconds, 50) * movementPerMillisecond) /
          Math.max(1, magnitude);
        const position = moveAlong(this.field, this.location, {
          x: axis.x * speed,
          y: axis.y * speed,
        });
        this.direction =
          Math.abs(axis.x) > Math.abs(axis.y)
            ? axis.x < 0
              ? 1
              : 2
            : axis.y < 0
              ? 3
              : 0;
        if (position.x !== this.location.x || position.y !== this.location.y) {
          this.location = { sceneId: this.location.sceneId, ...position };
          this.walkElapsed += deltaMilliseconds;
          frame =
            walkFrames[Math.floor(this.walkElapsed / 96) % walkFrames.length];
          this.player.setPosition(position.x, position.y).setDepth(position.y);
          this.shadow
            .setPosition(position.x, position.y - 0.5)
            .setDepth(position.y - 0.15);
          options.onPosition({ ...this.location });
        }
      } else {
        this.walkElapsed = 0;
      }
      this.player.setFrame(frameFor(this.direction, frame));
      this.villagers.forEach(({ image, blink }, index) => {
        image.setFrame(
          blink && !motion && (this.elapsed + index * 345) % 2600 > 2465
            ? 3
            : 0,
        );
      });
      const gateReady = options.isGateReady();
      if (this.door && gateReady !== this.lit) {
        this.lit = gateReady;
        this.door
          .setTexture(this.gateTexture())
          .setDisplaySize(gateSize.width, gateSize.height);
      }
      this.updateNearby(paused);
      this.drawSnow(motion ? 0 : this.elapsed / 1000);
    }

    private updateNearby(paused: boolean) {
      let nearest: PositionedTarget | undefined;
      let distance = interactionRadius;
      for (const target of this.targets) {
        const visible =
          target.action.kind !== 'prop' ||
          options.isPropVisible?.(target.action.id) !== false;
        target.image?.setVisible(visible);
        if (paused || !visible) continue;
        const separation = Math.hypot(
          target.x - this.location.x,
          target.y - this.location.y,
        );
        if (separation < distance) {
          distance = separation;
          nearest = target;
        }
      }
      const id = nearest ? `${nearest.action.kind}:${nearest.action.id}` : '';
      if (id !== this.nearby) {
        this.nearby = id;
        options.onNearby(nearest?.action ?? null);
      }
      this.outline?.clear();
      if (!nearest || !this.outline) return;
      this.outline.fillStyle(0x3b4a63, 0.8);
      this.outline.fillRoundedRect(nearest.x - 9, nearest.y + 5, 18, 8, 3);
      this.outline.fillStyle(0xffdfa2, 1);
      this.outline.fillRect(nearest.x - 4, nearest.y + 8, 8, 2);
    }

    private drawSnow(seconds: number) {
      if (!this.snow) return;
      const view = this.cameras.main.worldView;
      this.snow.clear();
      for (const [index, flake] of flakes.entries()) {
        const x =
          view.x + ((flake.x + seconds * flake.speed * 0.32) % 1) * view.width;
        const y =
          view.y + ((flake.y + seconds * flake.speed) % 1) * view.height;
        const size = index % 5 === 0 ? 2 : 1;
        this.snow.fillStyle(0xf5f1de, flake.alpha);
        this.snow.fillRect(Math.floor(x), Math.floor(y), size, size);
      }
    }
  }

  const scene = new TownScene();
  const game = new Phaser.Game({
    type: Phaser.CANVAS,
    parent: host,
    ...viewportSize(host),
    backgroundColor: '#263852',
    pixelArt: true,
    banner: false,
    loader: { timeout: 15000 },
    audio: { noAudio: true },
    input: { keyboard: false, mouse: false, touch: false, gamepad: false },
    scene,
  });
  const resize = new ResizeObserver(() => {
    if (disposed || !game.isBooted) return;
    const { width, height } = viewportSize(host);
    if (width === game.scale.width && height === game.scale.height) return;
    game.scale.resize(width, height);
    scene.setCamera();
  });
  resize.observe(host);

  return {
    goTo(location) {
      if (!disposed) scene.travel(location);
    },
    destroy() {
      if (disposed) return;
      disposed = true;
      resize.disconnect();
      game.destroy(true);
    },
  };
}
