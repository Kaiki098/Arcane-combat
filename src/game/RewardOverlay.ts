import Phaser from 'phaser';
import { GAME_HEIGHT, GAME_WIDTH } from '../config/constants';
import { SEAL_DEFINITIONS, gestureToSeal } from '../config/seals';
import type { RewardCard } from '../systems/ProgressionSystem';
import type { RecognizedGesture } from '../types/vision';

export interface RewardOverlayOptions {
  mode: 'forced' | 'draft';
  cards: RewardCard[];
  /** Gesto estabilizado no momento em que o overlay abre (ignorado até mudar) */
  initialGesture: RecognizedGesture;
  onChoose: (card: RewardCard) => void;
}

const CARD_WIDTH = 300;
const CARD_HEIGHT = 250;
const CARD_GAP = 36;

/**
 * Overlay de recompensa exibido ao limpar uma sala.
 * Seleção por clique ou por gesto: o selo na posição da carta a destaca
 * (☝️ carta 1, 3 dedos carta 2, 🤙 carta 3) e a mão aberta confirma.
 */
export class RewardOverlay {
  private readonly container: Phaser.GameObjects.Container;
  private readonly cardFrames: Phaser.GameObjects.Rectangle[] = [];
  private readonly cards: RewardCard[];
  private readonly onChoose: (card: RewardCard) => void;
  private readonly forced: boolean;
  private selectedIndex: number;
  private lastGesture: RecognizedGesture;
  private finished = false;

  constructor(scene: Phaser.Scene, options: RewardOverlayOptions) {
    this.cards = options.cards;
    this.onChoose = options.onChoose;
    this.forced = options.mode === 'forced';
    this.lastGesture = options.initialGesture;
    this.selectedIndex = this.forced ? 0 : -1;

    this.container = scene.add.container(0, 0).setDepth(60);

    const dim = scene.add.rectangle(
      GAME_WIDTH / 2,
      GAME_HEIGHT / 2,
      GAME_WIDTH,
      GAME_HEIGHT,
      0x05030a,
      0.82,
    );
    const title = scene.add
      .text(
        GAME_WIDTH / 2,
        120,
        this.forced ? 'NOVO CONHECIMENTO' : 'ESCOLHA SUA RECOMPENSA',
        {
          fontFamily: '"Cinzel", Georgia, serif',
          fontSize: '34px',
          fontStyle: 'bold',
          color: '#ffd54f',
          stroke: '#0b0914',
          strokeThickness: 6,
        },
      )
      .setOrigin(0.5);

    const hint = scene.add
      .text(
        GAME_WIDTH / 2,
        GAME_HEIGHT - 90,
        this.forced
          ? 'Abra a mão (🖐️) ou clique para continuar'
          : 'Selecione com ☝️ / 3 dedos / 🤙 e confirme com a mão aberta (🖐️), ou clique na carta',
        {
          fontFamily: '"Crimson Pro", Georgia, serif',
          fontSize: '20px',
          color: '#b7a98a',
          align: 'center',
        },
      )
      .setOrigin(0.5);

    this.container.add([dim, title, hint]);

    const total = this.cards.length;
    const startX = GAME_WIDTH / 2 - ((total - 1) * (CARD_WIDTH + CARD_GAP)) / 2;
    const cardY = GAME_HEIGHT / 2 + 10;

    this.cards.forEach((card, index) => {
      const x = startX + index * (CARD_WIDTH + CARD_GAP);
      const frame = scene.add
        .rectangle(x, cardY, CARD_WIDTH, CARD_HEIGHT, 0x1a1230, 0.96)
        .setStrokeStyle(2.5, 0xc9a24b, 0.85)
        .setInteractive({ useHandCursor: true });

      frame.on('pointerover', () => this.select(index));
      frame.on('pointerdown', () => {
        this.select(index);
        this.confirm();
      });

      const slotGlyph = this.forced ? '' : this.getSlotGlyph(index);
      const header = scene.add
        .text(x, cardY - 92, slotGlyph, { fontSize: '30px' })
        .setOrigin(0.5);

      const name = scene.add
        .text(x, cardY - 40, card.title, {
          fontFamily: '"Cinzel", Georgia, serif',
          fontSize: '21px',
          fontStyle: 'bold',
          color: '#f3ead3',
          align: 'center',
          wordWrap: { width: CARD_WIDTH - 36 },
        })
        .setOrigin(0.5);

      const desc = scene.add
        .text(x, cardY + 42, card.description, {
          fontFamily: '"Crimson Pro", Georgia, serif',
          fontSize: '18px',
          color: '#b7a98a',
          align: 'center',
          wordWrap: { width: CARD_WIDTH - 44 },
        })
        .setOrigin(0.5);

      this.cardFrames.push(frame);
      this.container.add([frame, header, name, desc]);
    });

    this.refreshHighlight();
  }

  /** Atualiza a seleção por gesto. Reage apenas a mudanças do gesto estabilizado. */
  public update(gesture: RecognizedGesture, handDetected: boolean): void {
    if (this.finished) return;

    const effective: RecognizedGesture = handDetected ? gesture : 'none';
    if (effective === this.lastGesture) return;
    this.lastGesture = effective;

    if (effective === 'open_palm') {
      if (this.selectedIndex >= 0) this.confirm();
      return;
    }

    const element = gestureToSeal(effective);
    if (!element || this.forced) return;

    const index = ['fire', 'ice', 'lightning'].indexOf(element);
    if (index >= 0 && index < this.cards.length) {
      this.select(index);
    }
  }

  public destroy(): void {
    this.finished = true;
    this.container.destroy(true);
  }

  private getSlotGlyph(index: number): string {
    const order = ['fire', 'ice', 'lightning'] as const;
    const element = order[index];
    return element ? SEAL_DEFINITIONS[element].glyph : '';
  }

  private select(index: number): void {
    if (this.finished) return;
    this.selectedIndex = index;
    this.refreshHighlight();
  }

  private refreshHighlight(): void {
    this.cardFrames.forEach((frame, index) => {
      const selected = index === this.selectedIndex;
      frame.setStrokeStyle(selected ? 4 : 2.5, selected ? 0xffd54f : 0xc9a24b, selected ? 1 : 0.6);
      frame.setFillStyle(selected ? 0x2c1d4d : 0x1a1230, 0.96);
    });
  }

  private confirm(): void {
    if (this.finished || this.selectedIndex < 0) return;
    this.finished = true;
    const card = this.cards[this.selectedIndex];
    this.onChoose(card);
  }
}
