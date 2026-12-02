import type {
  FinishedRunOutcome,
  RunSummarySnapshot,
  SpellDamageStat,
  SpellElement,
  SpellRecipe,
} from '../types/game';

export interface SpellCastTelemetry {
  recipe: SpellRecipe;
  /** Soma do dano aplicado em todos os alvos atingidos por este lançamento */
  totalDamage: number;
  /** Maior golpe individual aplicado a um único alvo neste lançamento */
  highestSingleHit: number;
  /** Tempo decorrido entre o primeiro selo e a liberação da magia (ms) */
  elapsedMs: number;
  /** Verdadeiro quando a conjuração atingiu uma faixa rápida (RELÂMPAGO ou VELOZ) */
  isFastCast: boolean;
}

export interface RunSummaryContext {
  outcome: FinishedRunOutcome;
  score: number;
  enemiesDefeated: number;
  xpEarned: number;
  floor: number;
  totalFloors: number;
  roomNumber: number;
  totalRoomsInFloor: number;
  biomeName: string;
  nowMs: number;
}

interface SpellAccumulator {
  recipeId: string;
  name: string;
  element: SpellElement;
  seals: readonly SpellElement[];
  casts: number;
  totalDamage: number;
}

/**
 * Rastreador puro de telemetria de uma incursão na masmorra.
 * Acumula tempo ativo (com suporte a pausa), magias conjuradas, dano causado/recebido,
 * maior golpe, taxa de conjurações rápidas, ritmo médio e ranking de dano por magia.
 */
export class RunStatsTracker {
  private startedAtMs = 0;
  private pausedAtMs: number | null = null;
  private accumulatedPausedMs = 0;

  private totalCasts = 0;
  private totalDamageDealt = 0;
  private totalDamageTaken = 0;
  private highestHit = 0;
  private fastCasts = 0;
  private totalCastDurationMs = 0;
  private recipesDiscovered = 0;
  private readonly spells = new Map<string, SpellAccumulator>();

  public reset(startedAtMs = 0): void {
    this.startedAtMs = startedAtMs;
    this.pausedAtMs = null;
    this.accumulatedPausedMs = 0;
    this.totalCasts = 0;
    this.totalDamageDealt = 0;
    this.totalDamageTaken = 0;
    this.highestHit = 0;
    this.fastCasts = 0;
    this.totalCastDurationMs = 0;
    this.recipesDiscovered = 0;
    this.spells.clear();
  }

  public pause(nowMs: number): void {
    if (this.pausedAtMs !== null) return;
    this.pausedAtMs = nowMs;
  }

  public resume(nowMs: number): void {
    if (this.pausedAtMs === null) return;
    this.accumulatedPausedMs += Math.max(0, nowMs - this.pausedAtMs);
    this.pausedAtMs = null;
  }

  public getElapsedMs(nowMs: number): number {
    const effectiveEnd = this.pausedAtMs !== null ? this.pausedAtMs : nowMs;
    return Math.max(0, effectiveEnd - this.startedAtMs - this.accumulatedPausedMs);
  }

  public recordSpellCast(telemetry: SpellCastTelemetry): void {
    const safeTotalDamage = Math.max(0, Math.round(telemetry.totalDamage));
    const safeHighestHit = Math.max(0, Math.round(telemetry.highestSingleHit));
    const safeElapsedMs = Math.max(0, telemetry.elapsedMs);

    this.totalCasts += 1;
    this.totalDamageDealt += safeTotalDamage;
    if (safeHighestHit > this.highestHit) {
      this.highestHit = safeHighestHit;
    }
    if (telemetry.isFastCast) {
      this.fastCasts += 1;
    }
    this.totalCastDurationMs += safeElapsedMs;

    const existing = this.spells.get(telemetry.recipe.id);
    if (existing) {
      existing.casts += 1;
      existing.totalDamage += safeTotalDamage;
    } else {
      this.spells.set(telemetry.recipe.id, {
        recipeId: telemetry.recipe.id,
        name: telemetry.recipe.name,
        element: telemetry.recipe.element,
        seals: [...telemetry.recipe.seals],
        casts: 1,
        totalDamage: safeTotalDamage,
      });
    }
  }

  public recordDamageTaken(hpLost: number): void {
    const safeAmount = Math.max(0, Math.round(hpLost));
    if (safeAmount <= 0) return;
    this.totalDamageTaken += safeAmount;
  }

  public recordRecipeDiscovered(): void {
    this.recipesDiscovered += 1;
  }

  public buildSummary(context: RunSummaryContext): RunSummarySnapshot {
    const durationMs = this.getElapsedMs(context.nowMs);
    const averageDamagePerCast =
      this.totalCasts > 0 ? Math.round(this.totalDamageDealt / this.totalCasts) : 0;
    const fastCastPercent =
      this.totalCasts > 0 ? Math.round((this.fastCasts / this.totalCasts) * 100) : 0;
    const averageCastDurationMs =
      this.totalCasts > 0 ? this.totalCastDurationMs / this.totalCasts : 0;

    const sorted = Array.from(this.spells.values()).sort((a, b) => {
      if (b.totalDamage !== a.totalDamage) return b.totalDamage - a.totalDamage;
      if (b.casts !== a.casts) return b.casts - a.casts;
      return a.name.localeCompare(b.name, 'pt-BR');
    });

    const leaderDamage = sorted[0]?.totalDamage ?? 0;

    const spellBreakdown: SpellDamageStat[] = sorted.map((entry) => {
      const damageSharePercent =
        this.totalDamageDealt > 0 ? (entry.totalDamage / this.totalDamageDealt) * 100 : 0;
      const relativeToLeader =
        leaderDamage > 0 ? entry.totalDamage / leaderDamage : entry.casts > 0 ? 1 : 0;

      return {
        recipeId: entry.recipeId,
        name: entry.name,
        element: entry.element,
        seals: [...entry.seals],
        casts: entry.casts,
        totalDamage: entry.totalDamage,
        damageSharePercent,
        relativeToLeader,
      };
    });

    return {
      outcome: context.outcome,
      score: Math.max(0, Math.round(context.score)),
      durationMs,
      enemiesDefeated: Math.max(0, Math.round(context.enemiesDefeated)),
      totalCasts: this.totalCasts,
      totalDamageDealt: this.totalDamageDealt,
      averageDamagePerCast,
      totalDamageTaken: this.totalDamageTaken,
      highestHit: this.highestHit,
      fastCasts: this.fastCasts,
      fastCastPercent,
      averageCastDurationMs,
      xpEarned: Math.max(0, Math.round(context.xpEarned)),
      recipesDiscovered: this.recipesDiscovered,
      floor: Math.max(1, Math.round(context.floor)),
      totalFloors: Math.max(1, Math.round(context.totalFloors)),
      roomNumber: Math.max(1, Math.round(context.roomNumber)),
      totalRoomsInFloor: Math.max(1, Math.round(context.totalRoomsInFloor)),
      biomeName: context.biomeName,
      spellBreakdown,
      featuredSpell: spellBreakdown[0] ?? null,
    };
  }
}

/** Formata duração em milissegundos como MM:SS (ou H:MM:SS se >= 1 hora). */
export function formatExpeditionDuration(durationMs: number): string {
  const totalSeconds = Math.max(0, Math.floor(durationMs / 1000));
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;

  const pad = (n: number) => String(n).padStart(2, '0');
  if (hours > 0) {
    return `${hours}:${pad(minutes)}:${pad(seconds)}`;
  }
  return `${pad(minutes)}:${pad(seconds)}`;
}

/** Formata inteiros com separador de milhar pt-BR (ex.: 4820 -> "4.820"). */
export function formatIntegerPtBr(value: number): string {
  const safe = Math.round(Number.isFinite(value) ? value : 0);
  return safe.toLocaleString('pt-BR');
}

/**
 * Formata porcentagem de participação de dano conforme o Figma:
 * inteiros sem casa decimal ("50%"), frações com 1 casa decimal e vírgula ("33,3%").
 */
export function formatSharePercent(percent: number): string {
  const clamped = Math.max(0, Math.min(100, Number.isFinite(percent) ? percent : 0));
  const rounded = Math.round(clamped * 10) / 10;
  if (Number.isInteger(rounded)) {
    return `${rounded}%`;
  }
  return `${rounded.toFixed(1).replace('.', ',')}%`;
}

/** Formata tempo médio de conjuração em segundos com 1 casa decimal pt-BR (ex.: 1400 -> "1,4 s"). */
export function formatCastRhythmSeconds(averageMs: number): string {
  if (!Number.isFinite(averageMs) || averageMs <= 0) {
    return '—';
  }
  const seconds = averageMs / 1000;
  return `${seconds.toFixed(1).replace('.', ',')} s`;
}
