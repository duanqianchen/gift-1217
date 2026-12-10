import {
  AmbientLight,
  BoxGeometry,
  BufferAttribute,
  BufferGeometry,
  Color,
  ConeGeometry,
  CylinderGeometry,
  DataTexture,
  DirectionalLight,
  DynamicDrawUsage,
  ExtrudeGeometry,
  Group,
  HemisphereLight,
  InstancedMesh,
  LinearFilter,
  MathUtils,
  Matrix4,
  Mesh,
  MeshPhysicalMaterial,
  MeshStandardMaterial,
  Object3D,
  OctahedronGeometry,
  PointLight,
  Points,
  PointsMaterial,
  Scene,
  Shape,
  SphereGeometry,
  TorusGeometry,
  Vector3,
  type Material,
} from 'three';
import type { BuildingId } from './crystalBuildings';

const floorHeight = -0.78;
const glassCenter = 0.4;
const foreground = '#102633';
const buildingLayout: Record<
  BuildingId,
  { x: number; z: number; rotation: number; scale: number; color: string }
> = {
  inn: { x: -0.65, z: 0.4, rotation: 0.2, scale: 0.9, color: '#943c42' },
  workshop: {
    x: 0.61,
    z: 0.36,
    rotation: -0.28,
    scale: 0.78,
    color: '#396e66',
  },
  chapel: { x: 0.02, z: -0.64, rotation: 0.03, scale: 0.83, color: '#84a9af' },
};

function mesh(
  parent: Object3D,
  geometry: BufferGeometry,
  material: Material,
  x: number,
  y: number,
  z: number,
) {
  const object = new Mesh(geometry, material);
  object.position.set(x, y, z);
  parent.add(object);
  return object;
}

function buildVillage(scene: Scene) {
  const wallGeometry = new BoxGeometry(0.84, 0.62, 0.69);
  const doorGeometry = new BoxGeometry(0.18, 0.31, 0.03);
  const frameGeometry = new BoxGeometry(0.19, 0.2, 0.034);
  const windowGeometry = new BoxGeometry(0.135, 0.145, 0.04);
  const roofShape = new Shape();
  roofShape.moveTo(-0.53, 0);
  roofShape.lineTo(0.53, 0);
  roofShape.lineTo(0, 0.37);
  roofShape.closePath();
  const roofGeometry = new ExtrudeGeometry(roofShape, {
    depth: 0.83,
    bevelEnabled: false,
  }).translate(0, 0, -0.415);
  const snow = new MeshStandardMaterial({ color: '#e3f2f7', roughness: 0.76 });
  const roof = new MeshStandardMaterial({ color: '#273746', roughness: 0.9 });
  const wood = new MeshStandardMaterial({ color: '#443423', roughness: 0.88 });
  const trim = new MeshStandardMaterial({ color: '#d7b583', roughness: 0.52 });
  const towerGeometry = new BoxGeometry(0.35, 0.59, 0.35);
  const towerRoofGeometry = new ConeGeometry(0.33, 0.46, 4).rotateY(
    Math.PI / 4,
  );
  const starGeometry = new OctahedronGeometry(0.09);

  function createBuilding(id: BuildingId) {
    const layout = buildingLayout[id];
    const building = new Group();
    building.name = id;
    building.position.set(layout.x, floorHeight + 0.03, layout.z);
    building.rotation.y = layout.rotation;
    building.scale.setScalar(layout.scale);
    scene.add(building);

    const wallMaterial = new MeshStandardMaterial({
      color: layout.color,
      roughness: 0.78,
    });
    const window = new MeshStandardMaterial({
      color: '#244654',
      roughness: 0.26,
      emissive: '#ffae59',
      emissiveIntensity: 0,
    });
    const wall = mesh(building, wallGeometry, wallMaterial, 0, 0.31, 0);
    mesh(building, roofGeometry, roof, 0, 0.61, 0);
    mesh(building, roofGeometry, snow, 0, 0.675, 0).scale.set(1.05, 0.96, 1.02);
    mesh(building, doorGeometry, wood, 0, 0.155, 0.355);
    const frames = new InstancedMesh(frameGeometry, trim, 8);
    const panes = new InstancedMesh(
      windowGeometry,
      window,
      id === 'chapel' ? 9 : 8,
    );
    const facade = new Matrix4();
    const local = new Matrix4();
    const transform = new Matrix4();
    let index = 0;
    for (const angle of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) {
      facade.makeRotationY(angle);
      const z = angle % Math.PI === 0 ? 0.35 : 0.425;
      for (const x of [-0.24, 0.24]) {
        local.makeTranslation(x, 0.365, z);
        frames.setMatrixAt(index, transform.multiplyMatrices(facade, local));
        local.makeTranslation(x, 0.365, z + 0.01);
        panes.setMatrixAt(index, transform.multiplyMatrices(facade, local));
        index += 1;
      }
    }
    building.add(frames, panes);
    if (id === 'chapel') {
      mesh(building, towerGeometry, wallMaterial, 0, 0.94, 0);
      mesh(building, towerRoofGeometry, snow, 0, 1.32, 0);
      mesh(building, starGeometry, trim, 0, 1.59, 0);
      panes.setMatrixAt(index, local.makeTranslation(0, 1.04, 0.182));
    }

    const light = new PointLight('#ffad67', 0, 1.75, 2);
    light.position.set(0, 0.4, 0.58);
    const doorstep = new Object3D();
    doorstep.position.set(0, 0.21, 0.57);
    building.add(light, doorstep);
    return { wall, window, light, doorstep };
  }

  const buildings = {
    inn: createBuilding('inn'),
    workshop: createBuilding('workshop'),
    chapel: createBuilding('chapel'),
  };
  return buildings;
}

function plantForest(scene: Scene) {
  const trees = [
    [-1.15, 0.63, 0.76],
    [-1.38, 0.23, 0.57],
    [-1.2, -0.47, 0.76],
    [-0.8, -0.98, 1.02],
    [-0.38, -1.21, 0.62],
    [0.49, -1.16, 0.94],
    [0.91, -0.95, 0.82],
    [1.17, -0.65, 0.78],
    [1.3, 0.66, 0.6],
    [0.96, 0.99, 0.62],
    [-0.78, 1.04, 0.59],
  ];
  const trunk = new InstancedMesh(
    new CylinderGeometry(0.046, 0.06, 0.27, 6),
    new MeshStandardMaterial({ color: '#584433', roughness: 0.96 }),
    trees.length,
  );
  const foliage = new InstancedMesh(
    new ConeGeometry(0.26, 0.51, 7),
    new MeshStandardMaterial({ color: '#fff', roughness: 0.88 }),
    trees.length * 2,
  );
  const snowCap = new InstancedMesh(
    new ConeGeometry(0.183, 0.37, 7),
    new MeshStandardMaterial({ color: '#c8e5e8', roughness: 0.92 }),
    trees.length,
  );
  const base = new Object3D();
  trees.forEach(([x, z, scale], i) => {
    base.rotation.y = i * 0.72;
    base.scale.setScalar(scale);
    base.position.set(x, floorHeight + 0.095 * scale, z);
    base.updateMatrix();
    trunk.setMatrixAt(i, base.matrix);
    base.position.y = floorHeight + 0.31 * scale;
    base.updateMatrix();
    foliage.setMatrixAt(i * 2, base.matrix);
    foliage.setColorAt(i * 2, new Color(i % 2 ? '#36685f' : '#275b55'));
    base.position.y = floorHeight + 0.49 * scale;
    base.scale.setScalar(scale * 0.83);
    base.updateMatrix();
    foliage.setMatrixAt(i * 2 + 1, base.matrix);
    foliage.setColorAt(i * 2 + 1, new Color('#578178'));
    base.position.y = floorHeight + 0.568 * scale;
    base.updateMatrix();
    snowCap.setMatrixAt(i, base.matrix);
  });
  scene.add(trunk, foliage, snowCap);
}

function addSnowParticles(scene: Scene) {
  const count = 280;
  const positions = new Float32Array(count * 3);
  const ranges = new Float32Array(count * 2);
  let seed = 1217;
  function sample() {
    seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
    return seed / 2 ** 32;
  }
  for (let i = 0; i < count; i++) {
    const angle = sample() * Math.PI * 2;
    const distance = 1.71 * Math.sqrt(sample());
    const top = glassCenter + Math.sqrt(1.86 ** 2 - distance ** 2);
    const bottom = Math.max(floorHeight + 0.05, 2 * glassCenter - top);
    const index = i * 3;
    positions[index] = distance * Math.cos(angle);
    positions[index + 1] = MathUtils.lerp(bottom, top, sample());
    positions[index + 2] = distance * Math.sin(angle);
    ranges[i * 2] = bottom;
    ranges[i * 2 + 1] = top;
  }
  const geometry = new BufferGeometry();
  const attribute = new BufferAttribute(positions, 3).setUsage(
    DynamicDrawUsage,
  );
  geometry.setAttribute('position', attribute);
  const diameter = 16;
  const rgba = new Uint8Array(diameter ** 2 * 4).fill(255);
  for (let y = 0; y < diameter; y++) {
    for (let x = 0; x < diameter; x++) {
      const distance = Math.hypot(
        x + 0.5 - diameter / 2,
        y + 0.5 - diameter / 2,
      );
      rgba[(y * diameter + x) * 4 + 3] = distance < diameter * 0.44 ? 255 : 0;
    }
  }
  const sprite = new DataTexture(rgba, diameter, diameter);
  sprite.magFilter = LinearFilter;
  sprite.minFilter = LinearFilter;
  sprite.needsUpdate = true;
  const snow = new Points(
    geometry,
    new PointsMaterial({
      color: '#e0f7ff',
      size: 0.028,
      map: sprite,
      // Alpha testing keeps snow in the pass sampled by the transmissive glass.
      alphaTest: 0.5,
    }),
  );
  snow.frustumCulled = false;
  scene.add(snow);
  return {
    sprite,
    advance(delta: number) {
      for (let i = 0; i < count; i++) {
        const pointY = i * 3 + 1;
        positions[pointY] -= delta * (0.16 + (i % 11) * 0.022);
        if (positions[pointY] < ranges[i * 2])
          positions[pointY] = ranges[i * 2 + 1];
      }
      attribute.needsUpdate = true;
    },
  };
}

export function buildCrystalWorld() {
  const scene = new Scene();
  scene.background = new Color(foreground);
  const ambient = new AmbientLight('#e2f5fc', 0.35);
  const hemisphere = new HemisphereLight('#afedff', '#655450', 1.6);
  const key = new DirectionalLight('#ffe8bc', 2.4);
  key.position.set(-3.1, 6, 5.3);
  const fill = new DirectionalLight('#94ddff', 1.1);
  fill.position.set(4.2, 1.4, -3.3);
  scene.add(ambient, hemisphere, key, fill);

  const brass = new MeshStandardMaterial({
    color: '#d6a95b',
    metalness: 0.76,
    roughness: 0.29,
  });
  const base = new MeshStandardMaterial({
    color: '#1c4244',
    metalness: 0.36,
    roughness: 0.31,
  });
  const ice = new MeshStandardMaterial({ color: '#dbeef1', roughness: 0.72 });
  mesh(scene, new CylinderGeometry(1.64, 1.85, 0.34, 80), base, 0, -1.02, 0);
  mesh(scene, new CylinderGeometry(1.62, 1.69, 0.14, 80), ice, 0, -0.85, 0);
  const upperRing = new TorusGeometry(1.65, 0.023, 12, 80).rotateX(Math.PI / 2);
  const lowerRing = new TorusGeometry(1.82, 0.026, 12, 80).rotateX(Math.PI / 2);
  mesh(scene, upperRing, brass, 0, -0.84, 0);
  mesh(scene, lowerRing, brass, 0, -1.15, 0);

  const buildings = buildVillage(scene);
  plantForest(scene);
  const gift = new Group();
  gift.visible = false;
  const wrapping = new MeshStandardMaterial({
    color: '#b82345',
    emissive: '#552027',
    roughness: 0.38,
  });
  mesh(gift, new BoxGeometry(0.2, 0.2, 0.2), wrapping, 0, 0, 0);
  mesh(gift, new BoxGeometry(0.049, 0.207, 0.207), brass, 0, 0, 0);
  mesh(gift, new BoxGeometry(0.207, 0.207, 0.049), brass, 0, 0, 0);
  mesh(gift, new OctahedronGeometry(0.064), brass, 0, 0.136, 0);
  scene.add(gift);

  const glass = new Mesh(
    new SphereGeometry(2, 80, 56),
    new MeshPhysicalMaterial({
      color: '#edfaff',
      transmission: 1,
      thickness: 0.12,
      ior: 1.42,
      roughness: 0.073,
      clearcoat: 1,
      clearcoatRoughness: 0.08,
      attenuationColor: '#b9e7f4',
      attenuationDistance: 5.5,
    }),
  );
  glass.position.y = glassCenter;
  scene.add(glass);
  const snow = addSnowParticles(scene);
  let disposed = false;

  return {
    scene,
    glass,
    gift,
    buildings,
    advanceSnow: snow.advance,
    setBuildingLit(id: BuildingId, lit: boolean) {
      const { light, window } = buildings[id];
      light.intensity = lit ? 1.1 : 0;
      window.emissiveIntensity = lit ? 2.1 : 0;
      window.color.set(lit ? '#ffc17c' : '#244654');
    },
    deliveryTarget(id: BuildingId, out: Vector3) {
      buildings[id].doorstep.getWorldPosition(out);
    },
    dispose() {
      if (disposed) return;
      disposed = true;
      const geometries = new Set<BufferGeometry>();
      const materials = new Set<Material>();
      scene.traverse((object) => {
        if (object instanceof Mesh || object instanceof Points) {
          geometries.add(object.geometry as BufferGeometry);
          const material = object.material as Material | Material[];
          for (const entry of Array.isArray(material) ? material : [material])
            materials.add(entry);
        }
        if (object instanceof InstancedMesh) object.dispose();
        if (object instanceof PointLight || object instanceof DirectionalLight)
          object.dispose();
      });
      for (const geometry of geometries) geometry.dispose();
      for (const material of materials) material.dispose();
      snow.sprite.dispose();
      scene.clear();
    },
  };
}
