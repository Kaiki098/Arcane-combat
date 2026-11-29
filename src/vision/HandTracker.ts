import { FilesetResolver, HandLandmarker } from '@mediapipe/tasks-vision';
import { VISION_CONFIG } from '../config/constants';
import type { NormalizedLandmark } from '../types/vision';
import type { IHandTracker } from '../types/visionPorts';

export class HandTracker implements IHandTracker {
  private landmarker: HandLandmarker | null = null;
  private lastTimestampMs = -1;

  public async init(): Promise<void> {
    if (this.landmarker) return;

    const vision = await FilesetResolver.forVisionTasks(VISION_CONFIG.MEDIAPIPE_WASM_PATH);

    try {
      this.landmarker = await HandLandmarker.createFromOptions(vision, {
        baseOptions: {
          modelAssetPath: VISION_CONFIG.MEDIAPIPE_MODEL_URL,
          delegate: 'GPU',
        },
        runningMode: 'VIDEO',
        numHands: 1,
        minHandDetectionConfidence: 0.55,
        minHandPresenceConfidence: 0.5,
        minTrackingConfidence: 0.5,
      });
    } catch {
      // Fallback seguro para CPU caso WebGL/GPU delegate não esteja disponível
      this.landmarker = await HandLandmarker.createFromOptions(vision, {
        baseOptions: {
          modelAssetPath: VISION_CONFIG.MEDIAPIPE_MODEL_URL,
          delegate: 'CPU',
        },
        runningMode: 'VIDEO',
        numHands: 1,
        minHandDetectionConfidence: 0.55,
        minHandPresenceConfidence: 0.5,
        minTrackingConfidence: 0.5,
      });
    }
  }

  public detect(
    source: ImageData | HTMLCanvasElement,
    timestampMs: number,
  ): NormalizedLandmark[] | null {
    if (!this.landmarker) return null;

    // MediaPipe VIDEO mode exige timestamps estritamente crescentes
    const safeTimestamp =
      timestampMs <= this.lastTimestampMs ? this.lastTimestampMs + 1 : timestampMs;
    this.lastTimestampMs = safeTimestamp;

    const result = this.landmarker.detectForVideo(source, safeTimestamp);
    const firstHand = result.landmarks?.[0];
    if (!firstHand || firstHand.length < 21) {
      return null;
    }

    return firstHand.map((lm) => ({ x: lm.x, y: lm.y, z: lm.z }));
  }

  public dispose(): void {
    if (this.landmarker) {
      this.landmarker.close();
      this.landmarker = null;
    }
    this.lastTimestampMs = -1;
  }
}
