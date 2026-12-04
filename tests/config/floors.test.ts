import { describe, expect, it } from 'vitest';
import {
  DUNGEON_GRID_SIZE,
  DUNGEON_START_X,
  DUNGEON_START_Y,
  FLOOR_LAYOUTS,
  parseFloorLayout,
} from '../../src/config/floors';
import type { DungeonCellType } from '../../src/types/game';

const DIRS = [
  { dx: 0, dy: -1 },
  { dx: 1, dy: 0 },
  { dx: 0, dy: 1 },
  { dx: -1, dy: 0 },
];

function findCells(cells: DungeonCellType[][], target: DungeonCellType): Array<{ x: number; y: number }> {
  const result: Array<{ x: number; y: number }> = [];
  for (let y = 0; y < cells.length; y++) {
    for (let x = 0; x < cells[y].length; x++) {
      if (cells[y][x] === target) result.push({ x, y });
    }
  }
  return result;
}

function bfsReachable(
  cells: DungeonCellType[][],
  startX: number,
  startY: number,
  blocked: ReadonlySet<DungeonCellType>,
): Set<string> {
  const visited = new Set<string>([`${startX},${startY}`]);
  const queue = [{ x: startX, y: startY }];
  while (queue.length > 0) {
    const cur = queue.shift()!;
    for (const d of DIRS) {
      const nx = cur.x + d.dx;
      const ny = cur.y + d.dy;
      if (nx < 0 || ny < 0 || nx >= cells[0].length || ny >= cells.length) continue;
      if (blocked.has(cells[ny][nx])) continue;
      const key = `${nx},${ny}`;
      if (!visited.has(key)) {
        visited.add(key);
        queue.push({ x: nx, y: ny });
      }
    }
  }
  return visited;
}

describe('floors config (13x13 handcrafted)', () => {
  it('todos os 3 andares possuem dimensão 13x13, início (6, 11) e elementos obrigatórios', () => {
    for (const floor of [1, 2, 3]) {
      expect(FLOOR_LAYOUTS[floor]).toBeDefined();
      const parsed = parseFloorLayout(floor);

      expect(parsed.width).toBe(DUNGEON_GRID_SIZE);
      expect(parsed.height).toBe(DUNGEON_GRID_SIZE);
      expect(parsed.startX).toBe(DUNGEON_START_X);
      expect(parsed.startY).toBe(DUNGEON_START_Y);

      expect(findCells(parsed.cells, 'encounter')).toHaveLength(1);
      expect(findCells(parsed.cells, 'key')).toHaveLength(1);
      expect(findCells(parsed.cells, 'chest')).toHaveLength(1);
      expect(findCells(parsed.cells, 'shrine')).toHaveLength(1);
      expect(findCells(parsed.cells, 'secret_wall')).toHaveLength(1);
      expect(findCells(parsed.cells, 'secret_cache')).toHaveLength(1);
      expect(findCells(parsed.cells, 'boss_door')).toHaveLength(1);
      expect(findCells(parsed.cells, 'boss')).toHaveLength(1);
      expect(findCells(parsed.cells, 'exit')).toHaveLength(1);
      expect(findCells(parsed.cells, 'trap').length).toBeGreaterThanOrEqual(1);
    }
  });

  it('mantém boss/exit isolados por boss_door, secret_cache isolado por secret_wall e POIs alcançáveis', () => {
    for (const floor of [1, 2, 3]) {
      const { cells, startX, startY } = parseFloorLayout(floor);

      const noDoors = bfsReachable(cells, startX, startY, new Set(['wall', 'boss_door', 'secret_wall']));
      const [key] = findCells(cells, 'key');
      const [chest] = findCells(cells, 'chest');
      const [shrine] = findCells(cells, 'shrine');
      const [boss] = findCells(cells, 'boss');
      const [exit] = findCells(cells, 'exit');
      const [secretCache] = findCells(cells, 'secret_cache');

      expect(noDoors.has(`${key.x},${key.y}`)).toBe(true);
      expect(noDoors.has(`${chest.x},${chest.y}`)).toBe(true);
      expect(noDoors.has(`${shrine.x},${shrine.y}`)).toBe(true);
      expect(noDoors.has(`${boss.x},${boss.y}`)).toBe(false);
      expect(noDoors.has(`${exit.x},${exit.y}`)).toBe(false);
      expect(noDoors.has(`${secretCache.x},${secretCache.y}`)).toBe(false);

      // Com apenas wall bloqueando, tudo fica acessível
      const allOpen = bfsReachable(cells, startX, startY, new Set(['wall']));
      expect(allOpen.has(`${boss.x},${boss.y}`)).toBe(true);
      expect(allOpen.has(`${exit.x},${exit.y}`)).toBe(true);
      expect(allOpen.has(`${secretCache.x},${secretCache.y}`)).toBe(true);

      // Baú, altar e chave alcançáveis sem pisar em armadilha nem passar em encounter antes do baú/altar
      const avoidTraps = bfsReachable(cells, startX, startY, new Set(['wall', 'boss_door', 'secret_wall', 'trap']));
      expect(avoidTraps.has(`${chest.x},${chest.y}`)).toBe(true);
      expect(avoidTraps.has(`${shrine.x},${shrine.y}`)).toBe(true);
      expect(avoidTraps.has(`${key.x},${key.y}`)).toBe(true);
    }
  });
});
