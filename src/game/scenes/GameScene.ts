import Phaser from 'phaser';
import { GAME_HEIGHT, GAME_WIDTH, VISION_CONFIG } from '../../config/constants';
import { SPELL_DEFINITIONS, gestureToSpell } from '../../config/spells';
import { CombatSystem } from '../../systems/CombatSystem';
import type { EventBus } from '../../systems/EventBus';
import type { GameState } from '../../systems/GameState';
import { WaveSystem } from '../../systems/WaveSystem';
import type { SpellElement } from '../../types/game';
import type { VisionSnapshot } from '../../types/vision';
import { Enemy } from '../entities/Enemy';
import { Player } from '../entities/Player';
import { SpellProjectile } from '../entities/SpellProjectile';

export class GameScene extends Phaser.Scene {
  private eventBus!: EventBus;
  private gameState!: GameState;
  private readonly combatSystem = new CombatSystem();
  private readonly waveSystem = new WaveSystem();

  private player!: Player;
  private reticle!: Phaser.GameObjects.Image;
  private aimLine!: Phaser.GameObjects.Graphics;
  private projectiles!: Phaser.Physics.Arcade.Group;
  private enemies!: Phaser.Physics.Arcade.Group;

  private latestVision: VisionSnapshot | null = null;
  private smoothAimX = GAME_WIDTH / 2 + 160;
  private smoothAimY = GAME_HEIGHT / 2;
  private unsubscribeVision: (() => void) | null = null;

  constructor() {
    super({ key: 'GameScene' });
  }

  public create(): void {
    this.eventBus = this.registry.get('eventBus') as EventBus;
    this.gameState = this.registry.get('gameState') as GameState;

    this.gameState.reset();
    this.waveSystem.reset();
    this.latestVision = null;

    this.drawArena();

    this.aimLine = this.add.graphics();
    this.player = new Player(this, GAME_WIDTH / 2, GAME_HEIGHT / 2);

    this.reticle = this.add.image(this.smoothAimX, this.smoothAimY, 'reticle');
    this.reticle.setDepth(15);
    this.reticle.setAlpha(0.5);

    this.projectiles = this.physics.add.group({ runChildUpdate: false });
    this.enemies = this.physics.add.group({ runChildUpdate: false });

    this.physics.add.overlap(
      this.projectiles,
      this.enemies,
      this.handleProjectileHit as Phaser.Types.Physics.Arcade.ArcadePhysicsCallback,
      undefined,
      this,
    );

    this.physics.add.overlap(
      this.player,
      this.enemies,
      this.handleEnemyReachPlayer as Phaser.Types.Physics.Arcade.ArcadePhysicsCallback,
      undefined,
      this,
    );

    this.unsubscribeVision = this.eventBus.on('vision:frame', (snapshot) => {
      this.latestVision = snapshot;
    });

    this.eventBus.emit('game:state', this.gameState.getSnapshot());

    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.unsubscribeVision?.();
      this.unsubscribeVision = null;
    });
  }

  public update(time: number, delta: number): void {
    const state = this.gameState.getSnapshot();
    if (state.isGameOver) return;

    // 1. Atualiza mira suavizada e conjuração pela mão
    this.updateAimAndCasting(time);

    // 2. Spawna inimigos via WaveSystem
    const spawn = this.waveSystem.update(delta);
    if (spawn) {
      if (spawn.wave !== state.wave) {
        this.gameState.setWave(spawn.wave);
        this.eventBus.emit('game:state', this.gameState.getSnapshot());
      }
      this.spawnEnemy(spawn.archetype, spawn.scaledHp, spawn.scaledSpeed);
    }

    // 3. Movimenta inimigos em direção ao mago
    for (const child of this.enemies.getChildren()) {
      const enemy = child as Enemy;
      if (enemy.isAlive()) {
        enemy.moveToward(this.player.x, this.player.y, time);
      }
    }

    // 4. Remove projéteis que saíram da arena
    for (const child of this.projectiles.getChildren()) {
      const proj = child as SpellProjectile;
      if (proj.active && proj.isOutOfBounds(GAME_WIDTH, GAME_HEIGHT)) {
        proj.destroy();
      }
    }
  }

  private drawArena(): void {
    const cx = GAME_WIDTH / 2;
    const cy = GAME_HEIGHT / 2;
    const g = this.add.graphics();

    g.fillStyle(0x120d21, 1);
    g.fillRect(0, 0, GAME_WIDTH, GAME_HEIGHT);

    // Grade sutil de pedra medieval
    g.lineStyle(1, 0x281e42, 0.35);
    for (let x = 0; x <= GAME_WIDTH; x += 64) {
      g.lineBetween(x, 0, x, GAME_HEIGHT);
    }
    for (let y = 0; y <= GAME_HEIGHT; y += 64) {
      g.lineBetween(0, y, GAME_WIDTH, y);
    }

    // Círculo rúnico central da arena
    g.lineStyle(2, 0xc9a24b, 0.28);
    g.strokeCircle(cx, cy, 110);
    g.lineStyle(1.5, 0xc9a24b, 0.16);
    g.strokeCircle(cx, cy, 240);
    g.strokeCircle(cx, cy, 340);

    // Moldura dourada nas bordas
    g.lineStyle(4, 0xc9a24b, 0.45);
    g.strokeRect(10, 10, GAME_WIDTH - 20, GAME_HEIGHT - 20);
  }

  private updateAimAndCasting(nowMs: number): void {
    const vision = this.latestVision;
    const activeSpell = vision?.handDetected ? gestureToSpell(vision.stableGesture) : null;

    if (activeSpell !== this.gameState.getSnapshot().activeSpell) {
      this.gameState.setActiveSpell(activeSpell);
      this.player.setActiveSpell(activeSpell);
      this.eventBus.emit('game:state', this.gameState.getSnapshot());
    }

    this.aimLine.clear();

    if (!vision || !vision.handDetected || !vision.aimNormalized) {
      this.reticle.setAlpha(0.25);
      this.reticle.setTint(0x94a3b8);
      return;
    }

    const targetX = vision.aimNormalized.x * GAME_WIDTH;
    const targetY = vision.aimNormalized.y * GAME_HEIGHT;

    this.smoothAimX = Phaser.Math.Linear(
      this.smoothAimX,
      targetX,
      VISION_CONFIG.AIM_LERP_FACTOR,
    );
    this.smoothAimY = Phaser.Math.Linear(
      this.smoothAimY,
      targetY,
      VISION_CONFIG.AIM_LERP_FACTOR,
    );

    this.reticle.setPosition(this.smoothAimX, this.smoothAimY);
    this.reticle.setRotation(this.reticle.rotation + 0.025);
    this.reticle.setAlpha(0.95);
    this.player.aimAt(this.smoothAimX, this.smoothAimY);

    const spellColor = activeSpell ? SPELL_DEFINITIONS[activeSpell].colorHex : 0xc9a24b;
    this.reticle.setTint(spellColor);

    // Linha arcana tênue indicando direção da mira
    this.aimLine.lineStyle(1.5, spellColor, 0.28);
    this.aimLine.lineBetween(this.player.x, this.player.y, this.smoothAimX, this.smoothAimY);

    if (activeSpell && this.gameState.canCastSpell(activeSpell, nowMs)) {
      this.castSpell(activeSpell, nowMs);
    }
  }

  private castSpell(element: SpellElement, nowMs: number): void {
    const dirX = this.smoothAimX - this.player.x;
    const dirY = this.smoothAimY - this.player.y;
    const dist = Math.hypot(dirX, dirY);
    const nx = dist > 4 ? dirX / dist : 1;
    const ny = dist > 4 ? dirY / dist : 0;

    const spawnX = this.player.x + nx * 32;
    const spawnY = this.player.y + ny * 32;

    const projectile = new SpellProjectile(this, spawnX, spawnY, element, nx, ny);
    this.projectiles.add(projectile);

    this.gameState.recordSpellCast(element, nowMs);
    this.player.playCastPulse();
  }

  private spawnEnemy(
    archetype: Enemy['archetype'],
    scaledHp: number,
    scaledSpeed: number,
  ): void {
    const edge = Phaser.Math.Between(0, 3);
    let x = 0;
    let y = 0;
    const margin = 36;

    if (edge === 0) {
      x = Phaser.Math.Between(0, GAME_WIDTH);
      y = -margin;
    } else if (edge === 1) {
      x = GAME_WIDTH + margin;
      y = Phaser.Math.Between(0, GAME_HEIGHT);
    } else if (edge === 2) {
      x = Phaser.Math.Between(0, GAME_WIDTH);
      y = GAME_HEIGHT + margin;
    } else {
      x = -margin;
      y = Phaser.Math.Between(0, GAME_HEIGHT);
    }

    const enemy = new Enemy(this, x, y, archetype, scaledHp, scaledSpeed);
    this.enemies.add(enemy);
  }

  private handleProjectileHit(
    projObj: Phaser.GameObjects.GameObject,
    enemyObj: Phaser.GameObjects.GameObject,
  ): void {
    const projectile = projObj as SpellProjectile;
    const enemy = enemyObj as Enemy;

    if (!projectile.active || !enemy.isAlive()) return;

    const result = this.combatSystem.calculateDamage(projectile.element, enemy.element);
    const spellColor = SPELL_DEFINITIONS[projectile.element].colorHex;

    this.spawnHitParticles(projectile.x, projectile.y, spellColor);
    projectile.destroy();

    if (result.statusEffect) {
      enemy.applyStatusEffect(result.statusEffect, this.time.now);
    }

    const died = enemy.takeDamage(result.finalDamage);
    this.showFloatingFeedback(
      enemy.x,
      enemy.y - 24,
      result.finalDamage,
      result.feedbackLabel,
      result.effectiveness,
      result.isCritical,
    );

    if (died) {
      this.spawnHitParticles(enemy.x, enemy.y, enemy.archetype.colorHex, 16);
      this.gameState.addScore(enemy.archetype.scoreValue, 1);
      this.eventBus.emit('game:state', this.gameState.getSnapshot());
    }
  }

  private handleEnemyReachPlayer(
    _playerObj: Phaser.GameObjects.GameObject,
    enemyObj: Phaser.GameObjects.GameObject,
  ): void {
    const enemy = enemyObj as Enemy;
    if (!enemy.isAlive()) return;

    const nowMs = this.time.now;
    if (!this.player.canTakeContactDamage(nowMs)) return;

    this.player.markDamaged(nowMs);
    this.cameras.main.shake(140, 0.006);

    const isGameOver = this.gameState.applyPlayerDamage(enemy.archetype.contactDamage);
    enemy.takeDamage(enemy.maxHp);

    const snapshot = this.gameState.getSnapshot();
    this.eventBus.emit('game:state', snapshot);

    if (isGameOver) {
      this.eventBus.emit('game:over', snapshot);
      this.scene.start('GameOverScene', snapshot);
    }
  }

  private spawnHitParticles(x: number, y: number, colorHex: number, count = 10): void {
    const emitter = this.add.particles(x, y, 'particle', {
      speed: { min: 45, max: 165 },
      scale: { start: 0.9, end: 0 },
      alpha: { start: 1, end: 0 },
      lifespan: 320,
      tint: colorHex,
      emitting: false,
    });
    emitter.explode(count);
    this.time.delayedCall(380, () => emitter.destroy());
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

    const content = label ? `${damage}\n${label}` : `${damage}`;

    const text = this.add
      .text(x, y, content, {
        fontFamily: '"Cinzel", Georgia, serif',
        fontSize: effectiveness === 'super_effective' || isCritical ? '18px' : '15px',
        fontStyle: 'bold',
        color,
        stroke: '#0b0914',
        strokeThickness: 4,
        align: 'center',
      })
      .setOrigin(0.5)
      .setDepth(20);

    this.tweens.add({
      targets: text,
      y: y - 42,
      alpha: 0,
      duration: 750,
      ease: 'Cubic.easeOut',
      onComplete: () => text.destroy(),
    });
  }
}
