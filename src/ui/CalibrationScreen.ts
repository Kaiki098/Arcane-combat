import type { EventBus } from '../systems/EventBus';
import type { CameraStatusEvent, RecognizedGesture, VisionSnapshot } from '../types/vision';
import type { VisionService } from '../vision/VisionService';
import { renderHandIcon } from './pixelIcons';

interface CalibrationGestureStep {
  gesture: RecognizedGesture;
  icon: 'one_finger' | 'open_palm' | 'closed_fist';
  title: string;
  subtitle: string;
  prompt: string;
}

const GESTURE_STEPS: readonly CalibrationGestureStep[] = [
  {
    gesture: 'one_finger',
    icon: 'one_finger',
    title: 'Selo de Fogo',
    subtitle: 'Indicador levantado',
    prompt: 'Segure o selo de Fogo...',
  },
  {
    gesture: 'open_palm',
    icon: 'open_palm',
    title: 'Lançar magia',
    subtitle: 'Mão aberta, dedos estendidos',
    prompt: 'Segure a mão aberta...',
  },
  {
    gesture: 'closed_fist',
    icon: 'closed_fist',
    title: 'Reiniciar combinação',
    subtitle: 'Feche todos os dedos',
    prompt: 'Segure o punho fechado...',
  },
];

const HOLD_REQUIRED_MS = 1600;

export class CalibrationScreen {
  private readonly root: HTMLElement;
  private readonly previewCanvas: HTMLCanvasElement;
  private readonly previewCtx: CanvasRenderingContext2D | null;
  private readonly sourceCanvas: HTMLCanvasElement;
  private readonly cameraBadge: HTMLElement;
  private readonly silhouetteEl: HTMLElement;
  private readonly statusBarEl: HTMLElement;
  private readonly stepPills: HTMLElement[];
  private readonly stepTagEl: HTMLElement;
  private readonly stepTitleEl: HTMLElement;
  private readonly stepDescEl: HTMLElement;
  private readonly checklistEl: HTMLElement;
  private readonly progressLabelEl: HTMLElement;
  private readonly progressFillEl: HTMLElement;
  private readonly ctaBtn: HTMLButtonElement;
  private readonly backBtn: HTMLElement;
  private readonly unsubscribers: Array<() => void> = [];

  private visible = false;
  private wizardStep: 1 | 2 | 3 = 1;
  private activeGestureIndex = 0;
  private completedGestures = new Set<number>();
  private holdMs = 0;
  private lastFrameTimestamp = 0;
  private onReturnHome: (() => void) | null = null;
  private onEnterDungeon: (() => void) | null = null;

  constructor(
    private readonly visionService: VisionService,
    private readonly eventBus: EventBus,
  ) {
    this.root = document.getElementById('calibration-screen') as HTMLElement;
    this.previewCanvas = document.getElementById('calib-preview-canvas') as HTMLCanvasElement;
    this.previewCtx = this.previewCanvas.getContext('2d');
    this.sourceCanvas = document.getElementById('webcam-overlay-canvas') as HTMLCanvasElement;
    this.cameraBadge = document.getElementById('calib-camera-badge') as HTMLElement;
    this.silhouetteEl = document.getElementById('calib-hand-silhouette') as HTMLElement;
    this.statusBarEl = document.getElementById('calib-status-bar') as HTMLElement;
    this.stepPills = [
      document.getElementById('calib-step-1') as HTMLElement,
      document.getElementById('calib-step-2') as HTMLElement,
      document.getElementById('calib-step-3') as HTMLElement,
    ];
    this.stepTagEl = document.getElementById('calib-step-tag') as HTMLElement;
    this.stepTitleEl = document.getElementById('calib-step-title') as HTMLElement;
    this.stepDescEl = document.getElementById('calib-step-desc') as HTMLElement;
    this.checklistEl = document.getElementById('calib-checklist') as HTMLElement;
    this.progressLabelEl = document.getElementById('calib-progress-label') as HTMLElement;
    this.progressFillEl = document.getElementById('calib-progress-fill') as HTMLElement;
    this.ctaBtn = document.getElementById('calib-cta-btn') as HTMLButtonElement;
    this.backBtn = document.getElementById('calib-back-btn') as HTMLElement;

    this.ctaBtn.addEventListener('click', this.handleCtaClick);
    this.backBtn.addEventListener('click', this.handleBackClick);
    this.stepPills.forEach((pill, index) => {
      pill.addEventListener('click', () => this.jumpToStep((index + 1) as 1 | 2 | 3));
    });
    window.addEventListener('keydown', this.handleKeyDown);

    this.unsubscribers.push(
      this.eventBus.on('vision:status', (evt: CameraStatusEvent) => this.handleVisionStatus(evt)),
      this.eventBus.on('vision:frame', (snap: VisionSnapshot) => this.handleVisionFrame(snap)),
    );

    this.render();
  }

  public setCallbacks(onReturnHome: () => void, onEnterDungeon: () => void): void {
    this.onReturnHome = onReturnHome;
    this.onEnterDungeon = onEnterDungeon;
  }

  public show(): void {
    this.visible = true;
    this.root.classList.remove('hidden');
    this.lastFrameTimestamp = 0;

    if (this.visionService.isRunning()) {
      this.wizardStep = this.completedGestures.size === GESTURE_STEPS.length ? 3 : 2;
    } else {
      this.wizardStep = 1;
    }
    this.render();
  }

  public hide(): void {
    this.visible = false;
    this.root.classList.add('hidden');
  }

  public isVisible(): boolean {
    return this.visible;
  }

  private jumpToStep(step: 1 | 2 | 3): void {
    if (step !== 1 && !this.visionService.isRunning()) {
      void this.startCameraAndAdvance(step);
      return;
    }
    this.wizardStep = step;
    this.holdMs = 0;
    this.render();
  }

  private async startCameraAndAdvance(nextStep: 2 | 3): Promise<void> {
    this.ctaBtn.disabled = true;
    this.statusBarEl.textContent = 'Solicitando acesso à webcam e carregando modelos...';
    this.statusBarEl.classList.remove('ok');
    try {
      await this.visionService.start();
      this.wizardStep = nextStep;
      this.holdMs = 0;
    } catch (err) {
      this.statusBarEl.textContent =
        err instanceof Error ? err.message : 'Não foi possível ativar a webcam.';
    } finally {
      this.ctaBtn.disabled = false;
      this.render();
    }
  }

  private readonly handleCtaClick = async (): Promise<void> => {
    if (this.wizardStep === 1) {
      await this.startCameraAndAdvance(2);
      return;
    }

    if (this.wizardStep === 2) {
      if (this.activeGestureIndex < GESTURE_STEPS.length - 1) {
        this.completedGestures.add(this.activeGestureIndex);
        this.activeGestureIndex += 1;
        this.holdMs = 0;
        this.render();
      } else {
        this.completedGestures.add(this.activeGestureIndex);
        this.wizardStep = 3;
        this.holdMs = 0;
        this.render();
      }
      return;
    }

    // Etapa 3: entrar na masmorra (ou voltar ao combate se já estiver em combate)
    this.hide();
    if (!document.body.classList.contains('in-combat')) {
      this.onEnterDungeon?.();
    }
  };

  private readonly handleBackClick = (): void => {
    this.hide();
    if (!document.body.classList.contains('in-combat')) {
      this.onReturnHome?.();
    }
  };

  private readonly handleKeyDown = (event: KeyboardEvent): void => {
    if (!this.visible || event.repeat) return;
    if (event.key === 'Escape') {
      this.handleBackClick();
    }
  };

  private handleVisionStatus(evt: CameraStatusEvent): void {
    if (!this.visible) return;
    const active = evt.status === 'active';
    this.cameraBadge.textContent = active ? 'CÂMERA ATIVA' : 'CÂMERA INATIVA';
    this.cameraBadge.classList.toggle('active', active);
    if (!active) {
      this.statusBarEl.textContent = evt.message ?? 'Ative a webcam para calibrar seus gestos.';
      this.statusBarEl.classList.remove('ok');
    }
  }

  private handleVisionFrame(snap: VisionSnapshot): void {
    if (!this.visible) return;

    // Espelha o frame já renderizado pelo VisionOverlay sem custo extra de OpenCV
    if (this.previewCtx && this.sourceCanvas.width > 0 && this.sourceCanvas.height > 0) {
      this.previewCtx.clearRect(0, 0, this.previewCanvas.width, this.previewCanvas.height);
      this.previewCtx.drawImage(
        this.sourceCanvas,
        0,
        0,
        this.previewCanvas.width,
        this.previewCanvas.height,
      );
    }

    const dt =
      this.lastFrameTimestamp > 0
        ? Math.min(200, Math.max(0, snap.timestamp - this.lastFrameTimestamp))
        : 33;
    this.lastFrameTimestamp = snap.timestamp;

    const claheLabel = snap.claheEnabled ? 'Iluminação adequada' : 'CLAHE desligado';
    if (snap.handDetected) {
      this.statusBarEl.textContent = `Mão detectada · Distância ideal · ${claheLabel}`;
      this.statusBarEl.classList.add('ok');
    } else {
      this.statusBarEl.textContent = `Posicione sua mão na área destacada · ${claheLabel}`;
      this.statusBarEl.classList.remove('ok');
    }

    if (this.wizardStep !== 2) return;

    const target = GESTURE_STEPS[this.activeGestureIndex];
    if (!target) return;

    const matches =
      snap.handDetected &&
      (snap.stableGesture === target.gesture || snap.rawGesture === target.gesture);

    if (matches) {
      this.holdMs = Math.min(HOLD_REQUIRED_MS, this.holdMs + dt);
    } else {
      this.holdMs = Math.max(0, this.holdMs - dt * 1.4);
    }

    const pct = Math.round((this.holdMs / HOLD_REQUIRED_MS) * 100);
    this.progressFillEl.style.width = `${pct}%`;

    if (this.holdMs >= HOLD_REQUIRED_MS) {
      this.completedGestures.add(this.activeGestureIndex);
      this.holdMs = 0;
      if (this.activeGestureIndex < GESTURE_STEPS.length - 1) {
        this.activeGestureIndex += 1;
      } else {
        this.wizardStep = 3;
      }
      this.render();
    }
  }

  private render(): void {
    const running = this.visionService.isRunning();
    this.cameraBadge.textContent = running ? 'CÂMERA ATIVA' : 'CÂMERA INATIVA';
    this.cameraBadge.classList.toggle('active', running);

    this.stepPills.forEach((pill, index) => {
      const stepNum = index + 1;
      pill.classList.toggle('active', stepNum === this.wizardStep);
      pill.classList.toggle('done', stepNum < this.wizardStep);
    });

    this.stepTagEl.textContent = `ETAPA 0${this.wizardStep} DE 03`;

    if (this.wizardStep === 1) {
      this.stepTitleEl.textContent = 'Ativar visão arcana';
      this.stepDescEl.textContent =
        'Autorize a webcam para calibrar enquadramento e reconhecimento de gestos.';
      this.silhouetteEl.innerHTML = renderHandIcon('open_palm', '#F8CD72', 84);
      this.progressLabelEl.textContent = running
        ? 'Câmera pronta para calibrar gestos'
        : 'Aguardando ativação da webcam...';
      this.progressFillEl.style.width = running ? '100%' : '12%';
      this.ctaBtn.textContent = running ? 'Continuar para gestos' : 'Ativar câmera';
    } else if (this.wizardStep === 2) {
      const current = GESTURE_STEPS[this.activeGestureIndex] ?? GESTURE_STEPS[0];
      this.stepTitleEl.textContent = 'Reconhecer seus gestos';
      this.stepDescEl.textContent = 'Faça cada gesto e segure por 2 segundos.';
      this.silhouetteEl.innerHTML = renderHandIcon(current.icon, '#F8CD72', 84);
      this.progressLabelEl.textContent = current.prompt;
      this.progressFillEl.style.width = `${Math.round((this.holdMs / HOLD_REQUIRED_MS) * 100)}%`;
      this.ctaBtn.textContent = 'Continuar calibração';
    } else {
      this.stepTitleEl.textContent = 'Visão calibrada!';
      this.stepDescEl.textContent =
        'Todos os gestos essenciais foram verificados. Você está pronto para conjurar.';
      this.silhouetteEl.innerHTML = renderHandIcon('one_finger', '#86E0AC', 84);
      this.progressLabelEl.textContent = 'Calibração concluída com sucesso';
      this.progressFillEl.style.width = '100%';
      this.ctaBtn.textContent = document.body.classList.contains('in-combat')
        ? 'Voltar ao combate'
        : 'Entrar na masmorra';
    }

    this.checklistEl.innerHTML = GESTURE_STEPS.map((step, index) => {
      const isDone = this.completedGestures.has(index) || this.wizardStep === 3;
      const isCurrent = this.wizardStep === 2 && index === this.activeGestureIndex;
      const stateClass = isCurrent ? 'current' : isDone ? 'done' : 'pending';
      const statusText = isCurrent
        ? 'EM CALIBRAÇÃO'
        : isDone
          ? 'CONCLUÍDO'
          : 'A SEGUIR';
      const iconColor = isDone ? '#86E0AC' : isCurrent ? '#F8CD72' : '#C1AFD0';

      return `
        <button type="button" class="calib-gesture-item ${stateClass}" data-gesture-idx="${index}">
          <span class="calib-gesture-icon">${renderHandIcon(step.icon, iconColor, 26)}</span>
          <span class="calib-gesture-meta">
            <strong>${step.title}</strong>
            <span class="calib-gesture-sub">${step.subtitle}</span>
            <span class="calib-gesture-status">${statusText}</span>
          </span>
        </button>
      `;
    }).join('');

    this.checklistEl.querySelectorAll<HTMLButtonElement>('[data-gesture-idx]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const idx = Number(btn.dataset.gestureIdx);
        if (!Number.isNaN(idx)) {
          this.wizardStep = 2;
          this.activeGestureIndex = idx;
          this.holdMs = 0;
          this.render();
        }
      });
    });
  }

  public dispose(): void {
    this.ctaBtn.removeEventListener('click', this.handleCtaClick);
    this.backBtn.removeEventListener('click', this.handleBackClick);
    window.removeEventListener('keydown', this.handleKeyDown);
    for (const unsub of this.unsubscribers) {
      unsub();
    }
    this.unsubscribers.length = 0;
  }
}
