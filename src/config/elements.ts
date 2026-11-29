import type { Effectiveness, EnemyArchetype, EnemyElement, SpellElement } from '../types/game';

export interface ElementalMatchup {
  multiplier: number;
  effectiveness: Effectiveness;
  label: string;
}

const MATCHUP_TABLE: Record<SpellElement, Record<EnemyElement, ElementalMatchup>> = {
  fire: {
    ice: { multiplier: 1.75, effectiveness: 'super_effective', label: 'SUPER EFETIVO!' },
    fire: { multiplier: 0.6, effectiveness: 'resisted', label: 'RESISTIDO' },
    neutral: { multiplier: 1.0, effectiveness: 'neutral', label: '' },
  },
  ice: {
    fire: { multiplier: 1.75, effectiveness: 'super_effective', label: 'SUPER EFETIVO!' },
    ice: { multiplier: 0.6, effectiveness: 'resisted', label: 'RESISTIDO' },
    neutral: { multiplier: 1.0, effectiveness: 'neutral', label: '' },
  },
  lightning: {
    ice: { multiplier: 1.0, effectiveness: 'neutral', label: 'ATORDOADO!' },
    fire: { multiplier: 1.0, effectiveness: 'neutral', label: 'ATORDOADO!' },
    neutral: { multiplier: 1.15, effectiveness: 'neutral', label: 'ATORDOADO!' },
  },
};

export function getElementalMatchup(
  spell: SpellElement,
  enemy: EnemyElement,
): ElementalMatchup {
  return MATCHUP_TABLE[spell][enemy];
}

export const ENEMY_ARCHETYPES: Record<EnemyElement, EnemyArchetype> = {
  ice: {
    element: 'ice',
    name: 'Espectro Glacial',
    baseHp: 65,
    baseSpeed: 76,
    contactDamage: 12,
    scoreValue: 120,
    colorHex: 0x38bdf8,
    accentHex: 0xe0f2fe,
    radius: 22,
  },
  fire: {
    element: 'fire',
    name: 'Ígneo Abissal',
    baseHp: 60,
    baseSpeed: 92,
    contactDamage: 15,
    scoreValue: 130,
    colorHex: 0xf97316,
    accentHex: 0xfef08a,
    radius: 21,
  },
  neutral: {
    element: 'neutral',
    name: 'Golem de Pedra',
    baseHp: 85,
    baseSpeed: 64,
    contactDamage: 14,
    scoreValue: 100,
    colorHex: 0x94a3b8,
    accentHex: 0xe2e8f0,
    radius: 25,
  },
};
