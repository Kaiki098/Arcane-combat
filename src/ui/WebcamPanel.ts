import { GESTURE_DISPLAY_NAMES } from '../config/seals';
import type { EventBus } from '../systems/EventBus';
import type { CameraStatusEvent, VisionSnapshot } from '../types/vision';
import type { VisionService } from '../vision/VisionService';

const STATUS_LABELS: Record<CameraStatusEvent['status'], string> = {
  idle: 'Inativa',
  requesting: 'Iniciando...',
  active: 'Ativa',
  denied: 'Negada',
  error: 'Erro',
  stopped: 'Desligada',
};

export class WebcamPanel {
  private readonly statusBadge: HTMLElement;
  private readonly placeholder: HTMLElement;
  private readonly placeholderText: HTMLElement;
  private readonly gestureLabel: HTMLElement;
  private readonly motionBar: HTMLElement;
  private readonly claheBtn: HTMLButtonElement;
  private readonly cameraBtn: HTMLButtonElement;
  private readonly unsubscribers: Array<() => void> = [];

  constructor(
    private readonly visionService: VisionService,
    private readonly eventBus: EventBus,
  ) {
    this.statusBadge = document.getElementById('webcam-status-badge') as HTMLElement;
    this.placeholder = document.getElementById('webcam-placeholder') as HTMLElement;
    this.placeholderText = document.getElementById('webcam-placeholder-text') as HTMLElement;
    this.gestureLabel = document.getElementById('webcam-gesture-label') as HTMLElement;
    this.motionBar = document.getElementById('webcam-motion-bar') as HTMLElement;
    this.claheBtn = document.getElementById('btn-toggle-clahe') as HTMLButtonElement;
    this.cameraBtn = document.getElementById('btn-toggle-camera') as HTMLButtonElement;

    this.bindDomControls();
    this.bindEvents();
  }

  private bindDomControls(): void {
    this.claheBtn.addEventListener('click', this.handleToggleClahe);
    this.cameraBtn.addEventListener('click', this.handleToggleCamera);
  }

  private readonly handleToggleClahe = (): void => {
    const next = !this.visionService.isClaheEnabled();
    this.visionService.setClaheEnabled(next);
    this.claheBtn.textContent = next ? 'CLAHE: ON' : 'CLAHE: OFF';
    this.claheBtn.classList.toggle('active', next);
  };

  private readonly handleToggleCamera = async (): Promise<void> => {
    if (this.visionService.isRunning()) {
      this.visionService.stop();
    } else {
      try {
        await this.visionService.start();
      } catch {
        // O status de erro já é propagado via EventBus ('vision:status')
      }
    }
  };

  private bindEvents(): void {
    this.unsubscribers.push(
      this.eventBus.on('vision:status', (evt: CameraStatusEvent) => {
        this.statusBadge.textContent = STATUS_LABELS[evt.status];
        this.statusBadge.className = `status-badge status-${evt.status}`;

        const isActive = evt.status === 'active';
        this.placeholder.classList.toggle('hidden', isActive);
        if (!isActive) {
          this.placeholderText.textContent = evt.message ?? 'Câmera inativa';
        }

        this.cameraBtn.textContent = isActive ? 'Desligar Câmera' : 'Ativar Câmera';
      }),
      this.eventBus.on('vision:frame', (snapshot: VisionSnapshot) => {
        this.gestureLabel.textContent = snapshot.handDetected
          ? GESTURE_DISPLAY_NAMES[snapshot.stableGesture]
          : 'Sem mão';
        const motionPct = Math.round(snapshot.motionEnergy * 100);
        this.motionBar.style.width = `${motionPct}%`;
      }),
    );
  }

  public dispose(): void {
    this.claheBtn.removeEventListener('click', this.handleToggleClahe);
    this.cameraBtn.removeEventListener('click', this.handleToggleCamera);
    for (const unsub of this.unsubscribers) {
      unsub();
    }
    this.unsubscribers.length = 0;
  }
}
