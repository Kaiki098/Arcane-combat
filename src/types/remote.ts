import type { ExploreAction } from './game';
import type { RecognizedGesture } from './vision';

export type RemoteRole = 'host' | 'controller';

export type RemoteConnectionMode =
  | 'disconnected'
  | 'signaling'
  | 'webrtc_p2p'
  | 'ws_relay'
  | 'error';

export interface RemoteStatusEvent {
  mode: RemoteConnectionMode;
  roomCode: string | null;
  peerConnected: boolean;
  latencyMs: number | null;
  error?: string;
}

export type RemotePacket =
  | { t: 'v'; h: 0 | 1; g: RecognizedGesture; m: number; ts: number }
  | { t: 'e'; a: ExploreAction }
  | { t: 'g'; g: RecognizedGesture }
  | { t: 'p'; ts: number }
  | { t: 'q'; ts: number };

export type SignalingEnvelope =
  | { type: 'joined'; room: string; role: RemoteRole; peerConnected: boolean }
  | { type: 'peer_joined'; role: RemoteRole }
  | { type: 'peer_left'; role: RemoteRole }
  | { type: 'signal'; data: unknown }
  | { type: 'relay'; packet: RemotePacket }
  | { type: 'error'; message: string };

export interface IRemoteControllerTransport {
  connect(roomCode: string, role: RemoteRole): Promise<void>;
  disconnect(): void;
  send(packet: RemotePacket): void;
  onPacket(handler: (packet: RemotePacket) => void): () => void;
  onStatus(handler: (status: RemoteStatusEvent) => void): () => void;
  getStatus(): RemoteStatusEvent;
}
