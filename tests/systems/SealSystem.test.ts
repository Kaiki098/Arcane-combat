import { describe, expect, it } from 'vitest';
import { SEAL_CONFIG } from '../../src/config/seals';
import { SealSystem } from '../../src/systems/SealSystem';
import type { SpellElement } from '../../src/types/game';
import type { RecognizedGesture } from '../../src/types/vision';

const ALL_SEALS: ReadonlySet<SpellElement> = new Set(['fire', 'ice', 'lightning']);
const ONLY_FIRE: ReadonlySet<SpellElement> = new Set(['fire']);

function step(
  system: SealSystem,
  gesture: RecognizedGesture,
  nowMs: number,
  unlocked: ReadonlySet<SpellElement> = ALL_SEALS,
  handDetected = true,
) {
  return system.update({ gesture, handDetected, nowMs }, unlocked);
}

describe('SealSystem', () => {
  it('adiciona o selo ao mudar de gesto e inicia o cronômetro no primeiro selo', () => {
    const system = new SealSystem();
    const events = step(system, 'one_finger', 1000);

    expect(events).toEqual([{ type: 'seal_added', element: 'fire', sequence: ['fire'] }]);
    expect(system.getSequence()).toEqual(['fire']);
    expect(system.getElapsedMs(1500)).toBe(500);
  });

  it('não repete o evento enquanto o mesmo gesto é sustentado', () => {
    const system = new SealSystem();
    step(system, 'one_finger', 0);

    expect(step(system, 'one_finger', 100)).toEqual([]);
    expect(step(system, 'one_finger', 5000)).toEqual([]);
    expect(system.getSequence()).toEqual(['fire']);
  });

  it('rejeita selo ainda não desbloqueado', () => {
    const system = new SealSystem();
    const events = step(system, 'three_fingers', 0, ONLY_FIRE);

    expect(events).toEqual([{ type: 'seal_rejected', element: 'ice', reason: 'locked' }]);
    expect(system.getSequence()).toEqual([]);
    expect(system.getElapsedMs(100)).toBe(0);
  });

  it('rejeita o mesmo selo em sequência e respeita o máximo de selos', () => {
    const system = new SealSystem();
    step(system, 'one_finger', 0);
    step(system, 'none', 50);
    expect(step(system, 'one_finger', 100)).toEqual([
      { type: 'seal_rejected', element: 'fire', reason: 'repeat' },
    ]);

    step(system, 'three_fingers', 200);
    step(system, 'shaka', 300);
    expect(system.getSequence()).toHaveLength(SEAL_CONFIG.MAX_SEALS);

    expect(step(system, 'one_finger', 400)).toEqual([
      { type: 'seal_rejected', element: 'fire', reason: 'full' },
    ]);
    expect(system.getSequence()).toEqual(['fire', 'ice', 'lightning']);
  });

  it('o punho reinicia a criação e zera o cronômetro', () => {
    const system = new SealSystem();
    step(system, 'one_finger', 0);
    step(system, 'three_fingers', 100);

    const events = step(system, 'closed_fist', 200);
    expect(events).toEqual([{ type: 'reset', hadSeals: true }]);
    expect(system.getSequence()).toEqual([]);
    expect(system.getElapsedMs(300)).toBe(0);

    // Punho sem selos montados também gera reset, mas sem selos
    step(system, 'none', 400);
    expect(step(system, 'closed_fist', 500)).toEqual([{ type: 'reset', hadSeals: false }]);
  });

  it('a mão aberta lança a sequência com o tempo decorrido e limpa a criação', () => {
    const system = new SealSystem();
    step(system, 'one_finger', 1000);
    step(system, 'three_fingers', 1400);

    const events = step(system, 'open_palm', 1900);
    expect(events).toEqual([
      { type: 'release', sequence: ['fire', 'ice'], elapsedMs: 900 },
    ]);
    expect(system.getSequence()).toEqual([]);
    expect(system.getElapsedMs(2000)).toBe(0);
  });

  it('ignora a mão aberta quando não há selos montados', () => {
    const system = new SealSystem();
    expect(step(system, 'open_palm', 0)).toEqual([]);
  });

  it('ignora gestos reservados ou indefinidos sem alterar a criação', () => {
    const system = new SealSystem();
    step(system, 'one_finger', 0);

    expect(step(system, 'two_fingers', 100)).toEqual([]);
    expect(step(system, 'none', 200)).toEqual([]);
    expect(system.getSequence()).toEqual(['fire']);
  });

  it('reinicia a criação quando a mão fica ausente por tempo demais', () => {
    const system = new SealSystem();
    step(system, 'one_finger', 0);

    expect(step(system, 'none', 100, ALL_SEALS, false)).toEqual([]);
    expect(
      step(system, 'none', 100 + SEAL_CONFIG.HAND_LOST_RESET_MS - 1, ALL_SEALS, false),
    ).toEqual([]);
    expect(system.getSequence()).toEqual(['fire']);

    expect(
      step(system, 'none', 100 + SEAL_CONFIG.HAND_LOST_RESET_MS, ALL_SEALS, false),
    ).toEqual([{ type: 'reset', hadSeals: true }]);
    expect(system.getSequence()).toEqual([]);
  });

  it('reset() devolve a máquina ao estado inicial', () => {
    const system = new SealSystem();
    step(system, 'one_finger', 0);
    system.reset();

    expect(system.getSequence()).toEqual([]);
    expect(system.getElapsedMs(100)).toBe(0);
    // Após reset, o mesmo gesto volta a ser tratado como mudança
    expect(step(system, 'one_finger', 200)).toEqual([
      { type: 'seal_added', element: 'fire', sequence: ['fire'] },
    ]);
  });
});
