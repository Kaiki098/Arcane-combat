import Phaser from 'phaser';
import { GAME_HEIGHT, GAME_WIDTH } from '../../config/constants';
import type { EventBus } from '../../systems/EventBus';
import type { GameStateSnapshot } from '../../types/game';

export class GameOverScene extends Phaser.Scene {
  private finalSnapshot: GameStateSnapshot | null = null;

  constructor() {
    super({ key: 'GameOverScene' });
  }

  public init(data?: GameStateSnapshot): void {
    this.finalSnapshot = data ?? null;
  }

  public create(): void {
    const eventBus = this.registry.get('eventBus') as EventBus;
    const cx = GAME_WIDTH / 2;
    const cy = GAME_HEIGHT / 2;

    const bg = this.add.graphics();
    bg.fillStyle(0x0b0714, 0.96);
    bg.fillRect(0, 0, GAME_WIDTH, GAME_HEIGHT);

    bg.fillStyle(0x160f26, 0.95);
    bg.fillRoundedRect(cx - 280, cy - 190, 560, 380, 14);
    bg.lineStyle(2.5, 0xc9a24b, 0.9);
    bg.strokeRoundedRect(cx - 280, cy - 190, 560, 380, 14);

    this.add
      .text(cx, cy - 125, 'FIM DA BATALHA', {
        fontFamily: '"Cinzel", Georgia, serif',
        fontSize: '44px',
        fontStyle: 'bold',
        color: '#e04f5f',
        stroke: '#1b0912',
        strokeThickness: 5,
      })
      .setOrigin(0.5);

    const score = this.finalSnapshot?.score ?? 0;
    const floor = this.finalSnapshot?.floor ?? 1;
    const room = this.finalSnapshot?.roomNumber ?? 1;
    const defeated = this.finalSnapshot?.enemiesDefeated ?? 0;

    this.add
      .text(
        cx,
        cy - 25,
        `Pontuação Final: ${score}\nInimigos Derrotados: ${defeated}\nAndar ${floor} • Sala ${room}`,
        {
          fontFamily: '"Crimson Pro", Georgia, serif',
          fontSize: '26px',
          color: '#f3ead3',
          align: 'center',
          lineSpacing: 10,
        },
      )
      .setOrigin(0.5);

    const retryBtn = this.add
      .rectangle(cx, cy + 105, 290, 58, 0x2a1a45, 1)
      .setStrokeStyle(2, 0xc9a24b, 1)
      .setInteractive({ useHandCursor: true });

    const retryLabel = this.add
      .text(cx, cy + 105, 'JOGAR NOVAMENTE', {
        fontFamily: '"Cinzel", Georgia, serif',
        fontSize: '22px',
        fontStyle: 'bold',
        color: '#f3ead3',
      })
      .setOrigin(0.5);

    retryBtn.on('pointerover', () => {
      retryBtn.setFillStyle(0x412869, 1);
      retryLabel.setColor('#ffd54f');
    });

    retryBtn.on('pointerout', () => {
      retryBtn.setFillStyle(0x2a1a45, 1);
      retryLabel.setColor('#f3ead3');
    });

    retryBtn.on('pointerdown', () => {
      eventBus.emit('game:restart', undefined);
      this.scene.start('DungeonScene');
    });
  }
}
