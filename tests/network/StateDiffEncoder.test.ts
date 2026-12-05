import { describe, expect, it } from 'vitest';
import { StateDiffEncoder } from '../../src/network/StateDiffEncoder';
import type { VisionSnapshot } from '../../src/types/vision';

function makeSnapshot(overrides: Partial<VisionSnapshot> = {}): VisionSnapshot {
  return {
    handDetected: true,
    rawGesture: 'one_finger',
    stableGesture: 'one_finger',
    stabilityProgress: 1,
    landmarks: [],
    motionEnergy: 0.1,
    claheEnabled: true,
    timestamp: 1000,
    ...overrides,
  };
}

describe('StateDiffEncoder', () => {
  it('envia imediatamente na primeira leitura e em mudanças de gesto/presença de mão', () => {
    const encoder = new StateDiffEncoder({ motionIntervalMs: 200, heartbeatIntervalMs: 1200 });

    const first = encoder.encode(makeSnapshot({ timestamp: 1000 }), 1000);
    expect(first).toEqual({ t: 'v', h: 1, g: 'one_finger', m: 0.1, ts: 1000 });

    // Mesmo gesto e mesmo motion logo após 30ms -> suprimido
    expect(encoder.encode(makeSnapshot({ timestamp: 1030 }), 1030)).toBeNull();

    // Troca de gesto após 30ms -> enviado imediatamente
    const changed = encoder.encode(
      makeSnapshot({ stableGesture: 'open_palm', timestamp: 1060 }),
      1060,
    );
    expect(changed).toEqual({ t: 'v', h: 1, g: 'open_palm', m: 0.1, ts: 1060 });

    // Perda da mão -> enviado imediatamente
    const lost = encoder.encode(
      makeSnapshot({ handDetected: false, stableGesture: 'none', timestamp: 1090 }),
      1090,
    );
    expect(lost).toEqual({ t: 'v', h: 0, g: 'none', m: 0.1, ts: 1090 });
  });

  it('aplica throttle no motionEnergy e mantém heartbeat periódico', () => {
    const encoder = new StateDiffEncoder({ motionIntervalMs: 200, heartbeatIntervalMs: 1000 });

    expect(encoder.encode(makeSnapshot({ motionEnergy: 0.1, timestamp: 0 }), 0)).not.toBeNull();

    // Movimento mudou dentro da janela de 200ms -> suprimido
    expect(encoder.encode(makeSnapshot({ motionEnergy: 0.5, timestamp: 120 }), 120)).toBeNull();

    // Movimento passou dos 200ms -> enviado
    const motionPacket = encoder.encode(makeSnapshot({ motionEnergy: 0.5, timestamp: 220 }), 220);
    expect(motionPacket).toEqual({ t: 'v', h: 1, g: 'one_finger', m: 0.5, ts: 220 });

    // Sem mudanças, mas atingiu heartbeat de 1000ms -> enviado
    expect(encoder.encode(makeSnapshot({ motionEnergy: 0.5, timestamp: 900 }), 900)).toBeNull();
    expect(encoder.encode(makeSnapshot({ motionEnergy: 0.5, timestamp: 1300 }), 1300)).not.toBeNull();
  });
});
