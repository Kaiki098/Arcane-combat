import Phaser from 'phaser';
import type { EventBus } from '../../systems/EventBus';

/**
 * Cena de espera enquanto a tela fullscreen HTML/CSS (#run-summary-screen) está ativa.
 * Garante o encerramento limpo da DungeonScene e coordena reinício ou retorno ao menu.
 */
export class GameOverScene extends Phaser.Scene {
  private unsubscribers: Array<() => void> = [];

  constructor() {
    super({ key: 'GameOverScene' });
  }

  public create(): void {
    const eventBus = this.registry.get('eventBus') as EventBus;
    this.cameras.main.setBackgroundColor('#100D1C');

    this.unsubscribers = [
      eventBus.on('game:restart', () => {
        this.scene.start('DungeonScene');
      }),
      eventBus.on('game:exit', () => {
        this.scene.start('MenuScene');
      }),
    ];

    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      for (const unsub of this.unsubscribers) {
        unsub();
      }
      this.unsubscribers = [];
    });
  }
}
