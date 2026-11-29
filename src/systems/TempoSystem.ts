import { TEMPO_TIERS } from '../config/tempo';

export interface TempoResult {
  tierId: string;
  label: string;
  multiplier: number;
  msPerSeal: number;
}

/**
 * Avalia a velocidade de criação da magia: tempo total dividido pelo número de
 * selos (assim receitas curtas e longas competem em igualdade).
 */
export function evaluateTempo(elapsedMs: number, sealCount: number): TempoResult {
  const count = Math.max(1, sealCount);
  const msPerSeal = Math.max(0, elapsedMs) / count;
  const tier =
    TEMPO_TIERS.find((candidate) => msPerSeal <= candidate.maxMsPerSeal) ??
    TEMPO_TIERS[TEMPO_TIERS.length - 1];

  return {
    tierId: tier.id,
    label: tier.label,
    multiplier: tier.multiplier,
    msPerSeal,
  };
}
