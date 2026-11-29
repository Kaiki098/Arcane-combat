import Phaser from 'phaser';
import type { EnemyArchetype, EnemyElement, StatusEffect } from '../../types/game';

export class Enemy extends Phaser.GameObjects.Container {
  public readonly element: EnemyElement;
  public readonly archetype: EnemyArchetype;
  public hp: number;
  public readonly maxHp: number;
  private readonly baseSpeed: number;

  private readonly sprite: Phaser.GameObjects.Image;
  private readonly hpBg: Phaser.GameObjects.Rectangle;
  private readonly hpFill: Phaser.GameObjects.Rectangle;
  private readonly statusRing: Phaser.GameObjects.Arc;

  private activeStatus: { effect: StatusEffect; expiresAtMs: number } | null = null;
  private isDying = false;

  constructor(
    scene: Phaser.Scene,
    x: number,
    y: number,
    archetype: EnemyArchetype,
    scaledHp: number,
    scaledSpeed: number,
  ) {
    super(scene, x, y);

    this.element = archetype.element;
    this.archetype = archetype;
    this.hp = scaledHp;
    this.maxHp = scaledHp;
    this.baseSpeed = scaledSpeed;

    this.statusRing = scene.add.circle(0, 0, archetype.radius + 6, 0xffffff, 0);
    this.statusRing.setStrokeStyle(2.5, 0xffffff, 0);

    this.sprite = scene.add.image(0, 0, `enemy-${archetype.element}`);

    const barWidth = 44;
    this.hpBg = scene.add.rectangle(0, -archetype.radius - 12, barWidth, 6, 0x0b0914, 0.85);
    this.hpBg.setStrokeStyle(1, 0xc9a24b, 0.65);

    this.hpFill = scene.add
      .rectangle(-barWidth / 2, -archetype.radius - 12, barWidth, 4, archetype.colorHex, 1)
      .setOrigin(0, 0.5);

    this.add([this.statusRing, this.sprite, this.hpBg, this.hpFill]);
    scene.add.existing(this);

    scene.physics.add.existing(this);
    const body = this.body as Phaser.Physics.Arcade.Body;
    body.setCircle(archetype.radius, -archetype.radius, -archetype.radius);
  }

  public isAlive(): boolean {
    return !this.isDying && this.active && this.hp > 0;
  }

  public applyStatusEffect(effect: StatusEffect, nowMs: number): void {
    // Stun tem prioridade sobre slow enquanto ativo
    if (
      this.activeStatus &&
      this.activeStatus.effect.type === 'stun' &&
      effect.type === 'slow' &&
      nowMs < this.activeStatus.expiresAtMs
    ) {
      return;
    }

    this.activeStatus = {
      effect,
      expiresAtMs: nowMs + effect.durationMs,
    };

    if (effect.type === 'slow') {
      this.statusRing.setStrokeStyle(2.5, 0x48d1ff, 0.95);
      this.sprite.setTint(0x9be7ff);
    } else if (effect.type === 'stun') {
      this.statusRing.setStrokeStyle(2.5, 0xffd54f, 0.95);
      this.sprite.setTint(0xfff176);
    }
  }

  public moveToward(targetX: number, targetY: number, nowMs: number): void {
    if (this.isDying || !this.active) return;

    let speedMultiplier = 1;
    if (this.activeStatus) {
      if (nowMs >= this.activeStatus.expiresAtMs) {
        this.activeStatus = null;
        this.statusRing.setStrokeStyle(2, 0xffffff, 0);
        this.sprite.clearTint();
      } else {
        speedMultiplier = this.activeStatus.effect.speedMultiplier;
      }
    }

    const body = this.body as Phaser.Physics.Arcade.Body;
    const angle = Phaser.Math.Angle.Between(this.x, this.y, targetX, targetY);
    const speed = this.baseSpeed * speedMultiplier;
    body.setVelocity(Math.cos(angle) * speed, Math.sin(angle) * speed);
  }

  public takeDamage(amount: number): boolean {
    if (this.isDying) return false;

    this.hp = Math.max(0, this.hp - amount);
    const ratio = this.hp / this.maxHp;
    this.hpFill.setScale(Math.max(0, ratio), 1);

    // Hit flash (Phaser 4 separa cor do tint e modo FILL)
    this.sprite.setTint(0xffffff);
    this.sprite.setTintMode(Phaser.TintModes.FILL);
    this.scene.time.delayedCall(90, () => {
      if (!this.active || this.isDying) return;
      this.sprite.setTintMode(Phaser.TintModes.MULTIPLY);
      if (this.activeStatus?.effect.type === 'slow') {
        this.sprite.setTint(0x9be7ff);
      } else if (this.activeStatus?.effect.type === 'stun') {
        this.sprite.setTint(0xfff176);
      } else {
        this.sprite.clearTint();
      }
    });

    if (this.hp <= 0) {
      this.playDeathAnimation();
      return true;
    }

    return false;
  }

  private playDeathAnimation(): void {
    this.isDying = true;
    const body = this.body as Phaser.Physics.Arcade.Body;
    body.enable = false;
    body.setVelocity(0, 0);

    this.scene.tweens.add({
      targets: this,
      scaleX: 1.45,
      scaleY: 1.45,
      alpha: 0,
      duration: 210,
      ease: 'Cubic.easeOut',
      onComplete: () => {
        this.destroy();
      },
    });
  }
}
