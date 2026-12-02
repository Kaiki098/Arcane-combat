import { getElementalMatchup } from '../config/elements';
import type { DamageResult, EnemyElement, SpellRecipe } from '../types/game';

export interface RecipeDamageOptions {
  /** Valor aleatório [0..1) injetável para testes determinísticos */
  randomValue?: number;
  /** Chance de acerto crítico (padrão 12%) */
  critChance?: number;
  /** Multiplicador de dano crítico (padrão 1.5x) */
  critMultiplier?: number;
  /** Multiplicador pela velocidade de criação da magia */
  tempoMultiplier?: number;
  /** Multiplicador de maestria da receita */
  masteryMultiplier?: number;
  /** O alvo está sob efeito de slow (ativa bonusVsSlowed da receita) */
  targetIsSlowed?: boolean;
  /** Multiplicador extra de bênçãos/sobrecarga para o combate atual (padrão 1.0) */
  bonusMultiplier?: number;
}

export class CombatSystem {
  public calculateRecipeDamage(
    recipe: SpellRecipe,
    enemyElement: EnemyElement,
    options: RecipeDamageOptions = {},
  ): DamageResult {
    const matchup = getElementalMatchup(recipe.element, enemyElement);

    const critChance = options.critChance ?? 0.12;
    const critMultiplier = options.critMultiplier ?? 1.5;
    const tempoMultiplier = options.tempoMultiplier ?? 1.0;
    const masteryMultiplier = options.masteryMultiplier ?? 1.0;
    const bonusMultiplier = options.bonusMultiplier ?? 1.0;
    const roll = options.randomValue ?? Math.random();

    const isCritical = Boolean(recipe.guaranteedCrit) || roll < critChance;
    const slowedBonus =
      options.targetIsSlowed && recipe.bonusVsSlowed ? recipe.bonusVsSlowed : 1.0;

    const totalMultiplier =
      matchup.multiplier *
      tempoMultiplier *
      masteryMultiplier *
      bonusMultiplier *
      slowedBonus *
      (isCritical ? critMultiplier : 1);

    const finalDamage = Math.max(1, Math.round(recipe.basePower * totalMultiplier));

    let feedbackLabel = matchup.label;
    if (isCritical && matchup.effectiveness === 'super_effective') {
      feedbackLabel = 'CRÍTICO SUPER EFETIVO!';
    } else if (isCritical && !feedbackLabel) {
      feedbackLabel = 'CRÍTICO!';
    } else if (isCritical && feedbackLabel) {
      feedbackLabel = `CRÍTICO • ${feedbackLabel}`;
    }
    if (!feedbackLabel && slowedBonus > 1) {
      feedbackLabel = 'CONDUTIVIDADE!';
    }

    return {
      finalDamage,
      multiplier: totalMultiplier,
      effectiveness: matchup.effectiveness,
      isCritical,
      feedbackLabel,
      statusEffect: recipe.applies ? { ...recipe.applies } : null,
    };
  }
}
