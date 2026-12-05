import type {
  IRemoteControllerTransport,
  RemotePacket,
  RemoteRole,
  RemoteStatusEvent,
  SignalingEnvelope,
} from '../types/remote';
import { encodeRemotePacket, parseRemotePacket } from './RemoteProtocol';

const ICE_SERVERS: RTCIceServer[] = [
  { urls: 'stun:stun.l.google.com:19302' },
  { urls: 'stun:stun.cloudflare.com:3478' },
];

const WEBRTC_CONNECT_TIMEOUT_MS = 3500;
const PING_INTERVAL_MS = 3000;

export function resolveDefaultSignalingUrl(): string {
  const envUrl = import.meta.env.VITE_SIGNALING_URL as string | undefined;
  if (envUrl && envUrl.trim().length > 0) {
    return envUrl.trim();
  }
  const proto = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  return `${proto}//${window.location.host}/ws`;
}

export class WebRtcSignalingTransport implements IRemoteControllerTransport {
  private readonly packetHandlers = new Set<(packet: RemotePacket) => void>();
  private readonly statusHandlers = new Set<(status: RemoteStatusEvent) => void>();
  private readonly baseSignalingUrl: string;

  private ws: WebSocket | null = null;
  private pc: RTCPeerConnection | null = null;
  private dc: RTCDataChannel | null = null;
  private pendingIce: RTCIceCandidateInit[] = [];

  private role: RemoteRole = 'host';
  private roomCode: string | null = null;
  private manualClose = false;
  private reconnectTimer: ReturnType<typeof setTimeout> | null = null;
  private webrtcFallbackTimer: ReturnType<typeof setTimeout> | null = null;
  private pingTimer: ReturnType<typeof setInterval> | null = null;
  private reconnectAttempt = 0;

  private status: RemoteStatusEvent = {
    mode: 'disconnected',
    roomCode: null,
    peerConnected: false,
    latencyMs: null,
  };

  constructor(signalingUrl: string = resolveDefaultSignalingUrl()) {
    this.baseSignalingUrl = signalingUrl;
  }

  public getStatus(): RemoteStatusEvent {
    return { ...this.status };
  }

  public onPacket(handler: (packet: RemotePacket) => void): () => void {
    this.packetHandlers.add(handler);
    return () => this.packetHandlers.delete(handler);
  }

  public onStatus(handler: (status: RemoteStatusEvent) => void): () => void {
    this.statusHandlers.add(handler);
    handler(this.getStatus());
    return () => this.statusHandlers.delete(handler);
  }

  public async connect(roomCode: string, role: RemoteRole): Promise<void> {
    this.disconnect();
    this.manualClose = false;
    this.roomCode = roomCode;
    this.role = role;
    this.reconnectAttempt = 0;
    this.openSocket();
  }

  public disconnect(): void {
    this.manualClose = true;
    this.clearTimers();
    this.closePeerConnection();
    if (this.ws) {
      this.ws.onopen = null;
      this.ws.onmessage = null;
      this.ws.onclose = null;
      this.ws.onerror = null;
      this.ws.close();
      this.ws = null;
    }
    this.updateStatus({
      mode: 'disconnected',
      roomCode: null,
      peerConnected: false,
      latencyMs: null,
    });
  }

  public send(packet: RemotePacket): void {
    if (!this.status.peerConnected) return;

    if (this.dc && this.dc.readyState === 'open') {
      try {
        this.dc.send(encodeRemotePacket(packet));
        return;
      } catch {
        // fallback para WS relay abaixo
      }
    }

    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify({ type: 'relay', packet }));
    }
  }

  private openSocket(): void {
    if (!this.roomCode) return;
    this.updateStatus({
      mode: 'signaling',
      roomCode: this.roomCode,
      peerConnected: false,
      latencyMs: null,
    });

    const sep = this.baseSignalingUrl.includes('?') ? '&' : '?';
    const url = `${this.baseSignalingUrl}${sep}room=${encodeURIComponent(this.roomCode)}&role=${this.role}`;

    const ws = new WebSocket(url);
    this.ws = ws;

    ws.onopen = () => {
      this.reconnectAttempt = 0;
    };

    ws.onmessage = (event) => {
      let msg: SignalingEnvelope | null = null;
      try {
        msg = JSON.parse(String(event.data)) as SignalingEnvelope;
      } catch {
        return;
      }
      if (!msg || typeof msg !== 'object') return;
      void this.handleSignalingMessage(msg);
    };

    ws.onerror = () => {
      if (!this.manualClose) {
        this.updateStatus({
          mode: 'error',
          roomCode: this.roomCode,
          peerConnected: false,
          latencyMs: null,
          error: 'Falha ao conectar ao servidor de sinalização',
        });
      }
    };

    ws.onclose = () => {
      this.closePeerConnection();
      this.stopPing();
      if (this.manualClose) return;

      const delay = Math.min(8000, 600 * Math.pow(2, this.reconnectAttempt));
      this.reconnectAttempt += 1;
      this.updateStatus({
        mode: 'signaling',
        roomCode: this.roomCode,
        peerConnected: false,
        latencyMs: null,
      });
      this.reconnectTimer = setTimeout(() => this.openSocket(), delay);
    };
  }

  private async handleSignalingMessage(msg: SignalingEnvelope): Promise<void> {
    switch (msg.type) {
      case 'joined': {
        this.updateStatus({
          mode: msg.peerConnected ? 'ws_relay' : 'signaling',
          roomCode: msg.room,
          peerConnected: msg.peerConnected,
          latencyMs: null,
        });
        if (msg.peerConnected) {
          this.startPing();
          if (this.role === 'host') {
            await this.startWebRtcAsHost();
          }
        }
        break;
      }
      case 'peer_joined': {
        this.updateStatus({
          mode: 'ws_relay',
          roomCode: this.roomCode,
          peerConnected: true,
          latencyMs: null,
        });
        this.startPing();
        if (this.role === 'host') {
          await this.startWebRtcAsHost();
        }
        break;
      }
      case 'peer_left': {
        this.closePeerConnection();
        this.stopPing();
        this.updateStatus({
          mode: 'signaling',
          roomCode: this.roomCode,
          peerConnected: false,
          latencyMs: null,
        });
        break;
      }
      case 'signal': {
        await this.handleRtcSignal(msg.data);
        break;
      }
      case 'relay': {
        const parsed = parseRemotePacket(msg.packet);
        if (parsed) {
          this.handleIncomingPacket(parsed);
        }
        break;
      }
      case 'error': {
        this.updateStatus({
          mode: 'error',
          roomCode: this.roomCode,
          peerConnected: false,
          latencyMs: null,
          error: msg.message,
        });
        break;
      }
    }
  }

  private async startWebRtcAsHost(): Promise<void> {
    if (typeof RTCPeerConnection === 'undefined') {
      return;
    }
    this.closePeerConnection();
    const pc = this.createPeerConnection();
    const dc = pc.createDataChannel('arcane-input', { ordered: true });
    this.attachDataChannel(dc);
    this.scheduleWebRtcTimeout();

    try {
      const offer = await pc.createOffer();
      await pc.setLocalDescription(offer);
      this.sendSignal({ kind: 'sdp', sdp: offer });
    } catch {
      this.fallbackToRelay();
    }
  }

  private createPeerConnection(): RTCPeerConnection {
    const pc = new RTCPeerConnection({ iceServers: ICE_SERVERS });
    this.pc = pc;
    this.pendingIce = [];

    pc.onicecandidate = (e) => {
      if (e.candidate) {
        this.sendSignal({ kind: 'ice', candidate: e.candidate.toJSON() });
      }
    };

    pc.ondatachannel = (e) => {
      this.attachDataChannel(e.channel);
    };

    pc.onconnectionstatechange = () => {
      if (pc.connectionState === 'failed' || pc.connectionState === 'disconnected') {
        this.fallbackToRelay();
      }
    };

    return pc;
  }

  private attachDataChannel(dc: RTCDataChannel): void {
    this.dc = dc;
    dc.onopen = () => {
      if (this.webrtcFallbackTimer) {
        clearTimeout(this.webrtcFallbackTimer);
        this.webrtcFallbackTimer = null;
      }
      this.updateStatus({
        mode: 'webrtc_p2p',
        roomCode: this.roomCode,
        peerConnected: true,
        latencyMs: this.status.latencyMs,
      });
    };

    dc.onmessage = (e) => {
      const parsed = parseRemotePacket(e.data);
      if (parsed) {
        this.handleIncomingPacket(parsed);
      }
    };

    dc.onclose = () => {
      if (this.status.peerConnected && this.ws?.readyState === WebSocket.OPEN) {
        this.fallbackToRelay();
      }
    };
  }

  private async handleRtcSignal(raw: unknown): Promise<void> {
    if (typeof RTCPeerConnection === 'undefined') return;
    if (!raw || typeof raw !== 'object') return;
    const payload = raw as { kind?: string; sdp?: RTCSessionDescriptionInit; candidate?: RTCIceCandidateInit };

    if (payload.kind === 'sdp' && payload.sdp) {
      if (this.role === 'controller' && payload.sdp.type === 'offer') {
        this.closePeerConnection();
        const pc = this.createPeerConnection();
        this.scheduleWebRtcTimeout();
        await pc.setRemoteDescription(new RTCSessionDescription(payload.sdp));
        await this.flushPendingIce(pc);
        const answer = await pc.createAnswer();
        await pc.setLocalDescription(answer);
        this.sendSignal({ kind: 'sdp', sdp: answer });
      } else if (this.pc && payload.sdp.type === 'answer') {
        await this.pc.setRemoteDescription(new RTCSessionDescription(payload.sdp));
        await this.flushPendingIce(this.pc);
      }
    } else if (payload.kind === 'ice' && payload.candidate) {
      if (this.pc && this.pc.remoteDescription) {
        await this.pc.addIceCandidate(new RTCIceCandidate(payload.candidate)).catch(() => {});
      } else {
        this.pendingIce.push(payload.candidate);
      }
    }
  }

  private async flushPendingIce(pc: RTCPeerConnection): Promise<void> {
    const queue = this.pendingIce.splice(0, this.pendingIce.length);
    for (const cand of queue) {
      await pc.addIceCandidate(new RTCIceCandidate(cand)).catch(() => {});
    }
  }

  private scheduleWebRtcTimeout(): void {
    if (this.webrtcFallbackTimer) clearTimeout(this.webrtcFallbackTimer);
    this.webrtcFallbackTimer = setTimeout(() => {
      if (!this.dc || this.dc.readyState !== 'open') {
        this.fallbackToRelay();
      }
    }, WEBRTC_CONNECT_TIMEOUT_MS);
  }

  private fallbackToRelay(): void {
    if (this.dc && this.dc.readyState === 'open') return;
    if (this.status.peerConnected && this.ws?.readyState === WebSocket.OPEN) {
      this.updateStatus({
        mode: 'ws_relay',
        roomCode: this.roomCode,
        peerConnected: true,
        latencyMs: this.status.latencyMs,
      });
    }
  }

  private handleIncomingPacket(packet: RemotePacket): void {
    if (packet.t === 'p') {
      this.send({ t: 'q', ts: packet.ts });
      return;
    }
    if (packet.t === 'q') {
      const rtt = Math.max(0, Math.round(Date.now() - packet.ts));
      this.updateStatus({ ...this.status, latencyMs: rtt });
      return;
    }
    for (const handler of this.packetHandlers) {
      handler(packet);
    }
  }

  private sendSignal(data: unknown): void {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      this.ws.send(JSON.stringify({ type: 'signal', data }));
    }
  }

  private startPing(): void {
    this.stopPing();
    this.pingTimer = setInterval(() => {
      if (this.status.peerConnected) {
        this.send({ t: 'p', ts: Date.now() });
      }
    }, PING_INTERVAL_MS);
  }

  private stopPing(): void {
    if (this.pingTimer) {
      clearInterval(this.pingTimer);
      this.pingTimer = null;
    }
  }

  private closePeerConnection(): void {
    if (this.webrtcFallbackTimer) {
      clearTimeout(this.webrtcFallbackTimer);
      this.webrtcFallbackTimer = null;
    }
    if (this.dc) {
      this.dc.onopen = null;
      this.dc.onmessage = null;
      this.dc.onclose = null;
      try {
        this.dc.close();
      } catch {
        // ignore
      }
      this.dc = null;
    }
    if (this.pc) {
      this.pc.onicecandidate = null;
      this.pc.ondatachannel = null;
      this.pc.onconnectionstatechange = null;
      this.pc.close();
      this.pc = null;
    }
    this.pendingIce = [];
  }

  private clearTimers(): void {
    this.stopPing();
    if (this.reconnectTimer) {
      clearTimeout(this.reconnectTimer);
      this.reconnectTimer = null;
    }
    if (this.webrtcFallbackTimer) {
      clearTimeout(this.webrtcFallbackTimer);
      this.webrtcFallbackTimer = null;
    }
  }

  private updateStatus(next: RemoteStatusEvent): void {
    this.status = next;
    for (const handler of this.statusHandlers) {
      handler(this.getStatus());
    }
  }
}
