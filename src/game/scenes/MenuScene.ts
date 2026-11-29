import Phaser from 'phaser';
import { GAME_HEIGHT, GAME_WIDTH } from '../../config/constants';
import type { EventBus } from '../../systems/EventBus';
import type { GrimoireStore } from '../../systems/GrimoireStore';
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

    // Painel "Como jogar" (sem revelar receitas: elas são descobertas jogando)
    const guide = this.add.graphics();
    guide.fillStyle(0x140e24, 0.88);
    guide.fillRoundedRect(cx - 380, 235, 760, 175, 12);
    guide.lineStyle(2, 0xc9a24b, 0.8);
    guide.strokeRoundedRect(cx - 380, 235, 760, 175, 12);

    this.add
      .text(cx, 260, 'COMO CONJURAR — COMBINE SELOS PARA CRIAR MAGIAS', {
        fontFamily: '"Cinzel", Georgia, serif',
        fontSize: '15px',
        color: '#c9a24b',
      })
      .setOrigin(0.5);

    const cards = [
      {
        x: cx - 250,
        title: '☝️ SELOS',
        gesture: 'Cada gesto é um elemento',
        info: 'O Fogo já é seu; aprenda mais ao progredir',
        color: '#ff6b2b',
      },
      {
        x: cx,
        title: '🖐️ LANÇAR',
        gesture: 'Mão aberta libera a magia',
        info: 'Quanto mais rápido, maior o dano',
        color: '#ffd54f',
      },
      {
        x: cx + 250,
        title: '✊ REINICIAR',
        gesture: 'Punho recomeça a criação',
        info: 'A combinação define a magia: descubra!',
        color: '#48d1ff',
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

    const grimoire = this.registry.get('grimoire') as GrimoireStore | undefined;
    if (grimoire) {
      this.add
        .text(
          cx,
          432,
          `Receitas descobertas: ${grimoire.getDiscoveredCount()} / ${grimoire.getTotalCount()}   •   Grimório: tecla G`,
          {
            fontFamily: '"Crimson Pro", Georgia, serif',
            fontSize: '17px',
            color: '#c9a24b',
          },
        )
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
