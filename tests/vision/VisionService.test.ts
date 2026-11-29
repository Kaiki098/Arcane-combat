import { describe, expect, it, vi } from 'vitest';
import { EventBus } from '../../src/systems/EventBus';
import type { CameraStatus, NormalizedLandmark } from '../../src/types/vision';
import type { ICameraManager, IHandTracker, IImageProcessor } from '../../src/types/visionPorts';
import { GestureRecognizer } from '../../src/vision/GestureRecognizer';
import { VisionService } from '../../src/vision/VisionService';

function createFakeImageData(): ImageData {
  return {
    width: 320,
    height: 240,
    data: new Uint8ClampedArray(320 * 240 * 4),
    colorSpace: 'srgb',
  } as ImageData;
}

describe('VisionService', () => {
  it('propaga erro de permissão negada via EventBus', async () => {
    const bus = new EventBus();
    const statuses: CameraStatus[] = [];
    bus.on('vision:status', (evt) => statuses.push(evt.status));

    const camera: ICameraManager = {
      start: vi.fn(async () => {
        throw new Error('Permissão negada');
      }),
      stop: vi.fn(),
      getVideoElement: () => null,
      getStatus: () => 'denied',
    };

    const processor: IImageProcessor = {
      init: vi.fn(async () => {}),
      processFrame: vi.fn(),
      dispose: vi.fn(),
    };

    const tracker: IHandTracker = {
      init: vi.fn(async () => {}),
      detect: vi.fn(() => null),
      dispose: vi.fn(),
    };

    const service = new VisionService({ camera, processor, tracker, eventBus: bus });

    await expect(service.start()).rejects.toThrow('Permissão negada');
    expect(statuses).toEqual(['requesting', 'denied']);
    expect(service.isRunning()).toBe(false);
  });

  it('respeita throttling de FPS, trata ausência de mão e libera recursos no dispose()', async () => {
    const bus = new EventBus();
    const emittedFrames = vi.fn();
    bus.on('vision:frame', emittedFrames);

    let status: CameraStatus = 'idle';
    const camera: ICameraManager = {
      start: vi.fn(async () => {
        status = 'active';
        return {} as HTMLVideoElement;
      }),
      stop: vi.fn(() => {
        status = 'stopped';
      }),
      getVideoElement: () => null,
      getStatus: () => status,
    };

    const processor: IImageProcessor = {
      init: vi.fn(async () => {}),
      processFrame: vi.fn((input, useClahe) => ({
        imageData: input,
        motionEnergy: 0.42,
        claheApplied: useClahe,
      })),
      dispose: vi.fn(),
    };

    const tracker: IHandTracker = {
      init: vi.fn(async () => {}),
      detect: vi.fn((): NormalizedLandmark[] | null => null),
      dispose: vi.fn(),
    };

    const service = new VisionService({
      camera,
      processor,
      tracker,
      recognizer: new GestureRecognizer({ stabilizationMs: 0 }),
      eventBus: bus,
      frameIntervalMs: 50,
    });

    await service.start();
    expect(service.isRunning()).toBe(true);

    const frame = createFakeImageData();
    const first = service.processImageData(frame, 100);
    expect(first).not.toBeNull();
    expect(first?.handDetected).toBe(false);
    expect(first?.motionEnergy).toBe(0.42);
    expect(first?.claheEnabled).toBe(true);

    // Frame dentro da janela de throttling (120 - 100 < 50) é ignorado
    const throttled = service.processImageData(frame, 120);
    expect(throttled).toBeNull();
    expect(processor.processFrame).toHaveBeenCalledTimes(1);

    // Após 50ms processa novamente
    const second = service.processImageData(frame, 160);
    expect(second).not.toBeNull();
    expect(processor.processFrame).toHaveBeenCalledTimes(2);

    service.dispose();
    expect(camera.stop).toHaveBeenCalledTimes(1);
    expect(processor.dispose).toHaveBeenCalledTimes(1);
    expect(tracker.dispose).toHaveBeenCalledTimes(1);
    expect(service.isRunning()).toBe(false);
  });
});
