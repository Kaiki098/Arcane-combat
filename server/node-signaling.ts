import http from 'node:http';
import { WebSocketServer, WebSocket } from 'ws';

type Role = 'host' | 'controller';

interface RoomEntry {
  host: WebSocket | null;
  controller: WebSocket | null;
  lastActivityAt: number;
}

const PORT = Number(process.env.SIGNALING_PORT ?? 8787);
const ROOM_TTL_MS = 5 * 60 * 1000;
const MAX_SIGNAL_BYTES = 8192;
const MAX_RELAY_BYTES = 512;
const MAX_MSG_PER_SEC = 60;

const rooms = new Map<string, RoomEntry>();

function cleanRoomCode(raw: string | null): string | null {
  if (!raw) return null;
  const cleaned = raw.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (cleaned.length < 4 || cleaned.length > 12) return null;
  return cleaned;
}

function sendJson(ws: WebSocket | null, payload: unknown): void {
  if (ws && ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify(payload));
  }
}

const sweepTimer = setInterval(() => {
  const now = Date.now();
  for (const [code, room] of rooms.entries()) {
    const empty = !room.host && !room.controller;
    if (empty || now - room.lastActivityAt > ROOM_TTL_MS) {
      room.host?.close(4000, 'Room expired');
      room.controller?.close(4000, 'Room expired');
      rooms.delete(code);
    }
  }
}, 30_000);
sweepTimer.unref();

const server = http.createServer((req, res) => {
  if (req.url === '/health') {
    res.writeHead(200, { 'Content-Type': 'application/json' });
    res.end(JSON.stringify({ ok: true, rooms: rooms.size }));
    return;
  }
  res.writeHead(404);
  res.end('Not found');
});

const wss = new WebSocketServer({ server, path: '/ws', maxPayload: MAX_SIGNAL_BYTES + 512 });

wss.on('connection', (ws, req) => {
  const url = new URL(req.url ?? '/ws', `http://${req.headers.host ?? 'localhost'}`);
  const roomCode = cleanRoomCode(url.searchParams.get('room'));
  const roleParam = url.searchParams.get('role');
  const role: Role | null =
    roleParam === 'host' || roleParam === 'controller' ? roleParam : null;

  if (!roomCode || !role) {
    sendJson(ws, { type: 'error', message: 'Código de sala ou role inválido.' });
    ws.close(4001, 'Invalid params');
    return;
  }

  let room = rooms.get(roomCode);
  if (!room) {
    room = { host: null, controller: null, lastActivityAt: Date.now() };
    rooms.set(roomCode, room);
  }

  if (room[role] && room[role]?.readyState === WebSocket.OPEN) {
    sendJson(ws, { type: 'error', message: 'Esta vaga da sala já está ocupada.' });
    ws.close(4003, 'Slot occupied');
    return;
  }

  room[role] = ws;
  room.lastActivityAt = Date.now();

  const otherRole: Role = role === 'host' ? 'controller' : 'host';
  const peer = room[otherRole];
  const peerConnected = Boolean(peer && peer.readyState === WebSocket.OPEN);

  sendJson(ws, { type: 'joined', room: roomCode, role, peerConnected });
  if (peerConnected) {
    sendJson(peer, { type: 'peer_joined', role });
  }

  let msgWindowStart = Date.now();
  let msgCount = 0;

  ws.on('message', (rawData) => {
    const now = Date.now();
    if (now - msgWindowStart > 1000) {
      msgWindowStart = now;
      msgCount = 0;
    }
    msgCount += 1;
    if (msgCount > MAX_MSG_PER_SEC) {
      sendJson(ws, { type: 'error', message: 'Rate limit exceeded' });
      return;
    }

    const text = rawData.toString();
    if (text.length > MAX_SIGNAL_BYTES) return;

    let msg: { type?: string; data?: unknown; packet?: unknown };
    try {
      msg = JSON.parse(text) as { type?: string; data?: unknown; packet?: unknown };
    } catch {
      return;
    }

    room!.lastActivityAt = now;
    const target = room![otherRole];
    if (!target || target.readyState !== WebSocket.OPEN) return;

    if (msg.type === 'signal') {
      sendJson(target, { type: 'signal', data: msg.data });
    } else if (msg.type === 'relay') {
      const serialized = JSON.stringify(msg.packet ?? {});
      if (serialized.length <= MAX_RELAY_BYTES) {
        sendJson(target, { type: 'relay', packet: msg.packet });
      }
    }
  });

  ws.on('close', () => {
    const current = rooms.get(roomCode);
    if (!current) return;
    if (current[role] === ws) {
      current[role] = null;
      sendJson(current[otherRole], { type: 'peer_left', role });
    }
    if (!current.host && !current.controller) {
      rooms.delete(roomCode);
    }
  });
});

server.listen(PORT, '0.0.0.0', () => {
  console.log(`[Arcane Signal] WebSocket listening on ws://0.0.0.0:${PORT}/ws`);
});
