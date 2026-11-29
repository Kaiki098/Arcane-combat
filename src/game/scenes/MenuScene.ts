import Phaser from 'phaser';
import { GAME_HEIGHT, GAME_WIDTH } from '../../config/constants';
import type { EventBus } from '../../systems/EventBus';
import type { CameraStatusEvent } from '../../types/vision';

export class MenuScene extends Phaser.Scene {
  private eventBus!: EventBus;
  private statusText!: Phaser.GameObjects.Text;
  private unsubscribeStatus: (() => void) | null = null;
  private onStartCameraRequest: (() => Promise<void>) | null = null;

  constructor() {
    super({ key: 'MenuScene' });
  }

  public create(): void {
    this.eventBus = this.registry.get('eventBus') as EventBus;
    this.onStartCameraRequest =
      (this.registry.get('requestCameraStart') as (() => Promise<void>) | undefined) ?? null;

    const cx = GAME_WIDTH / 2;
    const cy = GAME_HEIGHT / 2;

    this.drawBackground(cx, cy);

    this.add
      .text(cx, 128, 'ARCANE COMBAT', {
        fontFamily: '"Cinzel", Georgia, serif',
        fontSize: '64px',
        fontStyle: 'bold',
        color: '#f3ead3',
        stroke: '#3b240b',
        strokeThickness: 6,
      })
      .setOrigin(0.5);

    this.add
      .text(cx, 184, 'Conjurador Elemental por Visão Computacional', {
        fontFamily: '"Crimson Pro", Georgia, serif',
        fontSize: '24px',
        color: '#c9a24b',
      })
      .setOrigin(0.5);

    // Painel de grimório com os 3 gestos
    const grimoire = this.add.graphics();
    grimoire.fillStyle(0x140e24, 0.88);
    grimoire.fillRoundedRect(cx - 350, 235, 700, 175, 12);
    grimoire.lineStyle(2, 0xc9a24b, 0.8);
    grimoire.strokeRoundedRect(cx - 350, 235, 700, 175, 12);

    this.add
      .text(cx, 260, 'GRIMÓRIO TURBOTURN (ALTERNE GESTOS PARA COMBOS EM 1ª PESSOA)', {
        fontFamily: '"Cinzel", Georgia, serif',
        fontSize: '15px',
        color: '#c9a24b',
      })
      .setOrigin(0.5);

    const cards = [
      {
        x: cx - 220,
        title: 'FOGO',
        gesture: 'Mão Aberta',
        info: 'Forte vs Gelo • Gelo→Fogo Crítico',
        color: '#ff6b2b',
      },
      {
        x: cx,
        title: 'GELO',
        gesture: 'Punho Fechado',
        info: 'Forte vs Fogo • Reduz Ataque',
        color: '#48d1ff',
      },
      {
        x: cx + 220,
        title: 'RAIO',
        gesture: 'Dois Dedos',
        info: 'Atordoa • Gelo→Raio em Área',
        color: '#ffd54f',
      },
    ];

    for (const card of cards) {
      this.add
        .text(card.x, 305, card.title, {
          fontFamily: '"Cinzel", Georgia, serif',
          fontSize: '22px',
          fontStyle: 'bold',
          color: card.color,
        })
        .setOrigin(0.5);

      this.add
        .text(card.x, 338, card.gesture, {
          fontFamily: '"Crimson Pro", Georgia, serif',
          fontSize: '19px',
          color: '#f3ead3',
        })
        .setOrigin(0.5);

      this.add
        .text(card.x, 366, card.info, {
          fontFamily: '"Crimson Pro", Georgia, serif',
          fontSize: '15px',
          color: '#b7a98a',
        })
        .setOrigin(0.5);
    }

    // Botão Iniciar Partida
    const btnBg = this.add
      .rectangle(cx, 485, 320, 64, 0x2a1a45, 0.95)
      .setStrokeStyle(2.5, 0xc9a24b, 1)
      .setInteractive({ useHandCursor: true });

    const btnText = this.add
      .text(cx, 485, 'ENTRAR NA MASMORRA', {
        fontFamily: '"Cinzel", Georgia, serif',
        fontSize: '22px',
        fontStyle: 'bold',
        color: '#f3ead3',
      })
      .setOrigin(0.5);

    btnBg.on('pointerover', () => {
      btnBg.setFillStyle(0x412869, 1);
      btnText.setColor('#ffd54f');
    });

    btnBg.on('pointerout', () => {
      btnBg.setFillStyle(0x2a1a45, 0.95);
      btnText.setColor('#f3ead3');
    });

    btnBg.on('pointerdown', async () => {
      this.statusText.setText('Autorizando webcam e inicializando OpenCV + MediaPipe...');
      this.statusText.setColor('#ffd54f');
      try {
        if (this.onStartCameraRequest) {
          await this.onStartCameraRequest();
        }
        this.eventBus.emit('game:start', undefined);
        this.scene.start('DungeonScene');
      } catch (err) {
        const msg =
          err instanceof Error
            ? err.message
            : 'Não foi possível acessar a webcam. Verifique as permissões.';
        this.statusText.setText(msg);
        this.statusText.setColor('#ff8e9b');
      }
    });

    this.statusText = this.add
      .text(
        cx,
        560,
        'Ao iniciar, autorize o acesso à webcam. Todo o processamento ocorre localmente.',
        {
          fontFamily: '"Crimson Pro", Georgia, serif',
          fontSize: '18px',
          color: '#b7a98a',
          align: 'center',
          wordWrap: { width: 760 },
        },
      )
      .setOrigin(0.5);

    this.unsubscribeStatus = this.eventBus.on('vision:status', (evt: CameraStatusEvent) => {
      if (!this.statusText.active) return;
      if (evt.status === 'denied' || evt.status === 'error') {
        this.statusText.setText(evt.message ?? 'Erro ao inicializar a webcam.');
        this.statusText.setColor('#ff8e9b');
      }
    });

    this.events.once(Phaser.Scenes.Events.SHUTDOWN, () => {
      this.unsubscribeStatus?.();
      this.unsubscribeStatus = null;
    });
  }

  private drawBackground(cx: number, cy: number): void {
    const bg = this.add.graphics();
    bg.fillStyle(0x0d0919, 1);
    bg.fillRect(0, 0, GAME_WIDTH, GAME_HEIGHT);

    // Círculos rúnicos decorativos
    bg.lineStyle(1.5, 0xc9a24b, 0.16);
    bg.strokeCircle(cx, cy, 290);
    bg.strokeCircle(cx, cy, 220);
    bg.lineStyle(1, 0x6d4aff, 0.18);
    bg.strokeCircle(cx, cy, 360);
  }
}
