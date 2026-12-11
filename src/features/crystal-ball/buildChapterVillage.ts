import {
  BoxGeometry,
  BufferGeometry,
  Color,
  ConeGeometry,
  CylinderGeometry,
  ExtrudeGeometry,
  Group,
  InstancedMesh,
  Mesh,
  MeshStandardMaterial,
  Object3D,
  OctahedronGeometry,
  PointLight,
  Shape,
  SphereGeometry,
  TorusGeometry,
  type Material,
  type Scene,
} from 'three';
import {
  crystalChapterBuildings,
  type BuildingId,
  type ChapterBuildingId,
} from './crystalBuildings';

export interface CrystalBuilding {
  wall: Mesh;
  window: MeshStandardMaterial;
  light: PointLight;
  doorstep: Object3D;
  selection: Mesh[];
}

const styles: Record<
  ChapterBuildingId,
  { wall: string; roof: string; width: number; height: number; tilt?: number }
> = {
  cafe: { wall: '#913938', roof: '#71352e', width: 1.08, height: 1 },
  library: { wall: '#4b577c', roof: '#29395b', width: 0.95, height: 1.28 },
  'gift-shop': { wall: '#ad6858', roof: '#843a5d', width: 0.92, height: 0.94 },
  bakery: { wall: '#bd8658', roof: '#923d35', width: 1.08, height: 0.84 },
  'flower-shop': {
    wall: '#4c806e',
    roof: '#2b6662',
    width: 1.05,
    height: 0.86,
  },
  'post-office': {
    wall: '#9b5860',
    roof: '#61354c',
    width: 0.94,
    height: 1.14,
  },
  'music-house': {
    wall: '#406585',
    roof: '#30435f',
    width: 0.91,
    height: 1.05,
  },
  'ice-lake-cabin': {
    wall: '#866856',
    roof: '#435b72',
    width: 1.14,
    height: 0.76,
    tilt: -0.12,
  },
};

function sculpt(
  parent: Object3D,
  geometry: BufferGeometry,
  material: Material,
  x: number,
  y: number,
  z: number,
) {
  const shape = new Mesh(geometry, material);
  shape.position.set(x, y, z);
  parent.add(shape);
  return shape;
}

function tagFacade(id: BuildingId, pieces: Mesh[]) {
  for (const piece of pieces) piece.userData.buildingId = id;
  return pieces;
}

export function buildChapterVillage(scene: Scene, floorHeight: number) {
  const block = new BoxGeometry();
  const cone = new ConeGeometry(0.5, 1, 8);
  const bar = new CylinderGeometry(0.5, 0.5, 1, 12);
  const diamond = new OctahedronGeometry(0.5);
  const globe = new SphereGeometry(0.5, 12, 8);
  const wreathRing = new TorusGeometry(0.5, 0.16, 6, 12);
  const gableShape = new Shape();
  gableShape.moveTo(-0.53, 0);
  gableShape.lineTo(0.53, 0);
  gableShape.lineTo(0, 0.68);
  gableShape.closePath();
  const gable = new ExtrudeGeometry(gableShape, {
    depth: 1,
    bevelEnabled: false,
  }).translate(0, 0, -0.5);

  const snow = new MeshStandardMaterial({ color: '#e7f3fa', roughness: 0.69 });
  const brass = new MeshStandardMaterial({
    color: '#e5b978',
    roughness: 0.3,
    metalness: 0.65,
  });
  const teal = new MeshStandardMaterial({ color: '#335955', roughness: 0.84 });
  const red = new MeshStandardMaterial({ color: '#ab3856', roughness: 0.4 });
  const dark = new MeshStandardMaterial({ color: '#41333b', roughness: 0.82 });
  const trim = new MeshStandardMaterial({ color: '#b6a091', roughness: 0.63 });
  const transform = new Object3D();

  function box(
    parent: Object3D,
    material: Material,
    x: number,
    y: number,
    z: number,
    width: number,
    height: number,
    depth: number,
  ) {
    const shape = sculpt(parent, block, material, x, y, z);
    shape.scale.set(width, height, depth);
    return shape;
  }

  function build(id: ChapterBuildingId, index: number): CrystalBuilding {
    const style = styles[id];
    const ringAngle = 0.43 + (index * Math.PI) / 4;
    const building = new Group();
    building.name = id;
    building.position.set(
      Math.sin(ringAngle) * 1.02,
      floorHeight + 0.015,
      Math.cos(ringAngle) * 1.02,
    );
    building.rotation.y = ringAngle + (style.tilt ?? 0);
    building.scale.set(0.52 * style.width, 0.59 * style.height, 0.49);
    scene.add(building);

    const facade = new MeshStandardMaterial({
      color: style.wall,
      roughness: 0.72,
    });
    const roofColor = new MeshStandardMaterial({
      color: style.roof,
      roughness: 0.75,
    });
    const pane = new MeshStandardMaterial({
      color: '#213954',
      emissive: '#ffc06d',
      emissiveIntensity: 0,
      roughness: 0.36,
    });
    const wall = box(building, facade, 0, 0.34, 0, 0.91, 0.68, 0.71);
    const roof = sculpt(building, gable, roofColor, 0, 0.65, 0);
    roof.scale.set(1.055, id === 'ice-lake-cabin' ? 0.72 : 0.61, 0.84);
    const roofSnow = sculpt(building, gable, snow, 0, 0.704, 0);
    roofSnow.scale.copy(roof.scale).multiplyScalar(1.015);
    roofSnow.scale.y *= 0.91;
    box(building, dark, 0, 0.187, 0.366, 0.22, 0.38, 0.046);
    box(building, brass, 0, 0.387, 0.367, 0.29, 0.044, 0.05);
    box(building, snow, 0, 0.035, 0.425, 0.37, 0.07, 0.14);

    const frames = new InstancedMesh(block, trim, 8);
    const panes = new InstancedMesh(block, pane, 8);
    let windowIndex = 0;
    for (const angle of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) {
      const faceWidth = angle % Math.PI === 0 ? 0.71 : 0.91;
      for (const x of [-0.24, 0.24]) {
        const z = faceWidth / 2 + 0.012;
        transform.rotation.set(0, angle, 0);
        transform.position.set(
          x * Math.cos(angle) + z * Math.sin(angle),
          0.39,
          -x * Math.sin(angle) + z * Math.cos(angle),
        );
        transform.scale.set(0.187, 0.247, 0.043);
        transform.updateMatrix();
        frames.setMatrixAt(windowIndex, transform.matrix);
        transform.position.x += 0.025 * Math.sin(angle);
        transform.position.z += 0.025 * Math.cos(angle);
        transform.scale.set(0.129, 0.179, 0.028);
        transform.updateMatrix();
        panes.setMatrixAt(windowIndex, transform.matrix);
        windowIndex += 1;
      }
    }
    building.add(frames, panes);

    switch (id) {
      case 'cafe': {
        box(building, red, 0, 0.59, 0.436, 0.87, 0.085, 0.23).rotation.x = 0.22;
        box(building, facade, -0.29, 0.875, -0.12, 0.15, 0.42, 0.18);
        box(building, snow, -0.29, 1.09, -0.12, 0.188, 0.046, 0.211);
        const cafeSign = sculpt(building, wreathRing, brass, 0, 0.77, 0.438);
        cafeSign.scale.setScalar(0.115);
        break;
      }
      case 'library': {
        box(building, trim, 0, 0.72, 0.427, 0.36, 0.52, 0.23);
        const crest = sculpt(building, cone, roofColor, 0, 1.025, 0.427);
        crest.scale.set(0.51, 0.31, 0.41);
        box(building, pane, 0, 0.789, 0.554, 0.14, 0.21, 0.04);
        break;
      }
      case 'gift-shop': {
        box(building, red, 0, 0.51, 0.426, 0.38, 0.16, 0.069);
        box(building, brass, 0, 0.51, 0.468, 0.054, 0.165, 0.025);
        box(building, brass, 0, 0.51, 0.477, 0.385, 0.035, 0.026);
        sculpt(building, diamond, brass, 0, 0.643, 0.448).scale.setScalar(0.12);
        break;
      }
      case 'bakery': {
        box(building, facade, 0.28, 0.74, 0.18, 0.2, 0.51, 0.19);
        box(building, snow, 0.28, 1.01, 0.18, 0.24, 0.053, 0.23);
        sculpt(building, globe, brass, 0, 0.586, 0.427).scale.set(
          0.31,
          0.115,
          0.13,
        );
        break;
      }
      case 'flower-shop': {
        box(building, teal, 0, 0.564, 0.435, 0.87, 0.084, 0.2);
        const planters = new InstancedMesh(block, dark, 2);
        const blooms = new InstancedMesh(globe, red, 4);
        transform.rotation.set(0, 0, 0);
        for (const [number, side] of [-1, 1].entries()) {
          transform.position.set(side * 0.285, 0.125, 0.44);
          transform.scale.set(0.24, 0.118, 0.171);
          transform.updateMatrix();
          planters.setMatrixAt(number, transform.matrix);
          transform.scale.setScalar(0.11);
          transform.position.y = 0.228;
          transform.position.x -= 0.048;
          transform.updateMatrix();
          blooms.setMatrixAt(number * 2, transform.matrix);
          transform.position.x += 0.096;
          transform.updateMatrix();
          blooms.setMatrixAt(number * 2 + 1, transform.matrix);
        }
        building.add(planters, blooms);
        break;
      }
      case 'post-office':
        box(building, red, 0.33, 0.156, 0.53, 0.125, 0.32, 0.102);
        box(building, brass, 0.33, 0.21, 0.587, 0.089, 0.022, 0.021);
        box(building, trim, 0, 0.63, 0.463, 0.36, 0.134, 0.065);
        box(building, dark, 0, 0.628, 0.508, 0.235, 0.03, 0.024);
        break;
      case 'music-house': {
        box(building, facade, 0, 0.81, -0.081, 0.31, 0.72, 0.31);
        sculpt(building, cone, snow, 0, 1.205, -0.081).scale.set(
          0.47,
          0.38,
          0.47,
        );
        sculpt(building, bar, brass, 0, 1.002, 0.079).scale.set(
          0.126,
          0.141,
          0.126,
        );
        box(building, pane, 0, 0.889, 0.082, 0.111, 0.185, 0.037);
        break;
      }
      case 'ice-lake-cabin': {
        const logs = new InstancedMesh(bar, dark, 6);
        transform.rotation.set(0, 0, Math.PI / 2);
        transform.scale.set(0.046, 0.94, 0.046);
        for (let i = 0; i < logs.count; i++) {
          transform.position.set(
            0,
            0.11 + (i % 3) * 0.183,
            (i < 3 ? -1 : 1) * 0.365,
          );
          transform.updateMatrix();
          logs.setMatrixAt(i, transform.matrix);
        }
        building.add(logs);
        break;
      }
    }

    const light = new PointLight('#ffae72', 0, 0.55, 2);
    light.position.set(0, 0.32, 0.52);
    const doorstep = new Object3D();
    doorstep.position.set(0, 0.16, 0.58);
    building.add(light, doorstep);
    return {
      wall,
      window: pane,
      light,
      doorstep,
      selection: tagFacade(id, [wall, roof, roofSnow]),
    };
  }

  const buildings = Object.fromEntries(
    crystalChapterBuildings.map(({ id }, index) => [id, build(id, index)]),
  ) as Record<ChapterBuildingId, CrystalBuilding>;

  buildPlaza(scene, floorHeight, {
    snow,
    brass,
    teal,
    red,
    dark,
    block,
    cone,
    diamond,
    globe,
  });
  return buildings;
}

function buildPlaza(
  scene: Scene,
  floorHeight: number,
  materials: {
    snow: MeshStandardMaterial;
    brass: MeshStandardMaterial;
    teal: MeshStandardMaterial;
    red: MeshStandardMaterial;
    dark: MeshStandardMaterial;
    block: BoxGeometry;
    cone: ConeGeometry;
    diamond: OctahedronGeometry;
    globe: SphereGeometry;
  },
) {
  const { snow, brass, teal, red, dark, block, cone, diamond, globe } =
    materials;
  const plaza = new Group();
  plaza.position.y = floorHeight;
  scene.add(plaza);
  const plazaStone = new MeshStandardMaterial({
    color: '#91b8cb',
    roughness: 0.8,
  });
  sculpt(
    plaza,
    new CylinderGeometry(0.64, 0.64, 0.033, 40),
    plazaStone,
    0,
    0.01,
    0,
  );
  sculpt(
    plaza,
    new TorusGeometry(0.58, 0.01, 6, 64).rotateX(Math.PI / 2),
    snow,
    0,
    0.031,
    0,
  );

  const contacts = new Object3D();
  const cobbles = new InstancedMesh(block, snow, 40);
  for (let i = 0; i < cobbles.count; i++) {
    const angle = (i / cobbles.count) * Math.PI * 2;
    contacts.rotation.set(0, angle, 0);
    contacts.position.set(
      Math.sin(angle) * 0.68,
      0.019,
      Math.cos(angle) * 0.68,
    );
    contacts.scale.set(0.077, 0.026, 0.073);
    contacts.updateMatrix();
    cobbles.setMatrixAt(i, contacts.matrix);
    cobbles.setColorAt(i, new Color(i % 3 === 0 ? '#9aabb9' : '#b9cad0'));
  }
  plaza.add(cobbles);

  const trunk = new CylinderGeometry(0.053, 0.083, 0.3, 9);
  sculpt(plaza, trunk, dark, 0, 0.15, 0);
  for (let level = 0; level < 3; level++) {
    const span = 0.66 - level * 0.138;
    sculpt(plaza, cone, teal, 0, 0.37 + level * 0.213, 0).scale.set(
      span,
      0.44,
      span,
    );
    sculpt(plaza, cone, snow, 0, 0.451 + level * 0.213, 0).scale.set(
      span * 0.82,
      0.36,
      span * 0.82,
    );
  }
  const star = sculpt(plaza, diamond, brass, 0, 1.117, 0);
  star.scale.set(0.129, 0.22, 0.125);
  const baubles = new InstancedMesh(globe, red, 21);
  for (let i = 0; i < baubles.count; i++) {
    const level = Math.floor(i / 7);
    const angle = (i / 7) * Math.PI * 2 + level * 0.44;
    const radius = 0.297 - level * 0.066;
    contacts.position.set(
      Math.cos(angle) * radius,
      0.25 + level * 0.219,
      Math.sin(angle) * radius,
    );
    contacts.scale.setScalar(0.062);
    contacts.updateMatrix();
    baubles.setMatrixAt(i, contacts.matrix);
    baubles.setColorAt(i, new Color(i % 2 ? '#ffd381' : '#fff0cb'));
  }
  plaza.add(baubles);

  const ice = new MeshStandardMaterial({
    color: '#4b87a8',
    roughness: 0.24,
    metalness: 0.34,
  });
  const pondAngle = 0.02;
  sculpt(
    plaza,
    new CylinderGeometry(0.212, 0.214, 0.018, 26),
    ice,
    Math.sin(pondAngle) * 0.9,
    0.023,
    Math.cos(pondAngle) * 0.9,
  ).scale.set(1, 1, 0.78);
  sculpt(
    plaza,
    new TorusGeometry(0.215, 0.011, 6, 32).rotateX(Math.PI / 2),
    snow,
    Math.sin(pondAngle) * 0.9,
    0.033,
    Math.cos(pondAngle) * 0.9,
  ).scale.set(1, 1, 0.78);
}
