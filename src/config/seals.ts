import type { RecognizedGesture } from '../types/vision';
import type { SealDefinition, SpellElement } from '../types/game';

export const SEAL_CONFIG = {
  /** Máximo de selos por magia */
  MAX_SEALS: 3,
  /** Tempo sem mão detectada que reinicia a criação em andamento */
  HAND_LOST_RESET_MS: 1200,
  /** Combinação sem receita gasta uma carga do turno */
  FIZZLE_COSTS_CHARGE: true,
} as const;

export const SEAL_DEFINITIONS: Record<SpellElement, SealDefinition> = {
  fire: {
    element: 'fire',
    name: 'Fogo',
    gesture: 'one_finger',
    gestureLabel: '1 dedo (indicador)',
    glyph: '☝️',
    colorHex: 0xff6b2b,
    cssColor: '#ff6b2b',
  },
  ice: {
    element: 'ice',
    name: 'Gelo',
    gesture: 'three_fingers',
    gestureLabel: '3 dedos (indicador, médio e anelar)',
    glyph: '3️⃣',
    colorHex: 0x48d1ff,
    cssColor: '#48d1ff',
  },
  lightning: {
    element: 'lightning',
    name: 'Raio',
    gesture: 'shaka',
    gestureLabel: 'Shaka (polegar e mindinho)',
    glyph: '🤙',
    colorHex: 0xffd54f,
    cssColor: '#ffd54f',
  },
};

export const SEAL_ORDER: readonly SpellElement[] = ['fire', 'ice', 'lightning'];

export const GESTURE_TO_SEAL: Partial<Record<RecognizedGesture, SpellElement>> = {
  one_finger: 'fire',
  three_fingers: 'ice',
  shaka: 'lightning',
};

export const GESTURE_DISPLAY_NAMES: Record<RecognizedGesture, string> = {
  open_palm: 'Mão Aberta (Lançar)',
  closed_fist: 'Punho (Reiniciar)',
  one_finger: '1 Dedo (Selo de Fogo)',
  three_fingers: '3 Dedos (Selo de Gelo)',
  shaka: 'Shaka (Selo de Raio)',
  two_fingers: '2 Dedos (Reservado)',
  none: 'Nenhum',
};

export function gestureToSeal(gesture: RecognizedGesture): SpellElement | null {
  return GESTURE_TO_SEAL[gesture] ?? null;
}
