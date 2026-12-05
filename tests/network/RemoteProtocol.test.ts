import { describe, expect, it } from 'vitest';
import {
  encodeRemotePacket,
  generateRoomCode,
  normalizeRoomCode,
  parseRemotePacket,
} from '../../src/network/RemoteProtocol';

describe('RemoteProtocol', () => {
  it('gera códigos de sala legíveis sem caracteres ambíguos', () => {
    const code = generateRoomCode(6, () => 0.42);
    expect(code).toHaveLength(6);
    expect(code).not.toMatch(/[01OI]/);
    expect(normalizeRoomCode('  ab-cd 23 ')).toBe('ABCD23');
    expect(normalizeRoomCode('abc')).toBeNull();
  });

  it('serializa e valida pacotes de visão, exploração, gestos touch e ping/pong', () => {
    const visionRaw = encodeRemotePacket({
      t: 'v',
      h: 1,
      g: 'one_finger',
      m: 0.4567,
      ts: 12345,
    });
    expect(parseRemotePacket(visionRaw)).toEqual({
      t: 'v',
      h: 1,
      g: 'one_finger',
      m: 0.46,
      ts: 12345,
    });

    expect(parseRemotePacket('{"t":"e","a":"forward"}')).toEqual({
      t: 'e',
      a: 'forward',
    });

    expect(parseRemotePacket('{"t":"g","g":"open_palm"}')).toEqual({
      t: 'g',
      g: 'open_palm',
    });

    expect(parseRemotePacket('{"t":"p","ts":999}')).toEqual({
      t: 'p',
      ts: 999,
    });
  });

  it('rejeita payloads inválidos, gigantes ou ações desconhecidas', () => {
    expect(parseRemotePacket('invalid-json')).toBeNull();
    expect(parseRemotePacket('{"t":"e","a":"hack_server"}')).toBeNull();
    expect(parseRemotePacket('{"t":"g","g":"unknown_gesture"}')).toBeNull();
    expect(parseRemotePacket('{"t":"v","h":2,"g":"none","m":0.1,"ts":1}')).toBeNull();
    expect(parseRemotePacket('x'.repeat(600))).toBeNull();
  });
});
