import Phaser from 'phaser';
import { PLAYER_CONFIG } from '../../config/constants';
import { SPELL_DEFINITIONS } from '../../config/spells';
import type { SpellElement } from '../../types/game';

export class Player extends Phaser.GameObjects.Container {
  private readonly auraCircle: Phaser.GameObjects.Arc;
  private readonly sprite: Phaser.GameObjects.Image;
  private readonly staffTip: Phaser.GameObjects.Arc;
  private lastHitTimeMs = -Infinity;

  constructor(scene: Phaser.Scene, x: number, y: number) {
    super(scene, x, y);

    this.auraCircle = scene.add.circle(0, 0, PLAYER_CONFIG.RADIUS + 10, 0xc9a24b, 0.16);
    this.auraCircle.setStrokeStyle(2, 0xc9a24b, 0.65);

    this.sprite = scene.add.image(0, 0, 'wizard');
    this.staffTip = scene.add.circle(24, 0, 5, 0xffd54f, 0.95);

    this.add([this.auraCircle, this.sprite, this.staffTip]);
    scene.add.existing(this);

    scene.physics.add.existing(this);
    const body = this.body as Phaser.Physics.Arcade.Body;
    body.setCircle(PLAYER_CONFIG.RADIUS, -PLAYER_CONFIG.RADIUS, -PLAYER_CONFIG.RADIUS);
    body.setImmovable(true);
  }

  public aimAt(targetX: number, targetY: number): void {
    const angle = Phaser.Math.Angle.Between(this.x, this.y, targetX, targetY);
    this.sprite.setRotation(angle);
    this.staffTip.setPosition(Math.cos(angle) * 26, Math.sin(angle) * 26);
  }

  public setActiveSpell(spell: SpellElement | null): void {
    if (!spell) {
      this.auraCircle.setFillStyle(0xc9a24b, 0.12);
      this.auraCircle.setStrokeStyle(2, 0xc9a24b, 0.5);
      this.staffTip.setFillStyle(0xf3ead3, 0.7);
      return;
    }

    const def = SPELL_DEFINITIONS[spell];
    this.auraCircle.setFillStyle(def.colorHex, 0.22);
    this.auraCircle.setStrokeStyle(2.5, def.colorHex, 0.9);
    this.staffTip.setFillStyle(def.colorHex, 1);
  }

  public playCastPulse(): void {
    this.scene.tweens.add({
      targets: this.auraCircle,
      scaleX: 1.25,
      scaleY: 1.25,
      duration: 90,
      yoyo: true,
      ease: 'Quad.easeOut',
    });
  }

  public canTakeContactDamage(nowMs: number): boolean {
    return nowMs - this.lastHitTimeMs >= PLAYER_CONFIG.INVULNERABILITY_MS;
  }

  public markDamaged(nowMs: number): void {
    this.lastHitTimeMs = nowMs;
    this.sprite.setTint(0xff5252);
    this.scene.time.delayedCall(180, () => {
      if (this.active) {
        this.sprite.clearTint();
      }
    });
  }
}
