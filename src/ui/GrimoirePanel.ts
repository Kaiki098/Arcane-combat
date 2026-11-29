import { SEAL_DEFINITIONS } from '../config/seals';
import type { EventBus } from '../systems/EventBus';
import type { GrimoireStore } from '../systems/GrimoireStore';
import type { SpellElement } from '../types/game';

function sealGlyphs(seals: readonly SpellElement[]): string {
  return seals.map((seal) => SEAL_DEFINITIONS[seal].glyph).join(' → ');
}

/**
 * Painel do Grimório: lista as magias descobertas e mostra "???" (com dicas
 * já reveladas) para as ainda desconhecidas. Alterna com a tecla G ou botão.
 */
export class GrimoirePanel {
  private readonly panel: HTMLElement;
  private readonly listEl: HTMLElement;
  private readonly countEl: HTMLElement;
  private readonly toggleBtn: HTMLButtonElement;
  private readonly closeBtn: HTMLButtonElement;
  private readonly unsubscribers: Array<() => void> = [];

  constructor(
    private readonly grimoire: GrimoireStore,
    private readonly eventBus: EventBus,
  ) {
    this.panel = document.getElementById('grimoire-panel') as HTMLElement;
    this.listEl = document.getElementById('grimoire-list') as HTMLElement;
    this.countEl = document.getElementById('grimoire-count') as HTMLElement;
    this.toggleBtn = document.getElementById('btn-toggle-grimoire') as HTMLButtonElement;
    this.closeBtn = document.getElementById('btn-close-grimoire') as HTMLButtonElement;

    this.toggleBtn.addEventListener('click', this.handleToggle);
    this.closeBtn.addEventListener('click', this.handleClose);
    window.addEventListener('keydown', this.handleKeyDown);

    this.unsubscribers.push(this.eventBus.on('grimoire:changed', () => this.render()));
    this.render();
  }

  private readonly handleToggle = (): void => {
    this.panel.classList.toggle('hidden');
    this.render();
  };

  private readonly handleClose = (): void => {
    this.panel.classList.add('hidden');
  };

  private readonly handleKeyDown = (event: KeyboardEvent): void => {
    if (event.repeat) return;
    if (event.key === 'g' || event.key === 'G') {
      this.handleToggle();
    } else if (event.key === 'Escape') {
      this.handleClose();
    }
  };

  private render(): void {
    this.countEl.textContent = `${this.grimoire.getDiscoveredCount()} / ${this.grimoire.getTotalCount()} descobertas`;

    const entries = this.grimoire.listEntries();
    this.listEl.innerHTML = entries
      .map((entry) => {
        if (entry.discovered) {
          return `
            <li class="grimoire-entry discovered">
              <div class="grimoire-entry-head">
                <strong>${entry.recipe.name}</strong>
                <span class="grimoire-seals">${sealGlyphs(entry.recipe.seals)}</span>
              </div>
              <div class="grimoire-desc">${entry.recipe.description}</div>
            </li>
          `;
        }

        const slots = Array.from({ length: entry.sealCount }, (_, index) => {
          const revealed = entry.revealedSeals[index];
          return revealed ? SEAL_DEFINITIONS[revealed].glyph : '❔';
        }).join(' → ');

        return `
          <li class="grimoire-entry locked">
            <div class="grimoire-entry-head">
              <strong>???</strong>
              <span class="grimoire-seals">${slots}</span>
            </div>
            <div class="grimoire-desc">Magia de ${entry.sealCount} ${
              entry.sealCount === 1 ? 'selo' : 'selos'
            } ainda não descoberta.</div>
          </li>
        `;
      })
      .join('');
  }

  public dispose(): void {
    this.toggleBtn.removeEventListener('click', this.handleToggle);
    this.closeBtn.removeEventListener('click', this.handleClose);
    window.removeEventListener('keydown', this.handleKeyDown);
    for (const unsub of this.unsubscribers) {
      unsub();
    }
    this.unsubscribers.length = 0;
  }
}
