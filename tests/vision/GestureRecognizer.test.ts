import { describe, expect, it } from 'vitest';
import type { NormalizedLandmark, RecognizedGesture } from '../../src/types/vision';
import { GestureRecognizer } from '../../src/vision/GestureRecognizer';

interface SyntheticHandOptions {
  extended: {
    index: boolean;
    middle: boolean;
    ring: boolean;
    pinky: boolean;
  };
  thumb?: boolean;
  /** Centro da palma (landmark 9) */
  palmX?: number;
  palmY?: number;
  /** Rotação em radianos ao redor do pulso para testar invariância */
  rotationRad?: number;
  /** Espelha a mão horizontalmente (simula a outra mão) */
  mirrored?: boolean;
}

type PoseName = Exclude<RecognizedGesture, 'none'>;

const POSES: Record<PoseName, SyntheticHandOptions> = {
  open_palm: { extended: { index: true, middle: true, ring: true, pinky: true } },
  closed_fist: { extended: { index: false, middle: false, ring: false, pinky: false } },
  one_finger: { extended: { index: true, middle: false, ring: false, pinky: false } },
  two_fingers: { extended: { index: true, middle: true, ring: false, pinky: false } },
  three_fingers: { extended: { index: true, middle: true, ring: true, pinky: false } },
  shaka: {
    extended: { index: false, middle: false, ring: false, pinky: true },
    thumb: true,
  },
};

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

  // Polegar (1..4): estendido para fora ou recolhido sobre a palma
  raw[1] = [wx - 0.04, wy - 0.02];
  if (options.thumb) {
    raw[2] = [wx - 0.075, wy - 0.05];
    raw[3] = [wx - 0.11, wy - 0.075];
    raw[4] = [wx - 0.145, wy - 0.1];
  } else {
    raw[2] = [wx - 0.04, wy - 0.07];
    raw[3] = [wx - 0.03, wy - 0.1];
    raw[4] = [wx - 0.03, wy - 0.12];
  }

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

  return raw.map(([x, y]) => {
    const px = options.mirrored ? 2 * palmX - x : x;
    return rotatePoint(px, y, wx, wy, angle);
  });
}

function pose(name: PoseName, extra: Partial<SyntheticHandOptions> = {}): NormalizedLandmark[] {
  return createSyntheticHand({ ...POSES[name], ...extra });
}

describe('GestureRecognizer — classificação', () => {
  const recognizer = new GestureRecognizer();

  it.each(Object.keys(POSES) as PoseName[])('reconhece o gesto %s', (name) => {
    expect(recognizer.classifyLandmarks(pose(name))).toBe(name);
  });

  it('retorna none sem mão ou com landmarks incompletos', () => {
    expect(recognizer.classifyLandmarks(null)).toBe('none');
    expect(recognizer.classifyLandmarks(pose('open_palm').slice(0, 10))).toBe('none');
  });

  it('ignora o polegar em punho e em 1 dedo, mas o exige no shaka', () => {
    const fistWithThumb = createSyntheticHand({ ...POSES.closed_fist, thumb: true });
    const oneFingerWithThumb = createSyntheticHand({ ...POSES.one_finger, thumb: true });
    expect(recognizer.classifyLandmarks(fistWithThumb)).toBe('closed_fist');
    expect(recognizer.classifyLandmarks(oneFingerWithThumb)).toBe('one_finger');

    // Só o mindinho levantado, sem polegar estendido, não é shaka
    const pinkyOnly = createSyntheticHand({
      extended: { index: false, middle: false, ring: false, pinky: true },
    });
    expect(recognizer.classifyLandmarks(pinkyOnly)).toBe('none');
  });

  it.each(Object.keys(POSES) as PoseName[])(
    'mantém %s invariante a inclinação de 70° e à mão espelhada',
    (name) => {
      const tilted = pose(name, { rotationRad: (70 * Math.PI) / 180 });
      const mirrored = pose(name, { mirrored: true });
      const mirroredTilted = pose(name, { mirrored: true, rotationRad: (-50 * Math.PI) / 180 });

      expect(recognizer.classifyLandmarks(tilted)).toBe(name);
      expect(recognizer.classifyLandmarks(mirrored)).toBe(name);
      expect(recognizer.classifyLandmarks(mirroredTilted)).toBe(name);
    },
  );
});

describe('GestureRecognizer — estabilização temporal', () => {
  it('expõe a janela por gesto e aceita valor único', () => {
    const perGesture = new GestureRecognizer({
      stabilizationMs: { default: 100, closed_fist: 300 },
    });
    expect(perGesture.getStabilizationMs('one_finger')).toBe(100);
    expect(perGesture.getStabilizationMs('closed_fist')).toBe(300);

    const single = new GestureRecognizer({ stabilizationMs: 180 });
    expect(single.getStabilizationMs('shaka')).toBe(180);
    expect(single.getStabilizationMs('closed_fist')).toBe(180);
  });

  it('confirma selos rápido, mas exige janela maior para o punho (reinício)', () => {
    const recognizer = new GestureRecognizer({
      stabilizationMs: { default: 100, closed_fist: 300 },
      hysteresisToleranceFrames: 0,
    });

    // Selo confirma após 100 ms
    expect(recognizer.evaluate(pose('one_finger'), 0).stableGesture).toBe('none');
    expect(recognizer.evaluate(pose('one_finger'), 99).stableGesture).toBe('none');
    expect(recognizer.evaluate(pose('one_finger'), 100).stableGesture).toBe('one_finger');

    // Punho só confirma após 300 ms
    recognizer.evaluate(pose('closed_fist'), 200);
    expect(recognizer.evaluate(pose('closed_fist'), 499).stableGesture).toBe('one_finger');
    expect(recognizer.evaluate(pose('closed_fist'), 500).stableGesture).toBe('closed_fist');
  });

  it('não confirma uma pose transitória mais curta que a janela', () => {
    const recognizer = new GestureRecognizer({
      stabilizationMs: { default: 130, closed_fist: 280 },
      hysteresisToleranceFrames: 0,
    });
    const stableHistory: RecognizedGesture[] = [];
    const feed = (name: PoseName, t: number) => {
      stableHistory.push(recognizer.evaluate(pose(name), t).stableGesture);
    };

    // Estabiliza o punho
    feed('closed_fist', 0);
    feed('closed_fist', 280);
    expect(stableHistory[stableHistory.length - 1]).toBe('closed_fist');

    // Passa por 1 dedo por ~66 ms antes de chegar em 3 dedos (transição ✊ → 3 dedos)
    feed('one_finger', 300);
    feed('one_finger', 333);
    feed('three_fingers', 366);
    feed('three_fingers', 496);

    expect(stableHistory).not.toContain('one_finger');
    expect(stableHistory[stableHistory.length - 1]).toBe('three_fingers');
  });

  it('zera o estado quando a mão some', () => {
    const recognizer = new GestureRecognizer({ stabilizationMs: 0 });
    expect(recognizer.evaluate(pose('open_palm'), 0).stableGesture).toBe('open_palm');

    const lost = recognizer.evaluate(null, 50);
    expect(lost.handDetected).toBe(false);
    expect(lost.stableGesture).toBe('none');
    expect(lost.rawGesture).toBe('none');
  });
});
