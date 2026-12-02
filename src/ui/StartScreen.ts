import type { EventBus } from '../systems/EventBus';
import type { GrimoireStore } from '../systems/GrimoireStore';
import type { CameraStatusEvent } from '../types/vision';

export class StartScreen {
  private readonly root: HTMLElement;
  private readonly enterBtn: HTMLButtonElement;
  private readonly statusEl: HTMLElement;
  private readonly discoveredEl: HTMLElement;
  private readonly unsubscribers: Array<() => void> = [];

  constructor(
    private readonly eventBus: EventBus,
    private readonly grimoire: GrimoireStore,
    private readonly requestCameraStart: () => Promise<void>,
  ) {
    this.root = document.getElementById('start-screen') as HTMLElement;
    this.enterBtn = document.getElementById('btn-enter-dungeon') as HTMLButtonElement;
    this.statusEl = document.getElementById('sanctuary-status') as HTMLElement;
    this.discoveredEl = document.getElementById('sanctuary-discovered') as HTMLElement;

    this.enterBtn.addEventListener('click', this.handleEnter);
    this.unsubscribers.push(
      this.eventBus.on('grimoire:changed', () => this.updateDiscoveredCount()),
      this.eventBus.on('game:exit', () => this.show()),
      this.eventBus.on('vision:status', (evt: CameraStatusEvent) => {
        if (evt.status === 'denied' || evt.status === 'error') {
          this.statusEl.textContent = evt.message ?? 'Erro ao inicializar a webcam.';
          this.statusEl.classList.add('error');
        }
      }),
    );

    this.updateDiscoveredCount();
  }

  public show(): void {
    document.body.classList.remove('in-combat', 'in-run-summary');
    document.body.classList.add('in-sanctuary');
    this.root.classList.remove('hidden');
    this.enterBtn.disabled = false;
    this.updateDiscoveredCount();
  }

  public hide(): void {
    document.body.classList.remove('in-sanctuary', 'in-run-summary');
    document.body.classList.add('in-combat');
    this.root.classList.add('hidden');
  }

  private updateDiscoveredCount(): void {
    this.discoveredEl.textContent = `Receitas descobertas: ${this.grimoire.getDiscoveredCount()} / ${this.grimoire.getTotalCount()}`;
  }

  public enterDungeon(): Promise<void> {
    return this.handleEnter();
  }

  private readonly handleEnter = async (): Promise<void> => {
    this.enterBtn.disabled = true;
    this.statusEl.classList.remove('error');
    this.statusEl.textContent =
      'Autorizando webcam e inicializando OpenCV + MediaPipe...';

    try {
      await this.requestCameraStart();
      this.hide();
      this.eventBus.emit('game:start', undefined);
    } catch (err) {
      this.enterBtn.disabled = false;
      this.statusEl.classList.add('error');
      this.statusEl.textContent =
        err instanceof Error
          ? err.message
          : 'Não foi possível acessar a webcam. Verifique as permissões.';
    }
  };

  public dispose(): void {
    this.enterBtn.removeEventListener('click', this.handleEnter);
    for (const unsub of this.unsubscribers) {
      unsub();
    }
    this.unsubscribers.length = 0;
  }
}
