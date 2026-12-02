import Phaser from 'phaser';
import { BIOME_BACKDROPS } from '../../config/biomes';
import { CREATURE_SPRITES } from '../../config/creatures';
import { DUNGEON_SPRITE_ASSETS } from '../../config/dungeonAssets';
import { BGM_KEY } from '../audio/bgm';

/**
 * Carrega os sprites pixel-art e cenários oficiais baixados do Figma (Torre do Desatino)
 * e gera proceduralmente partículas e o Golem Neutro no mesmo estilo pixel-art.
 */
export class BootScene extends Phaser.Scene {
  constructor() {
    super({ key: 'BootScene' });
  }

  public preload(): void {
    this.load.svg('enemy-ice', `${import.meta.env.BASE_URL}sprites/enemy-ice.svg`, { width: 180, height: 153 });
    this.load.svg('enemy-fire', `${import.meta.env.BASE_URL}sprites/enemy-fire.svg`, { width: 180, height: 135 });

    for (const creature of CREATURE_SPRITES) {
      this.load.image(creature.key, `${import.meta.env.BASE_URL}sprites/creatures/${creature.file}`);
    }

    for (const backdrop of BIOME_BACKDROPS) {
      this.load.image(backdrop.key, `${import.meta.env.BASE_URL}assets/biomes/${backdrop.file}`);
    }

    for (const asset of DUNGEON_SPRITE_ASSETS) {
      this.load.image(asset.key, `${import.meta.env.BASE_URL}assets/dungeon/${asset.file}`);
    }

    this.load.audio(BGM_KEY, `${import.meta.env.BASE_URL}assets/audio/dungeon_4.mp3`);
  }

  public create(): void {
    this.createParticleTexture();
    this.createNeutralGolemTexture();

    this.scene.start('MenuScene');
  }

  private createParticleTexture(): void {
    const g = this.make.graphics({ x: 0, y: 0 });
    g.fillStyle(0xffffff, 1);
    g.fillRect(0, 0, 8, 8);
    g.generateTexture('particle', 8, 8);
    g.destroy();
  }

  private createNeutralGolemTexture(): void {
    const g = this.make.graphics({ x: 0, y: 0 });
    // Silhueta pixel-art de Golem de Pedra (168x144)
    g.fillStyle(0x463655, 1);
    g.fillRect(36, 12, 96, 24);
    g.fillRect(20, 36, 128, 72);
    g.fillRect(36, 108, 32, 26);
    g.fillRect(100, 108, 32, 26);

    g.fillStyle(0x69517d, 1);
    g.fillRect(42, 18, 84, 16);
    g.fillRect(28, 42, 112, 58);

    // Ombreiras e runa central
    g.fillStyle(0xc1afd0, 1);
    g.fillRect(14, 42, 18, 36);
    g.fillRect(136, 42, 18, 36);

    // Olhos e fenda
    g.fillStyle(0xf8cd72, 1);
    g.fillRect(54, 54, 16, 14);
    g.fillRect(98, 54, 16, 14);
    g.fillStyle(0x100d1c, 1);
    g.fillRect(62, 82, 44, 8);

    g.generateTexture('enemy-neutral', 168, 144);
    g.destroy();
  }
}
