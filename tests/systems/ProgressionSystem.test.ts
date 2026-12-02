import { describe, expect, it } from 'vitest';
import { TURN_CONFIG } from '../../src/config/constants';
import { GrimoireStore } from '../../src/systems/GrimoireStore';
import {
  PROGRESSION_CONFIG,
  ProgressionSystem,
  type RewardCard,
} from '../../src/systems/ProgressionSystem';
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

/** RNG determinístico (LCG) para testes reprodutíveis. */
function seededRng(seed: number): () => number {
  let state = seed;
  return () => {
    state = (state * 16807) % 2147483647;
    return state / 2147483647;
  };
}

function setup(seed = 7) {
  const grimoire = new GrimoireStore(createStorage());
  const progression = new ProgressionSystem(seededRng(seed));
  return { grimoire, progression };
}

/** Limpa as duas primeiras salas (desbloqueios guiados de Gelo e Raio). */
function clearGuidedRooms(progression: ProgressionSystem, grimoire: GrimoireStore): void {
  for (let i = 0; i < PROGRESSION_CONFIG.SEAL_UNLOCK_ORDER.length; i++) {
    const offer = progression.onRoomCleared(grimoire);
    progression.applyReward(offer.cards[0], grimoire);
  }
}

describe('ProgressionSystem', () => {
  it('começa apenas com o selo de Fogo', () => {
    const { progression } = setup();
    expect(Array.from(progression.getUnlockedSeals())).toEqual(['fire']);
  });

  it('desbloqueia Gelo e depois Raio nas duas primeiras salas (oferta forçada)', () => {
    const { grimoire, progression } = setup();

    const first = progression.onRoomCleared(grimoire);
    expect(first.mode).toBe('forced');
    expect(first.cards).toHaveLength(1);
    expect(first.cards[0]).toMatchObject({ kind: 'unlock_seal', element: 'ice' });
    progression.applyReward(first.cards[0], grimoire);
    expect(progression.getUnlockedSeals().has('ice')).toBe(true);
    expect(progression.getUnlockedSeals().has('lightning')).toBe(false);

    const second = progression.onRoomCleared(grimoire);
    expect(second.mode).toBe('forced');
    expect(second.cards[0]).toMatchObject({ kind: 'unlock_seal', element: 'lightning' });
    progression.applyReward(second.cards[0], grimoire);
    expect(progression.getUnlockedSeals().has('lightning')).toBe(true);
  });

  it('oferece um draft de 3 cartas distintas depois dos desbloqueios guiados', () => {
    for (let seed = 1; seed <= 25; seed++) {
      const { grimoire, progression } = setup(seed);
      clearGuidedRooms(progression, grimoire);

      const offer = progression.onRoomCleared(grimoire);
      expect(offer.mode).toBe('draft');
      expect(offer.cards).toHaveLength(PROGRESSION_CONFIG.DRAFT_SIZE);
      expect(new Set(offer.cards.map((card) => card.id)).size).toBe(offer.cards.length);
      expect(offer.cards.some((card) => card.kind === 'unlock_seal')).toBe(false);
    }
  });

  it('só oferece maestria para receitas já descobertas e dica para não descobertas', () => {
    const { grimoire, progression } = setup(3);
    clearGuidedRooms(progression, grimoire);

    const kindsWithoutDiscovery = new Set<string>();
    for (let seed = 1; seed <= 40; seed++) {
      const local = new ProgressionSystem(seededRng(seed));
      clearGuidedRooms(local, grimoire);
      for (const card of local.onRoomCleared(grimoire).cards) {
        kindsWithoutDiscovery.add(card.kind);
        if (card.kind === 'hint_scroll') {
          expect(grimoire.isDiscovered(card.recipeId ?? '')).toBe(false);
        }
      }
    }
    expect(kindsWithoutDiscovery.has('mastery')).toBe(false);
    expect(kindsWithoutDiscovery.has('hint_scroll')).toBe(true);

    grimoire.discover('fireball');
    const kindsWithDiscovery = new Set<string>();
    for (let seed = 1; seed <= 40; seed++) {
      const local = new ProgressionSystem(seededRng(seed));
      clearGuidedRooms(local, grimoire);
      for (const card of local.onRoomCleared(grimoire).cards) {
        kindsWithDiscovery.add(card.kind);
        if (card.kind === 'mastery') {
          expect(grimoire.isDiscovered(card.recipeId ?? '')).toBe(true);
        }
      }
    }
    expect(kindsWithDiscovery.has('mastery')).toBe(true);
  });

  it('aplica efeitos de vitalidade e recuperação', () => {
    const { grimoire, progression } = setup();
    const vitality: RewardCard = {
      id: 'vitality',
      kind: 'vitality',
      title: 'Vitalidade',
      description: '',
    };
    const recovery: RewardCard = {
      id: 'recovery',
      kind: 'recovery',
      title: 'Recuperação',
      description: '',
    };

    expect(progression.applyReward(vitality, grimoire)).toMatchObject({
      maxHpDelta: PROGRESSION_CONFIG.VITALITY_BONUS,
      healHp: PROGRESSION_CONFIG.VITALITY_BONUS,
    });
    expect(progression.applyReward(recovery, grimoire)).toMatchObject({
      healFraction: PROGRESSION_CONFIG.RECOVERY_FRACTION,
    });
  });

  it('limita as cargas extras ao teto de lançamentos por turno', () => {
    const { grimoire, progression } = setup();
    const extra: RewardCard = {
      id: 'extra_charge',
      kind: 'extra_charge',
      title: 'Carga Extra',
      description: '',
    };

    const allowed = TURN_CONFIG.MAX_CHARGES - TURN_CONFIG.BASE_CHARGES;
    for (let i = 0; i < allowed; i++) {
      expect(progression.applyReward(extra, grimoire).maxChargesDelta).toBe(1);
    }
    expect(progression.applyReward(extra, grimoire).maxChargesDelta).toBe(0);
    expect(progression.getExtraCharges()).toBe(allowed);
  });

  it('acumula maestria por receita', () => {
    const { grimoire, progression } = setup();
    const mastery: RewardCard = {
      id: 'mastery:fireball',
      kind: 'mastery',
      title: 'Maestria',
      description: '',
      recipeId: 'fireball',
    };

    expect(progression.getMasteryMultiplier('fireball')).toBe(1);
    progression.applyReward(mastery, grimoire);
    expect(progression.getMasteryMultiplier('fireball')).toBeCloseTo(1.2);
    progression.applyReward(mastery, grimoire);
    expect(progression.getMasteryMultiplier('fireball')).toBeCloseTo(1.4);
    expect(progression.getMasteryMultiplier('ice_lance')).toBe(1);
  });

  it('o pergaminho de dica revela um selo no grimório', () => {
    const { grimoire, progression } = setup();
    const hint: RewardCard = {
      id: 'hint_scroll:scalding_steam',
      kind: 'hint_scroll',
      title: 'Pergaminho de Dica',
      description: '',
      recipeId: 'scalding_steam',
    };

    progression.applyReward(hint, grimoire);
    expect(grimoire.getHintLevel('scalding_steam')).toBe(1);
  });

  it('acumula Barreira Arcana até o teto e Conjuração Veloz sem teto', () => {
    const { grimoire, progression } = setup();
    const barrier: RewardCard = {
      id: 'arcane_barrier',
      kind: 'arcane_barrier',
      title: 'Barreira Arcana',
      description: '',
    };
    const swift: RewardCard = {
      id: 'swift_casting',
      kind: 'swift_casting',
      title: 'Conjuração Veloz',
      description: '',
    };

    expect(progression.getDamageReduction()).toBe(0);
    for (let i = 0; i < 6; i++) {
      progression.applyReward(barrier, grimoire);
    }
    expect(progression.getDamageReduction()).toBeCloseTo(PROGRESSION_CONFIG.BARRIER_MAX);

    expect(progression.getSwiftCastBonus()).toBe(0);
    progression.applyReward(swift, grimoire);
    progression.applyReward(swift, grimoire);
    expect(progression.getSwiftCastBonus()).toBeCloseTo(PROGRESSION_CONFIG.SWIFT_STEP * 2);
  });

  it('reset() restaura selos, cargas extras, barreira, conjuração veloz e maestria', () => {
    const { grimoire, progression } = setup();
    clearGuidedRooms(progression, grimoire);
    progression.applyReward(
      { id: 'extra_charge', kind: 'extra_charge', title: '', description: '' },
      grimoire,
    );
    progression.applyReward(
      { id: 'arcane_barrier', kind: 'arcane_barrier', title: '', description: '' },
      grimoire,
    );
    progression.applyReward(
      { id: 'swift_casting', kind: 'swift_casting', title: '', description: '' },
      grimoire,
    );
    progression.applyReward(
      { id: 'm', kind: 'mastery', title: '', description: '', recipeId: 'fireball' },
      grimoire,
    );

    progression.reset();
    expect(Array.from(progression.getUnlockedSeals())).toEqual(['fire']);
    expect(progression.getExtraCharges()).toBe(0);
    expect(progression.getDamageReduction()).toBe(0);
    expect(progression.getSwiftCastBonus()).toBe(0);
    expect(progression.getMasteryMultiplier('fireball')).toBe(1);

    // A sequência guiada recomeça do selo de Gelo
    expect(progression.onRoomCleared(grimoire).cards[0]).toMatchObject({ element: 'ice' });
  });

  it('aplica cartas de Altar e Câmara Secreta com hpCost, escudo, sobrecarga, dica e pontuação', () => {
    const { grimoire, progression } = setup();

    const pactCard: RewardCard = {
      id: 'shrine_pact:extra_charge',
      kind: 'extra_charge',
      title: 'Pacto: Carga Extra',
      description: '',
      hpCost: 20,
    };
    const pactEffect = progression.applyReward(pactCard, grimoire);
    expect(pactEffect).toMatchObject({
      maxChargesDelta: 1,
      hpCost: 20,
    });

    const giftCard: RewardCard = {
      id: 'shrine:wisdom:scalding_steam',
      kind: 'arcane_gift',
      recipeId: 'scalding_steam',
      title: 'Meditação Arcana',
      description: '',
      shieldDelta: 15,
      nextCombatBonusDelta: 0.25,
      scoreDelta: 100,
    };
    const giftEffect = progression.applyReward(giftCard, grimoire);
    expect(giftEffect).toMatchObject({
      shieldDelta: 15,
      nextCombatBonusDelta: 0.25,
      scoreDelta: 100,
    });
    expect(grimoire.getHintLevel('scalding_steam')).toBe(1);

    const shrineHeal: RewardCard = {
      id: 'shrine:restore',
      kind: 'recovery',
      title: 'Restauração',
      description: '',
      healFractionOverride: 0.3,
    };
    expect(progression.applyReward(shrineHeal, grimoire).healFraction).toBeCloseTo(0.3);
  });
});
