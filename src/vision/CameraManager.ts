import type { CameraStatus } from '../types/vision';
import type { ICameraManager } from '../types/visionPorts';

export class CameraManager implements ICameraManager {
  private stream: MediaStream | null = null;
  private videoElement: HTMLVideoElement | null = null;
  private status: CameraStatus = 'idle';
  private facingMode: 'user' | 'environment' = 'user';

  public getFacingMode(): 'user' | 'environment' {
    return this.facingMode;
  }

  public setFacingMode(mode: 'user' | 'environment'): void {
    this.facingMode = mode;
  }

  public getStatus(): CameraStatus {
    return this.status;
  }

  public getVideoElement(): HTMLVideoElement | null {
    return this.videoElement;
  }

  public async start(): Promise<HTMLVideoElement> {
    if (this.stream && this.videoElement && this.status === 'active') {
      return this.videoElement;
    }

    if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
      this.status = 'error';
      throw new Error(
        'Seu navegador não suporta acesso à webcam ou a página não está em HTTPS/localhost.',
      );
    }

    this.status = 'requesting';

    try {
      this.stream = await navigator.mediaDevices.getUserMedia({
        video: {
          width: { ideal: 640 },
          height: { ideal: 480 },
          facingMode: this.facingMode,
        },
        audio: false,
      });

      const video = document.createElement('video');
      video.srcObject = this.stream;
      video.muted = true;
      video.playsInline = true;
      video.autoplay = true;

      await new Promise<void>((resolve, reject) => {
        const onLoaded = () => {
          video.removeEventListener('loadedmetadata', onLoaded);
          video.removeEventListener('error', onError);
          resolve();
        };
        const onError = () => {
          video.removeEventListener('loadedmetadata', onLoaded);
          video.removeEventListener('error', onError);
          reject(new Error('Falha ao carregar o fluxo de vídeo da webcam.'));
        };
        video.addEventListener('loadedmetadata', onLoaded);
        video.addEventListener('error', onError);
      });

      await video.play();
      this.videoElement = video;
      this.status = 'active';
      return video;
    } catch (error) {
      this.stop();
      if (error instanceof DOMException) {
        if (error.name === 'NotAllowedError' || error.name === 'PermissionDeniedError') {
          this.status = 'denied';
          throw new Error(
            'Permissão da webcam negada. Autorize o acesso à câmera no navegador e tente novamente.',
          );
        }
        if (error.name === 'NotFoundError' || error.name === 'DevicesNotFoundError') {
          this.status = 'error';
          throw new Error('Nenhuma webcam foi encontrada neste dispositivo.');
        }
        if (error.name === 'NotReadableError') {
          this.status = 'error';
          throw new Error('A webcam já está sendo utilizada por outro aplicativo.');
        }
      }
      this.status = 'error';
      throw error instanceof Error
        ? error
        : new Error('Erro inesperado ao inicializar a webcam.');
    }
  }

  public stop(): void {
    if (this.stream) {
      for (const track of this.stream.getTracks()) {
        track.stop();
      }
      this.stream = null;
    }

    if (this.videoElement) {
      this.videoElement.pause();
      this.videoElement.srcObject = null;
      this.videoElement = null;
    }

    if (this.status === 'active' || this.status === 'requesting') {
      this.status = 'stopped';
    }
  }
}
