import type { EnemyArchetype } from '../types/game';
import type { FloorBiomeId } from './biomes';

export interface CreatureSpriteAsset {
  key: string;
  file: string;
}

export const CREATURE_SPRITES: readonly CreatureSpriteAsset[] = [
  { key: 'creature-broto-briguento', file: 'broto-briguento.png' },
  { key: 'creature-cogumelo-pipoca', file: 'cogumelo-pipoca.png' },
  { key: 'creature-dona-mandragora', file: 'dona-mandragora.png' },
  { key: 'creature-brasa-birrenta', file: 'brasa-birrenta.png' },
  { key: 'creature-caldeirao-saltitante', file: 'caldeirao-saltitante.png' },
  { key: 'creature-chef-borbulhao', file: 'chef-borbulhao.png' },
  { key: 'creature-livro-mordedor', file: 'livro-mordedor.png' },
  { key: 'creature-vagalume-eletrico', file: 'vagalume-eletrico.png' },
  { key: 'creature-arquivista-trovejante', file: 'arquivista-trovejante.png' },
] as const;

export interface BiomeCreatureRoster {
  commons: readonly EnemyArchetype[];
  boss: EnemyArchetype;
}

/**
 * Bestiário oficial da Torre do Desatino (Figma — 6 comuns + 3 bosses),
 * mapeado por bioma e respeitando as fraquezas elementais do CombatSystem.
 */
export const BIOME_CREATURES: Record<FloorBiomeId, BiomeCreatureRoster> = {
  greenhouse: {
    commons: [
      {
        element: 'ice', // Fraqueza: Fogo
        name: 'Broto briguento',
        spriteKey: 'creature-broto-briguento',
        baseHp: 62,
        baseSpeed: 84,
        contactDamage: 12,
        scoreValue: 120,
        colorHex: 0x68f2b8,
        accentHex: 0xd1fae5,
        radius: 22,
      },
      {
        element: 'ice', // Fraqueza: Fogo
        name: 'Cogumelo pipoca',
        spriteKey: 'creature-cogumelo-pipoca',
        baseHp: 68,
        baseSpeed: 72,
        contactDamage: 14,
        scoreValue: 130,
        colorHex: 0xff7c57,
        accentHex: 0xfef08a,
        radius: 22,
      },
    ],
    boss: {
      element: 'ice', // Interrompa com Fogo
      name: 'Dona Mandrágora',
      spriteKey: 'creature-dona-mandragora',
      baseHp: 72,
      baseSpeed: 68,
      contactDamage: 14,
      scoreValue: 260,
      colorHex: 0x68f2b8,
      accentHex: 0xf9a8d4,
      radius: 28,
    },
  },
  forge: {
    commons: [
      {
        element: 'fire', // Fraqueza: Gelo
        name: 'Brasa birrenta',
        spriteKey: 'creature-brasa-birrenta',
        baseHp: 64,
        baseSpeed: 90,
        contactDamage: 15,
        scoreValue: 135,
        colorHex: 0xff7c57,
        accentHex: 0xfef08a,
        radius: 21,
      },
      {
        element: 'neutral', // Fraqueza: Raio (+15% e stun)
        name: 'Caldeirão saltitante',
        spriteKey: 'creature-caldeirao-saltitante',
        baseHp: 78,
        baseSpeed: 74,
        contactDamage: 14,
        scoreValue: 140,
        colorHex: 0x68f2b8,
        accentHex: 0xd98a54,
        radius: 24,
      },
    ],
    boss: {
      element: 'fire', // Resfrie com Gelo
      name: 'Chef Borbulhão',
      spriteKey: 'creature-chef-borbulhao',
      baseHp: 76,
      baseSpeed: 66,
      contactDamage: 16,
      scoreValue: 280,
      colorHex: 0xff7c57,
      accentHex: 0x68f2b8,
      radius: 28,
    },
  },
  library: {
    commons: [
      {
        element: 'ice', // Fraqueza: Fogo
        name: 'Livro mordedor',
        spriteKey: 'creature-livro-mordedor',
        baseHp: 66,
        baseSpeed: 88,
        contactDamage: 14,
        scoreValue: 140,
        colorHex: 0xc084fc,
        accentHex: 0xfef08a,
        radius: 22,
      },
      {
        element: 'fire', // Quebre seu ritmo com Gelo
        name: 'Vaga-lume elétrico',
        spriteKey: 'creature-vagalume-eletrico',
        baseHp: 64,
        baseSpeed: 96,
        contactDamage: 16,
        scoreValue: 145,
        colorHex: 0x5de2e7,
        accentHex: 0xfef08a,
        radius: 21,
      },
    ],
    boss: {
      element: 'neutral',
      name: 'Arquivista Trovejante',
      spriteKey: 'creature-arquivista-trovejante',
      baseHp: 82,
      baseSpeed: 70,
      contactDamage: 16,
      scoreValue: 300,
      colorHex: 0xa78bfa,
      accentHex: 0x5de2e7,
      radius: 28,
    },
  },
};
