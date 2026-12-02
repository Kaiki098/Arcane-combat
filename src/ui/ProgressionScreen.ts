import { DUNGEON_CONFIG } from '../systems/DungeonSystem';
import type { EventBus } from '../systems/EventBus';
import type { GrimoireStore } from '../systems/GrimoireStore';
import type { ProfileStore } from '../systems/ProfileStore';
import type { SpellElement } from '../types/game';
import { renderElementBadge } from './pixelIcons';

export class ProgressionScreen {
  private readonly root: HTMLElement;
  private readonly levelNumEl: HTMLElement;
  private readonly levelTitleEl: HTMLElement;
  private readonly xpTextEl: HTMLElement;
  private readonly nextLevelEl: HTMLElement;
  private readonly xpBarFillEl: HTMLElement;
  private readonly statRunsEl: HTMLElement;
  private readonly statBestEl: HTMLElement;
  private readonly statVictoriesEl: HTMLElement;
  private readonly statRecipesEl: HTMLElement;
  private readonly elementsTrackEl: HTMLElement;
  private readonly challengesEl: HTMLElement;
  private readonly nextUnlockCardEl: HTMLElement;
  private readonly backBtn: HTMLElement;
  private readonly unsubscribers: Array<() => void> = [];

  private visible = false;
  private onReturnHome: (() => void) | null = null;
  private onContinueExpedition: (() => void) | null = null;

  constructor(
    private readonly profile: ProfileStore,
    private readonly grimoire: GrimoireStore,
    private readonly eventBus: EventBus,
  ) {
    this.root = document.getElementById('progression-screen') as HTMLElement;
    this.levelNumEl = document.getElementById('prog-level-num') as HTMLElement;
    this.levelTitleEl = document.getElementById('prog-level-title') as HTMLElement;
    this.xpTextEl = document.getElementById('prog-xp-text') as HTMLElement;
    this.nextLevelEl = document.getElementById('prog-next-level') as HTMLElement;
    this.xpBarFillEl = document.getElementById('prog-xp-fill') as HTMLElement;
    this.statRunsEl = document.getElementById('prog-stat-runs') as HTMLElement;
    this.statBestEl = document.getElementById('prog-stat-best') as HTMLElement;
    this.statVictoriesEl = document.getElementById('prog-stat-victories') as HTMLElement;
    this.statRecipesEl = document.getElementById('prog-stat-recipes') as HTMLElement;
    this.elementsTrackEl = document.getElementById('prog-elements-track') as HTMLElement;
    this.challengesEl = document.getElementById('prog-challenges') as HTMLElement;
    this.nextUnlockCardEl = document.getElementById('prog-next-unlock') as HTMLElement;
    this.backBtn = document.getElementById('prog-back-btn') as HTMLElement;

    this.backBtn.addEventListener('click', this.handleBack);
    window.addEventListener('keydown', this.handleKeyDown);

    this.unsubscribers.push(
      this.eventBus.on('profile:changed', () => this.render()),
      this.eventBus.on('grimoire:changed', () => this.render()),
    );

    this.render();
  }

  public setCallbacks(onReturnHome: () => void, onContinueExpedition: () => void): void {
    this.onReturnHome = onReturnHome;
    this.onContinueExpedition = onContinueExpedition;
  }

  public show(): void {
    this.visible = true;
    this.root.classList.remove('hidden');
    this.render();
  }

  public hide(): void {
    this.visible = false;
    this.root.classList.add('hidden');
  }

  public isVisible(): boolean {
    return this.visible;
  }

  private readonly handleBack = (): void => {
    this.hide();
    if (!document.body.classList.contains('in-combat')) {
      this.onReturnHome?.();
    }
  };

  private readonly handleKeyDown = (event: KeyboardEvent): void => {
    if (!this.visible || event.repeat) return;
    if (event.key === 'Escape') {
      this.handleBack();
    }
  };

  private render(): void {
    const snap = this.profile.getSnapshot();
    const { levelInfo } = snap;
    const discovered = this.grimoire.getDiscoveredCount();
    const totalRecipes = this.grimoire.getTotalCount();
    const unlockedSet = new Set<SpellElement>(snap.unlockedElements);

    this.levelNumEl.textContent = String(levelInfo.level).padStart(2, '0');
    this.levelTitleEl.textContent = levelInfo.title;
    this.xpTextEl.textContent = `${levelInfo.xpInLevel} / ${levelInfo.xpForNextLevel} XP`;
    this.nextLevelEl.textContent = `NÍVEL ${String(levelInfo.nextLevel).padStart(2, '0')}`;
    this.xpBarFillEl.style.width = `${Math.round(levelInfo.progressFraction * 100)}%`;

    this.statRunsEl.textContent = String(snap.runs).padStart(2, '0');
    this.statBestEl.textContent = `${snap.bestFloor} / ${DUNGEON_CONFIG.TOTAL_FLOORS}`;
    this.statVictoriesEl.textContent = String(snap.victories).padStart(2, '0');
    this.statRecipesEl.textContent = `${discovered} / ${totalRecipes}`;

    const elementCards: Array<{
      element: SpellElement;
      name: string;
      status: string;
      statusClass: string;
      desc: string;
    }> = [
      {
        element: 'fire',
        name: 'Fogo',
        status: 'DESBLOQUEADO',
        statusClass: 'unlocked',
        desc: 'Seu primeiro selo elemental.',
      },
      {
        element: 'ice',
        name: 'Gelo',
        status: unlockedSet.has('ice') ? 'DESPERTADO' : 'PRÓXIMO DESPERTAR',
        statusClass: unlockedSet.has('ice') ? 'unlocked' : 'next-ice',
        desc: 'Vença o 1º encontro na Estufa (Andar 1).',
      },
      {
        element: 'lightning',
        name: 'Raio',
        status: unlockedSet.has('lightning')
          ? 'DESPERTADO'
          : unlockedSet.has('ice')
            ? 'PRÓXIMO DESPERTAR'
            : 'BLOQUEADO',
        statusClass: unlockedSet.has('lightning')
          ? 'unlocked'
          : unlockedSet.has('ice')
            ? 'next-lightning'
            : 'locked',
        desc: 'Derrote a Guardiã do Andar 1 (Dona Mandrágora).',
      },
    ];

    this.elementsTrackEl.innerHTML = elementCards
      .map(
        (card) => `
        <div class="prog-element-card el-${card.element} ${card.statusClass}">
          <div class="prog-element-icon">${renderElementBadge(card.element, 52)}</div>
          <h3 class="prog-element-name">${card.name}</h3>
          <div class="prog-element-status ${card.statusClass}">${card.status}</div>
          <p class="prog-element-desc">${card.desc}</p>
        </div>
      `,
      )
      .join('');

    const fastPct = Math.round(
      (snap.challenges.fastCasts.current / snap.challenges.fastCasts.target) * 100,
    );
    const recipesCurrent = Math.min(discovered, snap.challenges.recipes.target);
    const recipesPct = Math.round((recipesCurrent / snap.challenges.recipes.target) * 100);
    const towerPct = Math.round(
      (snap.challenges.towerVictory.current / snap.challenges.towerVictory.target) * 100,
    );

    this.challengesEl.innerHTML = `
      <div class="prog-challenge">
        <div class="prog-challenge-eyebrow">CONJURAÇÃO VELOZ</div>
        <div class="prog-challenge-title">Lance ${snap.challenges.fastCasts.target} magias em até 2 s</div>
        <div class="prog-challenge-meta">
          <span>${snap.challenges.fastCasts.current} / ${snap.challenges.fastCasts.target}</span>
          <span class="prog-xp-gain">${snap.challenges.fastCasts.completed ? 'CONCLUÍDO' : `+${snap.challenges.fastCasts.rewardXp} XP`}</span>
        </div>
        <div class="prog-bar-track"><div class="prog-bar-fill gold" style="width:${fastPct}%"></div></div>
      </div>

      <div class="prog-challenge">
        <div class="prog-challenge-eyebrow">EXPLORADOR ARCANO</div>
        <div class="prog-challenge-title">Descubra ${snap.challenges.recipes.target} receitas</div>
        <div class="prog-challenge-meta">
          <span>${recipesCurrent} / ${snap.challenges.recipes.target}</span>
          <span class="prog-xp-gain">${snap.challenges.recipes.completed ? 'CONCLUÍDO' : `+${snap.challenges.recipes.rewardXp} XP`}</span>
        </div>
        <div class="prog-bar-track"><div class="prog-bar-fill gold" style="width:${recipesPct}%"></div></div>
      </div>

      <div class="prog-challenge">
        <div class="prog-challenge-eyebrow">CONQUISTADOR DA TORRE</div>
        <div class="prog-challenge-title">Vença os ${DUNGEON_CONFIG.TOTAL_FLOORS} andares da Torre</div>
        <div class="prog-challenge-meta">
          <span>${snap.challenges.towerVictory.current} / ${snap.challenges.towerVictory.target}</span>
          <span class="prog-xp-gain">${snap.challenges.towerVictory.completed ? 'CONCLUÍDO' : `+${snap.challenges.towerVictory.rewardXp} XP`}</span>
        </div>
        <div class="prog-bar-track"><div class="prog-bar-fill gold" style="width:${towerPct}%"></div></div>
      </div>
    `;

    // Card lateral PRÓXIMO DESBLOQUEIO
    let nextElement: SpellElement = 'ice';
    let nextTitle = 'O despertar do Gelo';
    let nextDesc = 'Um novo selo. Novas combinações. Controle o ritmo da batalha com o frio.';
    let goalLabel = '1º encontro (Estufa)';
    let goalProgressText = `${Math.min(snap.bestRoom, 1)} / 1 combate`;
    let goalPct = Math.min(100, snap.bestRoom * 100);

    if (unlockedSet.has('ice') && !unlockedSet.has('lightning')) {
      nextElement = 'lightning';
      nextTitle = 'A fúria do Raio';
      nextDesc = 'Derrote a Guardiã do Andar 1 para dominar a eletricidade e combos de 3 selos.';
      goalLabel = 'Guardiã do Andar 1';
      goalProgressText = `${Math.min(snap.bestRoom, 2)} / 2 combates`;
      goalPct = Math.min(100, Math.round((Math.min(snap.bestRoom, 2) / 2) * 100));
    } else if (unlockedSet.has('lightning') && snap.victories === 0) {
      nextElement = 'lightning';
      nextTitle = 'Conquistar a Torre';
      nextDesc = 'Vença os Guardiões da Estufa, da Forja e da Biblioteca para completar a Torre do Desatino.';
      goalLabel = 'Andares alcançados';
      goalProgressText = `${Math.min(snap.bestFloor, DUNGEON_CONFIG.TOTAL_FLOORS)} / ${DUNGEON_CONFIG.TOTAL_FLOORS} andares`;
      goalPct = Math.min(100, Math.round((snap.bestFloor / DUNGEON_CONFIG.TOTAL_FLOORS) * 100));
    } else if (unlockedSet.has('lightning')) {
      nextElement = 'fire';
      nextTitle = 'Mestre do Grimório';
      nextDesc = 'A Torre foi conquistada! Desvende todas as 12 receitas arcanas na masmorra.';
      goalLabel = 'Receitas descobertas';
      goalProgressText = `${discovered} / ${totalRecipes} receitas`;
      goalPct = Math.round((discovered / totalRecipes) * 100);
    }

    this.nextUnlockCardEl.innerHTML = `
      <div class="prog-unlock-eyebrow">PRÓXIMO DESBLOQUEIO</div>
      <div class="prog-unlock-emblem">${renderElementBadge(nextElement, 112, true)}</div>
      <h2 class="prog-unlock-title">${nextTitle}</h2>
      <p class="prog-unlock-desc">${nextDesc}</p>
      <div class="prog-unlock-meta">
        <span>${goalLabel}</span>
        <span class="el-${nextElement}">${goalProgressText}</span>
      </div>
      <div class="prog-bar-track"><div class="prog-bar-fill el-${nextElement}" style="width:${goalPct}%"></div></div>
      <button id="prog-continue-btn" type="button" class="sanctuary-cta prog-cta">
        Continuar expedição
      </button>
      <p class="prog-unlock-note">Retome a jornada para fortalecer seu arsenal.</p>
    `;

    const continueBtn = document.getElementById('prog-continue-btn');
    continueBtn?.addEventListener('click', () => {
      this.hide();
      this.onContinueExpedition?.();
    });
  }

  public dispose(): void {
    this.backBtn.removeEventListener('click', this.handleBack);
    window.removeEventListener('keydown', this.handleKeyDown);
    for (const unsub of this.unsubscribers) {
      unsub();
    }
    this.unsubscribers.length = 0;
  }
}
