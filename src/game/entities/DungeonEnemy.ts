import Phaser from 'phaser';
import type { EnemyArchetype, EnemyElement, StatusEffect } from '../../types/game';

const ELEMENT_HEX: Record<EnemyElement, number> = {
  ice: 0x88dcf2,
  fire: 0xff9466,
  neutral: 0xc1afd0,
};

const ELEMENT_CSS: Record<EnemyElement, string> = {
  ice: '#88DCF2',
  fire: '#FF9466',
  neutral: '#C1AFD0',
};

export class DungeonEnemy extends Phaser.GameObjects.Container {
  public readonly element: EnemyElement;
  public readonly archetype: EnemyArchetype;
  public hp: number;
  public readonly maxHp: number;
  public readonly attackDamage: number;
  public readonly isBoss: boolean;

  private readonly baseY: number;
  private readonly sprite: Phaser.GameObjects.Image;
  private readonly targetFrame: Phaser.GameObjects.Rectangle;
  private readonly hpBg: Phaser.GameObjects.Rectangle;
  private readonly hpFill: Phaser.GameObjects.Rectangle;
  private readonly intentBg: Phaser.GameObjects.Rectangle;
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

    const hexColor = ELEMENT_HEX[archetype.element];
    const cssColor = ELEMENT_CSS[archetype.element];
    const textureKey =
      archetype.spriteKey && scene.textures.exists(archetype.spriteKey)
        ? archetype.spriteKey
        : `enemy-${archetype.element}`;

    this.targetFrame = scene.add.rectangle(0, 6, isBoss ? 228 : 192, isBoss ? 196 : 164, hexColor, 0);
    this.targetFrame.setStrokeStyle(2, 0xf8cd72, 0);

    this.sprite = scene.add.image(0, 12, textureKey);
    const targetHeight = isBoss ? 176 : 142;
    const scale = this.sprite.height > 0 ? targetHeight / this.sprite.height : isBoss ? 1.18 : 0.95;
    this.sprite.setScale(scale);

    // Sombra de contato em pixels (referência do Figma #13:92144)
    const shadowY = 12 + Math.round(targetHeight * 0.44);
    const shadowOuterW = isBoss ? 186 : 134;
    const shadowOuter = scene.add.rectangle(0, shadowY, shadowOuterW, 18, 0x0b0716, 0.52);
    const shadowInner = scene.add.rectangle(0, shadowY, Math.round(shadowOuterW * 0.72), 10, 0x07040f, 0.72);

    const nameText = scene.add
      .text(
        0,
        isBoss ? -128 : -112,
        isBoss ? `★ ${archetype.name.toUpperCase()}` : archetype.name.toUpperCase(),
        {
          fontFamily: '"Pixelify Sans", monospace',
          fontSize: isBoss ? '20px' : '18px',
          fontStyle: 'bold',
          color: cssColor,
          stroke: '#07050E',
          strokeThickness: 4,
        },
      )
      .setOrigin(0.5);

    const barWidth = isBoss ? 200 : 180;
    const barY = isBoss ? -100 : -86;
    this.hpBg = scene.add.rectangle(0, barY, barWidth, 10, 0x100d1c, 1);
    this.hpBg.setStrokeStyle(1, 0x463655, 1);

    this.hpFill = scene.add
      .rectangle(-barWidth / 2, barY, barWidth, 8, hexColor, 1)
      .setOrigin(0, 0.5);

    const intentY = isBoss ? 124 : 110;
    this.intentBg = scene.add.rectangle(0, intentY, 152, 32, 0x2b2143, 1);
    this.intentBg.setStrokeStyle(2, hexColor, 1);

    this.intentText = scene.add
      .text(0, intentY, `ATAQUE: ${attackDamage}`, {
        fontFamily: '"Pixelify Sans", monospace',
        fontSize: '15px',
        fontStyle: 'bold',
        color: cssColor,
      })
      .setOrigin(0.5);

    this.statusText = scene.add
      .text(0, intentY + 26, '', {
        fontFamily: '"Pixelify Sans", monospace',
        fontSize: '13px',
        fontStyle: 'bold',
        color: '#88DCF2',
        stroke: '#07050E',
        strokeThickness: 3,
      })
      .setOrigin(0.5);

    this.add([
      this.targetFrame,
      shadowOuter,
      shadowInner,
      this.sprite,
      nameText,
      this.hpBg,
      this.hpFill,
      this.intentBg,
      this.intentText,
      this.statusText,
    ]);
    scene.add.existing(this);

    // Leve flutuação idle em primeira pessoa
    scene.tweens.add({
      targets: this.sprite,
      y: 6,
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
    this.targetFrame.setStrokeStyle(2, 0xf8cd72, focused ? 0.55 : 0);
  }

  public applyStatusEffect(effect: StatusEffect): void {
    if (this.statusType === 'stun' && effect.type === 'slow') {
      return;
    }

    this.statusType = effect.type;

    if (effect.type === 'slow') {
      this.sprite.setTint(0x88dcf2);
      this.statusText.setText('❄️ CONGELADO (-35% Dano)');
      this.statusText.setColor('#88DCF2');
      const reduced = Math.max(1, Math.round(this.attackDamage * 0.65));
      this.intentText.setText(`ATAQUE: ${reduced}`);
    } else if (effect.type === 'stun') {
      this.sprite.setTint(0xf8cd72);
      this.statusText.setText('⚡ ATORDOADO (Sem Ataque)');
      this.statusText.setColor('#F8CD72');
      this.intentText.setText('ATORDOADO');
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
    this.intentText.setText(`ATAQUE: ${this.attackDamage}`);
  }

  public playAttackLunge(onImpact: () => void, onComplete: () => void): void {
    this.scene.tweens.add({
      targets: this,
      scaleX: 1.2,
      scaleY: 1.2,
      y: this.baseY + 28,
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
        this.sprite.setTint(0x88dcf2);
      } else if (this.statusType === 'stun') {
        this.sprite.setTint(0xf8cd72);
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
      scaleX: 1.35,
      scaleY: 1.35,
      alpha: 0,
      duration: 240,
      ease: 'Cubic.easeOut',
      onComplete: () => this.destroy(),
    });
  }
}
