import type { EventBus } from '../systems/EventBus';
import type { CameraStatusEvent } from '../types/vision';
import type { VisionService } from '../vision/VisionService';
import type { StartScreen } from './StartScreen';

export class PauseMenuPanel {
  private readonly panel: HTMLElement;
  private readonly toggleBtn: HTMLButtonElement;
  private readonly resumeBtn: HTMLButtonElement;
  private readonly claheBtn: HTMLButtonElement;
  private readonly cameraBtn: HTMLButtonElement;
  private readonly calibrateBtn: HTMLButtonElement | null;
  private readonly restartBtn: HTMLButtonElement;
  private readonly exitBtn: HTMLButtonElement;
  private readonly unsubscribers: Array<() => void> = [];
  private onOpenCalibration: (() => void) | null = null;

  constructor(
    private readonly visionService: VisionService,
    private readonly eventBus: EventBus,
    private readonly startScreen: StartScreen,
  ) {
    this.panel = document.getElementById('pause-menu-panel') as HTMLElement;
    this.toggleBtn = document.getElementById('btn-toggle-menu') as HTMLButtonElement;
    this.resumeBtn = document.getElementById('btn-menu-resume') as HTMLButtonElement;
    this.claheBtn = document.getElementById('btn-menu-clahe') as HTMLButtonElement;
    this.cameraBtn = document.getElementById('btn-menu-camera') as HTMLButtonElement;
    this.calibrateBtn = document.getElementById('btn-menu-calibrate') as HTMLButtonElement | null;
    this.restartBtn = document.getElementById('btn-menu-restart') as HTMLButtonElement;
    this.exitBtn = document.getElementById('btn-menu-exit') as HTMLButtonElement;

    this.toggleBtn.addEventListener('click', this.handleToggle);
    this.resumeBtn.addEventListener('click', this.close);
    this.claheBtn.addEventListener('click', this.handleToggleClahe);
    this.cameraBtn.addEventListener('click', this.handleToggleCamera);
    this.calibrateBtn?.addEventListener('click', this.handleOpenCalibration);
    this.restartBtn.addEventListener('click', this.handleRestart);
    this.exitBtn.addEventListener('click', this.handleExit);
    window.addEventListener('keydown', this.handleKeyDown);

    this.unsubscribers.push(
      this.eventBus.on('vision:status', (evt: CameraStatusEvent) => {
        this.syncControls(evt.status === 'active');
      }),
      this.eventBus.on('game:over', () => this.close()),
    );

    this.syncControls(this.visionService.isRunning());
  }

  public setOnOpenCalibration(cb: () => void): void {
    this.onOpenCalibration = cb;
  }

  private readonly handleToggle = (): void => {
    const willOpen = this.panel.classList.contains('hidden');
    if (willOpen) {
      this.syncControls(this.visionService.isRunning());
    }
    this.panel.classList.toggle('hidden');
  };

  private readonly close = (): void => {
    this.panel.classList.add('hidden');
  };

  private readonly handleOpenCalibration = (): void => {
    this.close();
    this.onOpenCalibration?.();
  };

  private readonly handleKeyDown = (event: KeyboardEvent): void => {
    if (event.repeat || event.key !== 'Escape') return;
    if (!document.body.classList.contains('in-combat')) return;

    const blockingIds = ['grimoire-panel', 'calibration-screen', 'progression-screen', 'evolution-overlay'];
    for (const id of blockingIds) {
      const el = document.getElementById(id);
      if (el && !el.classList.contains('hidden')) {
        return;
      }
    }

    this.handleToggle();
  };

  private readonly handleToggleClahe = (): void => {
    const next = !this.visionService.isClaheEnabled();
    this.visionService.setClaheEnabled(next);
    const webcamClahe = document.getElementById('btn-toggle-clahe');
    if (webcamClahe) {
      webcamClahe.textContent = next ? 'CLAHE: ON' : 'CLAHE: OFF';
      webcamClahe.classList.toggle('active', next);
    }
    this.syncControls(this.visionService.isRunning());
  };

  private readonly handleToggleCamera = async (): Promise<void> => {
    if (this.visionService.isRunning()) {
      this.visionService.stop();
    } else {
      try {
        await this.visionService.start();
      } catch {
        // Erros propagados via EventBus
      }
    }
  };

  private readonly handleRestart = (): void => {
    this.close();
    this.eventBus.emit('game:restart', undefined);
  };

  private readonly handleExit = (): void => {
    this.close();
    this.eventBus.emit('game:exit', undefined);
    this.startScreen.show();
  };

  private syncControls(cameraActive: boolean): void {
    const claheOn = this.visionService.isClaheEnabled();
    this.claheBtn.textContent = claheOn ? 'Filtro CLAHE (OpenCV): ON' : 'Filtro CLAHE (OpenCV): OFF';
    this.claheBtn.classList.toggle('active', claheOn);

    this.cameraBtn.textContent = cameraActive ? 'Desligar Webcam' : 'Ativar Webcam';
  }

  public dispose(): void {
    this.toggleBtn.removeEventListener('click', this.handleToggle);
    this.resumeBtn.removeEventListener('click', this.close);
    this.claheBtn.removeEventListener('click', this.handleToggleClahe);
    this.cameraBtn.removeEventListener('click', this.handleToggleCamera);
    this.calibrateBtn?.removeEventListener('click', this.handleOpenCalibration);
    this.restartBtn.removeEventListener('click', this.handleRestart);
    this.exitBtn.removeEventListener('click', this.handleExit);
    window.removeEventListener('keydown', this.handleKeyDown);

    for (const unsub of this.unsubscribers) {
      unsub();
    }
    this.unsubscribers.length = 0;
  }
}
