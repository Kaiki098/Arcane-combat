import type { BiomeId } from '../config/biomes';
import type { CardinalDirection } from '../types/game';

export const TILE_SIZE = 2;
export const WALL_HEIGHT = 2.5;
export const EYE_HEIGHT = 1.15;

export const DIRECTION_YAW: Record<CardinalDirection, number> = {
  north: 0,
  west: Math.PI / 2,
  south: Math.PI,
  east: -Math.PI / 2,
};

export const DIRECTION_FORWARD_VECTOR: Record<CardinalDirection, { dx: number; dz: number }> = {
  north: { dx: 0, dz: -1 },
  east: { dx: 1, dz: 0 },
  south: { dx: 0, dz: 1 },
  west: { dx: -1, dz: 0 },
};

export const DIRECTION_RIGHT_VECTOR: Record<CardinalDirection, { dx: number; dz: number }> = {
  north: { dx: 1, dz: 0 },
  east: { dx: 0, dz: 1 },
  south: { dx: -1, dz: 0 },
  west: { dx: 0, dz: -1 },
};

const BASE = import.meta.env.BASE_URL ?? '/';

export function getBiomeWallModelUrl(biome: BiomeId): string {
  return `${BASE}assets/models/${biome}/wall.glb`;
}

export function getBiomeFloorModelUrl(biome: BiomeId): string {
  return `${BASE}assets/models/${biome}/floor.glb`;
}

export function getBiomePropModelUrl(biome: BiomeId): string {
  return `${BASE}assets/models/${biome}/prop.glb`;
}

export function getFloorEnvironmentModelUrl(floor: number, biome: BiomeId): string {
  return `${BASE}assets/models/floors/floor${floor}_${biome}.glb`;
}

export const GLOBAL_MODEL_URLS = {
  wall: `${BASE}assets/models/wall.glb`,
  floor: `${BASE}assets/models/floor.glb`,
  prop: `${BASE}assets/models/prop.glb`,
  boss_door: `${BASE}assets/models/boss_door.glb`,
  secret_wall: `${BASE}assets/models/secret_wall.glb`,
} as const;
