import type { EventBus } from '../systems/EventBus';
import type { ProfileStore } from '../systems/ProfileStore';

export type SanctuaryTab = 'home' | 'calibration' | 'grimoire' | 'progression';

export interface SanctuaryNavCallbacks {
  onOpenHome: () => void;
  onOpenCalibration: () => void;
  onOpenGrimoire: () => void;
  onOpenProgression: () => void;
  onCloseAllOverlays: () => void;
}

/**
 * Coordena a navegação entre as telas do Santuário (Início, Calibração,
 * Grimório e Progressão) e mantém sincronizados os badges de nível no topo.
 */
export class SanctuaryNav {
  private activeTab: SanctuaryTab = 'home';
  private readonly navButtons: HTMLButtonElement[];
  private readonly brandButtons: HTMLElement[];
  private readonly levelBadges: HTMLElement[];
  private readonly unsubscribers: Array<() => void> = [];

  constructor(
    private readonly profile: ProfileStore,
    private readonly eventBus: EventBus,
    private readonly callbacks: SanctuaryNavCallbacks,
  ) {
    this.navButtons = Array.from(
      document.querySelectorAll<HTMLButtonElement>('[data-sanctuary-tab]'),
    );
    this.brandButtons = Array.from(
      document.querySelectorAll<HTMLElement>('[data-sanctuary-home]'),
    );
    this.levelBadges = Array.from(
      document.querySelectorAll<HTMLElement>('[data-profile-badge]'),
    );

    for (const btn of this.navButtons) {
      btn.addEventListener('click', this.handleTabClick);
    }
    for (const brand of this.brandButtons) {
      brand.addEventListener('click', this.handleHomeClick);
    }

    this.unsubscribers.push(
      this.eventBus.on('profile:changed', () => this.syncLevelBadges()),
      this.eventBus.on('game:start', () => {
        this.activeTab = 'home';
        this.syncTabButtons();
      }),
      this.eventBus.on('game:exit', () => {
        this.activeTab = 'home';
        this.syncTabButtons();
        this.syncLevelBadges();
      }),
    );

    this.syncLevelBadges();
    this.syncTabButtons();
  }

  public getActiveTab(): SanctuaryTab {
    return this.activeTab;
  }

  public navigate(tab: SanctuaryTab): void {
    this.activeTab = tab;
    this.callbacks.onCloseAllOverlays();

    switch (tab) {
      case 'home':
        this.callbacks.onOpenHome();
        break;
      case 'calibration':
        this.callbacks.onOpenCalibration();
        break;
      case 'grimoire':
        this.callbacks.onOpenGrimoire();
        break;
      case 'progression':
        this.callbacks.onOpenProgression();
        break;
    }

    this.syncTabButtons();
    this.syncLevelBadges();
  }

  public syncLevelBadges(): void {
    const info = this.profile.getLevelInfo();
    const padded = String(info.level).padStart(2, '0');
    const text = `NV. ${padded} · ${info.shortTitle}`;
    for (const badge of this.levelBadges) {
      badge.textContent = text;
    }
  }

  private syncTabButtons(): void {
    for (const btn of this.navButtons) {
      const target = btn.dataset.sanctuaryTab as SanctuaryTab | undefined;
      btn.classList.toggle('active', target === this.activeTab);
    }
  }

  private readonly handleTabClick = (event: MouseEvent): void => {
    const btn = event.currentTarget as HTMLButtonElement;
    const target = btn.dataset.sanctuaryTab as SanctuaryTab | undefined;
    if (!target) return;
    this.navigate(target);
  };

  private readonly handleHomeClick = (): void => {
    if (
      document.body.classList.contains('in-combat') ||
      document.body.classList.contains('in-run-summary')
    ) {
      this.callbacks.onCloseAllOverlays();
      return;
    }
    this.navigate('home');
  };

  public dispose(): void {
    for (const btn of this.navButtons) {
      btn.removeEventListener('click', this.handleTabClick);
    }
    for (const brand of this.brandButtons) {
      brand.removeEventListener('click', this.handleHomeClick);
    }
    for (const unsub of this.unsubscribers) {
      unsub();
    }
    this.unsubscribers.length = 0;
  }
}
