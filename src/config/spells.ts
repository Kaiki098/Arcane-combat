import type { SpellDefinition, SpellElement } from '../types/game';
import type { RecognizedGesture } from '../types/vision';

export const SPELL_DEFINITIONS: Record<SpellElement, SpellDefinition> = {
  fire: {
    element: 'fire',
    name: 'Fogo',
    gesture: 'open_palm',
    gestureLabel: 'Mão Aberta',
    damage: 28,
    cooldownMs: 420,
    projectileSpeed: 560,
    colorHex: 0xff6b2b,
    cssColor: '#ff6b2b',
  },
  ice: {
    element: 'ice',
    name: 'Gelo',
    gesture: 'closed_fist',
    gestureLabel: 'Punho Fechado',
    damage: 22,
    cooldownMs: 520,
    projectileSpeed: 500,
    colorHex: 0x48d1ff,
    cssColor: '#48d1ff',
    statusEffect: {
      type: 'slow',
      durationMs: 2500,
      speedMultiplier: 0.45,
    },
  },
  lightning: {
    element: 'lightning',
    name: 'Raio',
    gesture: 'two_fingers',
    gestureLabel: 'Dois Dedos',
    damage: 20,
    cooldownMs: 680,
    projectileSpeed: 760,
    colorHex: 0xffd54f,
    cssColor: '#ffd54f',
    statusEffect: {
      type: 'stun',
      durationMs: 1100,
      speedMultiplier: 0,
    },
  },
};

export const GESTURE_TO_SPELL: Record<RecognizedGesture, SpellElement | null> = {
  open_palm: 'fire',
  closed_fist: 'ice',
  two_fingers: 'lightning',
  none: null,
};

export const GESTURE_DISPLAY_NAMES: Record<RecognizedGesture, string> = {
  open_palm: 'Mão Aberta (Fogo)',
  closed_fist: 'Punho Fechado (Gelo)',
  two_fingers: 'Dois Dedos (Raio)',
  none: 'Nenhum',
};

export function gestureToSpell(gesture: RecognizedGesture): SpellElement | null {
  return GESTURE_TO_SPELL[gesture];
}
