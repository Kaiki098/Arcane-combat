import type { SpellElement } from '../types/game';

export type ComboReactionId = 'superconductor' | 'thermal_shock' | 'arcane_storm';

export interface ComboReaction {
  id: ComboReactionId;
  name: string;
  bonusMultiplier: number;
  areaOfEffect: boolean;
  guaranteedCrit: boolean;
}

export interface ComboStepResult {
  chain: SpellElement[];
  comboCount: number;
  multiplier: number;
  reaction: ComboReaction | null;
}

export const TURBOTURN_CONFIG = {
  CHARGES_PER_TURN: 4,
  MULTIPLIER_STEP: 0.5,
  MAX_MULTIPLIER: 3.0,
} as const;

export class ComboSystem {
  private chain: SpellElement[] = [];
  private chargesRemaining: number = TURBOTURN_CONFIG.CHARGES_PER_TURN;

  public resetTurn(): void {
    this.chain = [];
    this.chargesRemaining = TURBOTURN_CONFIG.CHARGES_PER_TURN;
  }

  public getChain(): SpellElement[] {
    return [...this.chain];
  }

  public getChargesRemaining(): number {
    return this.chargesRemaining;
  }

  public hasCharges(): boolean {
    return this.chargesRemaining > 0;
  }

  public getCurrentMultiplier(): number {
    if (this.chain.length <= 1) return 1.0;

    // Conta apenas transições alternadas consecutivas a partir do início da cadeia
    let alternatingSteps = 0;
    for (let i = 1; i < this.chain.length; i++) {
      if (this.chain[i] !== this.chain[i - 1]) {
        alternatingSteps += 1;
      } else {
        alternatingSteps = 0;
      }
    }

    return Math.min(
      TURBOTURN_CONFIG.MAX_MULTIPLIER,
      1.0 + alternatingSteps * TURBOTURN_CONFIG.MULTIPLIER_STEP,
    );
  }

  public registerCast(element: SpellElement): ComboStepResult {
    if (this.chargesRemaining > 0) {
      this.chargesRemaining -= 1;
    }

    const prev = this.chain[this.chain.length - 1];
    const prev2 = this.chain[this.chain.length - 2];

    this.chain.push(element);

    const multiplier = this.getCurrentMultiplier();
    const reaction = this.detectReaction(prev2, prev, element);

    return {
      chain: this.getChain(),
      comboCount: this.chain.length,
      multiplier: reaction ? Number((multiplier * reaction.bonusMultiplier).toFixed(2)) : multiplier,
      reaction,
    };
  }

  private detectReaction(
    prev2: SpellElement | undefined,
    prev: SpellElement | undefined,
    current: SpellElement,
  ): ComboReaction | null {
    if (prev2 === 'fire' && prev === 'lightning' && current === 'fire') {
      return {
        id: 'arcane_storm',
        name: 'TEMPESTADE ARCANA',
        bonusMultiplier: 1.4,
        areaOfEffect: true,
        guaranteedCrit: false,
      };
    }

    if (prev === 'ice' && current === 'fire') {
      return {
        id: 'thermal_shock',
        name: 'CHOQUE TÉRMICO',
        bonusMultiplier: 1.25,
        areaOfEffect: false,
        guaranteedCrit: true,
      };
    }

    if (prev === 'ice' && current === 'lightning') {
      return {
        id: 'superconductor',
        name: 'SUPERCONDUTOR',
        bonusMultiplier: 1.2,
        areaOfEffect: true,
        guaranteedCrit: false,
      };
    }

    return null;
  }
}
