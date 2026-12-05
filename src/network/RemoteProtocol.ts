import type { ExploreAction } from '../types/game';
import type { RemotePacket } from '../types/remote';
import type { RecognizedGesture } from '../types/vision';

const ROOM_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';

const VALID_GESTURES: ReadonlySet<RecognizedGesture> = new Set([
  'open_palm',
  'closed_fist',
  'one_finger',
  'three_fingers',
  'shaka',
  'two_fingers',
  'none',
]);

const VALID_EXPLORE_ACTIONS: ReadonlySet<ExploreAction> = new Set([
  'forward',
  'backward',
  'turn_left',
  'turn_right',
  'strafe_left',
  'strafe_right',
  'disarm',
]);

export function generateRoomCode(length = 6, rng: () => number = Math.random): string {
  let code = '';
  for (let i = 0; i < length; i++) {
    const idx = Math.min(ROOM_ALPHABET.length - 1, Math.floor(rng() * ROOM_ALPHABET.length));
    code += ROOM_ALPHABET[idx];
  }
  return code;
}

export function normalizeRoomCode(input: string): string | null {
  const cleaned = input.trim().toUpperCase().replace(/[^A-Z0-9]/g, '');
  if (cleaned.length < 4 || cleaned.length > 12) {
    return null;
  }
  return cleaned;
}

export function encodeRemotePacket(packet: RemotePacket): string {
  return JSON.stringify(packet);
}

export function parseRemotePacket(raw: unknown): RemotePacket | null {
  let data: unknown = raw;
  if (typeof raw === 'string') {
    if (raw.length > 512) return null;
    try {
      data = JSON.parse(raw);
    } catch {
      return null;
    }
  }

  if (!data || typeof data !== 'object') return null;
  const obj = data as Record<string, unknown>;

  switch (obj.t) {
    case 'v': {
      const h = obj.h;
      const g = obj.g;
      const m = obj.m;
      const ts = obj.ts;
      if ((h !== 0 && h !== 1) || typeof g !== 'string' || !VALID_GESTURES.has(g as RecognizedGesture)) {
        return null;
      }
      if (typeof m !== 'number' || !Number.isFinite(m) || typeof ts !== 'number' || !Number.isFinite(ts)) {
        return null;
      }
      return {
        t: 'v',
        h,
        g: g as RecognizedGesture,
        m: Math.max(0, Math.min(1, Math.round(m * 100) / 100)),
        ts,
      };
    }
    case 'e': {
      const a = obj.a;
      if (typeof a !== 'string' || !VALID_EXPLORE_ACTIONS.has(a as ExploreAction)) {
        return null;
      }
      return { t: 'e', a: a as ExploreAction };
    }
    case 'g': {
      const g = obj.g;
      if (typeof g !== 'string' || !VALID_GESTURES.has(g as RecognizedGesture)) {
        return null;
      }
      return { t: 'g', g: g as RecognizedGesture };
    }
    case 'p':
    case 'q': {
      const ts = obj.ts;
      if (typeof ts !== 'number' || !Number.isFinite(ts)) {
        return null;
      }
      return { t: obj.t, ts };
    }
    default:
      return null;
  }
}
