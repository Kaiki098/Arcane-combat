import Phaser from 'phaser';
import { GAME_HEIGHT, GAME_WIDTH } from '../../config/constants';
import { SEAL_CONFIG, SEAL_DEFINITIONS } from '../../config/seals';
import { CombatSystem } from '../../systems/CombatSystem';
import { DungeonSystem } from '../../systems/DungeonSystem';
import type { EventBus } from '../../systems/EventBus';
import type { GameState } from '../../systems/GameState';
import type { GrimoireStore } from '../../systems/GrimoireStore';
import type { ProgressionSystem, RewardCard } from '../../systems/ProgressionSystem';
import { findRecipe } from '../../systems/RecipeBook';
import { SealSystem } from '../../systems/SealSystem';
import type { SealEvent } from '../../systems/SealSystem';
import { evaluateTempo } from '../../systems/TempoSystem';
import type { TempoResult } from '../../systems/TempoSystem';
import type { SpellElement, SpellRecipe, TempoInfo, TurnPhase } from '../../types/game';
import type { RecognizedGesture, VisionSnapshot } from '../../types/vision';
import { DungeonEnemy } from '../entities/DungeonEnemy';
import { RewardOverlay } from '../RewardOverlay';

const STATE_EMIT_INTERVAL_MS = 100;

export class DungeonScene extends Phaser.Scene {
  private eventBus!: EventBus;
  private gameState!: GameState;
  private grimoire!: GrimoireStore;
  private progression!: ProgressionSystem;
  private readonly combatSystem = new CombatSystem();
  private readonly sealSystem = new SealSystem();
  private readonly dungeonSystem = new DungeonSystem();

  private corridorGraphics!: Phaser.GameObjects.Graphics;
  private staffContainer!: Phaser.GameObjects.Container;
  private staffOrb!: Phaser.GameObjects.Arc;
  private runeGraphics!: Phaser.GameObjects.Graphics;
  private damageFlash!: Phaser.GameObjects.Rectangle;
  private roomBannerText!: Phaser.GameObjects.Text;
  private onboardingText: Phaser.GameObjects.Text | null = null;
  private rewardOverlay: RewardOverlay | null = null;

  private enemies: DungeonEnemy[] = [];
  private latestVision: VisionSnapshot | null = null;
  private unsubscribeVision: (() => void) | null = null;
  private enemyTurnInProgress = false;

  private lastSealStateKey = '';
  private lastStateEmitMs = -Infinity;

  constructor() {
    super({ key: 'DungeonScene' });
  }

  public create(): void {
    this.eventBus = this.registry.get('eventBus') as EventBus;
    this.gameState = this.registry.get('gameState') as GameState;
    this.grimoire = this.registry.get('grimoire') as GrimoireStore;
    this.progression = this.registry.get('progression') as ProgressionSystem;

    this.gameState.reset();
    this.progression.reset();
    this.sealSystem.reset();
    this.dungeonSystem.reset();
    this.gameState.setUnlockedSeals(this.progression.getUnlockedSeals());

    this.enemies = [];
    this.latestVision = null;
    this.enemyTurnInProgress = false;
    this.rewardOverlay = null;
    this.lastSealStateKey = '';
    this.lastStateEmitMs = -Infinity;

    this.drawFirstPersonDungeon(1);
    this.createFirstPersonStaff();

    this.damageFlash = this.add
      .rectangle(GAME_WIDTH / 2, GAME_HEIGHT / 2, GAME_WIDTH, GAME_HEIGHT, 0xdc2626, 0)
      .setDepth(40);

    this.roomBannerText = this.add
      .text(GAME_WIDTH / 2, 92, '', {
        fontFamily: '"Cinzel", Georgia, serif',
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
        '☝️ faz o selo de Fogo  •  🖐️ mão aberta lança  •  ✊ punho reinicia',
        {
          fontFamily: '"Crimson Pro", Georgia, serif',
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

    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.unsubscribeVision?.();
      this.unsubscribeVision = null;
      this.rewardOverlay?.destroy();
      this.rewardOverlay = null;
    });

    this.enterNextRoom();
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
      this.rewardOverlay?.update(gesture, handDetected);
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
    this.gameState.setLastCast({
      name: recipe.name,
      tierLabel: tempo.label,
      discovered,
      fizzled: false,
    });

    if (discovered) {
      this.eventBus.emit('grimoire:changed', undefined);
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

    for (const target of targets) {
      this.fireFirstPersonBeam(target.x, target.y, spellColor);

      const dmg = this.combatSystem.calculateRecipeDamage(recipe, target.element, {
        tempoMultiplier: tempo.multiplier,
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

  private enterNextRoom(): void {
    for (const e of this.enemies) {
      if (e.active) e.destroy();
    }
    this.enemies = [];

    const room = this.dungeonSystem.advanceRoom();
    this.gameState.setLocation(room.floor, room.roomNumber);
    this.gameState.refillCharges();
    this.gameState.setSealState([], null);
    this.drawRunes([]);
    this.updateStaffOrbColor(null);
    this.setPhase('advancing');

    // Animação de avanço em primeira pessoa pelo corredor
    const animState = { scale: 1 };
    this.tweens.add({
      targets: animState,
      scale: 1.24,
      duration: 480,
      ease: 'Sine.easeInOut',
      onUpdate: () => {
        this.drawFirstPersonDungeon(animState.scale);
      },
      onComplete: () => {
        this.drawFirstPersonDungeon(1);
        this.spawnRoomEnemies(room);
        this.setPhase('player_turn');
        this.showRoomBanner(
          room.isBossRoom
            ? `ANDAR ${room.floor} — GUARDIÃO DA SALA!`
            : `ANDAR ${room.floor} • SALA ${room.roomNumber}/${room.totalRoomsInFloor}`,
        );
      },
    });
  }

  private onRoomCleared(): void {
    this.setPhase('reward');
    const offer = this.progression.onRoomCleared(this.grimoire);
    const current = this.latestVision;
    const initialGesture: RecognizedGesture =
      current?.handDetected ? current.stableGesture : 'none';

    this.time.delayedCall(450, () => {
      if (this.gameState.getSnapshot().isGameOver) return;
      this.rewardOverlay = new RewardOverlay(this, {
        mode: offer.mode,
        cards: offer.cards,
        initialGesture,
        onChoose: (card) => this.handleRewardChosen(card),
      });
    });
  }

  private handleRewardChosen(card: RewardCard): void {
    const effect = this.progression.applyReward(card, this.grimoire);

    if (effect.maxHpDelta > 0) this.gameState.increaseMaxHp(effect.maxHpDelta);
    if (effect.healHp > 0) this.gameState.heal(effect.healHp);
    if (effect.healFraction > 0) this.gameState.healFraction(effect.healFraction);
    if (effect.maxChargesDelta > 0) this.gameState.increaseMaxCharges(effect.maxChargesDelta);

    this.gameState.setUnlockedSeals(this.progression.getUnlockedSeals());

    if (card.kind === 'hint_scroll' || card.kind === 'mastery') {
      this.eventBus.emit('grimoire:changed', undefined);
    }

    this.time.delayedCall(0, () => {
      this.rewardOverlay?.destroy();
      this.rewardOverlay = null;
      this.showRoomBanner(effect.message);
      this.emitState();
      this.enterNextRoom();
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

      const dmg = attacker.getEffectiveAttackDamage();
      if (dmg <= 0) {
        this.showFloatingFeedback(attacker.x, attacker.y - 40, 0, 'ATORDOADO!', 'neutral', false);
        this.time.delayedCall(300, actNext);
        return;
      }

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

  private drawFirstPersonDungeon(corridorScale: number): void {
    if (!this.corridorGraphics) {
      this.corridorGraphics = this.add.graphics().setDepth(1);
    }
    const g = this.corridorGraphics;
    g.clear();

    const cx = GAME_WIDTH / 2;
    const cy = GAME_HEIGHT / 2 - 20;

    // Fundo abissal
    g.fillStyle(0x090612, 1);
    g.fillRect(0, 0, GAME_WIDTH, GAME_HEIGHT);

    // Retângulo do portal/fundo do corredor em perspectiva
    const backW = 380 * corridorScale;
    const backH = 230 * corridorScale;
    const bx1 = cx - backW / 2;
    const bx2 = cx + backW / 2;
    const by1 = cy - backH / 2;
    const by2 = cy + backH / 2;

    // Teto em perspectiva
    g.fillStyle(0x130d22, 1);
    g.fillPoints(
      [
        new Phaser.Math.Vector2(0, 0),
        new Phaser.Math.Vector2(GAME_WIDTH, 0),
        new Phaser.Math.Vector2(bx2, by1),
        new Phaser.Math.Vector2(bx1, by1),
      ],
      true,
    );

    // Chão em perspectiva
    g.fillStyle(0x19122b, 1);
    g.fillPoints(
      [
        new Phaser.Math.Vector2(bx1, by2),
        new Phaser.Math.Vector2(bx2, by2),
        new Phaser.Math.Vector2(GAME_WIDTH, GAME_HEIGHT),
        new Phaser.Math.Vector2(0, GAME_HEIGHT),
      ],
      true,
    );

    // Paredes laterais em perspectiva
    g.fillStyle(0x1f1736, 1);
    g.fillPoints(
      [
        new Phaser.Math.Vector2(0, 0),
        new Phaser.Math.Vector2(bx1, by1),
        new Phaser.Math.Vector2(bx1, by2),
        new Phaser.Math.Vector2(0, GAME_HEIGHT),
      ],
      true,
    );
    g.fillPoints(
      [
        new Phaser.Math.Vector2(GAME_WIDTH, 0),
        new Phaser.Math.Vector2(bx2, by1),
        new Phaser.Math.Vector2(bx2, by2),
        new Phaser.Math.Vector2(GAME_WIDTH, GAME_HEIGHT),
      ],
      true,
    );

    // Fundo da sala e arco de pedra
    g.fillStyle(0x110b1f, 1);
    g.fillRect(bx1, by1, backW, backH);

    // Linhas arquitetônicas douradas/pedra para profundidade 2.5D
    g.lineStyle(2, 0xc9a24b, 0.28);
    g.strokeRect(bx1, by1, backW, backH);
    g.lineBetween(0, 0, bx1, by1);
    g.lineBetween(GAME_WIDTH, 0, bx2, by1);
    g.lineBetween(0, GAME_HEIGHT, bx1, by2);
    g.lineBetween(GAME_WIDTH, GAME_HEIGHT, bx2, by2);

    // Ladrilhos de perspectiva no chão
    g.lineStyle(1, 0xc9a24b, 0.14);
    for (let i = 1; i <= 4; i++) {
      const t = i / 5;
      const y = by2 + (GAME_HEIGHT - by2) * t;
      const leftX = bx1 * (1 - t);
      const rightX = bx2 + (GAME_WIDTH - bx2) * t;
      g.lineBetween(leftX, y, rightX, y);
    }

    // Tochas laterais com brilho quente
    g.fillStyle(0xff6b2b, 0.18);
    g.fillCircle(bx1 - 70, cy - 10, 58);
    g.fillCircle(bx2 + 70, cy - 10, 58);
    g.fillStyle(0xffd54f, 0.85);
    g.fillCircle(bx1 - 70, cy - 10, 8);
    g.fillCircle(bx2 + 70, cy - 10, 8);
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
