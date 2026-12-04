import { BIOME_THEMES, getBiomeForFloor } from '../config/biomes';
import { BIOME_CREATURES } from '../config/creatures';
import { SEAL_CONFIG } from '../config/seals';
import type {
  CombatEnemyState,
  CorridorEnemyPreview,
  SessionWorldSnapshot,
} from '../types/events';
import type {
  DungeonCellType,
  ExploreAction,
  FinishedRunOutcome,
  SpellElement,
  SpellRecipe,
  TempoInfo,
  TurnPhase,
} from '../types/game';
import type { RecognizedGesture, VisionSnapshot } from '../types/vision';
import { CombatSystem } from './CombatSystem';
import { DungeonMapSystem } from './DungeonMapSystem';
import { DUNGEON_CONFIG, DungeonSystem, isFinalFloor } from './DungeonSystem';
import type { DungeonRoom } from './DungeonSystem';
import type { EventBus } from './EventBus';
import type { GameState } from './GameState';
import type { GrimoireStore } from './GrimoireStore';
import {
  POI_CONFIG,
  buildSecretCacheOffer,
  buildShrineOffer,
  getTrapDamage,
  rollChestReward,
} from './PoiSystem';
import type { ProfileStore } from './ProfileStore';
import type { ProgressionSystem, RewardCard } from './ProgressionSystem';
import { findRecipe } from './RecipeBook';
import { RunStatsTracker } from './RunStatsTracker';
import { SealSystem } from './SealSystem';
import type { SealEvent } from './SealSystem';
import { evaluateTempo } from './TempoSystem';
import type { TempoResult } from './TempoSystem';

const STATE_EMIT_INTERVAL_MS = 100;
const TRAP_DISARM_GESTURE_COOLDOWN_MS = 600;
const ENEMY_TURN_DELAY_MS = 420;
const ENEMY_ACT_STEP_MS = 320;
const REWARD_OFFER_DELAY_MS = 450;

export interface RunSessionDeps {
  eventBus: EventBus;
  gameState: GameState;
  grimoire: GrimoireStore;
  profile: ProfileStore;
  progression: ProgressionSystem;
  now?: () => number;
  rng?: () => number;
}

/**
 * Orquestrador puro da sessão de expedição (exploração, POIs, combate por selos, turnos e recompensas).
 * Desacoplado de React, Three.js e Phaser — comunica-se exclusivamente via EventBus e GameState.
 */
export class RunSessionController {
  private readonly eventBus: EventBus;
  private readonly gameState: GameState;
  private readonly grimoire: GrimoireStore;
  private readonly profile: ProfileStore;
  private readonly progression: ProgressionSystem;
  private readonly now: () => number;
  private readonly rng: () => number;

  private readonly combatSystem = new CombatSystem();
  private readonly sealSystem = new SealSystem();
  private readonly dungeonSystem = new DungeonSystem();
  private readonly dungeonMap = new DungeonMapSystem();
  private readonly runStats = new RunStatsTracker();

  private enemies: CombatEnemyState[] = [];
  private latestVision: VisionSnapshot | null = null;
  private enemyTurnInProgress = false;
  private currentFloor = 1;
  private inBossEncounter = false;
  private pendingRewardSource: 'combat' | 'poi' = 'combat';
  private runStartTotalXp = 0;

  private lastSealStateKey = '';
  private lastStateEmitMs = -Infinity;
  private lastDisarmGestureMs = -Infinity;
  private bannerSeq = 0;
  private toastSeq = 0;
  private disposed = false;

  private readonly unsubs: Array<() => void> = [];
  private readonly pendingTimers = new Set<ReturnType<typeof setTimeout>>();

  constructor(deps: RunSessionDeps) {
    this.eventBus = deps.eventBus;
    this.gameState = deps.gameState;
    this.grimoire = deps.grimoire;
    this.profile = deps.profile;
    this.progression = deps.progression;
    this.now = deps.now ?? (() => Date.now());
    this.rng = deps.rng ?? Math.random;

    this.unsubs.push(
      this.eventBus.on('vision:frame', (snapshot) => {
        this.latestVision = snapshot;
      }),
      this.eventBus.on('explore:action', (action) => {
        this.handleExploreAction(action);
      }),
      this.eventBus.on('reward:chosen', (card) => {
        if (this.gameState.getSnapshot().turnPhase === 'reward') {
          this.handleRewardChosen(card);
        }
      }),
      this.eventBus.on('game:abandon', () => {
        this.abandonRun();
      }),
      this.eventBus.on('game:paused', (paused) => {
        if (paused) {
          this.runStats.pause(this.now());
        } else {
          this.runStats.resume(this.now());
        }
      }),
    );
  }

  public startRun(): void {
    this.clearTimers();
    this.gameState.reset();
    this.progression.reset();
    this.sealSystem.reset();
    this.dungeonSystem.reset();

    this.runStartTotalXp = this.profile.getLevelInfo().totalXp;
    this.runStats.reset(this.now());
    this.gameState.setUnlockedSeals(this.progression.getUnlockedSeals());
    this.profile.recordRunStart();
    this.eventBus.emit('profile:changed', undefined);

    this.enemies = [];
    this.enemyTurnInProgress = false;
    this.currentFloor = 1;
    this.inBossEncounter = false;
    this.pendingRewardSource = 'combat';
    this.lastSealStateKey = '';
    this.lastStateEmitMs = -Infinity;
    this.lastDisarmGestureMs = -Infinity;

    this.enterFloor(1);
  }

  public tick(nowMs: number): void {
    if (this.disposed) return;
    const state = this.gameState.getSnapshot();
    if (state.isGameOver) return;

    const vision = this.latestVision;
    const handDetected = Boolean(vision?.handDetected);
    const gesture: RecognizedGesture = handDetected && vision ? vision.stableGesture : 'none';

    let dirty = false;
    if (gesture !== state.activeGesture) {
      this.gameState.setActiveGesture(gesture);
      dirty = true;
    }

    if (state.turnPhase === 'reward') {
      if (dirty) this.emitState();
      return;
    }

    if (state.turnPhase === 'exploring') {
      if (
        gesture === 'closed_fist' &&
        this.dungeonMap.hasTrapAhead() &&
        nowMs - this.lastDisarmGestureMs >= TRAP_DISARM_GESTURE_COOLDOWN_MS
      ) {
        this.lastDisarmGestureMs = nowMs;
        this.handleExploreAction('disarm');
        return;
      }
      if (dirty) this.emitState();
      return;
    }

    if (state.turnPhase !== 'player_turn' || this.enemyTurnInProgress) {
      if (dirty) this.emitState();
      return;
    }

    const events = this.sealSystem.update(
      { gesture, handDetected, nowMs },
      this.progression.getUnlockedSeals(),
    );
    for (const event of events) {
      this.handleSealEvent(event);
      dirty = true;
    }

    if (this.gameState.getSnapshot().turnPhase === 'player_turn') {
      this.refreshSealState(nowMs, dirty);
    } else if (dirty) {
      this.emitState();
    }
  }

  public handleExploreAction(action: ExploreAction): void {
    const snap = this.gameState.getSnapshot();
    if (snap.isGameOver || snap.turnPhase !== 'exploring' || this.enemyTurnInProgress) return;

    let result;
    switch (action) {
      case 'forward':
        result = this.dungeonMap.moveForward(this.dungeonSystem);
        break;
      case 'backward':
        result = this.dungeonMap.moveBackward(this.dungeonSystem);
        break;
      case 'turn_left':
        result = this.dungeonMap.turnLeft();
        break;
      case 'turn_right':
        result = this.dungeonMap.turnRight();
        break;
      case 'strafe_left':
        result = this.dungeonMap.strafeLeft(this.dungeonSystem);
        break;
      case 'strafe_right':
        result = this.dungeonMap.strafeRight(this.dungeonSystem);
        break;
      case 'disarm':
        result = this.dungeonMap.disarmTrapAhead();
        break;
    }

    this.gameState.setMinimap(this.dungeonMap.getMinimapSnapshot());
    this.emitState();

    if (result.outcome === 'trap_disarmed') {
      this.handleTrapDisarmed();
      return;
    }

    if (result.outcome === 'blocked') {
      if (action === 'disarm') return;
      this.eventBus.emit('session:fx', { kind: 'shake', intensity: 0.3 });
      this.showToast('Caminho bloqueado', '#94a3b8');
      return;
    }

    if (result.outcome === 'door_locked') {
      this.eventBus.emit('session:fx', { kind: 'shake', intensity: 0.4 });
      this.showToast('Portão selado — encontre a Chave Arcana neste andar', '#fbbf24');
      return;
    }

    if (result.outcome === 'turned') {
      this.emitWorld();
      return;
    }

    if (result.outcome === 'secret_revealed') {
      this.eventBus.emit('session:fx', { kind: 'shake', intensity: 0.35 });
      this.showToast('Passagem secreta descoberta!', '#68f2b8');
    }

    this.emitWorld();

    if (result.outcome === 'shrine') {
      this.openShrineOffer();
    } else if (result.outcome === 'chest') {
      this.openChestReward();
    } else if (result.outcome === 'trap_triggered') {
      this.handleTrapTriggered();
    } else if (result.outcome === 'key_collected') {
      this.showBanner('CHAVE ARCANA OBTIDA!\nO Portão do Guardião pode ser aberto');
      this.emitState();
    } else if (result.outcome === 'door_unlocked') {
      this.showBanner('PORTÃO RÚNICO DESTRANCADO!\nO Guardião aguarda à frente');
      this.emitState();
    } else if (result.outcome === 'secret_cache') {
      this.openSecretCacheOffer();
    } else if (result.outcome === 'floor_exit') {
      if (isFinalFloor(this.currentFloor)) {
        this.completeRunVictory();
      } else {
        this.enterFloor(this.currentFloor + 1);
      }
    } else if (
      (result.outcome === 'encounter' || result.outcome === 'boss') &&
      result.room
    ) {
      this.startRoomCombat(result.room);
    }
  }

  public handleRewardChosen(card: RewardCard): void {
    const source = this.pendingRewardSource;
    this.pendingRewardSource = 'combat';

    const effect = this.progression.applyReward(card, this.grimoire);

    if (card.kind === 'unlock_seal' && card.element) {
      this.profile.recordElementUnlocked(card.element);
      this.eventBus.emit('profile:changed', undefined);
    }

    if (effect.hpCost > 0) {
      const pactHit = this.gameState.applyNonLethalDamage(effect.hpCost, true);
      this.runStats.recordDamageTaken(pactHit.hpLost);
      this.eventBus.emit('session:fx', { kind: 'damage_flash' });
    }
    if (effect.maxHpDelta > 0) this.gameState.increaseMaxHp(effect.maxHpDelta);
    if (effect.healHp > 0) this.gameState.heal(effect.healHp);
    if (effect.healFraction > 0) this.gameState.healFraction(effect.healFraction);
    if (effect.maxChargesDelta > 0) this.gameState.increaseMaxCharges(effect.maxChargesDelta);
    if (effect.shieldDelta > 0) this.gameState.addShield(effect.shieldDelta);
    if (effect.nextCombatBonusDelta > 0) {
      this.gameState.addNextCombatDamageBonus(effect.nextCombatBonusDelta);
    }
    if (effect.scoreDelta > 0) this.gameState.addScore(effect.scoreDelta, 0);

    this.gameState.setUnlockedSeals(this.progression.getUnlockedSeals());

    if (
      card.kind === 'hint_scroll' ||
      card.kind === 'mastery' ||
      (card.kind === 'arcane_gift' && Boolean(card.recipeId))
    ) {
      this.eventBus.emit('grimoire:changed', undefined);
    }

    if (source === 'poi') {
      this.gameState.setMinimap(this.dungeonMap.getMinimapSnapshot());
      this.setPhase('exploring');
      this.emitWorld();
      this.showBanner(effect.message);
      return;
    }

    const defeatedBoss = this.inBossEncounter;
    this.inBossEncounter = false;
    this.enemies = [];
    this.dungeonMap.markCurrentCellCleared();
    this.gameState.setMinimap(this.dungeonMap.getMinimapSnapshot());
    this.setPhase('exploring');
    this.emitWorld();

    if (defeatedBoss) {
      this.showBanner('GUARDIÃO DERROTADO!\nEntre no Portal à frente ou explore o andar');
    } else {
      this.showBanner(effect.message);
    }
  }

  public abandonRun(): void {
    if (this.gameState.getSnapshot().isGameOver) return;
    this.gameState.markAbandoned();
    this.finishRun('abandoned');
  }

  public getWorldSnapshot(): SessionWorldSnapshot {
    const pos = this.dungeonMap.getPosition();
    const minimap = this.dungeonMap.getMinimapSnapshot();
    const rawCells = this.dungeonMap.getRawGrid();
    const biome = getBiomeForFloor(this.currentFloor);
    const corridorPreviews = this.collectCorridorPreviews(rawCells, minimap.explored, biome);

    return {
      floor: this.currentFloor,
      biome,
      cells: rawCells,
      explored: minimap.explored,
      playerX: pos.x,
      playerY: pos.y,
      direction: pos.direction,
      enemies: this.enemies.map((e) => ({ ...e })),
      corridorPreviews,
      inBossEncounter: this.inBossEncounter,
      hasKey: this.dungeonMap.hasKey(),
    };
  }

  public dispose(): void {
    this.disposed = true;
    this.clearTimers();
    for (const unsub of this.unsubs) {
      unsub();
    }
    this.unsubs.length = 0;
  }

  // ---------------------------------------------------------------------------
  // Internals
  // ---------------------------------------------------------------------------

  private collectCorridorPreviews(
    cells: DungeonCellType[][],
    explored: boolean[][],
    biome: ReturnType<typeof getBiomeForFloor>,
  ): CorridorEnemyPreview[] {
    const previews: CorridorEnemyPreview[] = [];
    const biomeCreatures = BIOME_CREATURES[biome];
    const regularSprite = biomeCreatures.commons[0]?.spriteKey ?? 'enemy-neutral';
    const bossSprite = biomeCreatures.boss.spriteKey ?? regularSprite;

    for (let y = 0; y < cells.length; y++) {
      for (let x = 0; x < cells[y].length; x++) {
        if (!explored[y]?.[x]) continue;
        const cell = cells[y][x];
        if (cell === 'encounter') {
          previews.push({ x, y, spriteKey: regularSprite });
        } else if (cell === 'boss') {
          previews.push({ x, y, spriteKey: bossSprite });
        }
      }
    }
    return previews;
  }

  private enterFloor(floor: number): void {
    this.enemies = [];
    this.currentFloor = floor;
    this.inBossEncounter = false;
    this.dungeonMap.generateFloor(floor, this.rng);
    this.profile.recordFloorReached(floor);
    this.eventBus.emit('profile:changed', undefined);
    this.gameState.setLocation(floor, 1);
    this.gameState.refillCharges();
    this.gameState.setSealState([], null);
    this.gameState.setMinimap(this.dungeonMap.getMinimapSnapshot());
    this.setPhase('exploring');
    this.emitWorld();

    const biomeName = BIOME_THEMES[getBiomeForFloor(floor)].name.toUpperCase();
    this.showBanner(`ANDAR ${floor}/${DUNGEON_CONFIG.TOTAL_FLOORS} — ${biomeName}`);
  }

  private startRoomCombat(room: DungeonRoom): void {
    this.inBossEncounter = room.isBossRoom;
    this.gameState.setLocation(room.floor, room.roomNumber);
    this.gameState.refillCharges();
    this.gameState.setSealState([], null);

    const count = room.enemies.length;
    const offsets = count === 1 ? [0] : count === 2 ? [-0.6, 0.6] : [-0.85, 0, 0.85];

    this.enemies = room.enemies.map((spec, idx) => ({
      id: `enemy-${room.floor}-${room.roomNumber}-${idx}`,
      archetype: spec.archetype,
      element: spec.archetype.element,
      hp: spec.scaledHp,
      maxHp: spec.scaledHp,
      attackDamage: spec.attackDamage,
      statusEffect: null,
      slotOffset: offsets[idx] ?? 0,
      isFocused: idx === 0,
      isDead: false,
    }));

    this.setPhase('player_turn');
    this.emitWorld();
    this.showBanner(
      room.isBossRoom
        ? isFinalFloor(room.floor)
          ? `ANDAR ${room.floor}/${DUNGEON_CONFIG.TOTAL_FLOORS} — GUARDIÃO FINAL!`
          : `ANDAR ${room.floor}/${DUNGEON_CONFIG.TOTAL_FLOORS} — GUARDIÃO DO ANDAR!`
        : `ANDAR ${room.floor}/${DUNGEON_CONFIG.TOTAL_FLOORS} • ENCONTRO ${room.roomNumber}/${room.totalRoomsInFloor}`,
    );
  }

  private handleSealEvent(event: SealEvent): void {
    switch (event.type) {
      case 'seal_added': {
        this.eventBus.emit('session:fx', { kind: 'staff_pulse', element: event.element });
        break;
      }
      case 'seal_rejected': {
        const label =
          event.reason === 'locked'
            ? 'Selo ainda não aprendido'
            : event.reason === 'repeat'
              ? 'Selo repetido — use outro elemento'
              : `Máximo de ${SEAL_CONFIG.MAX_SEALS} selos`;
        this.showToast(label, '#fca5a5');
        break;
      }
      case 'reset': {
        this.eventBus.emit('session:fx', { kind: 'staff_pulse', element: null });
        if (event.hadSeals) {
          this.showToast('Selos reiniciados', '#b7a98a');
        }
        break;
      }
      case 'release': {
        this.eventBus.emit('session:fx', { kind: 'staff_pulse', element: null });
        this.castSequence(event.sequence, event.elapsedMs);
        break;
      }
    }
  }

  private refreshSealState(nowMs: number, force: boolean): void {
    const sequence = this.sealSystem.getSequence();
    let tempo: TempoInfo | null = null;

    if (sequence.length > 0) {
      const live = evaluateTempo(this.sealSystem.getElapsedMs(nowMs), sequence.length);
      tempo = {
        elapsedMs: this.sealSystem.getElapsedMs(nowMs),
        tierId: live.tierId,
        label: live.label,
        multiplier: live.multiplier,
      };
    }

    const key = `${sequence.join(',')}|${tempo?.tierId ?? ''}`;
    const keyChanged = key !== this.lastSealStateKey;
    const periodic = tempo !== null && nowMs - this.lastStateEmitMs >= STATE_EMIT_INTERVAL_MS;

    if (!force && !keyChanged && !periodic) return;

    this.lastSealStateKey = key;
    this.lastStateEmitMs = nowMs;
    this.gameState.setSealState(sequence, tempo);
    this.emitState();
  }

  private castSequence(sequence: SpellElement[], elapsedMs: number): void {
    const living = this.enemies.filter((e) => !e.isDead && e.hp > 0);
    if (living.length === 0) return;

    const tempo = evaluateTempo(elapsedMs, sequence.length);
    const recipe = findRecipe(sequence);

    this.gameState.setSealState([], null);
    this.lastSealStateKey = '';

    if (!recipe) {
      this.fizzle(tempo);
      return;
    }

    this.gameState.spendCharge();
    const discovered = this.grimoire.discover(recipe.id);
    if (elapsedMs <= 2000) {
      this.profile.recordFastCast();
      this.eventBus.emit('profile:changed', undefined);
    }

    this.gameState.setLastCast({
      name: recipe.name,
      tierLabel: tempo.label,
      discovered,
      fizzled: false,
    });

    if (discovered) {
      this.runStats.recordRecipeDiscovered();
      this.profile.recordRecipeDiscovered(this.grimoire.getDiscoveredCount());
      this.eventBus.emit('grimoire:changed', undefined);
      this.eventBus.emit('profile:changed', undefined);
      this.showBanner(`NOVA MAGIA DESCOBERTA!\n${recipe.name}`);
    } else {
      this.showBanner(`${recipe.name}\n${tempo.label} ×${tempo.multiplier.toFixed(1)}`);
    }

    const { totalDamage, highestSingleHit } = this.dealRecipeDamage(recipe, tempo, living);
    this.runStats.recordSpellCast({
      recipe,
      totalDamage,
      highestSingleHit,
      elapsedMs,
      isFastCast: tempo.tierId === 'blitz' || tempo.tierId === 'swift',
    });

    this.afterCast();
  }

  private fizzle(tempo: TempoResult): void {
    if (SEAL_CONFIG.FIZZLE_COSTS_CHARGE) {
      this.gameState.spendCharge();
    }
    this.gameState.setLastCast({
      name: 'Magia instável',
      tierLabel: tempo.label,
      discovered: false,
      fizzled: true,
    });
    this.showBanner('A COMBINAÇÃO FALHOU\nOs elementos não se harmonizam');
    this.eventBus.emit('session:fx', { kind: 'shake', intensity: 0.4 });
    this.afterCast();
  }

  private dealRecipeDamage(
    recipe: SpellRecipe,
    tempo: TempoResult,
    living: CombatEnemyState[],
  ): { totalDamage: number; highestSingleHit: number } {
    const targets = recipe.target === 'all' ? living : [living[0]];
    const spellColor = SEAL_DEFINITIONS_COLOR(recipe.element);
    const mastery = this.progression.getMasteryMultiplier(recipe.id);
    const swiftBonus =
      tempo.tierId === 'lightning' || tempo.tierId === 'fast'
        ? this.progression.getSwiftCastBonus()
        : 0;
    const effectiveTempoMultiplier = tempo.multiplier + swiftBonus;
    const combatBuffMultiplier = 1 + this.gameState.getSnapshot().nextCombatDamageBonus;

    let totalDamage = 0;
    let highestSingleHit = 0;

    for (const target of targets) {
      this.eventBus.emit('session:fx', {
        kind: 'beam',
        targetId: target.id,
        colorHex: spellColor,
      });

      const isSlowed = target.statusEffect?.type === 'slow';
      const dmg = this.combatSystem.calculateRecipeDamage(recipe, target.element, {
        tempoMultiplier: effectiveTempoMultiplier,
        masteryMultiplier: mastery,
        targetIsSlowed: isSlowed,
        bonusMultiplier: combatBuffMultiplier,
      });

      totalDamage += dmg.finalDamage;
      if (dmg.finalDamage > highestSingleHit) {
        highestSingleHit = dmg.finalDamage;
      }

      if (dmg.statusEffect) {
        target.statusEffect = { ...dmg.statusEffect };
      }

      target.hp = Math.max(0, target.hp - dmg.finalDamage);
      if (target.hp === 0) {
        target.isDead = true;
        this.gameState.addScore(target.archetype.scoreValue, 1);
      }

      this.eventBus.emit('session:fx', {
        kind: 'floating_damage',
        targetId: target.id,
        damage: dmg.finalDamage,
        label: dmg.feedbackLabel,
        effectiveness: dmg.effectiveness,
        isCritical: dmg.isCritical,
      });
    }

    return { totalDamage, highestSingleHit };
  }

  private afterCast(): void {
    const living = this.enemies.filter((e) => !e.isDead && e.hp > 0);
    for (const enemy of this.enemies) {
      enemy.isFocused = living[0]?.id === enemy.id;
    }
    this.emitWorld();

    if (living.length === 0) {
      this.onRoomCleared();
      return;
    }

    if (!this.gameState.hasCharges()) {
      this.setPhase('enemy_turn');
      this.schedule(ENEMY_TURN_DELAY_MS, () => this.runEnemyTurn());
      return;
    }

    this.setPhase('player_turn');
  }

  private runEnemyTurn(): void {
    const living = this.enemies.filter((e) => !e.isDead && e.hp > 0);
    if (living.length === 0 || this.gameState.getSnapshot().isGameOver) {
      this.enemyTurnInProgress = false;
      return;
    }

    this.enemyTurnInProgress = true;
    let index = 0;

    const actNext = () => {
      if (this.disposed || this.gameState.getSnapshot().isGameOver) {
        this.enemyTurnInProgress = false;
        return;
      }

      if (index >= living.length) {
        for (const e of this.enemies) {
          if (!e.isDead) e.statusEffect = null;
        }
        this.gameState.refillCharges();
        this.enemyTurnInProgress = false;
        this.emitWorld();
        this.setPhase('player_turn');
        return;
      }

      const attacker = living[index];
      index += 1;

      if (attacker.isDead || attacker.hp <= 0) {
        actNext();
        return;
      }

      if (attacker.statusEffect?.type === 'stun') {
        this.eventBus.emit('session:fx', {
          kind: 'floating_damage',
          targetId: attacker.id,
          damage: 0,
          label: 'ATORDOADO!',
          effectiveness: 'neutral',
          isCritical: false,
        });
        this.schedule(ENEMY_ACT_STEP_MS, actNext);
        return;
      }

      const speedMult = attacker.statusEffect ? attacker.statusEffect.speedMultiplier : 1;
      const rawDmg = Math.max(1, Math.round(attacker.attackDamage * speedMult));
      const reduction = this.progression.getDamageReduction();
      const dmg = Math.max(1, Math.round(rawDmg * (1 - reduction)));

      this.eventBus.emit('session:fx', { kind: 'enemy_lunge', enemyId: attacker.id });
      this.eventBus.emit('session:fx', { kind: 'shake', intensity: 0.7 });
      this.eventBus.emit('session:fx', { kind: 'damage_flash' });

      const dead = this.gameState.applyPlayerDamage(dmg);
      this.runStats.recordDamageTaken(dmg);
      this.emitState();

      if (dead) {
        this.enemyTurnInProgress = false;
        this.finishRun('defeat');
        return;
      }

      this.schedule(ENEMY_ACT_STEP_MS, actNext);
    };

    actNext();
  }

  private onRoomCleared(): void {
    const roomNumber = this.gameState.getSnapshot().roomNumber;
    this.gameState.clearNextCombatDamageBonus();
    this.profile.recordRoomCleared(roomNumber, this.currentFloor);
    this.eventBus.emit('profile:changed', undefined);

    if (this.inBossEncounter && isFinalFloor(this.currentFloor)) {
      this.inBossEncounter = false;
      this.enemies = [];
      this.dungeonMap.markCurrentCellCleared();
      this.gameState.setMinimap(this.dungeonMap.getMinimapSnapshot());
      this.setPhase('exploring');
      this.emitWorld();
      this.showBanner('GUARDIÃO FINAL DERROTADO!\nEntre no Portal à frente para conquistar a Torre');
      return;
    }

    this.pendingRewardSource = 'combat';
    this.setPhase('reward');
    const offer = this.progression.onRoomCleared(this.grimoire);
    const current = this.latestVision;
    const initialGesture: RecognizedGesture =
      current?.handDetected ? current.stableGesture : 'none';
    const isBossRoom = this.inBossEncounter;

    this.schedule(REWARD_OFFER_DELAY_MS, () => {
      if (this.disposed || this.gameState.getSnapshot().isGameOver) return;
      this.eventBus.emit('reward:offer', {
        mode: offer.mode,
        cards: offer.cards,
        floor: this.currentFloor,
        roomNumber,
        totalRoomsInFloor: DUNGEON_CONFIG.ROOMS_PER_FLOOR,
        isBossRoom,
        initialGesture,
      });
    });
  }

  private openChestReward(): void {
    const snap = this.gameState.getSnapshot();
    const reward = rollChestReward(
      {
        hp: snap.hp,
        maxHp: snap.maxHp,
        grimoire: this.grimoire,
        progression: this.progression,
      },
      this.rng,
    );

    this.gameState.addScore(reward.scoreDelta, 0);
    if (reward.shieldDelta > 0) this.gameState.addShield(reward.shieldDelta);
    if (reward.nextCombatBonusDelta > 0) {
      this.gameState.addNextCombatDamageBonus(reward.nextCombatBonusDelta);
    }
    if (reward.healFraction > 0) this.gameState.healFraction(reward.healFraction);
    if (reward.hintRecipeId) {
      this.grimoire.revealHint(reward.hintRecipeId);
      this.eventBus.emit('grimoire:changed', undefined);
    }

    this.showBanner(reward.bannerText);
    this.emitState();
  }

  private openShrineOffer(): void {
    const snap = this.gameState.getSnapshot();
    const cards = buildShrineOffer(
      {
        hp: snap.hp,
        maxHp: snap.maxHp,
        grimoire: this.grimoire,
        progression: this.progression,
      },
      this.rng,
    );

    this.pendingRewardSource = 'poi';
    this.setPhase('reward');
    const current = this.latestVision;
    const initialGesture: RecognizedGesture =
      current?.handDetected ? current.stableGesture : 'none';

    this.eventBus.emit('reward:offer', {
      mode: 'shrine',
      cards,
      floor: this.currentFloor,
      roomNumber: snap.roomNumber,
      totalRoomsInFloor: DUNGEON_CONFIG.ROOMS_PER_FLOOR,
      isBossRoom: false,
      initialGesture,
    });
  }

  private openSecretCacheOffer(): void {
    const snap = this.gameState.getSnapshot();
    this.gameState.addScore(POI_CONFIG.SECRET_CACHE_SCORE, 0);
    const cards = buildSecretCacheOffer({
      hp: snap.hp,
      maxHp: snap.maxHp,
      grimoire: this.grimoire,
      progression: this.progression,
    });

    this.pendingRewardSource = 'poi';
    this.setPhase('reward');
    const current = this.latestVision;
    const initialGesture: RecognizedGesture =
      current?.handDetected ? current.stableGesture : 'none';

    this.eventBus.emit('reward:offer', {
      mode: 'secret_cache',
      cards,
      floor: this.currentFloor,
      roomNumber: snap.roomNumber,
      totalRoomsInFloor: DUNGEON_CONFIG.ROOMS_PER_FLOOR,
      isBossRoom: false,
      initialGesture,
    });
  }

  private handleTrapTriggered(): void {
    const rawDamage = getTrapDamage(this.currentFloor);
    const { shieldAbsorbed, hpLost } = this.gameState.applyNonLethalDamage(rawDamage, false);
    this.runStats.recordDamageTaken(hpLost);
    this.eventBus.emit('session:fx', { kind: 'shake', intensity: 0.6 });
    this.eventBus.emit('session:fx', { kind: 'damage_flash' });

    if (hpLost === 0 && shieldAbsorbed > 0) {
      this.showToast(`Armadilha Rúnica absorvida pelo Escudo (-${shieldAbsorbed} Escudo)`, '#5de2e7');
    } else if (shieldAbsorbed > 0) {
      this.showToast(`Armadilha Rúnica! -${shieldAbsorbed} Escudo · -${hpLost} HP`, '#f87171');
    } else {
      this.showToast(`Armadilha Rúnica disparou! -${hpLost} HP`, '#f87171');
    }
    this.emitState();
  }

  private handleTrapDisarmed(): void {
    this.gameState.addScore(POI_CONFIG.TRAP_DISARM_SCORE, 0);
    this.emitWorld();
    this.showToast(`Runa dissipada com sucesso! +${POI_CONFIG.TRAP_DISARM_SCORE} pts`, '#68f2b8');
    this.emitState();
  }

  private completeRunVictory(): void {
    if (this.gameState.getSnapshot().isGameOver) return;
    this.gameState.markVictory();
    this.profile.recordVictory(DUNGEON_CONFIG.TOTAL_FLOORS);
    this.eventBus.emit('profile:changed', undefined);
    this.finishRun('victory');
  }

  private finishRun(outcome: FinishedRunOutcome): void {
    const snap = this.gameState.getSnapshot();
    const xpEarned = Math.max(0, this.profile.getLevelInfo().totalXp - this.runStartTotalXp);
    const biomeName = BIOME_THEMES[getBiomeForFloor(snap.floor)].name;
    const summary = this.runStats.buildSummary({
      outcome,
      score: snap.score,
      enemiesDefeated: snap.enemiesDefeated,
      xpEarned,
      floor: snap.floor,
      totalFloors: snap.totalFloors,
      roomNumber: snap.roomNumber,
      totalRoomsInFloor: snap.totalRoomsInFloor,
      biomeName,
      nowMs: this.now(),
    });

    this.emitState();
    this.eventBus.emit('game:over', summary);
  }

  private setPhase(phase: TurnPhase): void {
    this.gameState.setTurnPhase(phase);
    if (phase === 'player_turn') {
      this.sealSystem.reset();
      this.lastSealStateKey = '';
    }
    this.emitState();
  }

  private emitState(): void {
    this.eventBus.emit('game:state', this.gameState.getSnapshot());
  }

  private emitWorld(): void {
    this.eventBus.emit('session:world', this.getWorldSnapshot());
  }

  private showBanner(text: string): void {
    this.bannerSeq += 1;
    this.eventBus.emit('session:banner', { id: this.bannerSeq, text });
  }

  private showToast(text: string, color: string): void {
    this.toastSeq += 1;
    this.eventBus.emit('session:toast', { id: this.toastSeq, text, color });
  }

  private schedule(ms: number, fn: () => void): void {
    const id = setTimeout(() => {
      this.pendingTimers.delete(id);
      if (!this.disposed) fn();
    }, ms);
    this.pendingTimers.add(id);
  }

  private clearTimers(): void {
    for (const id of this.pendingTimers) {
      clearTimeout(id);
    }
    this.pendingTimers.clear();
  }
}

function SEAL_DEFINITIONS_COLOR(element: SpellElement): number {
  switch (element) {
    case 'fire':
      return 0xff6b35;
    case 'ice':
      return 0x5de2e7;
    case 'lightning':
      return 0xfacc15;
  }
}
