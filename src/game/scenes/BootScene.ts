import Phaser from 'phaser';

/**
 * Gera proceduralmente as texturas medievais do MVP (partículas e inimigos),
 * garantindo identidade visual sem depender de arquivos de imagem externos.
 */
export class BootScene extends Phaser.Scene {
  constructor() {
    super({ key: 'BootScene' });
  }

  public create(): void {
    this.createParticleTexture();
    this.createEnemyTextures();

    this.scene.start('MenuScene');
  }

  private createParticleTexture(): void {
    const g = this.make.graphics({ x: 0, y: 0 });
    g.fillStyle(0xffffff, 1);
    g.fillCircle(6, 6, 5);
    g.generateTexture('particle', 12, 12);
    g.destroy();
  }

  private createEnemyTextures(): void {
    // Inimigo de Gelo (Espectro Glacial)
    const ice = this.make.graphics({ x: 0, y: 0 });
    ice.fillStyle(0x0ea5e9, 0.35);
    ice.fillCircle(28, 28, 25);
    ice.fillStyle(0x38bdf8, 1);
    ice.fillPoints(
      [
        new Phaser.Math.Vector2(28, 4),
        new Phaser.Math.Vector2(48, 22),
        new Phaser.Math.Vector2(40, 50),
        new Phaser.Math.Vector2(16, 50),
        new Phaser.Math.Vector2(8, 22),
      ],
      true,
    );
    ice.lineStyle(2, 0xe0f2fe, 1);
    ice.strokeCircle(28, 28, 13);
    ice.fillStyle(0x0b0914, 1);
    ice.fillCircle(22, 24, 3);
    ice.fillCircle(34, 24, 3);
    ice.generateTexture('enemy-ice', 56, 56);
    ice.destroy();

    // Inimigo de Fogo (Ígneo Abissal)
    const fire = this.make.graphics({ x: 0, y: 0 });
    fire.fillStyle(0xdc2626, 0.35);
    fire.fillCircle(28, 28, 25);
    fire.fillStyle(0xf97316, 1);
    fire.fillCircle(28, 30, 18);
    fire.fillStyle(0xef4444, 1);
    fire.fillTriangle(12, 22, 20, 4, 26, 20);
    fire.fillTriangle(30, 20, 38, 4, 44, 22);
    fire.fillStyle(0xfef08a, 1);
    fire.fillCircle(22, 28, 3.5);
    fire.fillCircle(34, 28, 3.5);
    fire.generateTexture('enemy-fire', 56, 56);
    fire.destroy();

    // Inimigo Neutro (Golem de Pedra)
    const neutral = this.make.graphics({ x: 0, y: 0 });
    neutral.fillStyle(0x475569, 1);
    neutral.fillRoundedRect(6, 8, 44, 40, 10);
    neutral.lineStyle(3, 0x94a3b8, 1);
    neutral.strokeRoundedRect(6, 8, 44, 40, 10);
    neutral.fillStyle(0xc9a24b, 1);
    neutral.fillCircle(21, 25, 3.5);
    neutral.fillCircle(35, 25, 3.5);
    neutral.lineStyle(2, 0xcbd5e1, 0.8);
    neutral.lineBetween(18, 36, 38, 36);
    neutral.generateTexture('enemy-neutral', 56, 56);
    neutral.destroy();
  }
}
