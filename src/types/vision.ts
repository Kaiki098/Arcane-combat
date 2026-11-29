export interface NormalizedLandmark {
  x: number;
  y: number;
  z: number;
}

export type RecognizedGesture = 'open_palm' | 'closed_fist' | 'two_fingers' | 'none';

export type CameraStatus = 'idle' | 'requesting' | 'active' | 'denied' | 'error' | 'stopped';

export interface CameraStatusEvent {
  status: CameraStatus;
  message?: string;
}

export interface AimPoint {
  /** Coordenada X normalizada [0..1] já espelhada para o espaço de tela */
  x: number;
  /** Coordenada Y normalizada [0..1] */
  y: number;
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
  aimNormalized: AimPoint | null;
  stabilityProgress: number;
}

export interface VisionSnapshot extends GestureEvaluation {
  motionEnergy: number;
  claheEnabled: boolean;
  landmarks: NormalizedLandmark[] | null;
  timestamp: number;
}
