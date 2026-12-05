/**
 * Cloudflare Worker + Durable Object para sinalização e relay WebSocket em produção global.
 * Cada sala (roomCode) é roteada para uma instância isolada de RoomDurableObject na edge.
 */

export interface Env {
  ROOMS: DurableObjectNamespace;
}

type Role = 'host' | 'controller';

const ROOM_TTL_MS = 5 * 60 * 1000;
const MAX_SIGNAL_BYTES = 8192;
const MAX_RELAY_BYTES = 512;

function cleanRoomCode(raw: string | null): string | null {
  if (!raw) return null;
  const cleaned = raw.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (cleaned.length < 4 || cleaned.length > 12) return null;
  return cleaned;
}

export class RoomDurableObject implements DurableObject {
  constructor(private readonly state: DurableObjectState) {}

  async fetch(request: Request): Promise<Response> {
    if (request.headers.get('Upgrade') !== 'websocket') {
      return new Response('Expected WebSocket', { status: 426 });
    }

    const url = new URL(request.url);
    const roomCode = cleanRoomCode(url.searchParams.get('room'));
    const roleParam = url.searchParams.get('role');
    const role: Role | null =
      roleParam === 'host' || roleParam === 'controller' ? roleParam : null;

    if (!roomCode || !role) {
      return new Response('Invalid room or role', { status: 400 });
    }

    const existingForRole = this.state.getWebSockets(role);
    if (existingForRole.length > 0) {
      return new Response('Slot occupied', { status: 409 });
    }

    const pair = new WebSocketPair();
    const [client, server] = Object.values(pair);

    this.state.acceptWebSocket(server, [role]);
    await this.state.storage.setAlarm(Date.now() + ROOM_TTL_MS);

    const otherRole: Role = role === 'host' ? 'controller' : 'host';
    const peers = this.state.getWebSockets(otherRole);
    const peerConnected = peers.length > 0;

    server.send(JSON.stringify({ type: 'joined', room: roomCode, role, peerConnected }));
    for (const peer of peers) {
      peer.send(JSON.stringify({ type: 'peer_joined', role }));
    }

    return new Response(null, { status: 101, webSocket: client });
  }

  async webSocketMessage(ws: WebSocket, message: string | ArrayBuffer): Promise<void> {
    const text = typeof message === 'string' ? message : new TextDecoder().decode(message);
    if (text.length > MAX_SIGNAL_BYTES) return;

    let msg: { type?: string; data?: unknown; packet?: unknown };
    try {
      msg = JSON.parse(text) as { type?: string; data?: unknown; packet?: unknown };
    } catch {
      return;
    }

    await this.state.storage.setAlarm(Date.now() + ROOM_TTL_MS);

    const tags = this.state.getTags(ws);
    const role = (tags[0] as Role | undefined) ?? 'host';
    const otherRole: Role = role === 'host' ? 'controller' : 'host';
    const targets = this.state.getWebSockets(otherRole);

    if (msg.type === 'signal') {
      const out = JSON.stringify({ type: 'signal', data: msg.data });
      for (const t of targets) t.send(out);
    } else if (msg.type === 'relay') {
      const serialized = JSON.stringify(msg.packet ?? {});
      if (serialized.length <= MAX_RELAY_BYTES) {
        const out = JSON.stringify({ type: 'relay', packet: msg.packet });
        for (const t of targets) t.send(out);
      }
    }
  }

  async webSocketClose(ws: WebSocket): Promise<void> {
    const tags = this.state.getTags(ws);
    const role = (tags[0] as Role | undefined) ?? 'host';
    const otherRole: Role = role === 'host' ? 'controller' : 'host';
    const targets = this.state.getWebSockets(otherRole);
    for (const t of targets) {
      t.send(JSON.stringify({ type: 'peer_left', role }));
    }
  }

  async alarm(): Promise<void> {
    for (const ws of this.state.getWebSockets()) {
      try {
        ws.close(4000, 'Room expired');
      } catch {
        // ignore
      }
    }
  }
}

export default {
  async fetch(request: Request, env: Env): Promise<Response> {
    const url = new URL(request.url);
    if (url.pathname === '/health') {
      return new Response(JSON.stringify({ ok: true }), {
        headers: { 'Content-Type': 'application/json' },
      });
    }
    if (url.pathname === '/ws') {
      const roomCode = cleanRoomCode(url.searchParams.get('room'));
      if (!roomCode) return new Response('Missing room', { status: 400 });
      const id = env.ROOMS.idFromName(roomCode);
      const stub = env.ROOMS.get(id);
      return stub.fetch(request);
    }
    return new Response('Arcane Combat Signaling Edge Worker', { status: 200 });
  },
};
