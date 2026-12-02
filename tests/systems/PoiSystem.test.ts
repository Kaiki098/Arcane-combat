import { describe, expect, it } from 'vitest';
import { RECIPES } from '../../src/config/recipes';
import { GrimoireStore } from '../../src/systems/GrimoireStore';
import {
  POI_CONFIG,
  buildSecretCacheOffer,
  buildShrineOffer,
  getTrapDamage,
  rollChestReward,
} from '../../src/systems/PoiSystem';
import { ProgressionSystem } from '../../src/systems/ProgressionSystem';
import type { IKeyValueStorage } from '../../src/types/storage';

function createStorage(): IKeyValueStorage {
  const data = new Map<string, string>();
  return {
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => {
      data.set(key, value);
    },
  };
}

function seededRng(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 0xffffffff;
  };
}

function setup() {
  const grimoire = new GrimoireStore(createStorage());
  const progression = new ProgressionSystem(seededRng(7));
  return { grimoire, progression };
}

describe('PoiSystem', () => {
  it('calcula dano escalonado de Armadilha Rúnica por andar (10, 12, 14)', () => {
    expect(getTrapDamage(1)).toBe(10);
    expect(getTrapDamage(2)).toBe(12);
    expect(getTrapDamage(3)).toBe(14);
  });

  it('rollChestReward nunca desperdiça Elixir com vida cheia nem Tomo quando o Grimório está completo', () => {
    const { grimoire, progression } = setup();

    // Vida cheia: nunca sorteia Elixir
    for (let s = 1; s <= 40; s++) {
      const reward = rollChestReward(
        { hp: 100, maxHp: 100, grimoire, progression },
        seededRng(s * 31),
      );
      expect(reward.scoreDelta).toBe(POI_CONFIG.CHEST_SCORE);
      expect(reward.kind).not.toBe('elixir');
    }

    // Vida ferida: Elixir entra no pool e aparece
    const injuredKinds = new Set<string>();
    for (let s = 1; s <= 40; s++) {
      const reward = rollChestReward(
        { hp: 60, maxHp: 100, grimoire, progression },
        seededRng(s * 53),
      );
      injuredKinds.add(reward.kind);
    }
    expect(injuredKinds.has('elixir')).toBe(true);
    expect(injuredKinds.has('shield')).toBe(true);
    expect(injuredKinds.has('empower')).toBe(true);
    expect(injuredKinds.has('hint')).toBe(true);

    // Todas as receitas descobertas: nunca sorteia hint
    for (const r of RECIPES) {
      grimoire.discover(r.id);
    }
    for (let s = 1; s <= 30; s++) {
      const reward = rollChestReward(
        { hp: 100, maxHp: 100, grimoire, progression },
        seededRng(s * 71),
      );
      expect(reward.kind).not.toBe('hint');
    }
  });

  it('buildShrineOffer gera 3 opções (Restauração, Pacto não-fatal e Sabedoria/Barreira)', () => {
    const { grimoire, progression } = setup();

    const cards = buildShrineOffer(
      { hp: 80, maxHp: 100, grimoire, progression },
      seededRng(19),
    );
    expect(cards).toHaveLength(3);
    expect(cards[0]).toMatchObject({
      kind: 'recovery',
      healFractionOverride: POI_CONFIG.SHRINE_HEAL_FRACTION,
    });
    expect(cards[1].hpCost).toBe(20);
    expect(cards[2]).toMatchObject({
      kind: 'arcane_gift',
      shieldDelta: POI_CONFIG.SHRINE_WISDOM_SHIELD,
      scoreDelta: POI_CONFIG.SHRINE_WISDOM_SCORE,
    });
    expect(cards[2].recipeId).toBeDefined();

    // Com HP baixo (10/100), o custo do Pacto é limitado a hp - 1 (9) para nunca ser fatal
    const lowHpCards = buildShrineOffer(
      { hp: 10, maxHp: 100, grimoire, progression },
      seededRng(19),
    );
    expect(lowHpCards[1].hpCost).toBe(9);

    // Sem receitas ocultas, Meditação vira Barreira do Altar com Escudo reforçado
    for (const r of RECIPES) grimoire.discover(r.id);
    const fallbackCards = buildShrineOffer(
      { hp: 100, maxHp: 100, grimoire, progression },
      seededRng(19),
    );
    expect(fallbackCards[2].recipeId).toBeUndefined();
    expect(fallbackCards[2].shieldDelta).toBe(POI_CONFIG.SHRINE_FALLBACK_SHIELD);
  });

  it('buildSecretCacheOffer gera 2 relíquias fortes sem custo de HP e faz fallback para Égide sem dicas', () => {
    const { grimoire, progression } = setup();

    const cards = buildSecretCacheOffer(
      { hp: 70, maxHp: 100, grimoire, progression },
      seededRng(11),
    );
    expect(cards).toHaveLength(2);
    expect(cards[0].hpCost ?? 0).toBe(0);
    expect(cards[1].hpCost ?? 0).toBe(0);
    expect(cards[1].recipeId).toBeDefined();
    expect(cards[1].shieldDelta).toBe(POI_CONFIG.SECRET_TOME_SHIELD);

    for (const r of RECIPES) grimoire.discover(r.id);
    const fallback = buildSecretCacheOffer(
      { hp: 70, maxHp: 100, grimoire, progression },
      seededRng(11),
    );
    expect(fallback[1].recipeId).toBeUndefined();
    expect(fallback[1].shieldDelta).toBe(POI_CONFIG.SECRET_AEGIS_SHIELD);
    expect(fallback[1].nextCombatBonusDelta).toBe(POI_CONFIG.SECRET_AEGIS_EMPOWER);
  });
});
