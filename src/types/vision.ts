export interface NormalizedLandmark {
  x: number;
  y: number;
  z: number;
}

/**
 * Gestos reconhecidos pelo GestureRecognizer.
 * - open_palm: lança a magia montada
 * - closed_fist: reinicia a criação de magia (posição inicial)
 * - one_finger: selo de Fogo
 * - three_fingers: selo de Gelo (indicador + médio + anelar)
 * - shaka: selo de Raio (polegar + mindinho)
 * - two_fingers: reservado para um futuro elemento
 */
export type RecognizedGesture =
  | 'open_palm'
  | 'closed_fist'
  | 'one_finger'
  | 'three_fingers'
  | 'shaka'
  | 'two_fingers'
  | 'none';

export type CameraStatus = 'idle' | 'requesting' | 'active' | 'denied' | 'error' | 'stopped';

export interface CameraStatusEvent {
  status: CameraStatus;
  message?: string;
}

export interface OpenCvProcessResult {
  imageData: ImageData;
  /** Índice normalizado [0..1] de energia de movimento entre frames */
  motionEnergy: number;
  claheApplied: boolean;
}

export interface GestureEvaluation {
  handDetected: boolean;
  rawGesture: RecognizedGesture;
  stableGesture: RecognizedGesture;
  stabilityProgress: number;
}

export interface VisionSnapshot extends GestureEvaluation {
  motionEnergy: number;
  claheEnabled: boolean;
  landmarks: NormalizedLandmark[] | null;
  timestamp: number;
}
