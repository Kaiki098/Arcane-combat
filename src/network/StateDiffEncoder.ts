import type { RemotePacket } from '../types/remote';
import type { RecognizedGesture, VisionSnapshot } from '../types/vision';

export interface StateDiffOptions {
  motionIntervalMs?: number;
  heartbeatIntervalMs?: number;
  motionEpsilon?: number;
}

/**
 * Reduz o volume de mensagens da câmera (~30 FPS -> eventos discretos + throttle de movimento),
 * enviando imediatamente em trocas de gesto ou presença de mão.
 */
export class StateDiffEncoder {
  private readonly motionIntervalMs: number;
  private readonly heartbeatIntervalMs: number;
  private readonly motionEpsilon: number;

  private lastHandDetected: boolean | null = null;
  private lastGesture: RecognizedGesture | null = null;
  private lastMotion = -1;
  private lastSentMs = -Infinity;
  private lastMotionSentMs = -Infinity;

  constructor(options: StateDiffOptions = {}) {
    this.motionIntervalMs = options.motionIntervalMs ?? 200;
    this.heartbeatIntervalMs = options.heartbeatIntervalMs ?? 1200;
    this.motionEpsilon = options.motionEpsilon ?? 0.05;
  }

  public reset(): void {
    this.lastHandDetected = null;
    this.lastGesture = null;
    this.lastMotion = -1;
    this.lastSentMs = -Infinity;
    this.lastMotionSentMs = -Infinity;
  }

  public encode(snapshot: VisionSnapshot, nowMs: number = snapshot.timestamp): RemotePacket | null {
    const gestureChanged =
      this.lastHandDetected !== snapshot.handDetected ||
      this.lastGesture !== snapshot.stableGesture;

    const motionDue =
      nowMs - this.lastMotionSentMs >= this.motionIntervalMs &&
      Math.abs(snapshot.motionEnergy - this.lastMotion) >= this.motionEpsilon;

    const heartbeatDue = nowMs - this.lastSentMs >= this.heartbeatIntervalMs;

    if (!gestureChanged && !motionDue && !heartbeatDue) {
      return null;
    }

    const roundedMotion = Math.max(0, Math.min(1, Math.round(snapshot.motionEnergy * 100) / 100));
    this.lastHandDetected = snapshot.handDetected;
    this.lastGesture = snapshot.stableGesture;
    this.lastSentMs = nowMs;

    if (gestureChanged || motionDue) {
      this.lastMotion = roundedMotion;
      this.lastMotionSentMs = nowMs;
    }

    return {
      t: 'v',
      h: snapshot.handDetected ? 1 : 0,
      g: snapshot.stableGesture,
      m: roundedMotion,
      ts: Math.round(snapshot.timestamp),
    };
  }
}
