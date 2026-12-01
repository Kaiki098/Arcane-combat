import type { DungeonCellType } from '../types/game';

export type BiomeId = 'greenhouse' | 'portal_gallery' | 'forge' | 'library';
export type FloorBiomeId = Exclude<BiomeId, 'portal_gallery'>;

export interface BiomeTheme {
  id: BiomeId;
  name: string;
  shortName: string;
  subtitle: string;
  textureKey: string;
  file: string;
  bgHex: number;
  ceilShades: readonly [number, number, number, number];
  floorShades: readonly [number, number, number, number];
  wallShades: readonly [number, number, number, number];
  trimShades: readonly [number, number, number, number];
  accentHex: number;
  secondaryHex: number;
  warmHex: number;
}

export const FLOOR_BIOME_CYCLE: readonly FloorBiomeId[] = ['greenhouse', 'forge', 'library'];

export const BIOME_THEMES: Record<BiomeId, BiomeTheme> = {
  greenhouse: {
    id: 'greenhouse',
    name: 'Estufa Fosforescente',
    shortName: 'ESTUFA',
    subtitle: 'Flora fora de controle',
    textureKey: 'biome-greenhouse',
    file: 'greenhouse.png',
    bgHex: 0x120d21,
    ceilShades: [0x1c1532, 0x17112a, 0x120d22, 0x0d0919],
    floorShades: [0x4c3a6e, 0x3f2f5d, 0x33254c, 0x261b3b],
    wallShades: [0x352852, 0x2b2044, 0x221936, 0x191229],
    trimShades: [0x5e4a82, 0x4b3a69, 0x3a2c54, 0x2a1f3e],
    accentHex: 0x68f2b8,
    secondaryHex: 0x5de2e7,
    warmHex: 0xff7c57,
  },
  portal_gallery: {
    id: 'portal_gallery',
    name: 'Galeria dos Portais',
    shortName: 'PORTAIS',
    subtitle: 'Um respiro entre os biomas',
    textureKey: 'biome-portal-gallery',
    file: 'portal-gallery.png',
    bgHex: 0x110c1e,
    ceilShades: [0x1d1633, 0x18122b, 0x130e23, 0x0e0a1a],
    floorShades: [0x523f75, 0x453464, 0x382952, 0x2b1f40],
    wallShades: [0x382b56, 0x2e2347, 0x241b39, 0x1a132a],
    trimShades: [0x6c5691, 0x574478, 0x43335e, 0x302445],
    accentHex: 0xf8cd72,
    secondaryHex: 0x5de2e7,
    warmHex: 0xff7c57,
  },
  forge: {
    id: 'forge',
    name: 'Forja Efervescente',
    shortName: 'FORJA',
    subtitle: 'Alquimia em ebulição',
    textureKey: 'biome-forge',
    file: 'forge.png',
    bgHex: 0x130d1e,
    ceilShades: [0x1f1630, 0x191228, 0x140e20, 0x0e0a17],
    floorShades: [0x4f3d6e, 0x42325e, 0x36284d, 0x291e3c],
    wallShades: [0x3b2a52, 0x302244, 0x251a36, 0x1b1228],
    trimShades: [0xd98a54, 0xb86d42, 0x8f5232, 0x633722],
    accentHex: 0x68f2b8,
    secondaryHex: 0xf8cd72,
    warmHex: 0xff7c57,
  },
  library: {
    id: 'library',
    name: 'Biblioteca Tempestuosa',
    shortName: 'BIBLIOTECA',
    subtitle: 'Conhecimento eletrizante',
    textureKey: 'biome-library',
    file: 'library.png',
    bgHex: 0x110c20,
    ceilShades: [0x1b1433, 0x16102a, 0x110c22, 0x0c0819],
    floorShades: [0x523f78, 0x453466, 0x382954, 0x2a1f42],
    wallShades: [0x372959, 0x2d214a, 0x23193b, 0x19122b],
    trimShades: [0x7e66b0, 0x655091, 0x4e3d73, 0x382b54],
    accentHex: 0x5de2e7,
    secondaryHex: 0xa78bfa,
    warmHex: 0xf8cd72,
  },
};

export const BIOME_BACKDROPS = Object.values(BIOME_THEMES).map((theme) => ({
  key: theme.textureKey,
  file: theme.file,
}));

/** Retorna o bioma principal do andar (1: Estufa, 2: Forja, 3: Biblioteca, ciclando em 4+). */
export function getBiomeForFloor(floor: number): FloorBiomeId {
  const safeFloor = Math.max(1, Math.floor(floor));
  return FLOOR_BIOME_CYCLE[(safeFloor - 1) % FLOOR_BIOME_CYCLE.length];
}

/**
 * Na célula inicial ('start') exibe a Galeria dos Portais;
 * ao avançar pelo andar, exibe o bioma correspondente ao andar atual.
 */
export function resolveActiveBiome(floor: number, cellType: DungeonCellType): BiomeId {
  if (cellType === 'start') return 'portal_gallery';
  return getBiomeForFloor(floor);
}
