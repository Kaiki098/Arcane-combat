import Phaser from 'phaser';
import { GAME_HEIGHT, GAME_WIDTH } from '../../config/constants';
import { SPELL_DEFINITIONS, gestureToSpell } from '../../config/spells';
import { CombatSystem } from '../../systems/CombatSystem';
import { ComboSystem } from '../../systems/ComboSystem';
import { DungeonSystem } from '../../systems/DungeonSystem';
import type { EventBus } from '../../systems/EventBus';
import type { GameState } from '../../systems/GameState';
import type { SpellElement } from '../../types/game';
import type { VisionSnapshot } from '../../types/vision';
import { DungeonEnemy } from '../entities/DungeonEnemy';

export class DungeonScene extends Phaser.Scene {
  private eventBus!: EventBus;
  private gameState!: GameState;
  private readonly combatSystem = new CombatSystem();
  private readonly comboSystem = new ComboSystem();
  private readonly dungeonSystem = new DungeonSystem();

  private corridorGraphics!: Phaser.GameObjects.Graphics;
  private staffContainer!: Phaser.GameObjects.Container;
  private staffOrb!: Phaser.GameObjects.Arc;
  private damageFlash!: Phaser.GameObjects.Rectangle;
  private roomBannerText!: Phaser.GameObjects.Text;

  private enemies: DungeonEnemy[] = [];
  private latestVision: VisionSnapshot | null = null;
  private unsubscribeVision: (() => void) | null = null;
  private enemyTurnInProgress = false;

  constructor() {
    super({ key: 'DungeonScene' });
  }

  public create(): void {
    this.eventBus = this.registry.get('eventBus') as EventBus;
    this.gameState = this.registry.get('gameState') as GameState;

    this.gameState.reset();
    this.comboSystem.resetTurn();
    this.dungeonSystem.reset();
    this.enemies = [];
    this.latestVision = null;
    this.enemyTurnInProgress = false;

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
      })
      .setOrigin(0.5)
      .setDepth(35)
      .setAlpha(0);

    this.unsubscribeVision = this.eventBus.on('vision:frame', (snapshot) => {
      this.latestVision = snapshot;
    });

    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.unsubscribeVision?.();
      this.unsubscribeVision = null;
    });

    this.enterNextRoom();
  }

  public update(time: number): void {
    const state = this.gameState.getSnapshot();
    if (state.isGameOver) return;

    const vision = this.latestVision;
    const activeSpell = vision?.handDetected ? gestureToSpell(vision.stableGesture) : null;

    if (activeSpell !== state.activeSpell) {
      this.gameState.setActiveSpell(activeSpell);
      this.updateStaffOrbColor(activeSpell);
      this.emitState();
    }

    if (state.turnPhase !== 'player_turn' || this.enemyTurnInProgress) {
      return;
    }

    if (activeSpell && this.gameState.canCastInTurn(activeSpell, time)) {
      this.executePlayerCast(activeSpell, time);
    }
  }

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
  }

  private updateStaffOrbColor(spell: SpellElement | null): void {
    if (!this.staffOrb) return;
    const color = spell ? SPELL_DEFINITIONS[spell].colorHex : 0xc9a24b;
    this.staffOrb.setFillStyle(color, 0.95);
  }

  private enterNextRoom(): void {
    for (const e of this.enemies) {
      if (e.active) e.destroy();
    }
    this.enemies = [];

    const room = this.dungeonSystem.advanceRoom();
    this.gameState.setLocation(room.floor, room.roomNumber);
    this.comboSystem.resetTurn();
    this.syncTurnState('advancing', null);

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
        this.syncTurnState('player_turn', null);
        this.showRoomBanner(
          room.isBossRoom
            ? `ANDAR ${room.floor} — GUARDIÃO DA SALA!`
            : `ANDAR ${room.floor} • SALA ${room.roomNumber}/${room.totalRoomsInFloor}`,
        );
      },
    });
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

  private executePlayerCast(element: SpellElement, nowMs: number): void {
    const living = this.getLivingEnemies();
    if (living.length === 0) return;

    this.gameState.recordSpellCast(element, nowMs);
    const comboResult = this.comboSystem.registerCast(element);

    // Animação de conjuração do cajado em primeira pessoa
    this.tweens.add({
      targets: this.staffContainer,
      y: GAME_HEIGHT - 64,
      duration: 85,
      yoyo: true,
      ease: 'Quad.easeOut',
    });

    const targets = comboResult.reaction?.areaOfEffect ? living : [living[0]];
    const spellColor = SPELL_DEFINITIONS[element].colorHex;

    if (comboResult.reaction) {
      this.showRoomBanner(`${comboResult.reaction.name}! (x${comboResult.multiplier})`);
    }

    for (const target of targets) {
      this.fireFirstPersonBeam(target.x, target.y, spellColor);

      const dmg = this.combatSystem.calculateDamage(element, target.element, {
        comboMultiplier: comboResult.multiplier,
        guaranteedCrit: comboResult.reaction?.guaranteedCrit ?? false,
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

    this.updateEnemyFocusHighlight();

    const remainingEnemies = this.getLivingEnemies();
    if (remainingEnemies.length === 0) {
      this.syncTurnState('advancing', comboResult.reaction?.name ?? null);
      this.time.delayedCall(520, () => {
        if (!this.gameState.getSnapshot().isGameOver) {
          this.enterNextRoom();
        }
      });
      return;
    }

    if (!this.comboSystem.hasCharges()) {
      this.syncTurnState('enemy_turn', comboResult.reaction?.name ?? null);
      this.time.delayedCall(380, () => this.runEnemyTurn());
      return;
    }

    this.syncTurnState('player_turn', comboResult.reaction?.name ?? null);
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
        this.comboSystem.resetTurn();
        this.enemyTurnInProgress = false;
        this.syncTurnState('player_turn', null);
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
      delay: 1100,
      duration: 500,
    });
  }

  private syncTurnState(
    phase: 'player_turn' | 'enemy_turn' | 'advancing',
    lastReactionName: string | null,
  ): void {
    this.gameState.setTurnState({
      phase,
      chargesRemaining: this.comboSystem.getChargesRemaining(),
      comboChain: this.comboSystem.getChain(),
      comboMultiplier: this.comboSystem.getCurrentMultiplier(),
      lastReactionName,
    });
    this.emitState();
  }

  private emitState(): void {
    this.eventBus.emit('game:state', this.gameState.getSnapshot());
  }
}
