import type { EventBus } from '../systems/EventBus';
import type { IRemoteControllerTransport, RemotePacket, RemoteStatusEvent } from '../types/remote';
import type { VisionService } from '../vision/VisionService';
import { generateRoomCode } from './RemoteProtocol';

export function buildControllerPairingUrl(roomCode: string): string {
  const base = import.meta.env.BASE_URL ?? '/';
  const normalizedBase = base.endsWith('/') ? base : `${base}/`;
  return `${window.location.origin}${normalizedBase}?controller=${encodeURIComponent(roomCode)}`;
}

/**
 * Ponte do lado Host (PC / Smart TV) conectando o transporte remoto ao EventBus do jogo.
 * Pausa a webcam local automaticamente enquanto o celular está pareado.
 */
export class RemoteHostBridge {
  private readonly unsubPacket: () => void;
  private readonly unsubStatus: () => void;

  constructor(
    private readonly transport: IRemoteControllerTransport,
    private readonly eventBus: EventBus,
    private readonly visionService: VisionService,
  ) {
    this.unsubPacket = this.transport.onPacket((packet) => this.handlePacket(packet));
    this.unsubStatus = this.transport.onStatus((status) => {
      if (status.peerConnected && this.visionService.isRunning()) {
        this.visionService.stop();
      }
    });
  }

  public async startSession(): Promise<string> {
    const code = generateRoomCode(6);
    await this.transport.connect(code, 'host');
    return code;
  }

  public stopSession(): void {
    this.transport.disconnect();
  }

  public getStatus(): RemoteStatusEvent {
    return this.transport.getStatus();
  }

  public onStatus(handler: (status: RemoteStatusEvent) => void): () => void {
    return this.transport.onStatus(handler);
  }

  public dispose(): void {
    this.unsubPacket();
    this.unsubStatus();
    this.transport.disconnect();
  }

  private handlePacket(packet: RemotePacket): void {
    if (packet.t === 'e') {
      this.eventBus.emit('explore:action', packet.a);
      return;
    }

    if (packet.t === 'v') {
      this.eventBus.emit('vision:frame', {
        handDetected: packet.h === 1,
        rawGesture: packet.g,
        stableGesture: packet.g,
        stabilityProgress: packet.h === 1 ? 1 : 0,
        landmarks: [],
        motionEnergy: packet.m,
        claheEnabled: true,
        timestamp: Date.now(),
      });
      return;
    }

    if (packet.t === 'g') {
      const detected = packet.g !== 'none';
      this.eventBus.emit('vision:frame', {
        handDetected: detected,
        rawGesture: packet.g,
        stableGesture: packet.g,
        stabilityProgress: detected ? 1 : 0,
        landmarks: [],
        motionEnergy: detected ? 0.5 : 0,
        claheEnabled: true,
        timestamp: Date.now(),
      });
    }
  }
}
