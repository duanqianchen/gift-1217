import { BoxGeometry, Color, Mesh, MeshBasicMaterial, Scene } from 'three';

/** An HDR studio for the glass and brass with moonlight and two soft reflections. */
export class ChapterEnvironment extends Scene {
  private readonly panel = new BoxGeometry();

  constructor() {
    super();
    this.background = new Color('#223347');
    const panels = [
      {
        color: '#c7edff',
        strength: 8,
        x: -9,
        y: 5,
        z: 1,
        width: 1.8,
        height: 6.9,
      },
      {
        color: '#b5ddff',
        strength: 5,
        x: 8,
        y: 4,
        z: -4.5,
        width: 1.15,
        height: 5.8,
      },
      {
        color: '#ffe1be',
        strength: 6,
        x: 0,
        y: 9,
        z: 3,
        width: 2.2,
        height: 1.9,
      },
      {
        color: '#589bcb',
        strength: 2,
        x: 1,
        y: 0,
        z: -9,
        width: 5,
        height: 2.7,
      },
    ];
    for (const { color, strength, x, y, z, width, height } of panels) {
      const emitter = new Mesh(
        this.panel,
        new MeshBasicMaterial({
          color: new Color(color).multiplyScalar(strength),
        }),
      );
      emitter.position.set(x, y, z);
      emitter.scale.set(width, height, 0.1);
      emitter.lookAt(0, 0, 0);
      this.add(emitter);
    }
  }

  dispose() {
    for (const panel of this.children) {
      if (panel instanceof Mesh) panel.material.dispose();
    }
    this.panel.dispose();
    this.clear();
  }
}
