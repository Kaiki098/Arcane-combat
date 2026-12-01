import { describe, expect, it } from 'vitest';
import {
  BIOME_BACKDROPS,
  BIOME_THEMES,
  FLOOR_BIOME_CYCLE,
  getBiomeForFloor,
  resolveActiveBiome,
} from '../../src/config/biomes';

describe('biomes config', () => {
  it('mapeia andares 1, 2 e 3 para Estufa, Forja e Biblioteca e cicla em andares seguintes', () => {
    expect(getBiomeForFloor(1)).toBe('greenhouse');
    expect(getBiomeForFloor(2)).toBe('forge');
    expect(getBiomeForFloor(3)).toBe('library');
    expect(getBiomeForFloor(4)).toBe('greenhouse');
    expect(getBiomeForFloor(5)).toBe('forge');
    expect(getBiomeForFloor(6)).toBe('library');
    expect(getBiomeForFloor(0)).toBe('greenhouse');
  });

  it('usa Galeria dos Portais na célula inicial (start) e o bioma do andar nas demais células', () => {
    expect(resolveActiveBiome(1, 'start')).toBe('portal_gallery');
    expect(resolveActiveBiome(2, 'start')).toBe('portal_gallery');
    expect(resolveActiveBiome(1, 'floor')).toBe('greenhouse');
    expect(resolveActiveBiome(2, 'encounter')).toBe('forge');
    expect(resolveActiveBiome(3, 'boss')).toBe('library');
  });

  it('possui paletas e assets oficiais do Figma configurados para todos os 4 biomas', () => {
    expect(BIOME_BACKDROPS).toHaveLength(4);
    const ids = [...FLOOR_BIOME_CYCLE, 'portal_gallery'] as const;
    for (const id of ids) {
      const theme = BIOME_THEMES[id];
      expect(theme.name.length).toBeGreaterThan(0);
      expect(theme.shortName.length).toBeGreaterThan(0);
      expect(theme.textureKey).toMatch(/^biome-/);
      expect(theme.file).toMatch(/\.png$/);
      expect(theme.ceilShades).toHaveLength(4);
      expect(theme.floorShades).toHaveLength(4);
      expect(theme.wallShades).toHaveLength(4);
      expect(theme.trimShades).toHaveLength(4);
    }
  });
});
