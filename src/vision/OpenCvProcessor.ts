import opencvUrl from '@techstark/opencv-js/dist/opencv.js?url';
import type { OpenCvProcessResult } from '../types/vision';
import type { IImageProcessor } from '../types/visionPorts';

interface CvMat {
  data: Uint8Array;
  rows: number;
  cols: number;
  copyTo(dst: CvMat): void;
  delete(): void;
}

interface CvMatVector {
  get(index: number): CvMat;
  set(index: number, mat: CvMat): void;
  delete(): void;
}

interface CvClahe {
  apply(src: CvMat, dst: CvMat): void;
  delete(): void;
}

interface CvModule {
  CV_8UC4: number;
  CV_8UC3: number;
  CV_8UC1: number;
  COLOR_RGBA2RGB: number;
  COLOR_RGB2YCrCb: number;
  COLOR_YCrCb2RGB: number;
  COLOR_RGB2RGBA: number;
  COLOR_RGBA2GRAY: number;
  Mat: new (rows: number, cols: number, type: number) => CvMat;
  MatVector: new () => CvMatVector;
  Size: new (width: number, height: number) => unknown;
  CLAHE: new (clipLimit: number, tileGridSize: unknown) => CvClahe;
  cvtColor(src: CvMat, dst: CvMat, code: number): void;
  split(src: CvMat, mv: CvMatVector): void;
  merge(mv: CvMatVector, dst: CvMat): void;
  absdiff(src1: CvMat, src2: CvMat, dst: CvMat): void;
  mean(src: CvMat): number[];
  onRuntimeInitialized?: () => void;
}

/**
 * Processador OpenCV.js responsável por:
 * 1. Pré-processamento adaptativo de iluminação via CLAHE no canal de luminância Y (YCrCb),
 *    melhorando a detecção dos landmarks do MediaPipe em ambientes com pouca luz ou contraluz.
 * 2. Estimativa de energia de movimento via diferença absoluta entre frames consecutivos (cv.absdiff).
 *
 * Todos os buffers cv.Mat são pré-alocados em init() e liberados em dispose() para evitar
 * vazamentos de memória no heap WebAssembly.
 */
export class OpenCvProcessor implements IImageProcessor {
  private static cvLoadPromise: Promise<CvModule> | null = null;

  private cv: CvModule | null = null;
  private width = 0;
  private height = 0;
  private initialized = false;
  private hasPreviousFrame = false;

  // Buffers pré-alocados no heap WASM
  private srcMat: CvMat | null = null;
  private rgbMat: CvMat | null = null;
  private ycrcbMat: CvMat | null = null;
  private outMat: CvMat | null = null;
  private grayMat: CvMat | null = null;
  private prevGrayMat: CvMat | null = null;
  private diffMat: CvMat | null = null;
  private yEqMat: CvMat | null = null;
  private channels: CvMatVector | null = null;
  private clahe: CvClahe | null = null;

  public async init(width: number, height: number): Promise<void> {
    if (this.initialized && this.width === width && this.height === height) {
      return;
    }

    if (this.initialized) {
      this.releaseBuffers();
    }

    const cvModule = await this.loadOpenCv();
    this.cv = cvModule;
    this.width = width;
    this.height = height;

    this.srcMat = new cvModule.Mat(height, width, cvModule.CV_8UC4);
    this.rgbMat = new cvModule.Mat(height, width, cvModule.CV_8UC3);
    this.ycrcbMat = new cvModule.Mat(height, width, cvModule.CV_8UC3);
    this.outMat = new cvModule.Mat(height, width, cvModule.CV_8UC4);
    this.grayMat = new cvModule.Mat(height, width, cvModule.CV_8UC1);
    this.prevGrayMat = new cvModule.Mat(height, width, cvModule.CV_8UC1);
    this.diffMat = new cvModule.Mat(height, width, cvModule.CV_8UC1);
    this.yEqMat = new cvModule.Mat(height, width, cvModule.CV_8UC1);
    this.channels = new cvModule.MatVector();
    this.clahe = new cvModule.CLAHE(2.2, new cvModule.Size(8, 8));

    this.hasPreviousFrame = false;
    this.initialized = true;
  }

  private loadOpenCv(): Promise<CvModule> {
    if (OpenCvProcessor.cvLoadPromise) {
      return OpenCvProcessor.cvLoadPromise;
    }

    OpenCvProcessor.cvLoadPromise = (async () => {
      const globalScope = globalThis as unknown as {
        cv?: CvModule | Promise<CvModule>;
      };

      if (!globalScope.cv) {
        await new Promise<void>((resolve, reject) => {
          const script = document.createElement('script');
          script.src = opencvUrl;
          script.async = true;
          script.onload = () => resolve();
          script.onerror = () =>
            reject(new Error('Falha ao carregar o OpenCV.js.'));
          document.head.appendChild(script);
        });
      }

      const candidate = globalScope.cv;
      if (!candidate) {
        throw new Error('OpenCV.js carregado, mas globalThis.cv não foi inicializado.');
      }

      const resolved =
        candidate instanceof Promise ? await candidate : candidate;

      if (typeof resolved.Mat === 'function') {
        return resolved;
      }

      return new Promise<CvModule>((resolve) => {
        resolved.onRuntimeInitialized = () => {
          resolve(resolved);
        };
      });
    })().catch((err) => {
      OpenCvProcessor.cvLoadPromise = null;
      throw err;
    });

    return OpenCvProcessor.cvLoadPromise;
  }

  public processFrame(input: ImageData, useClahe: boolean): OpenCvProcessResult {
    if (
      !this.initialized ||
      !this.cv ||
      !this.srcMat ||
      !this.rgbMat ||
      !this.ycrcbMat ||
      !this.outMat ||
      !this.grayMat ||
      !this.prevGrayMat ||
      !this.diffMat ||
      !this.yEqMat ||
      !this.channels ||
      !this.clahe
    ) {
      return {
        imageData: input,
        motionEnergy: 0,
        claheApplied: false,
      };
    }

    const cv = this.cv;
    this.srcMat.data.set(input.data);

    // 1. Cálculo de energia de movimento via diferença absoluta em escala de cinza
    cv.cvtColor(this.srcMat, this.grayMat, cv.COLOR_RGBA2GRAY);
    let motionEnergy = 0;

    if (this.hasPreviousFrame) {
      cv.absdiff(this.grayMat, this.prevGrayMat, this.diffMat);
      const meanVal = cv.mean(this.diffMat)[0] ?? 0;
      motionEnergy = Math.max(0, Math.min(1, meanVal / 28));
    }

    this.grayMat.copyTo(this.prevGrayMat);
    this.hasPreviousFrame = true;

    if (!useClahe) {
      return {
        imageData: input,
        motionEnergy,
        claheApplied: false,
      };
    }

    // 2. Pré-processamento adaptativo CLAHE no canal de luminância Y (espaço YCrCb)
    let yChannel: CvMat | null = null;
    try {
      cv.cvtColor(this.srcMat, this.rgbMat, cv.COLOR_RGBA2RGB);
      cv.cvtColor(this.rgbMat, this.ycrcbMat, cv.COLOR_RGB2YCrCb);
      cv.split(this.ycrcbMat, this.channels);

      yChannel = this.channels.get(0);
      this.clahe.apply(yChannel, this.yEqMat);
      this.channels.set(0, this.yEqMat);

      cv.merge(this.channels, this.ycrcbMat);
      cv.cvtColor(this.ycrcbMat, this.rgbMat, cv.COLOR_YCrCb2RGB);
      cv.cvtColor(this.rgbMat, this.outMat, cv.COLOR_RGB2RGBA);

      input.data.set(this.outMat.data);
    } finally {
      if (yChannel) {
        yChannel.delete();
      }
    }

    return {
      imageData: input,
      motionEnergy,
      claheApplied: true,
    };
  }

  private releaseBuffers(): void {
    this.srcMat?.delete();
    this.rgbMat?.delete();
    this.ycrcbMat?.delete();
    this.outMat?.delete();
    this.grayMat?.delete();
    this.prevGrayMat?.delete();
    this.diffMat?.delete();
    this.yEqMat?.delete();
    this.channels?.delete();
    this.clahe?.delete();

    this.srcMat = null;
    this.rgbMat = null;
    this.ycrcbMat = null;
    this.outMat = null;
    this.grayMat = null;
    this.prevGrayMat = null;
    this.diffMat = null;
    this.yEqMat = null;
    this.channels = null;
    this.clahe = null;
    this.hasPreviousFrame = false;
    this.initialized = false;
  }

  public dispose(): void {
    this.releaseBuffers();
    this.cv = null;
  }
}
