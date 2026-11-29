import { getElementalMatchup } from '../config/elements';
import { SPELL_DEFINITIONS } from '../config/spells';
import type { DamageResult, EnemyElement, SpellElement } from '../types/game';

export interface DamageOptions {
  /** Valor aleatório [0..1) injetável para testes determinísticos */
  randomValue?: number;
  /** Chance de acerto crítico (padrão 12%) */
  critChance?: number;
  /** Multiplicador de dano crítico (padrão 1.5x) */
  critMultiplier?: number;
  /** Multiplicador acumulado da cadeia de combo Turboturn */
  comboMultiplier?: number;
  /** Força acerto crítico (ex.: reação elemental Choque Térmico) */
  guaranteedCrit?: boolean;
}

export class CombatSystem {
  public calculateDamage(
    spellElement: SpellElement,
    enemyElement: EnemyElement,
    options: DamageOptions = {},
  ): DamageResult {
    const spell = SPELL_DEFINITIONS[spellElement];
    const matchup = getElementalMatchup(spellElement, enemyElement);

    const critChance = options.critChance ?? 0.12;
    const critMultiplier = options.critMultiplier ?? 1.5;
    const comboMultiplier = options.comboMultiplier ?? 1.0;
    const roll = options.randomValue ?? Math.random();
    const isCritical = Boolean(options.guaranteedCrit) || roll < critChance;

    const totalMultiplier =
      matchup.multiplier * comboMultiplier * (isCritical ? critMultiplier : 1);
    const finalDamage = Math.max(1, Math.round(spell.damage * totalMultiplier));

    let feedbackLabel = matchup.label;
    if (isCritical && matchup.effectiveness === 'super_effective') {
      feedbackLabel = 'CRÍTICO SUPER EFETIVO!';
    } else if (isCritical && !feedbackLabel) {
      feedbackLabel = 'CRÍTICO!';
    } else if (isCritical && feedbackLabel) {
      feedbackLabel = `CRÍTICO • ${feedbackLabel}`;
    }

    return {
      finalDamage,
      multiplier: totalMultiplier,
      effectiveness: matchup.effectiveness,
      isCritical,
      feedbackLabel,
      statusEffect: spell.statusEffect ? { ...spell.statusEffect } : null,
    };
  }
}
