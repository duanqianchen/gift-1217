import { describe, expect, it, vi } from 'vitest';
import {
  InstancedMesh,
  MeshPhysicalMaterial,
  Points,
  PointsMaterial,
  Vector3,
} from 'three';
import { buildCrystalWorld } from './buildCrystalWorld';

describe('crystal globe world', () => {
  it('contains transmissive glass, a snow particle buffer, and instanced forest geometry', () => {
    const world = buildCrystalWorld();
    try {
      expect(world.glass.material).toBeInstanceOf(MeshPhysicalMaterial);
      expect(world.glass.material.transmission).toBeGreaterThan(0);
      expect(
        world.scene.children.some((child) => child instanceof Points),
      ).toBe(true);
      expect(
        world.scene.children.filter((child) => child instanceof InstancedMesh),
      ).toHaveLength(3);
    } finally {
      world.dispose();
    }
  });

  it('renders the snow sprite in the opaque transmission pass', () => {
    const world = buildCrystalWorld();
    try {
      const snow = world.scene.children.find(
        (object) => object instanceof Points,
      );
      const material = snow?.material;
      if (!(material instanceof PointsMaterial))
        throw new Error('Missing snow material');
      expect(material).toMatchObject({ transparent: false });
      expect(material.alphaTest).toBeGreaterThan(0);
      expect(material.map).not.toBeNull();
    } finally {
      world.dispose();
    }
  });

  it('lights one building without changing the other buildings', () => {
    const world = buildCrystalWorld();
    try {
      const inn = world.buildings.inn;
      expect(inn.light.intensity).toBe(0);
      const trimBatches = inn.wall.parent?.children.filter(
        (child) => child instanceof InstancedMesh,
      );
      expect(trimBatches?.map((batch) => batch.count)).toEqual([8, 8]);
      world.setBuildingLit('inn', true);
      expect(inn.light.intensity).toBeGreaterThan(0);
      expect(inn.window.emissiveIntensity).toBeGreaterThan(0);
      expect(world.buildings.chapel.light.intensity).toBe(0);
      expect(world.buildings.workshop.window.emissiveIntensity).toBe(0);
      world.setBuildingLit('inn', false);
      expect(inn.light.intensity).toBe(0);
      expect(inn.window.emissiveIntensity).toBe(0);
    } finally {
      world.dispose();
    }
  });

  it('disposes shared geometry once and also releases instanced resources', () => {
    const world = buildCrystalWorld();
    const shared = world.buildings.inn.wall.geometry;
    expect(world.buildings.workshop.wall.geometry).toBe(shared);
    const geometryDisposed = vi.fn();
    shared.addEventListener('dispose', geometryDisposed);
    const forest = world.scene.children.find(
      (child) => child instanceof InstancedMesh,
    );
    const forestDisposed = vi.fn();
    forest?.addEventListener('dispose', forestDisposed);
    world.dispose();
    world.dispose();
    expect(geometryDisposed).toHaveBeenCalledTimes(1);
    expect(forestDisposed).toHaveBeenCalledTimes(1);
    expect(world.scene.children).toHaveLength(0);
  });

  it('gives each chapter gift a distinct doorstep and independently lights the correct building', () => {
    const world = buildCrystalWorld('chapter');
    const ids = [
      'cafe',
      'library',
      'gift-shop',
      'bakery',
      'flower-shop',
      'post-office',
      'music-house',
      'ice-lake-cabin',
    ] as const;
    const positions: Vector3[] = [];
    try {
      expect(Object.keys(world.buildings).sort()).toEqual([...ids].sort());
      const lit = new Set<string>();
      for (const id of ids) {
        const doorstep = new Vector3();
        world.deliveryTarget(id, doorstep);
        expect(doorstep.length()).toBeGreaterThan(0.5);
        expect(
          doorstep.clone().sub(world.glass.position).length(),
        ).toBeLessThan(2);
        expect(
          positions.every((previous) => previous.distanceTo(doorstep) > 0.5),
        ).toBe(true);
        positions.push(doorstep);
        world.setBuildingLit(id, true);
        lit.add(id);
        for (const other of ids) {
          expect(world.buildings[other].light.intensity > 0).toBe(
            lit.has(other),
          );
          expect(world.buildings[other].window.emissiveIntensity > 0).toBe(
            lit.has(other),
          );
        }
      }
    } finally {
      world.dispose();
    }
  });
});
