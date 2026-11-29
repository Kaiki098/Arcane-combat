import { describe, expect, it } from 'vitest';
import { DUNGEON_CONFIG, DungeonSystem } from '../../src/systems/DungeonSystem';

describe('DungeonSystem', () => {
  it('avança pelas salas do andar e gera um Guardião na sala final do andar', () => {
    const dungeon = new DungeonSystem();

    for (let i = 1; i < DUNGEON_CONFIG.ROOMS_PER_FLOOR; i++) {
      const room = dungeon.advanceRoom(() => 0.1);
      expect(room.floor).toBe(1);
      expect(room.roomNumber).toBe(i);
      expect(room.isBossRoom).toBe(false);
      expect(room.enemies.length).toBeGreaterThanOrEqual(2);
    }

    const bossRoom = dungeon.advanceRoom(() => 0.1);
    expect(bossRoom.floor).toBe(1);
    expect(bossRoom.roomNumber).toBe(DUNGEON_CONFIG.ROOMS_PER_FLOOR);
    expect(bossRoom.isBossRoom).toBe(true);
    expect(bossRoom.enemies.some((e) => e.isBoss)).toBe(true);

    // Próxima sala inicia o Andar 2 com inimigos mais fortes
    const floor2Room1 = dungeon.advanceRoom(() => 0.1);
    expect(floor2Room1.floor).toBe(2);
    expect(floor2Room1.roomNumber).toBe(1);
  });
});
