import Phaser from 'phaser';
import type { EnemyArchetype, EnemyElement, StatusEffect } from '../../types/game';

export class DungeonEnemy extends Phaser.GameObjects.Container {
  public readonly element: EnemyElement;
  public readonly archetype: EnemyArchetype;
  public hp: number;
  public readonly maxHp: number;
  public readonly attackDamage: number;
  public readonly isBoss: boolean;

  private readonly baseY: number;
  private readonly sprite: Phaser.GameObjects.Image;
  private readonly targetRing: Phaser.GameObjects.Arc;
  private readonly hpBg: Phaser.GameObjects.Rectangle;
  private readonly hpFill: Phaser.GameObjects.Rectangle;
  private readonly intentText: Phaser.GameObjects.Text;
  private readonly statusText: Phaser.GameObjects.Text;

  private statusType: 'slow' | 'stun' | null = null;
  private isDying = false;

  constructor(
    scene: Phaser.Scene,
    x: number,
    y: number,
    archetype: EnemyArchetype,
    scaledHp: number,
    attackDamage: number,
    isBoss: boolean,
  ) {
    super(scene, x, y);

    this.baseY = y;
    this.element = archetype.element;
    this.archetype = archetype;
    this.hp = scaledHp;
    this.maxHp = scaledHp;
    this.attackDamage = attackDamage;
    this.isBoss = isBoss;

    const scale = isBoss ? 2.85 : 2.15;

    this.targetRing = scene.add.circle(0, 12, isBoss ? 72 : 54, 0xc9a24b, 0.08);
    this.targetRing.setStrokeStyle(2.5, 0xc9a24b, 0.0);

    this.sprite = scene.add.image(0, 0, `enemy-${archetype.element}`).setScale(scale);

    const nameText = scene.add
      .text(0, isBoss ? -112 : -88, isBoss ? `★ ${archetype.name}` : archetype.name, {
        fontFamily: '"Cinzel", Georgia, serif',
        fontSize: isBoss ? '16px' : '14px',
        fontStyle: 'bold',
        color: isBoss ? '#ffd54f' : '#f3ead3',
        stroke: '#0b0914',
        strokeThickness: 4,
      })
      .setOrigin(0.5);

    const barWidth = isBoss ? 140 : 108;
    const barY = isBoss ? -90 : -68;
    this.hpBg = scene.add.rectangle(0, barY, barWidth, 10, 0x0b0914, 0.9);
    this.hpBg.setStrokeStyle(1.5, 0xc9a24b, 0.8);

    this.hpFill = scene.add
      .rectangle(-barWidth / 2, barY, barWidth, 8, archetype.colorHex, 1)
      .setOrigin(0, 0.5);

    this.intentText = scene.add
      .text(0, isBoss ? 92 : 74, `⚔️ Ataque: ${attackDamage}`, {
        fontFamily: '"Crimson Pro", Georgia, serif',
        fontSize: '17px',
        fontStyle: 'bold',
        color: '#fca5a5',
        stroke: '#0b0914',
        strokeThickness: 3,
      })
      .setOrigin(0.5);

    this.statusText = scene.add
      .text(0, isBoss ? 114 : 94, '', {
        fontFamily: '"Cinzel", Georgia, serif',
        fontSize: '13px',
        fontStyle: 'bold',
        color: '#48d1ff',
        stroke: '#0b0914',
        strokeThickness: 3,
      })
      .setOrigin(0.5);

    this.add([
      this.targetRing,
      this.sprite,
      nameText,
      this.hpBg,
      this.hpFill,
      this.intentText,
      this.statusText,
    ]);
    scene.add.existing(this);

    // Leve flutuação idle em primeira pessoa
    scene.tweens.add({
      targets: this.sprite,
      y: -6,
      duration: 1200 + Math.random() * 400,
      yoyo: true,
      repeat: -1,
      ease: 'Sine.easeInOut',
    });
  }

  public isAlive(): boolean {
    return !this.isDying && this.active && this.hp > 0;
  }

  public setFocused(focused: boolean): void {
    this.targetRing.setStrokeStyle(2.5, 0xffd54f, focused ? 0.9 : 0);
    this.targetRing.setFillStyle(0xc9a24b, focused ? 0.14 : 0.04);
  }

  public applyStatusEffect(effect: StatusEffect): void {
    if (this.statusType === 'stun' && effect.type === 'slow') {
      return;
    }

    this.statusType = effect.type;

    if (effect.type === 'slow') {
      this.sprite.setTint(0x9be7ff);
      this.statusText.setText('❄️ CONGELADO (-35% Dano)');
      this.statusText.setColor('#48d1ff');
      const reduced = Math.max(1, Math.round(this.attackDamage * 0.65));
      this.intentText.setText(`⚔️ Ataque: ${reduced}`);
    } else if (effect.type === 'stun') {
      this.sprite.setTint(0xfff176);
      this.statusText.setText('⚡ ATORDOADO (Sem Ataque)');
      this.statusText.setColor('#ffd54f');
      this.intentText.setText('⚔️ Atordoado');
    }
  }

  public getEffectiveAttackDamage(): number {
    if (this.statusType === 'stun') return 0;
    if (this.statusType === 'slow') return Math.max(1, Math.round(this.attackDamage * 0.65));
    return this.attackDamage;
  }

  /** O inimigo está sob efeito de slow (congelado)? */
  public isSlowed(): boolean {
    return this.statusType === 'slow';
  }

  public clearTurnStatus(): void {
    this.statusType = null;
    this.sprite.setTintMode(Phaser.TintModes.MULTIPLY);
    this.sprite.clearTint();
    this.statusText.setText('');
    this.intentText.setText(`⚔️ Ataque: ${this.attackDamage}`);
  }

  public playAttackLunge(onImpact: () => void, onComplete: () => void): void {
    this.scene.tweens.add({
      targets: this,
      scaleX: 1.24,
      scaleY: 1.24,
      y: this.baseY + 34,
      duration: 180,
      ease: 'Cubic.easeIn',
      onComplete: () => {
        onImpact();
        this.scene.tweens.add({
          targets: this,
          scaleX: 1,
          scaleY: 1,
          y: this.baseY,
          duration: 220,
          ease: 'Cubic.easeOut',
          onComplete,
        });
      },
    });
  }

  public takeDamage(amount: number): boolean {
    if (this.isDying) return false;

    this.hp = Math.max(0, this.hp - amount);
    const ratio = this.hp / this.maxHp;
    this.hpFill.setScale(Math.max(0, ratio), 1);

    // Hit flash (Phaser 4) + recuo
    this.sprite.setTint(0xffffff);
    this.sprite.setTintMode(Phaser.TintModes.FILL);
    this.scene.tweens.add({
      targets: this,
      x: this.x + Phaser.Math.Between(-8, 8),
      duration: 60,
      yoyo: true,
    });

    this.scene.time.delayedCall(95, () => {
      if (!this.active || this.isDying) return;
      this.sprite.setTintMode(Phaser.TintModes.MULTIPLY);
      if (this.statusType === 'slow') {
        this.sprite.setTint(0x9be7ff);
      } else if (this.statusType === 'stun') {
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
    this.scene.tweens.add({
      targets: this,
      scaleX: 1.4,
      scaleY: 1.4,
      alpha: 0,
      duration: 260,
      ease: 'Cubic.easeOut',
      onComplete: () => this.destroy(),
    });
  }
}
