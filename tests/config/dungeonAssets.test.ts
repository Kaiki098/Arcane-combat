import { describe, expect, it } from 'vitest';
import type { BiomeId } from '../../src/config/biomes';
import {
  DUNGEON_SPRITE_ASSETS,
  DUNGEON_STAFF_KEY,
  getFeatureTextureKey,
  getWallTextureKey,
} from '../../src/config/dungeonAssets';
import type { WallVariant } from '../../src/systems/DungeonMapSystem';
import type { DungeonCellType } from '../../src/types/game';

describe('dungeonAssets', () => {
  const registeredKeys = new Set(DUNGEON_SPRITE_ASSETS.map((a) => a.key));

  it('mantém 19 sprites registrados com chaves e nomes de arquivo únicos e normalizados', () => {
    expect(DUNGEON_SPRITE_ASSETS).toHaveLength(19);
    expect(registeredKeys.size).toBe(DUNGEON_SPRITE_ASSETS.length);
    expect(registeredKeys.has(DUNGEON_STAFF_KEY)).toBe(true);

    const files = new Set<string>();
    for (const asset of DUNGEON_SPRITE_ASSETS) {
      expect(asset.file).toMatch(/^[a-z0-9_]+\.png$/);
      expect(files.has(asset.file)).toBe(false);
      files.add(asset.file);
    }
  });

  it('resolve chaves válidas para todas as variantes de parede e biomas', () => {
    const biomes: BiomeId[] = ['greenhouse', 'forge', 'library', 'portal_gallery'];
    const variants: WallVariant[] = [
      'plain',
      'lantern',
      'detail_a',
      'detail_b',
      'landmark_portals',
      'landmark_boss',
      'boss_door',
      'secret_cracked',
    ];

    for (const biome of biomes) {
      for (const variant of variants) {
        const key = getWallTextureKey({
          id: '0,0,north',
          biome,
          variant,
          seed: 42,
        });
        expect(registeredKeys.has(key)).toBe(true);
      }
    }
  });

  it('resolve chaves válidas para todos os objetos e POIs de corredor', () => {
    const featureCells: DungeonCellType[] = [
      'chest',
      'secret_cache',
      'shrine',
      'key',
      'trap',
      'exit',
      'encounter',
      'boss',
    ];

    for (const cell of featureCells) {
      const key = getFeatureTextureKey(cell);
      expect(key).not.toBeNull();
      expect(registeredKeys.has(key!)).toBe(true);
    }

    expect(getFeatureTextureKey('floor')).toBeNull();
    expect(getFeatureTextureKey('wall')).toBeNull();
  });
});
