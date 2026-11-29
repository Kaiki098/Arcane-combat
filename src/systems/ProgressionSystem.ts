import { SEAL_DEFINITIONS } from '../config/seals';
import { TURN_CONFIG } from '../config/constants';
import type { SpellElement } from '../types/game';
import type { GrimoireStore } from './GrimoireStore';
import { getRecipeById, recipesUsingOnly } from './RecipeBook';

export type RewardKind =
  | 'unlock_seal'
  | 'hint_scroll'
  | 'vitality'
  | 'extra_charge'
  | 'mastery'
  | 'recovery';

export interface RewardCard {
  id: string;
  kind: RewardKind;
  title: string;
  description: string;
  element?: SpellElement;
  recipeId?: string;
}

export interface RewardOffer {
  /** forced: desbloqueio guiado de selo; draft: escolha entre 3 cartas */
  mode: 'forced' | 'draft';
  cards: RewardCard[];
}

export interface RewardEffect {
  healHp: number;
  /** Fração da vida máxima a curar (0..1) */
  healFraction: number;
  maxHpDelta: number;
  maxChargesDelta: number;
  message: string;
}

export const PROGRESSION_CONFIG = {
  /** Ordem de desbloqueio guiado de selos nas primeiras salas */
  SEAL_UNLOCK_ORDER: ['ice', 'lightning'] as const,
  VITALITY_BONUS: 20,
  RECOVERY_FRACTION: 0.4,
  MASTERY_STEP: 0.2,
  DRAFT_SIZE: 3,
} as const;

function emptyEffect(message: string): RewardEffect {
  return { healHp: 0, healFraction: 0, maxHpDelta: 0, maxChargesDelta: 0, message };
}

/** Progressão da partida atual: selos liberados, melhorias e ofertas de recompensa. */
export class ProgressionSystem {
  private unlocked = new Set<SpellElement>(['fire']);
  private roomsCleared = 0;
  private extraCharges = 0;
  private mastery = new Map<string, number>();

  constructor(private readonly rng: () => number = Math.random) {}

  public reset(): void {
    this.unlocked = new Set<SpellElement>(['fire']);
    this.roomsCleared = 0;
    this.extraCharges = 0;
    this.mastery.clear();
  }

  public getUnlockedSeals(): ReadonlySet<SpellElement> {
    return this.unlocked;
  }

  public getMasteryMultiplier(recipeId: string): number {
    return 1 + (this.mastery.get(recipeId) ?? 0) * PROGRESSION_CONFIG.MASTERY_STEP;
  }

  public getExtraCharges(): number {
    return this.extraCharges;
  }

  /** Gera a oferta de recompensa ao limpar uma sala. */
  public onRoomCleared(grimoire: GrimoireStore): RewardOffer {
    const unlockIndex = this.roomsCleared;
    this.roomsCleared += 1;

    const nextSeal = PROGRESSION_CONFIG.SEAL_UNLOCK_ORDER[unlockIndex];
    if (nextSeal && !this.unlocked.has(nextSeal)) {
      return { mode: 'forced', cards: [this.buildUnlockCard(nextSeal)] };
    }

    return { mode: 'draft', cards: this.buildDraft(grimoire) };
  }

  public applyReward(card: RewardCard, grimoire: GrimoireStore): RewardEffect {
    switch (card.kind) {
      case 'unlock_seal': {
        if (card.element) this.unlocked.add(card.element);
        return emptyEffect(card.title);
      }
      case 'hint_scroll': {
        if (card.recipeId) grimoire.revealHint(card.recipeId);
        return emptyEffect(card.title);
      }
      case 'vitality': {
        return {
          ...emptyEffect(card.title),
          maxHpDelta: PROGRESSION_CONFIG.VITALITY_BONUS,
          healHp: PROGRESSION_CONFIG.VITALITY_BONUS,
        };
      }
      case 'extra_charge': {
        const room = TURN_CONFIG.MAX_CHARGES - TURN_CONFIG.BASE_CHARGES - this.extraCharges;
        if (room <= 0) return emptyEffect(card.title);
        this.extraCharges += 1;
        return { ...emptyEffect(card.title), maxChargesDelta: 1 };
      }
      case 'mastery': {
        if (card.recipeId) {
          this.mastery.set(card.recipeId, (this.mastery.get(card.recipeId) ?? 0) + 1);
        }
        return emptyEffect(card.title);
      }
      case 'recovery': {
        return {
          ...emptyEffect(card.title),
          healFraction: PROGRESSION_CONFIG.RECOVERY_FRACTION,
        };
      }
    }
  }

  private buildUnlockCard(element: SpellElement): RewardCard {
    const seal = SEAL_DEFINITIONS[element];
    return {
      id: `unlock_seal:${element}`,
      kind: 'unlock_seal',
      title: `Selo de ${seal.name} aprendido!`,
      description: `Faça o gesto ${seal.gestureLabel} para usar o selo de ${seal.name}.`,
      element,
    };
  }

  private buildDraft(grimoire: GrimoireStore): RewardCard[] {
    const pool: RewardCard[] = [];

    const hintable = recipesUsingOnly(this.unlocked).filter(
      (recipe) =>
        recipe.seals.length >= 2 &&
        !grimoire.isDiscovered(recipe.id) &&
        grimoire.getHintLevel(recipe.id) < recipe.seals.length - 1,
    );
    if (hintable.length > 0) {
      const recipe = hintable[Math.floor(this.rng() * hintable.length)];
      pool.push({
        id: `hint_scroll:${recipe.id}`,
        kind: 'hint_scroll',
        title: 'Pergaminho de Dica',
        description: 'Revela mais um selo de uma magia ainda não descoberta.',
        recipeId: recipe.id,
      });
    }

    pool.push({
      id: 'vitality',
      kind: 'vitality',
      title: 'Vitalidade',
      description: `+${PROGRESSION_CONFIG.VITALITY_BONUS} de vida máxima e cura equivalente.`,
    });

    if (TURN_CONFIG.BASE_CHARGES + this.extraCharges < TURN_CONFIG.MAX_CHARGES) {
      pool.push({
        id: 'extra_charge',
        kind: 'extra_charge',
        title: 'Carga Extra',
        description: '+1 lançamento por turno.',
      });
    }

    const discoveredRecipes = recipesUsingOnly(this.unlocked).filter((recipe) =>
      grimoire.isDiscovered(recipe.id),
    );
    if (discoveredRecipes.length > 0) {
      const recipe = discoveredRecipes[Math.floor(this.rng() * discoveredRecipes.length)];
      const found = getRecipeById(recipe.id);
      pool.push({
        id: `mastery:${recipe.id}`,
        kind: 'mastery',
        title: `Maestria: ${found?.name ?? recipe.name}`,
        description: `+${Math.round(PROGRESSION_CONFIG.MASTERY_STEP * 100)}% de dano com esta magia.`,
        recipeId: recipe.id,
      });
    }

    pool.push({
      id: 'recovery',
      kind: 'recovery',
      title: 'Recuperação',
      description: `Cura ${Math.round(PROGRESSION_CONFIG.RECOVERY_FRACTION * 100)}% da vida máxima.`,
    });

    // Embaralhamento Fisher-Yates com RNG injetável
    for (let i = pool.length - 1; i > 0; i--) {
      const j = Math.floor(this.rng() * (i + 1));
      [pool[i], pool[j]] = [pool[j], pool[i]];
    }

    return pool.slice(0, PROGRESSION_CONFIG.DRAFT_SIZE);
  }
}
