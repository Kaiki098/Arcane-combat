export const GAME_WIDTH = 1280;
export const GAME_HEIGHT = 720;

export const VISION_CONFIG = {
  PROCESS_WIDTH: 320,
  PROCESS_HEIGHT: 240,
  /** Intervalo mínimo entre frames de visão (~18 FPS) */
  FRAME_INTERVAL_MS: 55,
  /** Tempo contínuo para confirmar mudança de gesto */
  STABILIZATION_MS: 180,
  /** Quantidade de frames de ruído tolerados sem resetar o gesto estável */
  HYSTERESIS_TOLERANCE_FRAMES: 1,
  /** Deadzone de borda na webcam para alcançar os cantos da arena */
  AIM_MARGIN_MIN: 0.15,
  AIM_MARGIN_MAX: 0.85,
  /** Suavização exponencial (Lerp) do retículo na cena Phaser (60 FPS) */
  AIM_LERP_FACTOR: 0.22,
  /** Caminho dos binários WASM locais do MediaPipe */
  MEDIAPIPE_WASM_PATH: '/wasm/mediapipe',
  /** Modelo oficial HandLandmarker (pode ser substituído por /models/hand_landmarker.task) */
  MEDIAPIPE_MODEL_URL:
    'https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task',
} as const;

export const PLAYER_CONFIG = {
  MAX_HP: 100,
  RADIUS: 28,
  INVULNERABILITY_MS: 550,
} as const;

export const WAVE_CONFIG = {
  INITIAL_SPAWN_INTERVAL_MS: 2200,
  MIN_SPAWN_INTERVAL_MS: 750,
  WAVE_DURATION_MS: 20000,
  SPAWN_ACCELERATION_PER_WAVE_MS: 180,
} as const;
