import Phaser from 'phaser';
import { SPELL_DEFINITIONS } from '../../config/spells';
import type { SpellElement } from '../../types/game';

export class SpellProjectile extends Phaser.Physics.Arcade.Image {
  public readonly element: SpellElement;

  constructor(
    scene: Phaser.Scene,
    x: number,
    y: number,
    element: SpellElement,
    dirX: number,
    dirY: number,
  ) {
    super(scene, x, y, `spell-${element}`);
    this.element = element;

    scene.add.existing(this);
    scene.physics.add.existing(this);

    const def = SPELL_DEFINITIONS[element];
    const len = Math.hypot(dirX, dirY) || 1;
    const vx = (dirX / len) * def.projectileSpeed;
    const vy = (dirY / len) * def.projectileSpeed;

    this.setRotation(Math.atan2(vy, vx));
    const body = this.body as Phaser.Physics.Arcade.Body;
    body.setCircle(11, this.width / 2 - 11, this.height / 2 - 11);
    body.setVelocity(vx, vy);
  }

  public isOutOfBounds(width: number, height: number, margin = 60): boolean {
    return (
      this.x < -margin ||
      this.x > width + margin ||
      this.y < -margin ||
      this.y > height + margin
    );
  }
}
