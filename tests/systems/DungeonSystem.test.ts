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

  it('gera criaturas e bosses temáticos correspondentes a cada bioma', () => {
    const dungeon = new DungeonSystem();

    const floor1Boss = dungeon.createRoomSpec(1, 4, true, () => 0.1);
    expect(floor1Boss.enemies[0].archetype.name).toBe('Dona Mandrágora');
    expect(floor1Boss.enemies[0].archetype.spriteKey).toBe('creature-dona-mandragora');

    const floor2Boss = dungeon.createRoomSpec(2, 4, true, () => 0.1);
    expect(floor2Boss.enemies[0].archetype.name).toBe('Chef Borbulhão');
    expect(floor2Boss.enemies[0].archetype.spriteKey).toBe('creature-chef-borbulhao');

    const floor3Boss = dungeon.createRoomSpec(3, 4, true, () => 0.1);
    expect(floor3Boss.enemies[0].archetype.name).toBe('Arquivista Trovejante');
    expect(floor3Boss.enemies[0].archetype.spriteKey).toBe('creature-arquivista-trovejante');

    const floor1Common = dungeon.createRoomSpec(1, 1, false, () => 0.1);
    expect(floor1Common.enemies.map((e) => e.archetype.name)).toEqual([
      'Broto briguento',
      'Cogumelo pipoca',
    ]);
  });
});
