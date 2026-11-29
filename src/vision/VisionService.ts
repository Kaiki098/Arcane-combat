import { VISION_CONFIG } from '../config/constants';
import type { EventBus } from '../systems/EventBus';
import type { CameraStatus, VisionSnapshot } from '../types/vision';
import type { ICameraManager, IHandTracker, IImageProcessor } from '../types/visionPorts';
import { GestureRecognizer } from './GestureRecognizer';
import type { VisionOverlay } from './VisionOverlay';

export interface VisionServiceDeps {
  camera: ICameraManager;
  processor: IImageProcessor;
  tracker: IHandTracker;
  recognizer?: GestureRecognizer;
  eventBus: EventBus;
  overlay?: VisionOverlay;
  frameIntervalMs?: number;
}

export class VisionService {
  private readonly camera: ICameraManager;
  private readonly processor: IImageProcessor;
  private readonly tracker: IHandTracker;
  private readonly recognizer: GestureRecognizer;
  private readonly eventBus: EventBus;
  private readonly overlay?: VisionOverlay;
  private readonly frameIntervalMs: number;

  private running = false;
  private claheEnabled = true;
  private rafId: number | null = null;
  private lastProcessTimeMs = -Infinity;
  private workCanvas: HTMLCanvasElement | null = null;
  private workCtx: CanvasRenderingContext2D | null = null;
  private latestSnapshot: VisionSnapshot | null = null;

  constructor(deps: VisionServiceDeps) {
    this.camera = deps.camera;
    this.processor = deps.processor;
    this.tracker = deps.tracker;
    this.recognizer = deps.recognizer ?? new GestureRecognizer();
    this.eventBus = deps.eventBus;
    this.overlay = deps.overlay;
    this.frameIntervalMs = deps.frameIntervalMs ?? VISION_CONFIG.FRAME_INTERVAL_MS;
  }

  public isRunning(): boolean {
    return this.running;
  }

  public isClaheEnabled(): boolean {
    return this.claheEnabled;
  }

  public setClaheEnabled(enabled: boolean): void {
    this.claheEnabled = enabled;
  }

  public getLatestSnapshot(): VisionSnapshot | null {
    return this.latestSnapshot;
  }

  public getStatus(): CameraStatus {
    return this.camera.getStatus();
  }

  public async start(): Promise<void> {
    if (this.running) return;

    this.eventBus.emit('vision:status', {
      status: 'requesting',
      message: 'Solicitando acesso à webcam e carregando modelos...',
    });

    try {
      await this.camera.start();
      await Promise.all([
        this.processor.init(VISION_CONFIG.PROCESS_WIDTH, VISION_CONFIG.PROCESS_HEIGHT),
        this.tracker.init(),
      ]);

      this.ensureWorkCanvas();
      this.running = true;
      this.lastProcessTimeMs = -Infinity;
      this.recognizer.reset();

      this.eventBus.emit('vision:status', {
        status: 'active',
        message: 'Visão arcana ativa',
      });

      this.scheduleNextFrame();
    } catch (error) {
      this.running = false;
      const status = this.camera.getStatus() === 'denied' ? 'denied' : 'error';
      const message =
        error instanceof Error ? error.message : 'Erro ao iniciar a visão computacional.';
      this.eventBus.emit('vision:status', { status, message });
      throw error;
    }
  }

  public stop(): void {
    this.running = false;
    if (this.rafId !== null && typeof cancelAnimationFrame === 'function') {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }

    this.camera.stop();
    this.recognizer.reset();
    this.overlay?.clear();

    this.latestSnapshot = {
      handDetected: false,
      rawGesture: 'none',
      stableGesture: 'none',
      aimNormalized: null,
      motionEnergy: 0,
      stabilityProgress: 0,
      claheEnabled: this.claheEnabled,
      landmarks: null,
      timestamp: Date.now(),
    };

    this.eventBus.emit('vision:frame', this.latestSnapshot);
    this.eventBus.emit('vision:status', {
      status: 'stopped',
      message: 'Webcam encerrada pelo usuário.',
    });
  }

  public dispose(): void {
    this.stop();
    this.processor.dispose();
    this.tracker.dispose();
    this.workCanvas = null;
    this.workCtx = null;
  }

  /**
   * Processa um único frame de ImageData respeitando o throttling de FPS.
   * Exposto como método público para permitir testes determinísticos sem DOM/webcam.
   */
  public processImageData(input: ImageData, timestampMs: number): VisionSnapshot | null {
    if (!this.running) return null;
    if (timestampMs - this.lastProcessTimeMs < this.frameIntervalMs) {
      return null;
    }

    this.lastProcessTimeMs = timestampMs;

    const processed = this.processor.processFrame(input, this.claheEnabled);
    let sourceForTracker: ImageData | HTMLCanvasElement = processed.imageData;

    if (this.workCtx && this.workCanvas) {
      this.workCtx.putImageData(processed.imageData, 0, 0);
      sourceForTracker = this.workCanvas;
    }

    const landmarks = this.tracker.detect(sourceForTracker, timestampMs);
    const evaluation = this.recognizer.evaluate(landmarks, timestampMs);

    const snapshot: VisionSnapshot = {
      ...evaluation,
      motionEnergy: processed.motionEnergy,
      claheEnabled: processed.claheApplied,
      landmarks,
      timestamp: timestampMs,
    };

    this.latestSnapshot = snapshot;
    this.eventBus.emit('vision:frame', snapshot);

    if (this.overlay && this.workCanvas) {
      this.overlay.render(this.workCanvas, snapshot);
    }

    return snapshot;
  }

  private ensureWorkCanvas(): void {
    if (typeof document === 'undefined') return;
    if (!this.workCanvas) {
      this.workCanvas = document.createElement('canvas');
      this.workCanvas.width = VISION_CONFIG.PROCESS_WIDTH;
      this.workCanvas.height = VISION_CONFIG.PROCESS_HEIGHT;
      this.workCtx = this.workCanvas.getContext('2d', { willReadFrequently: true });
    }
  }

  private scheduleNextFrame(): void {
    if (!this.running || typeof requestAnimationFrame !== 'function') return;

    this.rafId = requestAnimationFrame((nowMs) => {
      if (!this.running) return;

      const video = this.camera.getVideoElement();
      if (video && video.readyState >= 2 && this.workCtx && this.workCanvas) {
        if (nowMs - this.lastProcessTimeMs >= this.frameIntervalMs) {
          this.workCtx.drawImage(
            video,
            0,
            0,
            VISION_CONFIG.PROCESS_WIDTH,
            VISION_CONFIG.PROCESS_HEIGHT,
          );
          const imageData = this.workCtx.getImageData(
            0,
            0,
            VISION_CONFIG.PROCESS_WIDTH,
            VISION_CONFIG.PROCESS_HEIGHT,
          );
          this.processImageData(imageData, nowMs);
        }
      }

      this.scheduleNextFrame();
    });
  }
}
