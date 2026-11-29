import { STABILIZATION_BY_GESTURE, VISION_CONFIG } from '../config/constants';
import type {
  GestureEvaluation,
  NormalizedLandmark,
  RecognizedGesture,
} from '../types/vision';

export type StabilizationConfig =
  | number
  | (Partial<Record<RecognizedGesture, number>> & { default?: number });

export interface GestureRecognizerConfig {
  /** Janela de estabilização: valor único ou mapa por gesto */
  stabilizationMs?: StabilizationConfig;
  hysteresisToleranceFrames?: number;
  thumbExtendedRatio?: number;
  thumbStraightCos?: number;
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
  private readonly stabilization: StabilizationConfig;
  private readonly hysteresisToleranceFrames: number;
  private readonly thumbExtendedRatio: number;
  private readonly thumbStraightCos: number;

  private stableGesture: RecognizedGesture = 'none';
  private candidateGesture: RecognizedGesture = 'none';
  private candidateSinceMs = 0;
  private mismatchFrames = 0;

  constructor(config: GestureRecognizerConfig = {}) {
    this.stabilization = config.stabilizationMs ?? STABILIZATION_BY_GESTURE;
    this.hysteresisToleranceFrames =
      config.hysteresisToleranceFrames ?? VISION_CONFIG.HYSTERESIS_TOLERANCE_FRAMES;
    this.thumbExtendedRatio = config.thumbExtendedRatio ?? VISION_CONFIG.THUMB_EXTENDED_RATIO;
    this.thumbStraightCos = config.thumbStraightCos ?? VISION_CONFIG.THUMB_STRAIGHT_COS;
  }

  public reset(): void {
    this.stableGesture = 'none';
    this.candidateGesture = 'none';
    this.candidateSinceMs = 0;
    this.mismatchFrames = 0;
  }

  /** Janela de estabilização (ms) necessária para confirmar o gesto informado. */
  public getStabilizationMs(gesture: RecognizedGesture): number {
    const cfg = this.stabilization;
    if (typeof cfg === 'number') return cfg;
    return cfg[gesture] ?? cfg.default ?? STABILIZATION_BY_GESTURE.default;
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

  /**
   * Polegar estendido: independe de mão esquerda/direita, pois usa a distância
   * da ponta do polegar até o MCP do indicador normalizada pelo tamanho da palma.
   */
  private isThumbExtended(landmarks: NormalizedLandmark[]): boolean {
    const palmSize = distance2D(landmarks[0], landmarks[9]);
    if (palmSize < 1e-6) return false;

    const reach = distance2D(landmarks[4], landmarks[5]) / palmSize;
    const straight = jointStraightnessCos(landmarks[2], landmarks[3], landmarks[4]);

    return reach > this.thumbExtendedRatio && straight > this.thumbStraightCos;
  }

  public classifyLandmarks(landmarks: NormalizedLandmark[] | null): RecognizedGesture {
    if (!landmarks || landmarks.length < 21) {
      return 'none';
    }

    const index = this.isFingerExtended(landmarks, FINGER_INDICES.index);
    const middle = this.isFingerExtended(landmarks, FINGER_INDICES.middle);
    const ring = this.isFingerExtended(landmarks, FINGER_INDICES.ring);
    const pinky = this.isFingerExtended(landmarks, FINGER_INDICES.pinky);

    // Mão aberta -> lançar
    if (index && middle && ring && pinky) return 'open_palm';

    // Shaka -> selo de Raio (único gesto em que o polegar importa)
    if (!index && !middle && !ring && pinky && this.isThumbExtended(landmarks)) {
      return 'shaka';
    }

    // 3 dedos (indicador, médio, anelar) -> selo de Gelo
    if (index && middle && ring && !pinky) return 'three_fingers';

    // 2 dedos -> reservado
    if (index && middle && !ring && !pinky) return 'two_fingers';

    // 1 dedo (indicador) -> selo de Fogo
    if (index && !middle && !ring && !pinky) return 'one_finger';

    // Punho -> reiniciar
    if (!index && !middle && !ring && !pinky) return 'closed_fist';

    return 'none';
  }

  public evaluate(
    landmarks: NormalizedLandmark[] | null,
    timestampMs: number,
  ): GestureEvaluation {
    const handDetected = Boolean(landmarks && landmarks.length >= 21);
    const rawGesture = this.classifyLandmarks(landmarks);

    if (!handDetected) {
      this.reset();
      return {
        handDetected: false,
        rawGesture: 'none',
        stableGesture: 'none',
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
          stabilityProgress: 1,
        };
      }

      this.candidateGesture = rawGesture;
      this.candidateSinceMs = timestampMs;
      this.mismatchFrames = 0;
    }

    const windowMs = this.getStabilizationMs(this.candidateGesture);
    const elapsed = Math.max(0, timestampMs - this.candidateSinceMs);
    const progress = windowMs <= 0 ? 1 : clamp01(elapsed / windowMs);

    if (elapsed >= windowMs) {
      this.stableGesture = this.candidateGesture;
      this.mismatchFrames = 0;
    }

    return {
      handDetected: true,
      rawGesture,
      stableGesture: this.stableGesture,
      stabilityProgress: this.stableGesture === rawGesture ? 1 : progress,
    };
  }
}
