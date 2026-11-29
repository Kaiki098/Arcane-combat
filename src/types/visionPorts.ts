import type { CameraStatus, NormalizedLandmark, OpenCvProcessResult } from './vision';

export interface ICameraManager {
  start(): Promise<HTMLVideoElement>;
  stop(): void;
  getVideoElement(): HTMLVideoElement | null;
  getStatus(): CameraStatus;
}

export interface IImageProcessor {
  init(width: number, height: number): Promise<void>;
  processFrame(input: ImageData, useClahe: boolean): OpenCvProcessResult;
  dispose(): void;
}

export interface IHandTracker {
  init(): Promise<void>;
  detect(source: ImageData | HTMLCanvasElement, timestampMs: number): NormalizedLandmark[] | null;
  dispose(): void;
}
