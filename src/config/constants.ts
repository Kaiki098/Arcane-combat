import type { RecognizedGesture } from '../types/vision';

export const GAME_WIDTH = 1280;
export const GAME_HEIGHT = 720;

/**
 * Janelas de estabilização temporal por gesto (ms).
 * - Selos confirmam rápido para permitir criação veloz de magias.
 * - O punho (reinício) exige mais tempo para não resetar quando a mão passa
 *   por uma pose fechada ao trocar de selo.
 * - O lançamento exige uma janela intermediária para evitar disparos acidentais.
 */
export const STABILIZATION_BY_GESTURE: Partial<Record<RecognizedGesture, number>> & {
  default: number;
} = {
  default: 130,
  closed_fist: 280,
  open_palm: 160,
};

export const VISION_CONFIG = {
  PROCESS_WIDTH: 320,
  PROCESS_HEIGHT: 240,
  /** Intervalo mínimo entre frames de visão (~30 FPS) */
  FRAME_INTERVAL_MS: 33,
  /** Quantidade de frames de ruído tolerados sem resetar o gesto estável */
  HYSTERESIS_TOLERANCE_FRAMES: 1,
  /**
   * Polegar estendido: distância (ponta do polegar -> MCP do indicador) dividida
   * pelo tamanho da palma (pulso -> MCP do médio) acima deste valor.
   */
  THUMB_EXTENDED_RATIO: 0.65,
  /** Cosseno mínimo entre as falanges do polegar para considerá-lo reto */
  THUMB_STRAIGHT_COS: 0.55,
  /** Caminho dos binários WASM locais do MediaPipe */
  MEDIAPIPE_WASM_PATH: `${import.meta.env.BASE_URL}wasm/mediapipe`,
  /** Modelo oficial HandLandmarker (pode ser substituído por /models/hand_landmarker.task) */
  MEDIAPIPE_MODEL_URL:
    'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task',
} as const;

export const PLAYER_CONFIG = {
  MAX_HP: 100,
} as const;

export const TURN_CONFIG = {
  BASE_CHARGES: 4,
  MAX_CHARGES: 6,
} as const;
