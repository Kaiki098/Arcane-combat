import Phaser from 'phaser';
import { GAME_HEIGHT, GAME_WIDTH } from '../../config/constants';
import { SEAL_CONFIG, SEAL_DEFINITIONS } from '../../config/seals';
import { CombatSystem } from '../../systems/CombatSystem';
import { DungeonMapSystem } from '../../systems/DungeonMapSystem';
import { DungeonSystem } from '../../systems/DungeonSystem';
import type { EventBus } from '../../systems/EventBus';
import type { GameState } from '../../systems/GameState';
import type { GrimoireStore } from '../../systems/GrimoireStore';
import type { ProfileStore } from '../../systems/ProfileStore';
import type { ProgressionSystem, RewardCard } from '../../systems/ProgressionSystem';
import { findRecipe } from '../../systems/RecipeBook';
import { SealSystem } from '../../systems/SealSystem';
import type { SealEvent } from '../../systems/SealSystem';
import { evaluateTempo } from '../../systems/TempoSystem';
import type { TempoResult } from '../../systems/TempoSystem';
import type {
  ExploreAction,
  SpellElement,
  SpellRecipe,
  TempoInfo,
  TurnPhase,
} from '../../types/game';
import type { RecognizedGesture, VisionSnapshot } from '../../types/vision';
import { DungeonEnemy } from '../entities/DungeonEnemy';

const STATE_EMIT_INTERVAL_MS = 100;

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

  private corridorGraphics!: Phaser.GameObjects.Graphics;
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

  private lastSealStateKey = '';
  private lastStateEmitMs = -Infinity;

  constructor() {
    super({ key: 'DungeonScene' });
  }

  public create(): void {
    this.eventBus = this.registry.get('eventBus') as EventBus;
    this.gameState = this.registry.get('gameState') as GameState;
    this.grimoire = this.registry.get('grimoire') as GrimoireStore;
    this.profile = this.registry.get('profile') as ProfileStore;
    this.progression = this.registry.get('progression') as ProgressionSystem;

    this.gameState.reset();
    this.progression.reset();
    this.sealSystem.reset();
    this.dungeonSystem.reset();
    this.gameState.setUnlockedSeals(this.progression.getUnlockedSeals());
    this.profile.recordRunStart();
    this.eventBus.emit('profile:changed', undefined);

    this.enemies = [];
    this.latestVision = null;
    this.enemyTurnInProgress = false;
    this.currentFloor = 1;
    this.inBossEncounter = false;
    this.isStepping = false;
    this.lastSealStateKey = '';
    this.lastStateEmitMs = -Infinity;

    this.corridorGraphics = this.add.graphics().setDepth(1);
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

    this.setupExplorationKeyboard();

    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.unsubscribeVision?.();
      this.unsubscribeVision = null;
      unsubExplore();
      unsubReward();
      unsubExit();
      unsubRestart();
    });

    this.enterFloor(1);
  }

  public update(time: number): void {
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

    this.dealRecipeDamage(recipe, tempo, living);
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
  ): void {
    const targets = recipe.target === 'all' ? living : [living[0]];
    const spellColor = SEAL_DEFINITIONS[recipe.element].colorHex;
    const mastery = this.progression.getMasteryMultiplier(recipe.id);
    const swiftBonus =
      tempo.tierId === 'lightning' || tempo.tierId === 'fast'
        ? this.progression.getSwiftCastBonus()
        : 0;
    const effectiveTempoMultiplier = tempo.multiplier + swiftBonus;

    for (const target of targets) {
      this.fireFirstPersonBeam(target.x, target.y, spellColor);

      const dmg = this.combatSystem.calculateRecipeDamage(recipe, target.element, {
        tempoMultiplier: effectiveTempoMultiplier,
        masteryMultiplier: mastery,
        targetIsSlowed: target.isSlowed(),
      });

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
    this.gameState.setLocation(floor, 1);
    this.gameState.refillCharges();
    this.gameState.setSealState([], null);
    this.gameState.setMinimap(this.dungeonMap.getMinimapSnapshot());
    this.drawRunes([]);
    this.updateStaffOrbColor(null);
    this.setPhase('exploring');
    this.renderExplorationView(0, 0);
    this.showRoomBanner(`ANDAR ${floor} — EXPLORE A MASMORRA`);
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
    }

    this.gameState.setMinimap(this.dungeonMap.getMinimapSnapshot());
    this.emitState();

    if (result.outcome === 'blocked') {
      this.cameras.main.shake(90, 0.004);
      this.showToast('Caminho bloqueado', '#94a3b8');
      return;
    }

    if (result.outcome === 'turned') {
      const dir = action === 'turn_left' ? 1 : -1;
      this.playTurnTransition(dir);
      return;
    }

    // Passo válido (moved, shrine, chest, encounter ou boss)
    this.playStepTransition(() => {
      if (result.outcome === 'shrine') {
        this.gameState.healFraction(0.2);
        this.showToast('Altar Arcano: +20% Vida!', '#4ade80');
        this.emitState();
      } else if (result.outcome === 'chest') {
        this.gameState.addScore(150, 0);
        this.showToast('Baú Arcano: +150 pts!', '#ffd54f');
        this.emitState();
      } else if (
        (result.outcome === 'encounter' || result.outcome === 'boss') &&
        result.room
      ) {
        this.startRoomCombat(result.room);
      }
    });
  }

  private playTurnTransition(dir: 1 | -1): void {
    this.isStepping = true;
    const anim = { offsetX: dir * 48 };
    this.tweens.add({
      targets: anim,
      offsetX: 0,
      duration: 110,
      ease: 'Cubic.easeOut',
      onUpdate: () => this.renderExplorationView(anim.offsetX, 0),
      onComplete: () => {
        this.isStepping = false;
        this.renderExplorationView(0, 0);
      },
    });
  }

  private playStepTransition(onArrived: () => void): void {
    this.isStepping = true;
    const bob = { y: 0 };
    const baseStaffY = GAME_HEIGHT - 44;

    this.tweens.add({
      targets: bob,
      y: 12,
      duration: 75,
      yoyo: true,
      ease: 'Sine.easeInOut',
      onUpdate: () => {
        this.renderExplorationView(0, bob.y);
        if (this.staffContainer) {
          this.staffContainer.y = baseStaffY + bob.y * 0.65;
        }
      },
      onComplete: () => {
        this.isStepping = false;
        if (this.staffContainer) this.staffContainer.y = baseStaffY;
        this.renderExplorationView(0, 0);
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
    this.showRoomBanner(
      room.isBossRoom
        ? `ANDAR ${room.floor} — GUARDIÃO DA SALA!`
        : `ANDAR ${room.floor} • SALA ${room.roomNumber}/${room.totalRoomsInFloor}`,
    );
  }

  private onRoomCleared(): void {
    this.setPhase('reward');
    const roomNumber = this.gameState.getSnapshot().roomNumber;
    this.profile.recordRoomCleared(roomNumber);
    this.eventBus.emit('profile:changed', undefined);

    const offer = this.progression.onRoomCleared(this.grimoire);
    const current = this.latestVision;
    const initialGesture: RecognizedGesture =
      current?.handDetected ? current.stableGesture : 'none';

    this.time.delayedCall(450, () => {
      if (this.gameState.getSnapshot().isGameOver) return;
      this.eventBus.emit('reward:offer', {
        mode: offer.mode,
        cards: offer.cards,
        roomNumber,
        initialGesture,
      });
    });
  }

  private handleRewardChosen(card: RewardCard): void {
    const effect = this.progression.applyReward(card, this.grimoire);

    if (card.kind === 'unlock_seal' && card.element) {
      this.profile.recordElementUnlocked(card.element);
      this.eventBus.emit('profile:changed', undefined);
    }

    if (effect.maxHpDelta > 0) this.gameState.increaseMaxHp(effect.maxHpDelta);
    if (effect.healHp > 0) this.gameState.heal(effect.healHp);
    if (effect.healFraction > 0) this.gameState.healFraction(effect.healFraction);
    if (effect.maxChargesDelta > 0) this.gameState.increaseMaxCharges(effect.maxChargesDelta);

    this.gameState.setUnlockedSeals(this.progression.getUnlockedSeals());

    if (card.kind === 'hint_scroll' || card.kind === 'mastery') {
      this.eventBus.emit('grimoire:changed', undefined);
    }

    this.time.delayedCall(0, () => {
      this.showRoomBanner(effect.message);
      if (this.inBossEncounter) {
        this.enterFloor(this.currentFloor + 1);
      } else {
        this.dungeonMap.markCurrentCellCleared();
        this.gameState.setMinimap(this.dungeonMap.getMinimapSnapshot());
        this.setPhase('exploring');
        this.renderExplorationView(0, 0);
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

          const isGameOver = this.gameState.applyPlayerDamage(dmg);
          this.emitState();

          if (isGameOver) {
            const snap = this.gameState.getSnapshot();
            this.eventBus.emit('game:over', snap);
            this.scene.start('GameOverScene', snap);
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

  private renderExplorationView(offsetX = 0, offsetY = 0): void {
    if (!this.corridorGraphics) {
      this.corridorGraphics = this.add.graphics().setDepth(1);
    }
    const g = this.corridorGraphics;
    g.clear();

    // Fundo escuro da masmorra
    g.fillStyle(0x0b0814, 1);
    g.fillRect(0, 0, GAME_WIDTH, GAME_HEIGHT);

    const slices = this.dungeonMap.getVisibleSlice(3);

    // Retângulos de perspectiva para cada profundidade (d = 0..4)
    const frames = [
      { l: 0 + offsetX, r: GAME_WIDTH + offsetX, t: 0 + offsetY, b: GAME_HEIGHT + offsetY },
      { l: 170 + offsetX * 0.75, r: GAME_WIDTH - 170 + offsetX * 0.75, t: 74 + offsetY * 0.75, b: GAME_HEIGHT - 120 + offsetY * 0.75 },
      { l: 330 + offsetX * 0.5, r: GAME_WIDTH - 330 + offsetX * 0.5, t: 148 + offsetY * 0.5, b: GAME_HEIGHT - 230 + offsetY * 0.5 },
      { l: 455 + offsetX * 0.3, r: GAME_WIDTH - 455 + offsetX * 0.3, t: 205 + offsetY * 0.3, b: GAME_HEIGHT - 310 + offsetY * 0.3 },
      { l: 535 + offsetX * 0.15, r: GAME_WIDTH - 535 + offsetX * 0.15, t: 242 + offsetY * 0.15, b: GAME_HEIGHT - 365 + offsetY * 0.15 },
    ];

    const ceilColors = [0x171126, 0x130e20, 0x0f0b1a, 0x0b0814];
    const floorColors = [0x221a36, 0x1c152d, 0x161024, 0x100c1b];
    const wallColors = [0x33274e, 0x291f40, 0x201833, 0x171126];
    const trimColors = [0x584374, 0x45355e, 0x34284a, 0x251c36];

    const fillQuad = (
      x1: number,
      y1: number,
      x2: number,
      y2: number,
      x3: number,
      y3: number,
      x4: number,
      y4: number,
    ) => {
      g.beginPath();
      g.moveTo(x1, y1);
      g.lineTo(x2, y2);
      g.lineTo(x3, y3);
      g.lineTo(x4, y4);
      g.closePath();
      g.fillPath();
    };

    // Desenha do fundo para a frente
    for (let i = slices.length - 1; i >= 0; i--) {
      const slice = slices[i];
      const f0 = frames[i];
      const f1 = frames[i + 1] ?? frames[frames.length - 1];

      if (slice.isWall) {
        // Parede frontal fechando o corredor nesta profundidade
        const w = f0.r - f0.l;
        const h = f0.b - f0.t;
        g.fillStyle(wallColors[i] ?? 0x171126, 1);
        g.fillRect(f0.l, f0.t, w, h);

        // Tijolos sutis na parede frontal
        g.fillStyle(trimColors[i] ?? 0x251c36, 0.35);
        const rows = 4;
        const rowH = h / rows;
        for (let r = 0; r < rows; r++) {
          g.fillRect(f0.l, f0.t + r * rowH, w, 2);
        }
        g.lineStyle(2, trimColors[i] ?? 0x251c36, 0.7);
        g.strokeRect(f0.l, f0.t, w, h);
        continue;
      }

      // Teto (trapézio)
      g.fillStyle(ceilColors[i] ?? 0x0b0814, 1);
      fillQuad(f0.l, f0.t, f0.r, f0.t, f1.r, f1.t, f1.l, f1.t);

      // Chão (trapézio)
      g.fillStyle(floorColors[i] ?? 0x100c1b, 1);
      fillQuad(f1.l, f1.b, f1.r, f1.b, f0.r, f0.b, f0.l, f0.b);

      // Junta de lajota no chão
      g.lineStyle(2, 0x0b0814, 0.5);
      g.lineBetween(f1.l, f1.b, f1.r, f1.b);

      // Parede esquerda ou abertura de corredor
      if (slice.leftWall) {
        g.fillStyle(wallColors[i] ?? 0x171126, 1);
        fillQuad(f0.l, f0.t, f1.l, f1.t, f1.l, f1.b, f0.l, f0.b);
        g.lineStyle(2, trimColors[i] ?? 0x251c36, 0.65);
        g.lineBetween(f1.l, f1.t, f1.l, f1.b);
      } else {
        // Abertura lateral esquerda (corredor escuro + pilar)
        g.fillStyle(0x0c0815, 1);
        g.fillRect(f0.l, f1.t, f1.l - f0.l, f1.b - f1.t);
        g.fillStyle(trimColors[i] ?? 0x251c36, 0.9);
        g.fillRect(f1.l - 10, f1.t, 10, f1.b - f1.t);
      }

      // Parede direita ou abertura de corredor
      if (slice.rightWall) {
        g.fillStyle(wallColors[i] ?? 0x171126, 1);
        fillQuad(f1.r, f1.t, f0.r, f0.t, f0.r, f0.b, f1.r, f1.b);
        g.lineStyle(2, trimColors[i] ?? 0x251c36, 0.65);
        g.lineBetween(f1.r, f1.t, f1.r, f1.b);
      } else {
        // Abertura lateral direita
        g.fillStyle(0x0c0815, 1);
        g.fillRect(f1.r, f1.t, f0.r - f1.r, f1.b - f1.t);
        g.fillStyle(trimColors[i] ?? 0x251c36, 0.9);
        g.fillRect(f1.r, f1.t, 10, f1.b - f1.t);
      }

      // Tocha na parede esquerda na profundidade 1
      if (i === 1 && slice.leftWall) {
        const tx = Math.round((f0.l + f1.l) / 2);
        const ty = Math.round((f0.t + f0.b) * 0.44);
        g.fillStyle(0xff9466, 0.18);
        g.fillCircle(tx, ty - 6, 36);
        g.fillStyle(0x6b4423, 1);
        g.fillRect(tx - 4, ty, 8, 20);
        g.fillStyle(0xf8cd72, 1);
        g.fillRect(tx - 5, ty - 10, 10, 10);
      }

      // Silhueta / indicador de conteúdo à distância (d > 0)
      if (i > 0) {
        const cx = Math.round((f1.l + f1.r) / 2);
        const cy = Math.round(f1.b - (f1.b - f1.t) * 0.28);
        const scale = 1 / (i + 0.35);

        if (slice.cellType === 'encounter' || slice.cellType === 'boss') {
          const isBoss = slice.cellType === 'boss';
          const bodyColor = isBoss ? 0x7f1d1d : 0x3b1f47;
          const eyeColor = isBoss ? 0xffd54f : 0xf87171;
          const r = Math.round((isBoss ? 44 : 32) * scale);
          g.fillStyle(bodyColor, 0.92);
          g.fillCircle(cx, cy - r * 0.6, r);
          g.fillStyle(eyeColor, 1);
          g.fillCircle(cx - r * 0.32, cy - r * 0.7, Math.max(2, Math.round(4 * scale)));
          g.fillCircle(cx + r * 0.32, cy - r * 0.7, Math.max(2, Math.round(4 * scale)));
        } else if (slice.cellType === 'shrine') {
          const s = Math.round(28 * scale);
          g.fillStyle(0x22c55e, 0.25);
          g.fillCircle(cx, cy - s * 0.5, s * 1.4);
          g.fillStyle(0x4ade80, 0.95);
          g.fillRect(cx - Math.round(s * 0.4), cy - s, Math.round(s * 0.8), s);
        } else if (slice.cellType === 'chest') {
          const w = Math.round(42 * scale);
          const h = Math.round(28 * scale);
          g.fillStyle(0x78350f, 1);
          g.fillRect(cx - w / 2, cy - h, w, h);
          g.lineStyle(2, 0xfbbf24, 1);
          g.strokeRect(cx - w / 2, cy - h, w, h);
        }
      }
    }

    // Se o corredor terminou sem parede frontal (profundidade máxima), escurece o fundo
    const last = slices[slices.length - 1];
    if (last && !last.isWall) {
      const fEnd = frames[slices.length] ?? frames[frames.length - 1];
      g.fillStyle(0x07050d, 1);
      g.fillRect(fEnd.l, fEnd.t, fEnd.r - fEnd.l, fEnd.b - fEnd.t);
    }
  }

  private createFirstPersonStaff(): void {
    this.staffContainer = this.add.container(GAME_WIDTH / 2, GAME_HEIGHT - 44).setDepth(25);

    const shaft = this.add.rectangle(0, 40, 14, 110, 0x6b4423, 1);
    shaft.setStrokeStyle(2, 0xc9a24b, 0.85);

    const ring = this.add.circle(0, -14, 18, 0x2d1b4e, 0.95);
    ring.setStrokeStyle(2.5, 0xc9a24b, 1);

    this.staffOrb = this.add.circle(0, -14, 11, 0xc9a24b, 0.9);
    this.staffContainer.add([shaft, ring, this.staffOrb]);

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
