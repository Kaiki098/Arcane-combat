import { TURN_CONFIG } from '../config/constants';
import type { GrimoireStore } from './GrimoireStore';
import { PROGRESSION_CONFIG } from './ProgressionSystem';
import type { ProgressionSystem, RewardCard } from './ProgressionSystem';

export const POI_CONFIG = {
  CHEST_SCORE: 150,
  CHEST_SHIELD: 25,
  CHEST_EMPOWER: 0.25,
  CHEST_HEAL_FRACTION: 0.25,
  SHRINE_HEAL_FRACTION: 0.3,
  SHRINE_PACT_HP_FRACTION: 0.2,
  SHRINE_WISDOM_SHIELD: 15,
  SHRINE_FALLBACK_SHIELD: 30,
  SHRINE_WISDOM_SCORE: 100,
  SECRET_CACHE_SCORE: 250,
  SECRET_TOME_SHIELD: 25,
  SECRET_AEGIS_SHIELD: 35,
  SECRET_AEGIS_EMPOWER: 0.25,
  TRAP_BASE_DAMAGE: 10,
  TRAP_FLOOR_STEP: 2,
  TRAP_DISARM_SCORE: 75,
} as const;

export interface PoiContext {
  hp: number;
  maxHp: number;
  grimoire: GrimoireStore;
  progression: ProgressionSystem;
}

export type ChestRewardKind = 'shield' | 'empower' | 'elixir' | 'hint';

export interface ChestRewardResult {
  kind: ChestRewardKind;
  title: string;
  bannerText: string;
  scoreDelta: number;
  shieldDelta: number;
  nextCombatBonusDelta: number;
  healFraction: number;
  hintRecipeId?: string;
}

/** Calcula o dano de uma Armadilha Rúnica conforme o andar atual (10, 12, 14). */
export function getTrapDamage(floor: number): number {
  const safeFloor = Math.max(1, Math.floor(floor));
  return POI_CONFIG.TRAP_BASE_DAMAGE + (safeFloor - 1) * POI_CONFIG.TRAP_FLOOR_STEP;
}

function pickHintableRecipeId(
  grimoire: GrimoireStore,
  progression: ProgressionSystem,
  rng: () => number,
): string | null {
  const unlocked = progression.getUnlockedSeals();
  const entries = grimoire.listEntries();

  const unlockedPool = entries.filter(
    (entry) =>
      !entry.discovered &&
      entry.sealCount >= 2 &&
      entry.revealedSeals.length < entry.sealCount - 1 &&
      entry.recipe.seals.every((seal) => unlocked.has(seal)),
  );
  const pool =
    unlockedPool.length > 0
      ? unlockedPool
      : entries.filter(
          (entry) =>
            !entry.discovered &&
            entry.sealCount >= 2 &&
            entry.revealedSeals.length < entry.sealCount - 1,
        );

  if (pool.length === 0) return null;
  const picked = pool[Math.floor(rng() * pool.length)] ?? pool[0];
  return picked.recipe.id;
}

/**
 * Sorteia uma recompensa mecânica útil para o Baú Arcano (+150 pts garantidos).
 * Evita desperdício: Elixir só aparece se ferido; Tomo só se houver receitas ocultas reveláveis.
 */
export function rollChestReward(
  ctx: PoiContext,
  rng: () => number = Math.random,
): ChestRewardResult {
  const hintId = pickHintableRecipeId(ctx.grimoire, ctx.progression, rng);
  const candidates: ChestRewardKind[] = ['shield', 'empower'];
  if (ctx.hp < ctx.maxHp) {
    candidates.push('elixir');
  }
  if (hintId) {
    candidates.push('hint');
  }

  const chosen = candidates[Math.floor(rng() * candidates.length)] ?? 'shield';

  switch (chosen) {
    case 'shield':
      return {
        kind: 'shield',
        title: 'Escudo Arcano',
        bannerText: `BAÚ ARCANO: ESCUDO!\n+${POI_CONFIG.CHEST_SHIELD} Escudo Arcano • +${POI_CONFIG.CHEST_SCORE} pts`,
        scoreDelta: POI_CONFIG.CHEST_SCORE,
        shieldDelta: POI_CONFIG.CHEST_SHIELD,
        nextCombatBonusDelta: 0,
        healFraction: 0,
      };
    case 'empower':
      return {
        kind: 'empower',
        title: 'Sobrecarga Arcana',
        bannerText: `BAÚ ARCANO: SOBRECARGA!\n+${Math.round(POI_CONFIG.CHEST_EMPOWER * 100)}% Dano no próximo combate • +${POI_CONFIG.CHEST_SCORE} pts`,
        scoreDelta: POI_CONFIG.CHEST_SCORE,
        shieldDelta: 0,
        nextCombatBonusDelta: POI_CONFIG.CHEST_EMPOWER,
        healFraction: 0,
      };
    case 'elixir':
      return {
        kind: 'elixir',
        title: 'Elixir de Vitalidade',
        bannerText: `BAÚ ARCANO: ELIXIR!\n+${Math.round(POI_CONFIG.CHEST_HEAL_FRACTION * 100)}% Vida • +${POI_CONFIG.CHEST_SCORE} pts`,
        scoreDelta: POI_CONFIG.CHEST_SCORE,
        shieldDelta: 0,
        nextCombatBonusDelta: 0,
        healFraction: POI_CONFIG.CHEST_HEAL_FRACTION,
      };
    case 'hint':
      return {
        kind: 'hint',
        title: 'Tomo de Sabedoria',
        bannerText: `BAÚ ARCANO: TOMO!\n+1 Dica no Grimório • +${POI_CONFIG.CHEST_SCORE} pts`,
        scoreDelta: POI_CONFIG.CHEST_SCORE,
        shieldDelta: 0,
        nextCombatBonusDelta: 0,
        healFraction: 0,
        hintRecipeId: hintId ?? undefined,
      };
  }
}

function buildPermanentUpgradeCard(
  ctx: PoiContext,
  rng: () => number,
  options: { hpCost: number; includeVitality: boolean; idPrefix: string },
): RewardCard {
  const pool: RewardCard[] = [];
  const { hpCost, idPrefix } = options;
  const costLabel = hpCost > 0 ? `Custo: -${hpCost} HP (mín. 1 HP)` : 'Relíquia sem penalidade';
  const category = hpCost > 0 ? 'PACTO DE PODER' : 'RELÍQUIA PERMANENTE';

  const curCharges = TURN_CONFIG.BASE_CHARGES + ctx.progression.getExtraCharges();
  if (curCharges < TURN_CONFIG.MAX_CHARGES) {
    pool.push({
      id: `${idPrefix}:extra_charge`,
      kind: 'extra_charge',
      title: hpCost > 0 ? 'Pacto: Carga Extra' : 'Relíquia: Fluxo Extra',
      description:
        hpCost > 0
          ? `Ofereça ${hpCost} de vida ao altar para ganhar +1 lançamento permanente por turno.`
          : 'Relíquia antiga que amplia seu fluxo arcano com +1 lançamento por turno.',
      category,
      highlightValue: '+1 CARGA',
      highlightLabel: hpCost > 0 ? `por -${hpCost} HP` : 'lançamento por turno',
      previewText: `Cargas: ${curCharges} → ${curCharges + 1} · ${costLabel}`,
      summaryText:
        hpCost > 0 ? `+1 carga permanente (custa ${hpCost} HP)` : '+1 lançamento permanente por turno',
      accent: 'lightning',
      hpCost,
    });
  }

  const curBarrier = ctx.progression.getDamageReduction();
  if (curBarrier < PROGRESSION_CONFIG.BARRIER_MAX) {
    const curPct = Math.round(curBarrier * 100);
    const nextPct = Math.round(
      Math.min(PROGRESSION_CONFIG.BARRIER_MAX, curBarrier + PROGRESSION_CONFIG.BARRIER_STEP) * 100,
    );
    pool.push({
      id: `${idPrefix}:arcane_barrier`,
      kind: 'arcane_barrier',
      title: hpCost > 0 ? 'Pacto: Égide Sombria' : 'Relíquia: Manto Arcano',
      description:
        hpCost > 0
          ? `Sacrifique ${hpCost} de vida para reduzir permanentemente o dano de todos os inimigos.`
          : 'Proteção ancestral que reduz permanentemente o dano de todos os ataques inimigos.',
      category,
      highlightValue: `-${Math.round(PROGRESSION_CONFIG.BARRIER_STEP * 100)}%`,
      highlightLabel: hpCost > 0 ? `dano recebido (-${hpCost} HP)` : 'dano recebido',
      previewText: `Redução: ${curPct}% → ${nextPct}% · ${costLabel}`,
      summaryText:
        hpCost > 0
          ? `-${Math.round(PROGRESSION_CONFIG.BARRIER_STEP * 100)}% dano recebido (custa ${hpCost} HP)`
          : `-${Math.round(PROGRESSION_CONFIG.BARRIER_STEP * 100)}% dano recebido`,
      accent: 'green',
      hpCost,
    });
  }

  const swiftCurPct = Math.round(ctx.progression.getSwiftCastBonus() * 100);
  const swiftNextPct = Math.round(
    (ctx.progression.getSwiftCastBonus() + PROGRESSION_CONFIG.SWIFT_STEP) * 100,
  );
  pool.push({
    id: `${idPrefix}:swift_casting`,
    kind: 'swift_casting',
    title: hpCost > 0 ? 'Pacto: Reflexo Ígneo' : 'Relíquia: Pulso Veloz',
    description:
      hpCost > 0
        ? `Sacrifique ${hpCost} de vida para ampliar permanentemente seu bônus de conjuração rápida.`
        : 'Cristal raro que aumenta permanentemente o multiplicador de conjurações rápidas.',
    category,
    highlightValue: `+${Math.round(PROGRESSION_CONFIG.SWIFT_STEP * 100)}%`,
    highlightLabel: hpCost > 0 ? `dano veloz (-${hpCost} HP)` : 'bônus veloz',
    previewText: `Bônus rápido: +${swiftCurPct}% → +${swiftNextPct}% · ${costLabel}`,
    summaryText:
      hpCost > 0
        ? `+${Math.round(PROGRESSION_CONFIG.SWIFT_STEP * 100)}% em magias rápidas (custa ${hpCost} HP)`
        : `+${Math.round(PROGRESSION_CONFIG.SWIFT_STEP * 100)}% em magias rápidas`,
    accent: 'fire',
    hpCost,
  });

  if (options.includeVitality) {
    pool.push({
      id: `${idPrefix}:vitality`,
      kind: 'vitality',
      title: 'Relíquia: Coração Arcano',
      description: `Aumenta permanentemente sua vida máxima em +${PROGRESSION_CONFIG.VITALITY_BONUS} e cura o mesmo valor.`,
      category,
      highlightValue: `+${PROGRESSION_CONFIG.VITALITY_BONUS} HP`,
      highlightLabel: 'vida máxima e cura',
      previewText: costLabel,
      summaryText: `+${PROGRESSION_CONFIG.VITALITY_BONUS} de vida máxima e cura`,
      accent: 'green',
      hpCost: 0,
    });
  }

  return pool[Math.floor(rng() * pool.length)] ?? pool[0];
}

/**
 * Monta as 3 escolhas de Risco × Recompensa do Altar Arcano:
 * 1) Bênção de Restauração (+30% HP)
 * 2) Pacto de Poder (-20% HP máx, nunca fatal → upgrade permanente forte)
 * 3) Meditação Arcana (+1 dica no Grimório + 15 Escudo + 100 pts, ou +30 Escudo + 100 pts)
 */
export function buildShrineOffer(
  ctx: PoiContext,
  rng: () => number = Math.random,
): RewardCard[] {
  const healPct = Math.round(POI_CONFIG.SHRINE_HEAL_FRACTION * 100);
  const healAmount = Math.round(ctx.maxHp * POI_CONFIG.SHRINE_HEAL_FRACTION);
  const restoreCard: RewardCard = {
    id: 'shrine:restore',
    kind: 'recovery',
    title: 'Bênção de Restauração',
    description: `Ajoelhe-se diante do altar e recupere ${healPct}% da sua vida máxima sem riscos.`,
    category: 'SEGURO',
    highlightValue: `+${healPct}% HP`,
    highlightLabel: `cura ~${healAmount} de vida`,
    previewText: `Vida atual: ${ctx.hp} / ${ctx.maxHp}`,
    summaryText: `Recupera ${healPct}% da vida máxima`,
    accent: 'green',
    healFractionOverride: POI_CONFIG.SHRINE_HEAL_FRACTION,
  };

  const rawCost = Math.round(ctx.maxHp * POI_CONFIG.SHRINE_PACT_HP_FRACTION);
  const effectiveCost = Math.min(Math.max(0, ctx.hp - 1), rawCost);
  const pactCard = buildPermanentUpgradeCard(ctx, rng, {
    hpCost: effectiveCost,
    includeVitality: false,
    idPrefix: 'shrine_pact',
  });
  if (ctx.hp <= rawCost) {
    pactCard.previewText = `${pactCard.previewText ?? ''} · Restará 1 HP!`;
  }

  const hintId = pickHintableRecipeId(ctx.grimoire, ctx.progression, rng);
  const wisdomCard: RewardCard = hintId
    ? {
        id: `shrine:wisdom:${hintId}`,
        kind: 'arcane_gift',
        recipeId: hintId,
        title: 'Meditação Arcana',
        description: `Decifre as runas do altar para revelar 1 selo no Grimório e erguer +${POI_CONFIG.SHRINE_WISDOM_SHIELD} de Escudo.`,
        category: 'CONHECIMENTO',
        highlightValue: '+1 SELO',
        highlightLabel: `+${POI_CONFIG.SHRINE_WISDOM_SHIELD} Escudo · +${POI_CONFIG.SHRINE_WISDOM_SCORE} pts`,
        previewText: 'Revela 1 dica de receita oculta',
        summaryText: `+1 dica no Grimório e +${POI_CONFIG.SHRINE_WISDOM_SHIELD} Escudo`,
        accent: 'gold',
        shieldDelta: POI_CONFIG.SHRINE_WISDOM_SHIELD,
        scoreDelta: POI_CONFIG.SHRINE_WISDOM_SCORE,
      }
    : {
        id: 'shrine:ward',
        kind: 'arcane_gift',
        title: 'Barreira do Altar',
        description: `Canalize a luz do altar para erguer um Escudo Arcano de +${POI_CONFIG.SHRINE_FALLBACK_SHIELD} contra ataques.`,
        category: 'PROTEÇÃO',
        highlightValue: `+${POI_CONFIG.SHRINE_FALLBACK_SHIELD}`,
        highlightLabel: `Escudo Arcano · +${POI_CONFIG.SHRINE_WISDOM_SCORE} pts`,
        previewText: 'Absorve dano antes da sua vida',
        summaryText: `+${POI_CONFIG.SHRINE_FALLBACK_SHIELD} Escudo Arcano e +${POI_CONFIG.SHRINE_WISDOM_SCORE} pts`,
        accent: 'ice',
        shieldDelta: POI_CONFIG.SHRINE_FALLBACK_SHIELD,
        scoreDelta: POI_CONFIG.SHRINE_WISDOM_SCORE,
      };

  return [restoreCard, pactCard, wisdomCard];
}

/**
 * Monta as 2 escolhas de elite da Câmara Secreta (sem penalidade de HP):
 * 1) Relíquia Permanente
 * 2) Tomo Proibido (+1 Dica + 25 Escudo) ou Égide Arcana (+35 Escudo + 25% Sobrecarga)
 */
export function buildSecretCacheOffer(
  ctx: PoiContext,
  rng: () => number = Math.random,
): RewardCard[] {
  const relicCard = buildPermanentUpgradeCard(ctx, rng, {
    hpCost: 0,
    includeVitality: true,
    idPrefix: 'secret_relic',
  });

  const hintId = pickHintableRecipeId(ctx.grimoire, ctx.progression, rng);
  const arcaneCard: RewardCard = hintId
    ? {
        id: `secret:tome:${hintId}`,
        kind: 'arcane_gift',
        recipeId: hintId,
        title: 'Tomo Proibido',
        description: `Pergaminho escondido na parede: revela +1 selo no Grimório e concede +${POI_CONFIG.SECRET_TOME_SHIELD} de Escudo Arcano.`,
        category: 'SEGREDO ARCANO',
        highlightValue: '+1 SELO',
        highlightLabel: `+${POI_CONFIG.SECRET_TOME_SHIELD} Escudo Arcano`,
        previewText: 'Conhecimento + proteção imediata',
        summaryText: `+1 dica no Grimório e +${POI_CONFIG.SECRET_TOME_SHIELD} Escudo`,
        accent: 'gold',
        shieldDelta: POI_CONFIG.SECRET_TOME_SHIELD,
      }
    : {
        id: 'secret:aegis',
        kind: 'arcane_gift',
        title: 'Égide da Torre',
        description: `Concede +${POI_CONFIG.SECRET_AEGIS_SHIELD} de Escudo Arcano e +${Math.round(POI_CONFIG.SECRET_AEGIS_EMPOWER * 100)}% de dano no próximo combate.`,
        category: 'SEGREDO ARCANO',
        highlightValue: `+${POI_CONFIG.SECRET_AEGIS_SHIELD} ESCUDO`,
        highlightLabel: `+${Math.round(POI_CONFIG.SECRET_AEGIS_EMPOWER * 100)}% dano próximo combate`,
        previewText: 'Preparação completa para o Guardião',
        summaryText: `+${POI_CONFIG.SECRET_AEGIS_SHIELD} Escudo e +${Math.round(POI_CONFIG.SECRET_AEGIS_EMPOWER * 100)}% dano`,
        accent: 'ice',
        shieldDelta: POI_CONFIG.SECRET_AEGIS_SHIELD,
        nextCombatBonusDelta: POI_CONFIG.SECRET_AEGIS_EMPOWER,
      };

  return [relicCard, arcaneCard];
}
