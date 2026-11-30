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
    bg.fillStyle(0x100d1c, 0.96);
    bg.fillRect(0, 0, GAME_WIDTH, GAME_HEIGHT);

    // Sombra dura + Painel pixel-art
    bg.fillStyle(0x07050e, 1);
    bg.fillRect(cx - 276, cy - 186, 560, 380);
    bg.fillStyle(0x211a35, 1);
    bg.fillRect(cx - 280, cy - 190, 560, 380);
    bg.lineStyle(2, 0x69517d, 1);
    bg.strokeRect(cx - 280, cy - 190, 560, 380);

    this.add
      .text(cx, cy - 125, 'FIM DA BATALHA', {
        fontFamily: '"Pixelify Sans", monospace',
        fontSize: '42px',
        fontStyle: 'bold',
        color: '#E04F5F',
        stroke: '#07050E',
        strokeThickness: 6,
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
        `Pontuação Final: ${score}\nInimigos Derrotados: ${defeated}\nAndar ${floor} · Sala ${room}`,
        {
          fontFamily: '"VT323", monospace',
          fontSize: '28px',
          color: '#FFF1D0',
          align: 'center',
          lineSpacing: 10,
        },
      )
      .setOrigin(0.5);

    this.add.rectangle(cx + 4, cy + 109, 290, 58, 0x07050e, 1);
    const retryBtn = this.add
      .rectangle(cx, cy + 105, 290, 58, 0x2b2143, 1)
      .setStrokeStyle(2, 0xf8cd72, 1)
      .setInteractive({ useHandCursor: true });

    const retryLabel = this.add
      .text(cx, cy + 105, 'JOGAR NOVAMENTE', {
        fontFamily: '"Pixelify Sans", monospace',
        fontSize: '20px',
        fontStyle: 'bold',
        color: '#F8CD72',
      })
      .setOrigin(0.5);

    retryBtn.on('pointerover', () => {
      retryBtn.setFillStyle(0x463655, 1);
      retryLabel.setColor('#FFF1D0');
    });

    retryBtn.on('pointerout', () => {
      retryBtn.setFillStyle(0x2b2143, 1);
      retryLabel.setColor('#F8CD72');
    });

    retryBtn.on('pointerdown', () => {
      eventBus.emit('game:restart', undefined);
      this.scene.start('DungeonScene');
    });
  }
}
