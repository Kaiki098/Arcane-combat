import Phaser from 'phaser';

/**
 * Gera proceduralmente todas as texturas medievais e partículas do MVP,
 * garantindo identidade visual forte sem depender de arquivos de imagem externos.
 */
export class BootScene extends Phaser.Scene {
  constructor() {
    super({ key: 'BootScene' });
  }

  public create(): void {
    this.createParticleTexture();
    this.createWizardTexture();
    this.createReticleTexture();
    this.createSpellTextures();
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

  private createWizardTexture(): void {
    const g = this.make.graphics({ x: 0, y: 0 });
    // Manto arcano
    g.fillStyle(0x2d1b4e, 1);
    g.fillCircle(32, 32, 24);
    g.lineStyle(3, 0xc9a24b, 1);
    g.strokeCircle(32, 32, 24);
    // Capuz e runa interna
    g.fillStyle(0x4c2a85, 1);
    g.fillCircle(32, 32, 14);
    g.lineStyle(2, 0xf3ead3, 0.85);
    g.strokeCircle(32, 32, 10);
    // Cajado apontando para a direita (ângulo 0)
    g.lineStyle(4, 0x8b5a2b, 1);
    g.lineBetween(34, 32, 58, 32);
    g.fillStyle(0xffd54f, 1);
    g.fillCircle(58, 32, 5);

    g.generateTexture('wizard', 64, 64);
    g.destroy();
  }

  private createReticleTexture(): void {
    const g = this.make.graphics({ x: 0, y: 0 });
    g.lineStyle(2.5, 0xffffff, 0.95);
    g.strokeCircle(28, 28, 18);
    g.lineStyle(1.5, 0xffffff, 0.7);
    g.strokeCircle(28, 28, 10);
    g.lineBetween(28, 2, 28, 13);
    g.lineBetween(28, 43, 28, 54);
    g.lineBetween(2, 28, 13, 28);
    g.lineBetween(43, 28, 54, 28);
    g.fillStyle(0xffffff, 1);
    g.fillCircle(28, 28, 3);
    g.generateTexture('reticle', 56, 56);
    g.destroy();
  }

  private createSpellTextures(): void {
    // Fogo: bola flamejante
    const fire = this.make.graphics({ x: 0, y: 0 });
    fire.fillStyle(0xff3d00, 0.45);
    fire.fillCircle(16, 16, 15);
    fire.fillStyle(0xff6b2b, 1);
    fire.fillCircle(18, 16, 10);
    fire.fillStyle(0xfff176, 1);
    fire.fillCircle(20, 16, 5);
    fire.generateTexture('spell-fire', 32, 32);
    fire.destroy();

    // Gelo: cristal pontiagudo
    const ice = this.make.graphics({ x: 0, y: 0 });
    const iceCrystalPoints = [
      new Phaser.Math.Vector2(30, 16),
      new Phaser.Math.Vector2(16, 6),
      new Phaser.Math.Vector2(4, 16),
      new Phaser.Math.Vector2(16, 26),
    ];
    ice.fillStyle(0x0284c7, 0.5);
    ice.fillCircle(16, 16, 14);
    ice.fillStyle(0x48d1ff, 1);
    ice.fillPoints(iceCrystalPoints, true);
    ice.lineStyle(2, 0xe0f2fe, 1);
    ice.strokePoints(iceCrystalPoints, true);
    ice.generateTexture('spell-ice', 32, 32);
    ice.destroy();

    // Raio: lança elétrica
    const bolt = this.make.graphics({ x: 0, y: 0 });
    bolt.lineStyle(5, 0xffd54f, 0.45);
    bolt.beginPath();
    bolt.moveTo(2, 16);
    bolt.lineTo(12, 9);
    bolt.lineTo(18, 22);
    bolt.lineTo(30, 14);
    bolt.strokePath();
    bolt.lineStyle(2.5, 0xffffff, 1);
    bolt.beginPath();
    bolt.moveTo(2, 16);
    bolt.lineTo(12, 9);
    bolt.lineTo(18, 22);
    bolt.lineTo(30, 14);
    bolt.strokePath();
    bolt.generateTexture('spell-lightning', 32, 32);
    bolt.destroy();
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
