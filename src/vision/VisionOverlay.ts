import { GESTURE_DISPLAY_NAMES } from '../config/seals';
import type { NormalizedLandmark, VisionSnapshot } from '../types/vision';

const HAND_CONNECTIONS: ReadonlyArray<[number, number]> = [
  [0, 1],
  [1, 2],
  [2, 3],
  [3, 4],
  [0, 5],
  [5, 6],
  [6, 7],
  [7, 8],
  [5, 9],
  [9, 10],
  [10, 11],
  [11, 12],
  [9, 13],
  [13, 14],
  [14, 15],
  [15, 16],
  [13, 17],
  [17, 18],
  [18, 19],
  [19, 20],
  [0, 17],
];

export class VisionOverlay {
  private readonly ctx: CanvasRenderingContext2D;
  private readonly width: number;
  private readonly height: number;

  constructor(canvas: HTMLCanvasElement) {
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Não foi possível criar contexto 2D para o overlay da webcam.');
    }
    this.ctx = ctx;
    this.width = canvas.width;
    this.height = canvas.height;
  }

  public clear(): void {
    this.ctx.clearRect(0, 0, this.width, this.height);
  }

  public render(frameCanvas: HTMLCanvasElement, snapshot: VisionSnapshot): void {
    const ctx = this.ctx;

    // Desenha imagem espelhada horizontalmente para alinhar com o movimento do jogador
    ctx.save();
    ctx.translate(this.width, 0);
    ctx.scale(-1, 1);
    ctx.drawImage(frameCanvas, 0, 0, this.width, this.height);
    ctx.restore();

    if (snapshot.landmarks) {
      this.drawSkeleton(snapshot.landmarks);
    }

    this.drawHudBadge(snapshot);
  }

  private drawSkeleton(landmarks: NormalizedLandmark[]): void {
    const ctx = this.ctx;

    // Conexões entre os pontos da mão (espelhadas em X)
    ctx.save();
    ctx.strokeStyle = 'rgba(248, 205, 114, 0.9)';
    ctx.lineWidth = 2;

    for (const [startIdx, endIdx] of HAND_CONNECTIONS) {
      const a = landmarks[startIdx];
      const b = landmarks[endIdx];
      if (!a || !b) continue;

      ctx.beginPath();
      ctx.moveTo((1 - a.x) * this.width, a.y * this.height);
      ctx.lineTo((1 - b.x) * this.width, b.y * this.height);
      ctx.stroke();
    }

    // Pontos de referência (landmarks)
    for (let i = 0; i < landmarks.length; i++) {
      const lm = landmarks[i];
      const px = (1 - lm.x) * this.width;
      const py = lm.y * this.height;
      const isAimAnchor = i === 9;

      ctx.beginPath();
      ctx.arc(px, py, isAimAnchor ? 5 : 3.2, 0, Math.PI * 2);
      ctx.fillStyle = isAimAnchor ? '#FF9466' : '#88DCF2';
      ctx.fill();
      ctx.strokeStyle = '#100D1C';
      ctx.lineWidth = 1;
      ctx.stroke();
    }
    ctx.restore();
  }

  private drawHudBadge(snapshot: VisionSnapshot): void {
    const ctx = this.ctx;
    const label = snapshot.handDetected
      ? GESTURE_DISPLAY_NAMES[snapshot.stableGesture]
      : 'Sem mão detectada';

    ctx.save();
    ctx.fillStyle = 'rgba(16, 13, 28, 0.85)';
    ctx.fillRect(6, this.height - 30, this.width - 12, 24);

    // Barra de progresso da estabilização temporal
    if (snapshot.handDetected && snapshot.stabilityProgress > 0) {
      ctx.fillStyle =
        snapshot.stabilityProgress >= 1
          ? 'rgba(134, 224, 172, 0.7)'
          : 'rgba(248, 205, 114, 0.65)';
      ctx.fillRect(
        6,
        this.height - 9,
        (this.width - 12) * snapshot.stabilityProgress,
        3,
      );
    }

    ctx.font = '700 12px "Pixelify Sans", monospace';
    ctx.fillStyle = snapshot.handDetected ? '#FFF1D0' : '#ff8e9b';
    ctx.fillText(label, 12, this.height - 14);
    ctx.restore();
  }
}
