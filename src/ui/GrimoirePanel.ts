import { SEAL_DEFINITIONS } from '../config/seals';
import type { EventBus } from '../systems/EventBus';
import type { GrimoireEntry, GrimoireStore } from '../systems/GrimoireStore';
import type { ProgressionSystem } from '../systems/ProgressionSystem';
import type { SpellElement, SpellRecipe } from '../types/game';
import { renderElementBadge, renderMysteryBadge } from './pixelIcons';

type GrimoireFilter = 'all' | 'discovered' | 'available' | 'undiscovered';

function formatSealNames(seals: readonly SpellElement[]): string {
  return seals.map((s) => SEAL_DEFINITIONS[s].name).join(' + ');
}

function getEffectTag(recipe: SpellRecipe): string {
  if (recipe.guaranteedCrit) return 'Crítico garantido';
  if (recipe.bonusVsSlowed) return 'Área · Bônus vs Gelo';
  if (recipe.applies?.type === 'stun') {
    return recipe.target === 'all' ? 'Área · Atordoar' : 'Atordoar';
  }
  if (recipe.applies?.type === 'slow') {
    return recipe.target === 'all' ? 'Área · Enfraquecer' : 'Enfraquecer';
  }
  return recipe.target === 'all' ? 'Área' : 'Alvo único';
}

function getCategoryLabel(recipe: SpellRecipe): string {
  if (recipe.applies) return 'CONTROLE';
  if (recipe.target === 'all') return 'ÁREA';
  return 'OFENSIVA';
}

/**
 * Tela fullscreen do Grimório do Conjurador (fiel ao Figma).
 * Exibe as 12 receitas reais de src/config/recipes.ts, ocultando spoilers
 * das receitas ainda não descobertas (exibindo apenas selos revelados por dicas).
 */
export class GrimoirePanel {
  private readonly panel: HTMLElement;
  private readonly countBigEl: HTMLElement;
  private readonly filtersEl: HTMLElement;
  private readonly gridEl: HTMLElement;
  private readonly detailEl: HTMLElement;
  private readonly toggleBtn: HTMLButtonElement;
  private readonly closeBtn: HTMLElement;
  private readonly unsubscribers: Array<() => void> = [];

  private activeFilter: GrimoireFilter = 'all';
  private selectedId: string | null = null;
  private onClosedCallback: (() => void) | null = null;

  constructor(
    private readonly grimoire: GrimoireStore,
    private readonly progression: ProgressionSystem,
    private readonly eventBus: EventBus,
  ) {
    this.panel = document.getElementById('grimoire-panel') as HTMLElement;
    this.countBigEl = document.getElementById('grimoire-count-big') as HTMLElement;
    this.filtersEl = document.getElementById('grimoire-filters') as HTMLElement;
    this.gridEl = document.getElementById('grimoire-grid') as HTMLElement;
    this.detailEl = document.getElementById('grimoire-detail') as HTMLElement;
    this.toggleBtn = document.getElementById('btn-toggle-grimoire') as HTMLButtonElement;
    this.closeBtn = document.getElementById('btn-close-grimoire') as HTMLElement;

    this.toggleBtn.addEventListener('click', this.handleToggle);
    this.closeBtn.addEventListener('click', this.handleClose);
    window.addEventListener('keydown', this.handleKeyDown);

    this.unsubscribers.push(
      this.eventBus.on('grimoire:changed', () => this.render()),
      this.eventBus.on('game:state', () => {
        if (this.isVisible()) this.render();
      }),
    );

    this.render();
  }

  public setOnClose(cb: () => void): void {
    this.onClosedCallback = cb;
  }

  public show(): void {
    this.panel.classList.remove('hidden');
    this.render();
  }

  public hide(): void {
    this.panel.classList.add('hidden');
  }

  public isVisible(): boolean {
    return !this.panel.classList.contains('hidden');
  }

  private readonly handleToggle = (): void => {
    if (this.isVisible()) {
      this.handleClose();
    } else {
      this.show();
    }
  };

  private readonly handleClose = (): void => {
    this.hide();
    if (
      !document.body.classList.contains('in-combat') &&
      !document.body.classList.contains('in-run-summary')
    ) {
      this.onClosedCallback?.();
    }
  };

  private readonly handleKeyDown = (event: KeyboardEvent): void => {
    if (event.repeat) return;
    if (event.key === 'g' || event.key === 'G') {
      this.handleToggle();
    } else if (event.key === 'Escape' && this.isVisible()) {
      event.preventDefault();
      event.stopImmediatePropagation();
      this.handleClose();
    }
  };

  private getMissingSeal(entry: GrimoireEntry, unlocked: ReadonlySet<SpellElement>): SpellElement | null {
    for (const seal of entry.recipe.seals) {
      if (!unlocked.has(seal)) return seal;
    }
    return null;
  }

  private isAvailable(entry: GrimoireEntry, unlocked: ReadonlySet<SpellElement>): boolean {
    return entry.discovered && this.getMissingSeal(entry, unlocked) === null;
  }

  private render(): void {
    const entries = this.grimoire.listEntries();
    const unlocked = this.progression.getUnlockedSeals();

    const discoveredCount = this.grimoire.getDiscoveredCount();
    const totalCount = this.grimoire.getTotalCount();
    const availableCount = entries.filter((e) => this.isAvailable(e, unlocked)).length;
    const undiscoveredCount = totalCount - discoveredCount;

    this.countBigEl.textContent = `${String(discoveredCount).padStart(2, '0')} / ${String(totalCount).padStart(2, '0')}`;

    const filters: Array<{ key: GrimoireFilter; label: string; count: number }> = [
      { key: 'all', label: 'Todas', count: totalCount },
      { key: 'discovered', label: 'Descobertas', count: discoveredCount },
      { key: 'available', label: 'Disponíveis', count: availableCount },
      { key: 'undiscovered', label: 'Não descobertas', count: undiscoveredCount },
    ];

    this.filtersEl.innerHTML = filters
      .map(
        (f) => `
        <button type="button" class="grim-filter-pill ${this.activeFilter === f.key ? 'active' : ''}" data-filter="${f.key}">
          ${f.label} · ${f.count}
        </button>
      `,
      )
      .join('');

    this.filtersEl.querySelectorAll<HTMLButtonElement>('[data-filter]').forEach((btn) => {
      btn.addEventListener('click', () => {
        this.activeFilter = (btn.dataset.filter as GrimoireFilter) ?? 'all';
        this.render();
      });
    });

    const filtered = entries.filter((entry) => {
      switch (this.activeFilter) {
        case 'discovered':
          return entry.discovered;
        case 'available':
          return this.isAvailable(entry, unlocked);
        case 'undiscovered':
          return !entry.discovered;
        default:
          return true;
      }
    });

    if (
      !this.selectedId ||
      !filtered.some((entry) => entry.recipe.id === this.selectedId)
    ) {
      this.selectedId = filtered[0]?.recipe.id ?? entries[0]?.recipe.id ?? null;
    }

    if (filtered.length === 0) {
      this.gridEl.innerHTML = `
        <div class="grim-empty">
          Nenhuma receita neste filtro ainda. Combine selos na masmorra para descobrir novas magias!
        </div>
      `;
    } else {
      this.gridEl.innerHTML = filtered
        .map((entry) => {
          const index = entries.findIndex((e) => e.recipe.id === entry.recipe.id) + 1;
          const numStr = String(index).padStart(2, '0');
          const selected = entry.recipe.id === this.selectedId;
          const missingSeal = this.getMissingSeal(entry, unlocked);

          if (!entry.discovered) {
            const hintSlots = Array.from({ length: entry.sealCount }, (_, idx) => {
              const rev = entry.revealedSeals[idx];
              return rev ? SEAL_DEFINITIONS[rev].name : '?';
            }).join(' + ');

            return `
              <button type="button" class="grim-card locked ${selected ? 'selected' : ''}" data-recipe-id="${entry.recipe.id}">
                <div class="grim-card-top">
                  ${renderMysteryBadge(44)}
                  <span class="grim-card-num">${numStr}</span>
                </div>
                <h3 class="grim-card-title">???</h3>
                <div class="grim-card-seals locked">${hintSlots}</div>
                <div class="grim-card-meta">${entry.sealCount} ${entry.sealCount === 1 ? 'selo' : 'selos'} · Receita secreta</div>
                <div class="grim-card-divider"></div>
                <div class="grim-card-status ${selected ? 'selected' : 'locked'}">
                  ${selected ? 'SELECIONADA' : entry.revealedSeals.length > 0 ? 'DICA REVELADA' : 'NÃO DESCOBERTA'}
                </div>
              </button>
            `;
          }

          const statusClass = selected
            ? 'selected'
            : missingSeal
              ? 'locked'
              : 'available';
          const statusLabel = selected
            ? 'SELECIONADA'
            : missingSeal
              ? `REQUER ${SEAL_DEFINITIONS[missingSeal].name.toUpperCase()}`
              : 'DISPONÍVEL';

          return `
            <button type="button" class="grim-card discovered el-${entry.recipe.element} ${selected ? 'selected' : ''}" data-recipe-id="${entry.recipe.id}">
              <div class="grim-card-top">
                ${renderElementBadge(entry.recipe.element, 44)}
                <span class="grim-card-num">${numStr}</span>
              </div>
              <h3 class="grim-card-title">${entry.recipe.name}</h3>
              <div class="grim-card-seals el-${entry.recipe.element}">${formatSealNames(entry.recipe.seals)}</div>
              <div class="grim-card-meta">${entry.sealCount} ${entry.sealCount === 1 ? 'selo' : 'selos'} · ${getEffectTag(entry.recipe)}</div>
              <div class="grim-card-divider"></div>
              <div class="grim-card-status ${statusClass}">${statusLabel}</div>
            </button>
          `;
        })
        .join('');

      this.gridEl.querySelectorAll<HTMLButtonElement>('[data-recipe-id]').forEach((btn) => {
        btn.addEventListener('click', () => {
          this.selectedId = btn.dataset.recipeId ?? null;
          this.render();
        });
      });
    }

    const selectedEntry =
      entries.find((e) => e.recipe.id === this.selectedId) ?? entries[0];
    if (selectedEntry) {
      const idx = entries.findIndex((e) => e.recipe.id === selectedEntry.recipe.id) + 1;
      this.renderDetail(selectedEntry, idx, unlocked);
    }
  }

  private renderDetail(
    entry: GrimoireEntry,
    index: number,
    unlocked: ReadonlySet<SpellElement>,
  ): void {
    const numStr = String(index).padStart(2, '0');

    if (!entry.discovered) {
      const slots = Array.from({ length: entry.sealCount }, (_, idx) => {
        const rev = entry.revealedSeals[idx];
        return `<span class="grim-slot ${rev ? `el-${rev}` : 'unknown'}">${
          rev ? SEAL_DEFINITIONS[rev].name.toUpperCase() : '???'
        }</span>`;
      }).join('');

      this.detailEl.innerHTML = `
        <div class="grim-detail-eyebrow">RECEITA ${numStr} / SECRETA</div>
        <div class="grim-detail-emblem">${renderMysteryBadge(108, true)}</div>
        <h2 class="grim-detail-title">Magia desconhecida</h2>
        <p class="grim-detail-desc">
          Combine ${entry.sealCount} ${entry.sealCount === 1 ? 'selo' : 'selos'} diferentes na masmorra e libere com a mão aberta para desvendar esta receita.
        </p>
        <div class="grim-detail-label">COMBINAÇÃO DE SELOS</div>
        <div class="grim-detail-slots">
          ${slots}
          <span class="grim-slot cast">LANÇAR</span>
        </div>
        <div class="grim-detail-stats">
          <div>
            <span class="grim-detail-label">DANO BASE</span>
            <strong class="grim-detail-dmg">??</strong>
          </div>
          <div>
            <span class="grim-detail-label">EFEITO</span>
            <strong class="grim-detail-effect">Desconhecido</strong>
          </div>
        </div>
        <div class="grim-detail-banner locked">
          Receita ainda não descoberta — experimente combinações ou use Pergaminhos de Dica
        </div>
      `;
      return;
    }

    const missingSeal = this.getMissingSeal(entry, unlocked);
    const sealSlots = entry.recipe.seals
      .map(
        (s) =>
          `<span class="grim-slot el-${s}">${SEAL_DEFINITIONS[s].name.toUpperCase()}</span>`,
      )
      .join('');

    const bannerHtml = missingSeal
      ? `<div class="grim-detail-banner locked">Requer Selo de ${SEAL_DEFINITIONS[missingSeal].name} desbloqueado na expedição</div>`
      : `<div class="grim-detail-banner available">Receita disponível — todos os selos necessários estão liberados</div>`;

    this.detailEl.innerHTML = `
      <div class="grim-detail-eyebrow">RECEITA ${numStr} / ${getCategoryLabel(entry.recipe)}</div>
      <div class="grim-detail-emblem">${renderElementBadge(entry.recipe.element, 108, true)}</div>
      <h2 class="grim-detail-title">${entry.recipe.name}</h2>
      <p class="grim-detail-desc">${entry.recipe.description}</p>
      <div class="grim-detail-label">COMBINAÇÃO DE SELOS</div>
      <div class="grim-detail-slots">
        ${sealSlots}
        <span class="grim-slot cast">LANÇAR</span>
      </div>
      <div class="grim-detail-stats">
        <div>
          <span class="grim-detail-label">DANO BASE</span>
          <strong class="grim-detail-dmg">${entry.recipe.basePower}</strong>
        </div>
        <div>
          <span class="grim-detail-label">EFEITO</span>
          <strong class="grim-detail-effect">${getEffectTag(entry.recipe)}</strong>
        </div>
      </div>
      ${bannerHtml}
    `;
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
