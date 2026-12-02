import Phaser from 'phaser';
import { ensureBackgroundMusic } from '../audio/bgm';
import { BIOME_THEMES, getBiomeForFloor, resolveActiveBiome } from '../../config/biomes';
import { GAME_HEIGHT, GAME_WIDTH } from '../../config/constants';
import { DUNGEON_STAFF_KEY } from '../../config/dungeonAssets';
import { SEAL_CONFIG, SEAL_DEFINITIONS } from '../../config/seals';
import { CombatSystem } from '../../systems/CombatSystem';
import { DungeonMapSystem } from '../../systems/DungeonMapSystem';
import { DUNGEON_CONFIG, DungeonSystem, isFinalFloor } from '../../systems/DungeonSystem';
import type { EventBus } from '../../systems/EventBus';
import type { GameState } from '../../systems/GameState';
import type { GrimoireStore } from '../../systems/GrimoireStore';
import {
  POI_CONFIG,
  buildSecretCacheOffer,
  buildShrineOffer,
  getTrapDamage,
  rollChestReward,
} from '../../systems/PoiSystem';
import type { ProfileStore } from '../../systems/ProfileStore';
import type { ProgressionSystem, RewardCard } from '../../systems/ProgressionSystem';
import { findRecipe } from '../../systems/RecipeBook';
import { RunStatsTracker } from '../../systems/RunStatsTracker';
import { SealSystem } from '../../systems/SealSystem';
import type { SealEvent } from '../../systems/SealSystem';
import { evaluateTempo } from '../../systems/TempoSystem';
import type { TempoResult } from '../../systems/TempoSystem';
import type {
  ExploreAction,
  FinishedRunOutcome,
  SpellElement,
  SpellRecipe,
  TempoInfo,
  TurnPhase,
} from '../../types/game';
import type { RecognizedGesture, VisionSnapshot } from '../../types/vision';
import { DungeonEnemy } from '../entities/DungeonEnemy';
import { BiomeRenderer } from '../renderers/BiomeRenderer';

const STATE_EMIT_INTERVAL_MS = 100;
const AMBIENT_RENDER_INTERVAL_MS = 120;
const TRAP_DISARM_GESTURE_COOLDOWN_MS = 600;

export class DungeonScene extends Phaser.Scene {
  private eventBus!: EventBus;
  private gameState!: GameState;
  private grimoire!: GrimoireStore;
  private profile!: ProfileStore;
  private progression!: ProgressionSystem;
  private readonly combatSystem = new CombatSystem();
  private readonly sealSystem = new SealSystem();
  private readonly dungeonSystem = new DungeonSystem();
  private readonly dungeonMap = new DungeonMapSystem();
  private readonly runStats = new RunStatsTracker();
  private runStartTotalXp = 0;

  private biomeRenderer!: BiomeRenderer;
  private staffContainer!: Phaser.GameObjects.Container;
  private staffOrb!: Phaser.GameObjects.Arc;
  private runeGraphics!: Phaser.GameObjects.Graphics;
  private damageFlash!: Phaser.GameObjects.Rectangle;
  private roomBannerText!: Phaser.GameObjects.Text;
  private onboardingText: Phaser.GameObjects.Text | null = null;

  private enemies: DungeonEnemy[] = [];
  private latestVision: VisionSnapshot | null = null;
  private unsubscribeVision: (() => void) | null = null;
  private enemyTurnInProgress = false;
  private currentFloor = 1;
  private inBossEncounter = false;
  private isStepping = false;
  private pendingRewardSource: 'combat' | 'poi' = 'combat';

  private lastSealStateKey = '';
  private lastStateEmitMs = -Infinity;
  private lastAmbientRenderMs = -Infinity;
  private lastDisarmGestureMs = -Infinity;

  constructor() {
    super({ key: 'DungeonScene' });
  }

  public create(): void {
    ensureBackgroundMusic(this);
    this.eventBus = this.registry.get('eventBus') as EventBus;
    this.gameState = this.registry.get('gameState') as GameState;
    this.grimoire = this.registry.get('grimoire') as GrimoireStore;
    this.profile = this.registry.get('profile') as ProfileStore;
    this.progression = this.registry.get('progression') as ProgressionSystem;

    this.gameState.reset();
    this.progression.reset();
    this.sealSystem.reset();
    this.dungeonSystem.reset();
    this.runStartTotalXp = this.profile.getLevelInfo().totalXp;
    this.runStats.reset(Date.now());
    this.gameState.setUnlockedSeals(this.progression.getUnlockedSeals());
    this.profile.recordRunStart();
    this.eventBus.emit('profile:changed', undefined);

    this.enemies = [];
    this.latestVision = null;
    this.enemyTurnInProgress = false;
    this.currentFloor = 1;
    this.inBossEncounter = false;
    this.isStepping = false;
    this.pendingRewardSource = 'combat';
    this.lastSealStateKey = '';
    this.lastStateEmitMs = -Infinity;
    this.lastAmbientRenderMs = -Infinity;
    this.lastDisarmGestureMs = -Infinity;

    this.biomeRenderer = new BiomeRenderer(this);
    this.createFirstPersonStaff();

    this.damageFlash = this.add
      .rectangle(GAME_WIDTH / 2, GAME_HEIGHT / 2, GAME_WIDTH, GAME_HEIGHT, 0xdc2626, 0)
      .setDepth(40);

    this.roomBannerText = this.add
      .text(GAME_WIDTH / 2, 92, '', {
        fontFamily: '"Pixelify Sans", monospace',
        fontSize: '26px',
        fontStyle: 'bold',
        color: '#ffd54f',
        stroke: '#0b0914',
        strokeThickness: 5,
        align: 'center',
      })
      .setOrigin(0.5)
      .setDepth(35)
      .setAlpha(0);

    this.onboardingText = this.add
      .text(
        GAME_WIDTH / 2,
        GAME_HEIGHT - 196,
        'W/A/S/D ou Setas para caminhar  •  Q/E para passo lateral',
        {
          fontFamily: '"VT323", monospace',
          fontSize: '22px',
          fontStyle: 'bold',
          color: '#f3ead3',
          stroke: '#0b0914',
          strokeThickness: 4,
        },
      )
      .setOrigin(0.5)
      .setDepth(34);

    this.unsubscribeVision = this.eventBus.on('vision:frame', (snapshot) => {
      this.latestVision = snapshot;
    });

    const unsubExplore = this.eventBus.on('explore:action', (action: ExploreAction) => {
      this.handleExploreAction(action);
    });

    const unsubReward = this.eventBus.on('reward:chosen', (card: RewardCard) => {
      if (this.gameState.getSnapshot().turnPhase === 'reward') {
        this.handleRewardChosen(card);
      }
    });

    const unsubExit = this.eventBus.on('game:exit', () => {
      this.scene.start('MenuScene');
    });

    const unsubRestart = this.eventBus.on('game:restart', () => {
      this.scene.restart();
    });

    const unsubAbandon = this.eventBus.on('game:abandon', () => {
      this.abandonRun();
    });

    const unsubPaused = this.eventBus.on('game:paused', (paused: boolean) => {
      if (paused) {
        this.runStats.pause(Date.now());
      } else {
        this.runStats.resume(Date.now());
      }
    });

    this.setupExplorationKeyboard();

    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.unsubscribeVision?.();
      this.unsubscribeVision = null;
      this.biomeRenderer?.destroy();
      unsubExplore();
      unsubReward();
      unsubExit();
      unsubRestart();
      unsubAbandon();
      unsubPaused();
    });

    this.enterFloor(1);
  }

  public update(time: number): void {
    const state = this.gameState.getSnapshot();
    if (state.isGameOver) return;

    if (!this.isStepping && time - this.lastAmbientRenderMs >= AMBIENT_RENDER_INTERVAL_MS) {
      this.lastAmbientRenderMs = time;
      this.renderExplorationView(0, 0, time);
    }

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
        !this.isStepping &&
        gesture === 'closed_fist' &&
        this.dungeonMap.hasTrapAhead() &&
        time - this.lastDisarmGestureMs >= TRAP_DISARM_GESTURE_COOLDOWN_MS
      ) {
        this.lastDisarmGestureMs = time;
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
      { gesture, handDetected, nowMs: time },
      this.progression.getUnlockedSeals(),
    );
    for (const event of events) {
      this.handleSealEvent(event);
      dirty = true;
    }

    // O estado de criação pode ter mudado por um lançamento que trocou a fase
    if (this.gameState.getSnapshot().turnPhase === 'player_turn') {
      this.refreshSealState(time, dirty);
    } else if (dirty) {
      this.emitState();
    }
  }

  // ---------------------------------------------------------------------------
  // Criação de magias por selos
  // ---------------------------------------------------------------------------

  private handleSealEvent(event: SealEvent): void {
    switch (event.type) {
      case 'seal_added': {
        this.drawRunes(event.sequence);
        this.updateStaffOrbColor(event.element);
        this.tweens.add({
          targets: this.staffContainer,
          y: GAME_HEIGHT - 58,
          duration: 70,
          yoyo: true,
          ease: 'Quad.easeOut',
        });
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
        this.drawRunes([]);
        this.updateStaffOrbColor(null);
        if (event.hadSeals) {
          this.showToast('Selos reiniciados', '#b7a98a');
        }
        break;
      }
      case 'release': {
        this.drawRunes([]);
        this.updateStaffOrbColor(null);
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
      tempo = this.toTempoInfo(live, this.sealSystem.getElapsedMs(nowMs));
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

  private toTempoInfo(result: TempoResult, elapsedMs: number): TempoInfo {
    return {
      elapsedMs,
      tierId: result.tierId,
      label: result.label,
      multiplier: result.multiplier,
    };
  }

  private castSequence(sequence: SpellElement[], elapsedMs: number): void {
    const living = this.getLivingEnemies();
    if (living.length === 0) return;

    this.dismissOnboarding();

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
      this.showRoomBanner(`NOVA MAGIA DESCOBERTA!\n${recipe.name}`);
    } else {
      this.showRoomBanner(`${recipe.name}\n${tempo.label} ×${tempo.multiplier.toFixed(1)}`);
    }

    this.tweens.add({
      targets: this.staffContainer,
      y: GAME_HEIGHT - 70,
      duration: 90,
      yoyo: true,
      ease: 'Quad.easeOut',
    });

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

    this.showRoomBanner('A COMBINAÇÃO FALHOU\nOs elementos não se harmonizam');
    this.cameras.main.shake(120, 0.004);
    this.spawnHitParticles(this.staffContainer.x, this.staffContainer.y - 30, 0x94a3b8, 10);

    this.afterCast();
  }

  private dealRecipeDamage(
    recipe: SpellRecipe,
    tempo: TempoResult,
    living: DungeonEnemy[],
  ): { totalDamage: number; highestSingleHit: number } {
    const targets = recipe.target === 'all' ? living : [living[0]];
    const spellColor = SEAL_DEFINITIONS[recipe.element].colorHex;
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
      this.fireFirstPersonBeam(target.x, target.y, spellColor);

      const dmg = this.combatSystem.calculateRecipeDamage(recipe, target.element, {
        tempoMultiplier: effectiveTempoMultiplier,
        masteryMultiplier: mastery,
        targetIsSlowed: target.isSlowed(),
        bonusMultiplier: combatBuffMultiplier,
      });

      totalDamage += dmg.finalDamage;
      if (dmg.finalDamage > highestSingleHit) {
        highestSingleHit = dmg.finalDamage;
      }

      if (dmg.statusEffect) {
        target.applyStatusEffect(dmg.statusEffect);
      }

      const died = target.takeDamage(dmg.finalDamage);
      this.spawnHitParticles(target.x, target.y, spellColor, 14);
      this.showFloatingFeedback(
        target.x,
        target.y - 45,
        dmg.finalDamage,
        dmg.feedbackLabel,
        dmg.effectiveness,
        dmg.isCritical,
      );

      if (died) {
        this.gameState.addScore(target.archetype.scoreValue, 1);
      }
    }

    return { totalDamage, highestSingleHit };
  }

  private afterCast(): void {
    this.updateEnemyFocusHighlight();

    if (this.getLivingEnemies().length === 0) {
      this.onRoomCleared();
      return;
    }

    if (!this.gameState.hasCharges()) {
      this.setPhase('enemy_turn');
      this.time.delayedCall(420, () => this.runEnemyTurn());
      return;
    }

    this.setPhase('player_turn');
  }

  // ---------------------------------------------------------------------------
  // Fluxo de salas, turnos e recompensas
  // ---------------------------------------------------------------------------

  private setPhase(phase: TurnPhase): void {
    this.gameState.setTurnPhase(phase);
    if (phase === 'player_turn') {
      this.sealSystem.reset();
      this.lastSealStateKey = '';
    }
    this.emitState();
  }

  private enterFloor(floor: number): void {
    for (const e of this.enemies) {
      if (e.active) e.destroy();
    }
    this.enemies = [];
    this.currentFloor = floor;
    this.inBossEncounter = false;
    this.isStepping = false;

    this.dungeonMap.generateFloor(floor);
    this.profile.recordFloorReached(floor);
    this.eventBus.emit('profile:changed', undefined);
    this.gameState.setLocation(floor, 1);
    this.gameState.refillCharges();
    this.gameState.setSealState([], null);
    this.gameState.setMinimap(this.dungeonMap.getMinimapSnapshot());
    this.drawRunes([]);
    this.updateStaffOrbColor(null);
    this.setPhase('exploring');
    this.renderExplorationView(0, 0, this.time.now);
    const biomeName = BIOME_THEMES[getBiomeForFloor(floor)].name.toUpperCase();
    this.showRoomBanner(`ANDAR ${floor}/${DUNGEON_CONFIG.TOTAL_FLOORS} — ${biomeName}`);
  }

  private setupExplorationKeyboard(): void {
    const kb = this.input.keyboard;
    if (!kb) return;

    const bind = (keyName: string, action: ExploreAction) => {
      kb.on(`keydown-${keyName}`, () => this.handleExploreAction(action));
    };

    bind('W', 'forward');
    bind('UP', 'forward');
    bind('S', 'backward');
    bind('DOWN', 'backward');
    bind('A', 'turn_left');
    bind('LEFT', 'turn_left');
    bind('D', 'turn_right');
    bind('RIGHT', 'turn_right');
    bind('Q', 'strafe_left');
    bind('E', 'strafe_right');
    bind('F', 'disarm');
    bind('SPACE', 'disarm');
  }

  private handleExploreAction(action: ExploreAction): void {
    const snap = this.gameState.getSnapshot();
    if (snap.isGameOver || snap.turnPhase !== 'exploring' || this.isStepping) return;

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
      this.cameras.main.shake(90, 0.004);
      this.showToast('Caminho bloqueado', '#94a3b8');
      return;
    }

    if (result.outcome === 'door_locked') {
      this.cameras.main.shake(110, 0.005);
      this.showToast('Portão selado — encontre a Chave Arcana neste andar', '#fbbf24');
      return;
    }

    if (result.outcome === 'turned') {
      const dir = action === 'turn_left' ? 1 : -1;
      this.playTurnTransition(dir);
      return;
    }

    if (result.outcome === 'secret_revealed') {
      this.cameras.main.shake(100, 0.004);
    }

    // Passo válido (moved, shrine, chest, key, door_unlocked, secret_revealed, secret_cache, trap_triggered, exit, encounter ou boss)
    this.playStepTransition(() => {
      if (result.outcome === 'shrine') {
        this.openShrineOffer();
      } else if (result.outcome === 'chest') {
        this.openChestReward();
      } else if (result.outcome === 'trap_triggered') {
        this.handleTrapTriggered();
      } else if (result.outcome === 'key_collected') {
        this.showRoomBanner('CHAVE ARCANA OBTIDA!\nO Portão do Guardião pode ser aberto');
        this.emitState();
      } else if (result.outcome === 'door_unlocked') {
        this.showRoomBanner('PORTÃO RÚNICO DESTRANCADO!\nO Guardião aguarda à frente');
        this.emitState();
      } else if (result.outcome === 'secret_revealed') {
        this.showToast('Passagem secreta descoberta!', '#68f2b8');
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
    });
  }

  private openChestReward(): void {
    const snap = this.gameState.getSnapshot();
    const reward = rollChestReward({
      hp: snap.hp,
      maxHp: snap.maxHp,
      grimoire: this.grimoire,
      progression: this.progression,
    });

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

    this.spawnHitParticles(GAME_WIDTH / 2, GAME_HEIGHT / 2 + 40, 0xf8cd72, 16);
    this.showRoomBanner(reward.bannerText);
    this.emitState();
  }

  private openShrineOffer(): void {
    const snap = this.gameState.getSnapshot();
    const cards = buildShrineOffer({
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
    this.cameras.main.shake(150, 0.008);
    this.damageFlash.setAlpha(0.32);
    this.tweens.add({
      targets: this.damageFlash,
      alpha: 0,
      duration: 240,
    });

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
    this.spawnHitParticles(GAME_WIDTH / 2, GAME_HEIGHT * 0.62, 0x5de2e7, 18);
    this.renderExplorationView(0, 0, this.time.now);
    this.showToast(`Runa dissipada com sucesso! +${POI_CONFIG.TRAP_DISARM_SCORE} pts`, '#68f2b8');
    this.emitState();
  }

  private playTurnTransition(dir: 1 | -1): void {
    this.isStepping = true;
    const anim = { offsetX: dir * 92 };
    this.tweens.add({
      targets: anim,
      offsetX: 0,
      duration: 130,
      ease: 'Cubic.easeOut',
      onUpdate: () => this.renderExplorationView(anim.offsetX, 0, this.time.now, 0),
      onComplete: () => {
        this.isStepping = false;
        this.renderExplorationView(0, 0, this.time.now, 0);
      },
    });
  }

  private playStepTransition(onArrived: () => void): void {
    this.isStepping = true;
    const anim = { progress: 0 };
    const baseStaffY = GAME_HEIGHT - 44;

    this.tweens.add({
      targets: anim,
      progress: 1,
      duration: 145,
      ease: 'Sine.easeInOut',
      onUpdate: () => {
        const bobY = Math.sin(anim.progress * Math.PI) * 14;
        const dolly = Math.sin(anim.progress * Math.PI * 0.5);
        this.renderExplorationView(0, bobY, this.time.now, dolly);
        if (this.staffContainer) {
          this.staffContainer.y = baseStaffY + bobY * 0.65;
        }
      },
      onComplete: () => {
        this.isStepping = false;
        if (this.staffContainer) this.staffContainer.y = baseStaffY;
        this.renderExplorationView(0, 0, this.time.now, 0);
        onArrived();
      },
    });
  }

  private startRoomCombat(room: ReturnType<DungeonSystem['createRoomSpec']>): void {
    for (const e of this.enemies) {
      if (e.active) e.destroy();
    }
    this.enemies = [];

    this.inBossEncounter = room.isBossRoom;
    this.gameState.setLocation(room.floor, room.roomNumber);
    this.gameState.refillCharges();
    this.gameState.setSealState([], null);
    this.drawRunes([]);
    this.updateStaffOrbColor(null);

    if (this.onboardingText) {
      this.onboardingText.setText(
        '☝️ faz o selo de Fogo  •  🖐️ mão aberta lança  •  ✊ punho reinicia',
      );
    }

    this.spawnRoomEnemies(room);
    this.setPhase('player_turn');
    this.renderExplorationView(0, 0, this.time.now, 0);
    this.showRoomBanner(
      room.isBossRoom
        ? isFinalFloor(room.floor)
          ? `ANDAR ${room.floor}/${DUNGEON_CONFIG.TOTAL_FLOORS} — GUARDIÃO FINAL!`
          : `ANDAR ${room.floor}/${DUNGEON_CONFIG.TOTAL_FLOORS} — GUARDIÃO DO ANDAR!`
        : `ANDAR ${room.floor}/${DUNGEON_CONFIG.TOTAL_FLOORS} • ENCONTRO ${room.roomNumber}/${room.totalRoomsInFloor}`,
    );
  }

  private onRoomCleared(): void {
    const roomNumber = this.gameState.getSnapshot().roomNumber;
    this.gameState.clearNextCombatDamageBonus();
    this.profile.recordRoomCleared(roomNumber, this.currentFloor);
    this.eventBus.emit('profile:changed', undefined);

    // No Guardião Final (Andar 3), dispensa draft de cartas e abre o Portal da Vitória
    if (this.inBossEncounter && isFinalFloor(this.currentFloor)) {
      this.inBossEncounter = false;
      this.dungeonMap.markCurrentCellCleared();
      this.gameState.setMinimap(this.dungeonMap.getMinimapSnapshot());
      this.setPhase('exploring');
      this.renderExplorationView(0, 0);
      this.showRoomBanner('GUARDIÃO FINAL DERROTADO!\nEntre no Portal à frente para conquistar a Torre');
      return;
    }

    this.pendingRewardSource = 'combat';
    this.setPhase('reward');
    const offer = this.progression.onRoomCleared(this.grimoire);
    const current = this.latestVision;
    const initialGesture: RecognizedGesture =
      current?.handDetected ? current.stableGesture : 'none';
    const isBossRoom = this.inBossEncounter;

    this.time.delayedCall(450, () => {
      if (this.gameState.getSnapshot().isGameOver) return;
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

  private completeRunVictory(): void {
    if (this.gameState.getSnapshot().isGameOver) return;
    this.gameState.markVictory();
    this.profile.recordVictory(DUNGEON_CONFIG.TOTAL_FLOORS);
    this.eventBus.emit('profile:changed', undefined);
    this.finishRun('victory');
  }

  private abandonRun(): void {
    if (this.gameState.getSnapshot().isGameOver) return;
    this.gameState.markAbandoned();
    this.finishRun('abandoned');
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
      nowMs: Date.now(),
    });

    this.emitState();
    this.eventBus.emit('game:over', summary);
    this.scene.start('GameOverScene');
  }

  private handleRewardChosen(card: RewardCard): void {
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
      this.damageFlash.setAlpha(0.24);
      this.tweens.add({ targets: this.damageFlash, alpha: 0, duration: 220 });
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

    this.time.delayedCall(0, () => {
      if (source === 'poi') {
        this.gameState.setMinimap(this.dungeonMap.getMinimapSnapshot());
        this.setPhase('exploring');
        this.renderExplorationView(0, 0);
        this.showRoomBanner(effect.message);
        return;
      }

      const defeatedBoss = this.inBossEncounter;
      this.inBossEncounter = false;
      this.dungeonMap.markCurrentCellCleared();
      this.gameState.setMinimap(this.dungeonMap.getMinimapSnapshot());
      this.setPhase('exploring');
      this.renderExplorationView(0, 0);

      if (defeatedBoss) {
        this.showRoomBanner('GUARDIÃO DERROTADO!\nEntre no Portal à frente ou explore o andar');
      } else {
        this.showRoomBanner(effect.message);
      }
    });
  }

  private runEnemyTurn(): void {
    const living = this.getLivingEnemies();
    if (living.length === 0 || this.gameState.getSnapshot().isGameOver) {
      this.enemyTurnInProgress = false;
      return;
    }

    this.enemyTurnInProgress = true;
    let index = 0;

    const actNext = () => {
      if (this.gameState.getSnapshot().isGameOver) {
        this.enemyTurnInProgress = false;
        return;
      }

      if (index >= living.length) {
        for (const e of living) {
          if (e.isAlive()) e.clearTurnStatus();
        }
        this.gameState.refillCharges();
        this.enemyTurnInProgress = false;
        this.setPhase('player_turn');
        return;
      }

      const attacker = living[index];
      index += 1;

      if (!attacker.isAlive()) {
        actNext();
        return;
      }

      const rawDmg = attacker.getEffectiveAttackDamage();
      if (rawDmg <= 0) {
        this.showFloatingFeedback(attacker.x, attacker.y - 40, 0, 'ATORDOADO!', 'neutral', false);
        this.time.delayedCall(300, actNext);
        return;
      }

      const reduction = this.progression.getDamageReduction();
      const dmg = Math.max(1, Math.round(rawDmg * (1 - reduction)));

      attacker.playAttackLunge(
        () => {
          this.cameras.main.shake(140, 0.009);
          this.damageFlash.setAlpha(0.32);
          this.tweens.add({
            targets: this.damageFlash,
            alpha: 0,
            duration: 220,
          });

          const hpBefore = this.gameState.getSnapshot().hp;
          const isGameOver = this.gameState.applyPlayerDamage(dmg);
          const hpLost = Math.max(0, hpBefore - this.gameState.getSnapshot().hp);
          this.runStats.recordDamageTaken(hpLost);
          this.emitState();

          if (isGameOver) {
            this.finishRun('defeat');
          }
        },
        () => {
          if (!this.gameState.getSnapshot().isGameOver) {
            this.time.delayedCall(150, actNext);
          }
        },
      );
    };

    actNext();
  }

  // ---------------------------------------------------------------------------
  // Cenário, inimigos e efeitos visuais
  // ---------------------------------------------------------------------------

  private renderExplorationView(
    offsetX = 0,
    offsetY = 0,
    timeMs = this.time.now,
    stepProgress = 0,
  ): void {
    if (!this.biomeRenderer) return;
    const slices = this.dungeonMap.getVisibleSlice(3);
    const currentCell = slices[0]?.cellType ?? 'floor';
    const biomeId = resolveActiveBiome(this.currentFloor, currentCell);
    const phase = this.gameState.getSnapshot().turnPhase;
    this.biomeRenderer.render(biomeId, slices, {
      mode: phase === 'exploring' ? 'exploring' : 'combat',
      offsetX,
      offsetY,
      stepProgress,
      timeMs,
    });
  }

  private createFirstPersonStaff(): void {
    this.staffContainer = this.add.container(GAME_WIDTH / 2, GAME_HEIGHT - 44).setDepth(25);

    if (this.textures.exists(DUNGEON_STAFF_KEY)) {
      const staffSprite = this.add
        .image(0, 32, DUNGEON_STAFF_KEY)
        .setOrigin(0.5, 0.78)
        .setScale(0.78);
      this.staffOrb = this.add.circle(0, -76, 12, 0xc9a24b, 0.92);
      this.staffOrb.setStrokeStyle(2, 0xffffff, 0.65);
      this.staffContainer.add([staffSprite, this.staffOrb]);
    } else {
      const shaft = this.add.rectangle(0, 40, 14, 110, 0x6b4423, 1);
      shaft.setStrokeStyle(2, 0xc9a24b, 0.85);

      const ring = this.add.circle(0, -14, 18, 0x2d1b4e, 0.95);
      ring.setStrokeStyle(2.5, 0xc9a24b, 1);

      this.staffOrb = this.add.circle(0, -14, 11, 0xc9a24b, 0.9);
      this.staffContainer.add([shaft, ring, this.staffOrb]);
    }

    this.runeGraphics = this.add.graphics().setDepth(26);
    this.drawRunes([]);
  }

  private updateStaffOrbColor(element: SpellElement | null): void {
    if (!this.staffOrb) return;
    const color = element ? SEAL_DEFINITIONS[element].colorHex : 0xc9a24b;
    this.staffOrb.setFillStyle(color, 0.95);
  }

  /** Runas acima do cajado: uma por selo montado (círculos vazios para os restantes). */
  private drawRunes(sequence: SpellElement[]): void {
    const g = this.runeGraphics;
    if (!g) return;
    g.clear();

    const baseX = GAME_WIDTH / 2;
    const y = GAME_HEIGHT - 150;

    for (let i = 0; i < SEAL_CONFIG.MAX_SEALS; i++) {
      const x = baseX + (i - (SEAL_CONFIG.MAX_SEALS - 1) / 2) * 52;
      const element = sequence[i];

      if (element) {
        const color = SEAL_DEFINITIONS[element].colorHex;
        g.fillStyle(color, 0.28);
        g.fillCircle(x, y, 22);
        g.fillStyle(color, 0.95);
        g.fillCircle(x, y, 13);
        g.lineStyle(2.5, 0xffffff, 0.9);
        g.strokeCircle(x, y, 18);
      } else {
        g.lineStyle(2, 0xc9a24b, 0.35);
        g.strokeCircle(x, y, 18);
      }
    }
  }

  private spawnRoomEnemies(room: ReturnType<DungeonSystem['advanceRoom']>): void {
    const count = room.enemies.length;
    const spacing = count === 3 ? 280 : 320;
    const startX = GAME_WIDTH / 2 - ((count - 1) * spacing) / 2;
    const baseY = GAME_HEIGHT / 2 - 26;

    room.enemies.forEach((spec, idx) => {
      const enemy = new DungeonEnemy(
        this,
        startX + idx * spacing,
        baseY,
        spec.archetype,
        spec.scaledHp,
        spec.attackDamage,
        spec.isBoss,
      );
      enemy.setDepth(10 + idx);
      enemy.setAlpha(0);
      this.tweens.add({
        targets: enemy,
        alpha: 1,
        duration: 240,
      });
      this.enemies.push(enemy);
    });

    this.updateEnemyFocusHighlight();
  }

  private getLivingEnemies(): DungeonEnemy[] {
    return this.enemies.filter((e) => e.isAlive());
  }

  private updateEnemyFocusHighlight(): void {
    const living = this.getLivingEnemies();
    living.forEach((enemy, index) => enemy.setFocused(index === 0));
  }

  private fireFirstPersonBeam(targetX: number, targetY: number, colorHex: number): void {
    const startX = this.staffContainer.x;
    const startY = this.staffContainer.y - 14;

    const beam = this.add.graphics().setDepth(28);
    beam.lineStyle(6, colorHex, 0.85);
    beam.lineBetween(startX, startY, targetX, targetY);
    beam.lineStyle(2.5, 0xffffff, 0.95);
    beam.lineBetween(startX, startY, targetX, targetY);

    this.tweens.add({
      targets: beam,
      alpha: 0,
      duration: 180,
      onComplete: () => beam.destroy(),
    });
  }

  private spawnHitParticles(x: number, y: number, colorHex: number, count = 12): void {
    const emitter = this.add
      .particles(x, y, 'particle', {
        speed: { min: 65, max: 210 },
        scale: { start: 1.1, end: 0 },
        alpha: { start: 1, end: 0 },
        lifespan: 340,
        tint: colorHex,
        emitting: false,
      })
      .setDepth(30);
    emitter.explode(count);
    this.time.delayedCall(400, () => emitter.destroy());
  }

  private showFloatingFeedback(
    x: number,
    y: number,
    damage: number,
    label: string,
    effectiveness: 'super_effective' | 'resisted' | 'neutral',
    isCritical: boolean,
  ): void {
    const color =
      effectiveness === 'super_effective'
        ? '#ffd54f'
        : effectiveness === 'resisted'
          ? '#94a3b8'
          : isCritical
            ? '#ff8a65'
            : '#f3ead3';

    const content = damage > 0 ? (label ? `${damage}\n${label}` : `${damage}`) : label;

    const text = this.add
      .text(x, y, content, {
        fontFamily: '"Cinzel", Georgia, serif',
        fontSize: effectiveness === 'super_effective' || isCritical ? '22px' : '18px',
        fontStyle: 'bold',
        color,
        stroke: '#0b0914',
        strokeThickness: 5,
        align: 'center',
      })
      .setOrigin(0.5)
      .setDepth(35);

    this.tweens.add({
      targets: text,
      y: y - 50,
      alpha: 0,
      duration: 800,
      ease: 'Cubic.easeOut',
      onComplete: () => text.destroy(),
    });
  }

  private showRoomBanner(text: string): void {
    this.roomBannerText.setText(text);
    this.roomBannerText.setAlpha(1);
    this.tweens.killTweensOf(this.roomBannerText);
    this.tweens.add({
      targets: this.roomBannerText,
      alpha: 0,
      delay: 1300,
      duration: 500,
    });
  }

  private showToast(text: string, color: string): void {
    const toast = this.add
      .text(GAME_WIDTH / 2, GAME_HEIGHT - 232, text, {
        fontFamily: '"Crimson Pro", Georgia, serif',
        fontSize: '20px',
        fontStyle: 'bold',
        color,
        stroke: '#0b0914',
        strokeThickness: 4,
      })
      .setOrigin(0.5)
      .setDepth(36);

    this.tweens.add({
      targets: toast,
      y: toast.y - 24,
      alpha: 0,
      duration: 900,
      ease: 'Cubic.easeOut',
      onComplete: () => toast.destroy(),
    });
  }

  private dismissOnboarding(): void {
    if (!this.onboardingText) return;
    this.onboardingText.destroy();
    this.onboardingText = null;
  }

  private emitState(): void {
    this.eventBus.emit('game:state', this.gameState.getSnapshot());
  }
}
