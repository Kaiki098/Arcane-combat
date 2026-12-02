import type { BiomeId } from './biomes';
import type { WallFaceSpec } from '../systems/DungeonMapSystem';
import type { DungeonCellType } from '../types/game';

export interface DungeonSpriteAsset {
  key: string;
  file: string;
}

export const DUNGEON_STAFF_KEY = 'dungeon-staff';

const WALL_KEY_BY_BIOME: Record<BiomeId, string> = {
  greenhouse: 'dungeon-wall-greenhouse',
  forge: 'dungeon-wall-forge',
  library: 'dungeon-wall-library',
  portal_gallery: 'dungeon-wall-gallery',
};

const LANDMARK_BOSS_KEY_BY_BIOME: Record<BiomeId, string> = {
  greenhouse: 'dungeon-landmark-greenhouse',
  forge: 'dungeon-landmark-forge',
  library: 'dungeon-landmark-library',
  portal_gallery: 'dungeon-landmark-portals',
};

const FEATURE_KEY_BY_CELL: Partial<Record<DungeonCellType, string>> = {
  chest: 'dungeon-feat-chest',
  secret_cache: 'dungeon-feat-secret-cache',
  shrine: 'dungeon-feat-shrine',
  key: 'dungeon-feat-key',
  trap: 'dungeon-feat-trap',
  exit: 'dungeon-feat-exit',
  encounter: 'dungeon-feat-encounter',
  boss: 'dungeon-feat-boss',
};

export const DUNGEON_SPRITE_ASSETS: readonly DungeonSpriteAsset[] = [
  { key: 'dungeon-feat-chest', file: 'chest.png' },
  { key: 'dungeon-feat-secret-cache', file: 'secret_cache.png' },
  { key: 'dungeon-feat-shrine', file: 'shrine.png' },
  { key: 'dungeon-feat-key', file: 'key.png' },
  { key: 'dungeon-feat-trap', file: 'trap.png' },
  { key: 'dungeon-feat-exit', file: 'exit.png' },
  { key: 'dungeon-feat-encounter', file: 'encounter.png' },
  { key: 'dungeon-feat-boss', file: 'boss.png' },
  { key: 'dungeon-wall-boss-door', file: 'boss_door.png' },
  { key: 'dungeon-wall-secret-cracked', file: 'secret_cracked.png' },
  { key: 'dungeon-landmark-portals', file: 'landmark_portals.png' },
  { key: 'dungeon-landmark-greenhouse', file: 'landmark_greenhouse.png' },
  { key: 'dungeon-landmark-forge', file: 'landmark_forge.png' },
  { key: 'dungeon-landmark-library', file: 'landmark_library.png' },
  { key: 'dungeon-wall-greenhouse', file: 'wall_greenhouse.png' },
  { key: 'dungeon-wall-forge', file: 'wall_forge.png' },
  { key: 'dungeon-wall-library', file: 'wall_library.png' },
  { key: 'dungeon-wall-gallery', file: 'wall_gallery.png' },
  { key: DUNGEON_STAFF_KEY, file: 'staff.png' },
] as const;

/** Resolve a chave da textura de parede para uma face específica do grid 2.5D. */
export function getWallTextureKey(spec: WallFaceSpec): string {
  switch (spec.variant) {
    case 'boss_door':
      return 'dungeon-wall-boss-door';
    case 'secret_cracked':
      return 'dungeon-wall-secret-cracked';
    case 'landmark_portals':
      return 'dungeon-landmark-portals';
    case 'landmark_boss':
      return LANDMARK_BOSS_KEY_BY_BIOME[spec.biome];
    default:
      return WALL_KEY_BY_BIOME[spec.biome];
  }
}

/** Resolve a chave da textura de objeto/POI no corredor 2.5D, ou null se não houver sprite. */
export function getFeatureTextureKey(cellType: DungeonCellType): string | null {
  return FEATURE_KEY_BY_CELL[cellType] ?? null;
}
