import { VISION_CONFIG } from '../config/constants';
import type {
  AimPoint,
  GestureEvaluation,
  NormalizedLandmark,
  RecognizedGesture,
} from '../types/vision';

export interface GestureRecognizerConfig {
  stabilizationMs?: number;
  hysteresisToleranceFrames?: number;
  aimMarginMin?: number;
  aimMarginMax?: number;
}

const FINGER_INDICES = {
  index: { mcp: 5, pip: 6, dip: 7, tip: 8 },
  middle: { mcp: 9, pip: 10, dip: 11, tip: 12 },
  ring: { mcp: 13, pip: 14, dip: 15, tip: 16 },
  pinky: { mcp: 17, pip: 18, dip: 19, tip: 20 },
} as const;

function distance2D(a: NormalizedLandmark, b: NormalizedLandmark): number {
  const dx = a.x - b.x;
  const dy = a.y - b.y;
  return Math.hypot(dx, dy);
}

/**
 * Calcula o cosseno do ângulo entre os vetores (a -> b) e (b -> c).
 * Valor próximo de 1 indica articulação estendida; valor baixo/negativo indica dobra.
 */
function jointStraightnessCos(
  a: NormalizedLandmark,
  b: NormalizedLandmark,
  c: NormalizedLandmark,
): number {
  const v1x = b.x - a.x;
  const v1y = b.y - a.y;
  const v2x = c.x - b.x;
  const v2y = c.y - b.y;
  const len1 = Math.hypot(v1x, v1y);
  const len2 = Math.hypot(v2x, v2y);
  if (len1 < 1e-6 || len2 < 1e-6) return 0;
  return (v1x * v2x + v1y * v2y) / (len1 * len2);
}

function clamp01(value: number): number {
  return Math.max(0, Math.min(1, value));
}

export class GestureRecognizer {
  private readonly stabilizationMs: number;
  private readonly hysteresisToleranceFrames: number;
  private readonly aimMarginMin: number;
  private readonly aimMarginMax: number;

  private stableGesture: RecognizedGesture = 'none';
  private candidateGesture: RecognizedGesture = 'none';
  private candidateSinceMs = 0;
  private mismatchFrames = 0;

  constructor(config: GestureRecognizerConfig = {}) {
    this.stabilizationMs = config.stabilizationMs ?? VISION_CONFIG.STABILIZATION_MS;
    this.hysteresisToleranceFrames =
      config.hysteresisToleranceFrames ?? VISION_CONFIG.HYSTERESIS_TOLERANCE_FRAMES;
    this.aimMarginMin = config.aimMarginMin ?? VISION_CONFIG.AIM_MARGIN_MIN;
    this.aimMarginMax = config.aimMarginMax ?? VISION_CONFIG.AIM_MARGIN_MAX;
  }

  public reset(): void {
    this.stableGesture = 'none';
    this.candidateGesture = 'none';
    this.candidateSinceMs = 0;
    this.mismatchFrames = 0;
  }

  /**
   * Verifica se um dedo (indicador, médio, anelar ou mínimo) está estendido
   * de forma invariante à rotação e escala da mão.
   */
  private isFingerExtended(
    landmarks: NormalizedLandmark[],
    finger: { mcp: number; pip: number; dip: number; tip: number },
  ): boolean {
    const wrist = landmarks[0];
    const mcp = landmarks[finger.mcp];
    const pip = landmarks[finger.pip];
    const dip = landmarks[finger.dip];
    const tip = landmarks[finger.tip];

    const tipDist = distance2D(wrist, tip);
    const pipDist = distance2D(wrist, pip);
    const mcpDist = distance2D(wrist, mcp);

    const cosPip = jointStraightnessCos(mcp, pip, dip);
    const cosDip = jointStraightnessCos(pip, dip, tip);

    const isReachExtended = tipDist > pipDist * 1.12 && tipDist > mcpDist * 1.35;
    const isAngleStraight = cosPip > 0.55 && cosDip > 0.45;

    return isReachExtended && isAngleStraight;
  }

  public classifyLandmarks(landmarks: NormalizedLandmark[] | null): RecognizedGesture {
    if (!landmarks || landmarks.length < 21) {
      return 'none';
    }

    const indexExtended = this.isFingerExtended(landmarks, FINGER_INDICES.index);
    const middleExtended = this.isFingerExtended(landmarks, FINGER_INDICES.middle);
    const ringExtended = this.isFingerExtended(landmarks, FINGER_INDICES.ring);
    const pinkyExtended = this.isFingerExtended(landmarks, FINGER_INDICES.pinky);

    const extendedCount =
      Number(indexExtended) +
      Number(middleExtended) +
      Number(ringExtended) +
      Number(pinkyExtended);

    // Mão aberta -> Fogo (4 dedos principais estendidos)
    if (extendedCount === 4) {
      return 'open_palm';
    }

    // Dois dedos (indicador + médio levantados, anelar + mínimo dobrados) -> Raio
    if (indexExtended && middleExtended && !ringExtended && !pinkyExtended) {
      return 'two_fingers';
    }

    // Punho fechado -> Gelo (nenhum dos 4 dedos principais estendido)
    if (extendedCount === 0) {
      return 'closed_fist';
    }

    return 'none';
  }

  /**
   * Mapeia o centro da palma (landmark 9) para coordenadas de tela [0..1],
   * aplicando espelhamento horizontal e deadzone de borda.
   */
  public computeAimPoint(landmarks: NormalizedLandmark[] | null): AimPoint | null {
    if (!landmarks || landmarks.length < 21) {
      return null;
    }

    const palmCenter = landmarks[9];
    const mirroredX = 1 - palmCenter.x;
    const span = Math.max(0.05, this.aimMarginMax - this.aimMarginMin);

    const normalizedX = clamp01((mirroredX - this.aimMarginMin) / span);
    const normalizedY = clamp01((palmCenter.y - this.aimMarginMin) / span);

    return { x: normalizedX, y: normalizedY };
  }

  public evaluate(
    landmarks: NormalizedLandmark[] | null,
    timestampMs: number,
  ): GestureEvaluation {
    const handDetected = Boolean(landmarks && landmarks.length >= 21);
    const rawGesture = this.classifyLandmarks(landmarks);
    const aimNormalized = this.computeAimPoint(landmarks);

    if (!handDetected) {
      this.reset();
      return {
        handDetected: false,
        rawGesture: 'none',
        stableGesture: 'none',
        aimNormalized: null,
        stabilityProgress: 0,
      };
    }

    if (rawGesture === this.stableGesture) {
      this.candidateGesture = rawGesture;
      this.candidateSinceMs = timestampMs;
      this.mismatchFrames = 0;

      return {
        handDetected: true,
        rawGesture,
        stableGesture: this.stableGesture,
        aimNormalized,
        stabilityProgress: this.stableGesture === 'none' ? 0 : 1,
      };
    }

    // Histerese: ignora oscilações isoladas antes de iniciar a transição de gesto
    if (rawGesture !== this.candidateGesture) {
      this.mismatchFrames += 1;
      if (this.mismatchFrames <= this.hysteresisToleranceFrames && this.stableGesture !== 'none') {
        return {
          handDetected: true,
          rawGesture,
          stableGesture: this.stableGesture,
          aimNormalized,
          stabilityProgress: 1,
        };
      }

      this.candidateGesture = rawGesture;
      this.candidateSinceMs = timestampMs;
      this.mismatchFrames = 0;
    }

    const elapsed = Math.max(0, timestampMs - this.candidateSinceMs);
    const progress =
      this.stabilizationMs <= 0 ? 1 : clamp01(elapsed / this.stabilizationMs);

    if (elapsed >= this.stabilizationMs) {
      this.stableGesture = this.candidateGesture;
      this.mismatchFrames = 0;
    }

    return {
      handDetected: true,
      rawGesture,
      stableGesture: this.stableGesture,
      aimNormalized,
      stabilityProgress: this.stableGesture === rawGesture ? 1 : progress,
    };
  }
}
