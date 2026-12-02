import Phaser from 'phaser';
import type { EventBus } from '../../systems/EventBus';
import { ensureBackgroundMusic } from '../audio/bgm';

/**
 * Cena de espera enquanto a tela inicial HTML/CSS (#start-screen) está ativa.
 * Ao receber 'game:start' via EventBus, inicia a DungeonScene.
 */
export class MenuScene extends Phaser.Scene {
  private unsubscribeStart: (() => void) | null = null;

  constructor() {
    super({ key: 'MenuScene' });
  }

  public create(): void {
    const eventBus = this.registry.get('eventBus') as EventBus;
    this.cameras.main.setBackgroundColor('#100D1C');
    ensureBackgroundMusic(this);

    this.unsubscribeStart = eventBus.on('game:start', () => {
      this.scene.start('DungeonScene');
    });

    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.unsubscribeStart?.();
      this.unsubscribeStart = null;
    });
  }
}
