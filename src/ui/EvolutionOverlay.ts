import { gestureToSeal } from '../config/seals';
import type { EventBus } from '../systems/EventBus';
import type { RewardCard } from '../systems/ProgressionSystem';
import type { RewardOfferEvent } from '../types/events';
import type { RecognizedGesture, VisionSnapshot } from '../types/vision';
import {
  renderElementBadge,
  renderKnowledgeBadge,
  renderProtectionBadge,
} from './pixelIcons';

function renderCardEmblem(card: RewardCard): string {
  if (card.element) {
    return renderElementBadge(card.element, 84, true);
  }
  switch (card.kind) {
    case 'hint_scroll':
      return renderKnowledgeBadge(84);
    case 'arcane_gift':
      return card.recipeId ? renderKnowledgeBadge(84) : renderProtectionBadge(84);
    case 'vitality':
    case 'recovery':
    case 'arcane_barrier':
      return renderProtectionBadge(84);
    case 'swift_casting':
    case 'extra_charge':
      return renderElementBadge('lightning', 84, true);
    default:
      return renderElementBadge('fire', 84, true);
  }
}

/**
 * Tela fullscreen "Escolha sua evolução" (substitui o RewardOverlay do Phaser).
 * Suporta mouse, teclado (1/2/3 + Enter) e gestos (☝️/3 dedos/🤙 + 🖐️).
 */
export class EvolutionOverlay {
  private readonly root: HTMLElement;
  private readonly eyebrowEl: HTMLElement;
  private readonly titleEl: HTMLElement;
  private readonly subtitleEl: HTMLElement;
  private readonly badgeStepEl: HTMLElement;
  private readonly cardsGridEl: HTMLElement;
  private readonly selectedTitleEl: HTMLElement;
  private readonly selectedSummaryEl: HTMLElement;
  private readonly confirmBtn: HTMLButtonElement;
  private readonly unsubscribers: Array<() => void> = [];

  private activeOffer: RewardOfferEvent | null = null;
  private selectedIndex = 0;
  private lastGesture: RecognizedGesture = 'none';

  constructor(private readonly eventBus: EventBus) {
    this.root = document.getElementById('evolution-overlay') as HTMLElement;
    this.eyebrowEl = document.getElementById('evo-eyebrow') as HTMLElement;
    this.titleEl = document.getElementById('evo-title') as HTMLElement;
    this.subtitleEl = document.getElementById('evo-subtitle') as HTMLElement;
    this.badgeStepEl = document.getElementById('evo-step-pill') as HTMLElement;
    this.cardsGridEl = document.getElementById('evo-cards-grid') as HTMLElement;
    this.selectedTitleEl = document.getElementById('evo-selected-title') as HTMLElement;
    this.selectedSummaryEl = document.getElementById('evo-selected-summary') as HTMLElement;
    this.confirmBtn = document.getElementById('evo-confirm-btn') as HTMLButtonElement;

    this.confirmBtn.addEventListener('click', this.handleConfirm);
    window.addEventListener('keydown', this.handleKeyDown);

    this.unsubscribers.push(
      this.eventBus.on('reward:offer', (offer) => this.open(offer)),
      this.eventBus.on('vision:frame', (snap: VisionSnapshot) => this.handleVisionFrame(snap)),
      this.eventBus.on('game:over', () => this.close()),
      this.eventBus.on('game:exit', () => this.close()),
    );
  }

  public isVisible(): boolean {
    return this.activeOffer !== null;
  }

  private open(offer: RewardOfferEvent): void {
    this.activeOffer = offer;
    this.selectedIndex = 0;
    this.lastGesture = offer.initialGesture;
    this.root.classList.remove('hidden');
    this.render();
  }

  private close(): void {
    this.activeOffer = null;
    this.root.classList.add('hidden');
  }

  private select(index: number): void {
    if (!this.activeOffer) return;
    if (index < 0 || index >= this.activeOffer.cards.length) return;
    this.selectedIndex = index;
    this.render();
  }

  private readonly handleConfirm = (): void => {
    if (!this.activeOffer) return;
    const card = this.activeOffer.cards[this.selectedIndex];
    if (!card) return;
    this.close();
    this.eventBus.emit('reward:chosen', card);
  };

  private readonly handleKeyDown = (event: KeyboardEvent): void => {
    if (!this.activeOffer || event.repeat) return;

    if (event.key === '1') this.select(0);
    else if (event.key === '2') this.select(1);
    else if (event.key === '3') this.select(2);
    else if (event.key === 'Enter' || event.key === ' ') {
      event.preventDefault();
      this.handleConfirm();
    }
  };

  private handleVisionFrame(snap: VisionSnapshot): void {
    if (!this.activeOffer) return;

    const effective: RecognizedGesture = snap.handDetected ? snap.stableGesture : 'none';
    if (effective === this.lastGesture) return;
    this.lastGesture = effective;

    if (effective === 'open_palm') {
      this.handleConfirm();
      return;
    }

    if (this.activeOffer.mode === 'forced') return;

    const element = gestureToSeal(effective);
    if (!element) return;

    const index = ['fire', 'ice', 'lightning'].indexOf(element);
    if (index >= 0 && index < this.activeOffer.cards.length) {
      this.select(index);
    }
  }

  private render(): void {
    if (!this.activeOffer) return;

    const { mode, cards, floor, roomNumber, totalRoomsInFloor, isBossRoom } = this.activeOffer;
    const paddedFloor = String(floor).padStart(2, '0');

    if (mode === 'shrine') {
      this.eyebrowEl.textContent = `ANDAR ${paddedFloor} · ALTAR ARCANO`;
      this.titleEl.textContent = 'Escolha sua oferenda';
      this.subtitleEl.textContent =
        'Restauração segura, pacto de poder ou sabedoria — o altar responde à sua escolha.';
      this.badgeStepEl.textContent = 'ALTAR ARCANO  ·  RISCO × RECOMPENSA';
      this.confirmBtn.textContent = 'Confirmar oferenda';
    } else if (mode === 'secret_cache') {
      this.eyebrowEl.textContent = `ANDAR ${paddedFloor} · CÂMARA SECRETA`;
      this.titleEl.textContent = 'Relíquia oculta da Torre';
      this.subtitleEl.textContent =
        'Sua atenção revelou uma passagem secreta! Escolha uma relíquia sem penalidade.';
      this.badgeStepEl.textContent = 'SEGREDO DO ANDAR  ·  +250 PTS';
      this.confirmBtn.textContent = 'Coletar relíquia';
    } else {
      this.eyebrowEl.textContent =
        mode === 'forced'
          ? 'NOVO SELO DESPERTADO'
          : isBossRoom
            ? `ANDAR ${paddedFloor} · GUARDIÃO DERROTADO`
            : `ANDAR ${paddedFloor} · ENCONTRO ${roomNumber}/${totalRoomsInFloor} CONCLUÍDO`;
      this.titleEl.textContent =
        mode === 'forced' ? 'Novo conhecimento arcano' : 'Escolha sua evolução';
      this.subtitleEl.textContent =
        mode === 'forced'
          ? 'Um novo selo elemental foi despertado. Confirme para continuar sua expedição.'
          : 'Três caminhos. Escolha apenas uma melhoria para fortalecer sua magia.';
      this.badgeStepEl.textContent = isBossRoom
        ? `ANDAR ${paddedFloor}  >>  PORTAL DE ASCENSÃO`
        : `ANDAR ${paddedFloor}  >>  PORTÃO DO GUARDIÃO`;
      this.confirmBtn.textContent = 'Confirmar evolução';
    }

    this.cardsGridEl.classList.toggle('single-card', cards.length === 1);
    this.cardsGridEl.classList.toggle('two-cards', cards.length === 2);
    this.cardsGridEl.innerHTML = cards
      .map((card, index) => {
        const selected = index === this.selectedIndex;
        const accent = card.accent ?? 'gold';
        const category = card.category ?? 'EVOLUÇÃO';
        const highlightValue = card.highlightValue ?? 'NOVO';
        const highlightLabel = card.highlightLabel ?? '';
        const previewText = card.previewText ?? '';

        return `
          <button type="button" class="evo-card accent-${accent} ${selected ? 'selected' : ''}" data-evo-idx="${index}">
            <div class="evo-card-top">
              <span class="evo-card-category accent-${accent}">${category}</span>
              <span class="evo-card-num">${index + 1}</span>
            </div>
            <div class="evo-card-emblem">${renderCardEmblem(card)}</div>
            <h3 class="evo-card-title">${card.title}</h3>
            <p class="evo-card-desc">${card.description}</p>
            <div class="evo-card-stat">
              <strong class="evo-card-value accent-${accent}">${highlightValue}</strong>
              <span class="evo-card-label">${highlightLabel}</span>
            </div>
            <div class="evo-card-preview">${previewText}</div>
            <div class="evo-card-foot">
              ${selected ? 'SELECIONADA' : 'ESCOLHER ESTA EVOLUÇÃO'}
            </div>
          </button>
        `;
      })
      .join('');

    this.cardsGridEl.querySelectorAll<HTMLButtonElement>('[data-evo-idx]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const idx = Number(btn.dataset.evoIdx);
        if (!Number.isNaN(idx)) this.select(idx);
      });
      btn.addEventListener('dblclick', () => {
        this.handleConfirm();
      });
    });

    const selectedCard = cards[this.selectedIndex] ?? cards[0];
    if (selectedCard) {
      this.selectedTitleEl.textContent = selectedCard.title;
      this.selectedSummaryEl.textContent =
        selectedCard.summaryText ?? selectedCard.description;
      this.selectedSummaryEl.className = `evo-selected-summary accent-${selectedCard.accent ?? 'gold'}`;
    }
  }

  public dispose(): void {
    this.confirmBtn.removeEventListener('click', this.handleConfirm);
    window.removeEventListener('keydown', this.handleKeyDown);
    for (const unsub of this.unsubscribers) {
      unsub();
    }
    this.unsubscribers.length = 0;
  }
}
