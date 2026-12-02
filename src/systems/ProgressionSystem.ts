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
  | 'recovery'
  | 'arcane_barrier'
  | 'swift_casting'
  | 'arcane_gift';

export type RewardAccent = 'fire' | 'ice' | 'lightning' | 'green' | 'gold';

export interface RewardCard {
  id: string;
  kind: RewardKind;
  title: string;
  description: string;
  element?: SpellElement;
  recipeId?: string;
  category?: string;
  highlightValue?: string;
  highlightLabel?: string;
  previewText?: string;
  summaryText?: string;
  accent?: RewardAccent;
  /** Custo em HP (não letal, usado em pactos de Altar) */
  hpCost?: number;
  /** Sobrescreve a fração de cura padrão em cartas de recuperação */
  healFractionOverride?: number;
  /** Escudo Arcano concedido ao escolher esta carta */
  shieldDelta?: number;
  /** Bônus aditivo de dano no próximo combate (ex.: 0.25 = +25%) */
  nextCombatBonusDelta?: number;
  /** Pontuação extra concedida pela escolha */
  scoreDelta?: number;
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
  hpCost: number;
  shieldDelta: number;
  nextCombatBonusDelta: number;
  scoreDelta: number;
  message: string;
}

export const PROGRESSION_CONFIG = {
  /** Ordem de desbloqueio guiado de selos nas primeiras salas */
  SEAL_UNLOCK_ORDER: ['ice', 'lightning'] as const,
  VITALITY_BONUS: 20,
  RECOVERY_FRACTION: 0.4,
  MASTERY_STEP: 0.2,
  BARRIER_STEP: 0.1,
  BARRIER_MAX: 0.4,
  SWIFT_STEP: 0.15,
  DRAFT_SIZE: 3,
} as const;

function emptyEffect(message: string): RewardEffect {
  return {
    healHp: 0,
    healFraction: 0,
    maxHpDelta: 0,
    maxChargesDelta: 0,
    hpCost: 0,
    shieldDelta: 0,
    nextCombatBonusDelta: 0,
    scoreDelta: 0,
    message,
  };
}

/** Progressão da partida atual: selos liberados, melhorias e ofertas de recompensa. */
export class ProgressionSystem {
  private unlocked = new Set<SpellElement>(['fire']);
  private roomsCleared = 0;
  private extraCharges = 0;
  private damageReduction = 0;
  private swiftCastBonus = 0;
  private mastery = new Map<string, number>();

  constructor(private readonly rng: () => number = Math.random) {}

  public reset(): void {
    this.unlocked = new Set<SpellElement>(['fire']);
    this.roomsCleared = 0;
    this.extraCharges = 0;
    this.damageReduction = 0;
    this.swiftCastBonus = 0;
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

  /** Fração de redução de dano recebido (0..BARRIER_MAX). */
  public getDamageReduction(): number {
    return this.damageReduction;
  }

  /** Bônus aditivo ao multiplicador de dano em conjurações rápidas (lightning/fast). */
  public getSwiftCastBonus(): number {
    return this.swiftCastBonus;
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
    const base = this.applyRewardCore(card, grimoire);
    return {
      ...base,
      hpCost: base.hpCost + (card.hpCost ?? 0),
      shieldDelta: base.shieldDelta + (card.shieldDelta ?? 0),
      nextCombatBonusDelta: base.nextCombatBonusDelta + (card.nextCombatBonusDelta ?? 0),
      scoreDelta: base.scoreDelta + (card.scoreDelta ?? 0),
    };
  }

  private applyRewardCore(card: RewardCard, grimoire: GrimoireStore): RewardEffect {
    switch (card.kind) {
      case 'unlock_seal': {
        if (card.element) this.unlocked.add(card.element);
        return emptyEffect(card.title);
      }
      case 'hint_scroll': {
        if (card.recipeId) grimoire.revealHint(card.recipeId);
        return emptyEffect(card.title);
      }
      case 'arcane_gift': {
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
          healFraction: card.healFractionOverride ?? PROGRESSION_CONFIG.RECOVERY_FRACTION,
        };
      }
      case 'arcane_barrier': {
        this.damageReduction = Math.min(
          PROGRESSION_CONFIG.BARRIER_MAX,
          Math.round((this.damageReduction + PROGRESSION_CONFIG.BARRIER_STEP) * 100) / 100,
        );
        return emptyEffect(card.title);
      }
      case 'swift_casting': {
        this.swiftCastBonus =
          Math.round((this.swiftCastBonus + PROGRESSION_CONFIG.SWIFT_STEP) * 100) / 100;
        return emptyEffect(card.title);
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
      category: 'NOVO SELO',
      highlightValue: seal.name.toUpperCase(),
      highlightLabel: `gesto: ${seal.gestureLabel}`,
      previewText: 'Desbloqueado para esta expedição',
      summaryText: `Novo selo elemental: ${seal.name}`,
      accent: element,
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
        description: 'Revela mais um selo de uma magia ainda não descoberta no grimório.',
        recipeId: recipe.id,
        category: 'CONHECIMENTO',
        highlightValue: '+1 SELO',
        highlightLabel: 'revelado no grimório',
        previewText: `Dicas reveladas: ${grimoire.getHintLevel(recipe.id)} → ${grimoire.getHintLevel(recipe.id) + 1}`,
        summaryText: 'Revela 1 selo de uma receita secreta',
        accent: 'gold',
      });
    }

    pool.push({
      id: 'vitality',
      kind: 'vitality',
      title: 'Vitalidade Arcana',
      description: `Fortaleça sua resistência e ganhe +${PROGRESSION_CONFIG.VITALITY_BONUS} de vida máxima com cura imediata.`,
      category: 'PROTEÇÃO',
      highlightValue: `+${PROGRESSION_CONFIG.VITALITY_BONUS} HP`,
      highlightLabel: 'vida máxima e cura',
      previewText: `Aumento permanente na incursão`,
      summaryText: `+${PROGRESSION_CONFIG.VITALITY_BONUS} de vida máxima e cura`,
      accent: 'green',
    });

    if (this.damageReduction < PROGRESSION_CONFIG.BARRIER_MAX) {
      const curPct = Math.round(this.damageReduction * 100);
      const nextPct = Math.round(
        Math.min(PROGRESSION_CONFIG.BARRIER_MAX, this.damageReduction + PROGRESSION_CONFIG.BARRIER_STEP) *
          100,
      );
      pool.push({
        id: 'arcane_barrier',
        kind: 'arcane_barrier',
        title: 'Barreira Arcana',
        description: 'Envolva-se em energia protetora e reduza o dano de todos os ataques inimigos.',
        category: 'PROTEÇÃO',
        highlightValue: `-${Math.round(PROGRESSION_CONFIG.BARRIER_STEP * 100)}%`,
        highlightLabel: 'dano recebido',
        previewText: `Redução: ${curPct}% → ${nextPct}%`,
        summaryText: `-${Math.round(PROGRESSION_CONFIG.BARRIER_STEP * 100)}% de dano recebido`,
        accent: 'green',
      });
    }

    const swiftCurPct = Math.round(this.swiftCastBonus * 100);
    const swiftNextPct = Math.round((this.swiftCastBonus + PROGRESSION_CONFIG.SWIFT_STEP) * 100);
    pool.push({
      id: 'swift_casting',
      kind: 'swift_casting',
      title: 'Conjuração Veloz',
      description: 'Aprimore seus reflexos. Magias lançadas rapidamente recebem um bônus maior.',
      category: 'MAESTRIA',
      highlightValue: `+${Math.round(PROGRESSION_CONFIG.SWIFT_STEP * 100)}%`,
      highlightLabel: 'bônus de conjuração rápida',
      previewText: `Bônus adicional: +${swiftCurPct}% → +${swiftNextPct}%`,
      summaryText: `+${Math.round(PROGRESSION_CONFIG.SWIFT_STEP * 100)}% em conjurações rápidas`,
      accent: 'lightning',
    });

    if (TURN_CONFIG.BASE_CHARGES + this.extraCharges < TURN_CONFIG.MAX_CHARGES) {
      const curCharges = TURN_CONFIG.BASE_CHARGES + this.extraCharges;
      pool.push({
        id: 'extra_charge',
        kind: 'extra_charge',
        title: 'Carga Extra',
        description: 'Amplie seu fluxo arcano para lançar mais uma magia por turno.',
        category: 'MAESTRIA',
        highlightValue: '+1',
        highlightLabel: 'lançamento por turno',
        previewText: `Cargas: ${curCharges} → ${curCharges + 1}`,
        summaryText: '+1 lançamento por turno',
        accent: 'lightning',
      });
    }

    const discoveredRecipes = recipesUsingOnly(this.unlocked).filter((recipe) =>
      grimoire.isDiscovered(recipe.id),
    );
    if (discoveredRecipes.length > 0) {
      const recipe = discoveredRecipes[Math.floor(this.rng() * discoveredRecipes.length)];
      const found = getRecipeById(recipe.id);
      const curPct = Math.round((this.getMasteryMultiplier(recipe.id) - 1) * 100);
      const nextPct = curPct + Math.round(PROGRESSION_CONFIG.MASTERY_STEP * 100);
      pool.push({
        id: `mastery:${recipe.id}`,
        kind: 'mastery',
        title: `Maestria: ${found?.name ?? recipe.name}`,
        description: `Concentração elemental superior. Aumenta o poder base desta magia.`,
        recipeId: recipe.id,
        element: found?.element ?? recipe.element,
        category: 'PODER OFENSIVO',
        highlightValue: `+${Math.round(PROGRESSION_CONFIG.MASTERY_STEP * 100)}%`,
        highlightLabel: `dano de ${found?.name ?? recipe.name}`,
        previewText: `Maestria: +${curPct}% → +${nextPct}%`,
        summaryText: `+${Math.round(PROGRESSION_CONFIG.MASTERY_STEP * 100)}% de dano em ${found?.name ?? recipe.name}`,
        accent: found?.element ?? 'fire',
      });
    }

    pool.push({
      id: 'recovery',
      kind: 'recovery',
      title: 'Recuperação',
      description: `Restaure suas forças recuperando ${Math.round(PROGRESSION_CONFIG.RECOVERY_FRACTION * 100)}% da vida máxima.`,
      category: 'PROTEÇÃO',
      highlightValue: `+${Math.round(PROGRESSION_CONFIG.RECOVERY_FRACTION * 100)}%`,
      highlightLabel: 'cura da vida máxima',
      previewText: 'Restauração imediata',
      summaryText: `Cura ${Math.round(PROGRESSION_CONFIG.RECOVERY_FRACTION * 100)}% da vida máxima`,
      accent: 'green',
    });

    // Embaralhamento Fisher-Yates com RNG injetável
    for (let i = pool.length - 1; i > 0; i--) {
      const j = Math.floor(this.rng() * (i + 1));
      [pool[i], pool[j]] = [pool[j], pool[i]];
    }

    return pool.slice(0, PROGRESSION_CONFIG.DRAFT_SIZE);
  }
}
