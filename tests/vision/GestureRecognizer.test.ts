import { describe, expect, it } from 'vitest';
import type { NormalizedLandmark } from '../../src/types/vision';
import { GestureRecognizer } from '../../src/vision/GestureRecognizer';

interface SyntheticHandOptions {
  extended: {
    index: boolean;
    middle: boolean;
    ring: boolean;
    pinky: boolean;
  };
  /** Centro da palma (landmark 9) */
  palmX?: number;
  palmY?: number;
  /** Rotação em radianos ao redor do pulso para testar invariância */
  rotationRad?: number;
}

function rotatePoint(
  x: number,
  y: number,
  ox: number,
  oy: number,
  angle: number,
): NormalizedLandmark {
  const dx = x - ox;
  const dy = y - oy;
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  return {
    x: ox + dx * cos - dy * sin,
    y: oy + dx * sin + dy * cos,
    z: 0,
  };
}

function createSyntheticHand(options: SyntheticHandOptions): NormalizedLandmark[] {
  const palmX = options.palmX ?? 0.5;
  const palmY = options.palmY ?? 0.5;
  const angle = options.rotationRad ?? 0;

  // Pulso abaixo do centro da palma
  const wx = palmX;
  const wy = palmY + 0.14;

  const raw: Array<[number, number]> = new Array(21);
  raw[0] = [wx, wy];

  // Polegar (1..4)
  raw[1] = [wx - 0.05, wy - 0.03];
  raw[2] = [wx - 0.08, wy - 0.07];
  raw[3] = [wx - 0.1, wy - 0.11];
  raw[4] = [wx - 0.12, wy - 0.14];

  const fingerConfigs: Array<{
    key: keyof SyntheticHandOptions['extended'];
    baseIdx: number;
    offsetX: number;
  }> = [
    { key: 'index', baseIdx: 5, offsetX: -0.045 },
    { key: 'middle', baseIdx: 9, offsetX: 0 },
    { key: 'ring', baseIdx: 13, offsetX: 0.045 },
    { key: 'pinky', baseIdx: 17, offsetX: 0.085 },
  ];

  for (const fc of fingerConfigs) {
    const mcpX = palmX + fc.offsetX;
    const mcpY = palmY;
    raw[fc.baseIdx] = [mcpX, mcpY];

    if (options.extended[fc.key]) {
      raw[fc.baseIdx + 1] = [mcpX, mcpY - 0.06];
      raw[fc.baseIdx + 2] = [mcpX, mcpY - 0.11];
      raw[fc.baseIdx + 3] = [mcpX, mcpY - 0.16];
    } else {
      // Dedo flexionado dobrando de volta em direção à palma
      raw[fc.baseIdx + 1] = [mcpX, mcpY - 0.04];
      raw[fc.baseIdx + 2] = [mcpX, mcpY + 0.01];
      raw[fc.baseIdx + 3] = [mcpX, mcpY + 0.04];
    }
  }

  return raw.map(([x, y]) => rotatePoint(x, y, wx, wy, angle));
}

describe('GestureRecognizer', () => {
  it('classifica corretamente mão aberta (Fogo), punho (Gelo) e dois dedos (Raio)', () => {
    const recognizer = new GestureRecognizer();

    const openPalm = createSyntheticHand({
      extended: { index: true, middle: true, ring: true, pinky: true },
    });
    const closedFist = createSyntheticHand({
      extended: { index: false, middle: false, ring: false, pinky: false },
    });
    const twoFingers = createSyntheticHand({
      extended: { index: true, middle: true, ring: false, pinky: false },
    });

    expect(recognizer.classifyLandmarks(openPalm)).toBe('open_palm');
    expect(recognizer.classifyLandmarks(closedFist)).toBe('closed_fist');
    expect(recognizer.classifyLandmarks(twoFingers)).toBe('two_fingers');
    expect(recognizer.classifyLandmarks(null)).toBe('none');
  });

  it('mantém reconhecimento invariante quando a mão está inclinada em 70 graus', () => {
    const recognizer = new GestureRecognizer();
    const tiltedTwoFingers = createSyntheticHand({
      extended: { index: true, middle: true, ring: false, pinky: false },
      rotationRad: (70 * Math.PI) / 180,
    });

    expect(recognizer.classifyLandmarks(tiltedTwoFingers)).toBe('two_fingers');
  });

  it('aplica estabilização temporal e histerese contra ruído de 1 frame', () => {
    const recognizer = new GestureRecognizer({
      stabilizationMs: 180,
      hysteresisToleranceFrames: 1,
    });

    const fireHand = createSyntheticHand({
      extended: { index: true, middle: true, ring: true, pinky: true },
    });
    const iceHand = createSyntheticHand({
      extended: { index: false, middle: false, ring: false, pinky: false },
    });

    // Inicia detecção de Fogo em t=0 -> ainda não estabilizou
    const e1 = recognizer.evaluate(fireHand, 0);
    expect(e1.rawGesture).toBe('open_palm');
    expect(e1.stableGesture).toBe('none');

    // Em t=100ms -> em progresso
    const e2 = recognizer.evaluate(fireHand, 100);
    expect(e2.stableGesture).toBe('none');
    expect(e2.stabilityProgress).toBeGreaterThan(0.5);

    // Em t=180ms -> confirma Fogo
    const e3 = recognizer.evaluate(fireHand, 180);
    expect(e3.stableGesture).toBe('open_palm');
    expect(e3.stabilityProgress).toBe(1);

    // 1 frame de ruído (punho isolado) é absorvido pela histerese sem trocar a magia
    const noise = recognizer.evaluate(iceHand, 240);
    expect(noise.stableGesture).toBe('open_palm');

    // Volta para Fogo -> continua estável
    const back = recognizer.evaluate(fireHand, 300);
    expect(back.stableGesture).toBe('open_palm');
  });

  it('mapeia a mira com espelhamento horizontal e deadzone de borda', () => {
    const recognizer = new GestureRecognizer({
      aimMarginMin: 0.15,
      aimMarginMax: 0.85,
    });

    // Mão no centro (0.5, 0.5) -> mira no centro (0.5, 0.5)
    const centerHand = createSyntheticHand({
      extended: { index: true, middle: true, ring: true, pinky: true },
      palmX: 0.5,
      palmY: 0.5,
    });
    const centerAim = recognizer.computeAimPoint(centerHand);
    expect(centerAim?.x).toBeCloseTo(0.5, 2);
    expect(centerAim?.y).toBeCloseTo(0.5, 2);

    // Mão próxima da borda esquerda da câmera (x=0.1) -> espelhada vai para direita (x=1.0)
    const rightMirroredHand = createSyntheticHand({
      extended: { index: true, middle: true, ring: true, pinky: true },
      palmX: 0.1,
      palmY: 0.1,
    });
    const edgeAim = recognizer.computeAimPoint(rightMirroredHand);
    expect(edgeAim).toEqual({ x: 1, y: 0 });
  });
});
