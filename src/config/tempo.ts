export interface TempoTier {
  id: string;
  label: string;
  /** Tempo máximo por selo (ms) para esta faixa */
  maxMsPerSeal: number;
  multiplier: number;
}

/** Faixas de velocidade de criação, da mais rápida para a mais lenta. */
export const TEMPO_TIERS: readonly TempoTier[] = [
  { id: 'blitz', label: 'RELÂMPAGO', maxMsPerSeal: 500, multiplier: 2.0 },
  { id: 'swift', label: 'VELOZ', maxMsPerSeal: 800, multiplier: 1.5 },
  { id: 'steady', label: 'NORMAL', maxMsPerSeal: 1200, multiplier: 1.0 },
  { id: 'slow', label: 'LENTO', maxMsPerSeal: Number.POSITIVE_INFINITY, multiplier: 0.7 },
];
