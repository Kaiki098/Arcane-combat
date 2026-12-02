import Phaser from 'phaser';
import { GAME_HEIGHT, GAME_WIDTH } from '../../config/constants';
import { DUNGEON_CONFIG } from '../../systems/DungeonSystem';
import type { EventBus } from '../../systems/EventBus';
import { PROFILE_CONFIG } from '../../systems/ProfileStore';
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

    const isVictory = this.finalSnapshot?.runOutcome === 'victory';
    const score = this.finalSnapshot?.score ?? 0;
    const floor = this.finalSnapshot?.floor ?? 1;
    const totalFloors = this.finalSnapshot?.totalFloors ?? DUNGEON_CONFIG.TOTAL_FLOORS;
    const room = this.finalSnapshot?.roomNumber ?? 1;
    const totalRooms = this.finalSnapshot?.totalRoomsInFloor ?? DUNGEON_CONFIG.ROOMS_PER_FLOOR;
    const defeated = this.finalSnapshot?.enemiesDefeated ?? 0;

    const bg = this.add.graphics();
    bg.fillStyle(0x100d1c, 0.96);
    bg.fillRect(0, 0, GAME_WIDTH, GAME_HEIGHT);

    // Sombra dura + Painel pixel-art
    const panelW = 620;
    const panelH = 420;
    const left = cx - panelW / 2;
    const top = cy - panelH / 2;
    bg.fillStyle(0x07050e, 1);
    bg.fillRect(left + 6, top + 6, panelW, panelH);
    bg.fillStyle(isVictory ? 0x1b1d36 : 0x211a35, 1);
    bg.fillRect(left, top, panelW, panelH);
    bg.lineStyle(3, isVictory ? 0xf8cd72 : 0x69517d, 1);
    bg.strokeRect(left, top, panelW, panelH);

    this.add
      .text(cx, cy - 150, isVictory ? 'TORRE CONQUISTADA!' : 'FIM DA BATALHA', {
        fontFamily: '"Pixelify Sans", monospace',
        fontSize: '40px',
        fontStyle: 'bold',
        color: isVictory ? '#68F2B8' : '#E04F5F',
        stroke: '#07050E',
        strokeThickness: 6,
      })
      .setOrigin(0.5);

    if (isVictory) {
      this.add
        .text(cx, cy - 102, 'Você derrotou os 3 Guardiões da Torre do Desatino!', {
          fontFamily: '"VT323", monospace',
          fontSize: '24px',
          color: '#F8CD72',
          stroke: '#07050E',
          strokeThickness: 3,
        })
        .setOrigin(0.5);
    }

    const summaryText = isVictory
      ? `Pontuação Final: ${score}\nInimigos Derrotados: ${defeated}\nAndares Concluídos: ${totalFloors} / ${totalFloors}\nRecompensa: +${PROFILE_CONFIG.XP_PER_VICTORY} XP`
      : `Pontuação Final: ${score}\nInimigos Derrotados: ${defeated}\nAndar ${floor}/${totalFloors} · Sala ${room}/${totalRooms}`;

    this.add
      .text(cx, isVictory ? cy - 8 : cy - 28, summaryText, {
        fontFamily: '"VT323", monospace',
        fontSize: '28px',
        color: '#FFF1D0',
        align: 'center',
        lineSpacing: 8,
      })
      .setOrigin(0.5);

    // Botão principal: Nova Expedição / Jogar Novamente
    this.createActionButton(
      cx - 140,
      cy + 132,
      250,
      54,
      isVictory ? 'NOVA EXPEDIÇÃO' : 'JOGAR NOVAMENTE',
      isVictory ? 0x68f2b8 : 0xf8cd72,
      isVictory ? '#68F2B8' : '#F8CD72',
      () => {
        eventBus.emit('game:restart', undefined);
        this.scene.start('DungeonScene');
      },
    );

    // Botão secundário: Voltar ao Santuário
    this.createActionButton(
      cx + 140,
      cy + 132,
      250,
      54,
      'VOLTAR AO SANTUÁRIO',
      0xc9a24b,
      '#FFF1D0',
      () => {
        eventBus.emit('game:exit', undefined);
        this.scene.start('MenuScene');
      },
    );
  }

  private createActionButton(
    x: number,
    y: number,
    width: number,
    height: number,
    label: string,
    borderHex: number,
    textColor: string,
    onClick: () => void,
  ): void {
    this.add.rectangle(x + 4, y + 4, width, height, 0x07050e, 1);
    const btn = this.add
      .rectangle(x, y, width, height, 0x2b2143, 1)
      .setStrokeStyle(2, borderHex, 1)
      .setInteractive({ useHandCursor: true });

    const btnText = this.add
      .text(x, y, label, {
        fontFamily: '"Pixelify Sans", monospace',
        fontSize: '18px',
        fontStyle: 'bold',
        color: textColor,
      })
      .setOrigin(0.5);

    btn.on('pointerover', () => {
      btn.setFillStyle(0x463655, 1);
      btnText.setColor('#FFF1D0');
    });

    btn.on('pointerout', () => {
      btn.setFillStyle(0x2b2143, 1);
      btnText.setColor(textColor);
    });

    btn.on('pointerdown', onClick);
  }
}
