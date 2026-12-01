import { describe, expect, it } from 'vitest';
import { DUNGEON_GRID_SIZE, DungeonMapSystem } from '../../src/systems/DungeonMapSystem';
import { DungeonSystem } from '../../src/systems/DungeonSystem';
import type { DungeonCellType } from '../../src/types/game';

function createSeededRng(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 0xffffffff;
  };
}

function findCells(grid: DungeonCellType[][], target: DungeonCellType): Array<{ x: number; y: number }> {
  const found: Array<{ x: number; y: number }> = [];
  for (let y = 0; y < grid.length; y++) {
    for (let x = 0; x < grid[y].length; x++) {
      if (grid[y][x] === target) {
        found.push({ x, y });
      }
    }
  }
  return found;
}

function bfsReachable(grid: DungeonCellType[][], startX: number, startY: number): Set<string> {
  const visited = new Set<string>([`${startX},${startY}`]);
  const queue: Array<{ x: number; y: number }> = [{ x: startX, y: startY }];
  const dirs = [
    { dx: 0, dy: -1 },
    { dx: 1, dy: 0 },
    { dx: 0, dy: 1 },
    { dx: -1, dy: 0 },
  ];

  while (queue.length > 0) {
    const cur = queue.shift()!;
    for (const d of dirs) {
      const nx = cur.x + d.dx;
      const ny = cur.y + d.dy;
      if (nx < 0 || ny < 0 || nx >= grid[0].length || ny >= grid.length) continue;
      if (grid[ny][nx] === 'wall') continue;
      const key = `${nx},${ny}`;
      if (!visited.has(key)) {
        visited.add(key);
        queue.push({ x: nx, y: ny });
      }
    }
  }
  return visited;
}

describe('DungeonMapSystem', () => {
  it('gera andar com conectividade garantida entre início, encontros, extras e chefe', () => {
    const map = new DungeonMapSystem();

    for (let seed = 1; seed <= 12; seed++) {
      map.generateFloor(seed, createSeededRng(seed * 97));
      const grid = map.getRawGrid();
      const pos = map.getPosition();

      expect(grid).toHaveLength(DUNGEON_GRID_SIZE);
      expect(pos).toEqual({ x: 4, y: 7, direction: 'north' });

      const bosses = findCells(grid, 'boss');
      const encounters = findCells(grid, 'encounter');
      expect(bosses).toHaveLength(1);
      expect(encounters).toHaveLength(3);

      const reachable = bfsReachable(grid, pos.x, pos.y);
      expect(reachable.has(`${bosses[0].x},${bosses[0].y}`)).toBe(true);
      for (const enc of encounters) {
        expect(reachable.has(`${enc.x},${enc.y}`)).toBe(true);
      }
      for (const shrine of findCells(grid, 'shrine')) {
        expect(reachable.has(`${shrine.x},${shrine.y}`)).toBe(true);
      }
      for (const chest of findCells(grid, 'chest')) {
        expect(reachable.has(`${chest.x},${chest.y}`)).toBe(true);
      }
    }
  });

  it('gera variação controlada entre rodadas com seeds diferentes', () => {
    const mapA = new DungeonMapSystem();
    const mapB = new DungeonMapSystem();

    mapA.generateFloor(1, createSeededRng(101));
    mapB.generateFloor(1, createSeededRng(9999));

    const sigA = mapA.getRawGrid().map((r) => r.join(',')).join('|');
    const sigB = mapB.getRawGrid().map((r) => r.join(',')).join('|');
    expect(sigA).not.toBe(sigB);
  });

  it('executa rotações de 90 graus e detecta colisão em paredes', () => {
    const map = new DungeonMapSystem();
    const dungeon = new DungeonSystem();
    map.generateFloor(1, () => 0.5); // espinha reta em x=4

    expect(map.getPosition().direction).toBe('north');
    expect(map.turnRight().direction).toBe('east');
    // A leste de (4, 7) é parede
    expect(map.moveForward(dungeon).outcome).toBe('blocked');
    expect(map.getPosition()).toEqual({ x: 4, y: 7, direction: 'east' });

    expect(map.turnRight().direction).toBe('south');
    expect(map.turnRight().direction).toBe('west');
    expect(map.turnRight().direction).toBe('north');
    expect(map.turnLeft().direction).toBe('west');
    expect(map.turnRight().direction).toBe('north');
  });

  it('dispara encontro ao entrar em célula de inimigo e limpa após vitória', () => {
    const map = new DungeonMapSystem();
    const dungeon = new DungeonSystem();
    map.generateFloor(1, () => 0.5); // espinha reta: (4,7)=start, (4,6)=floor, (4,5)=encounter

    const step1 = map.moveForward(dungeon, () => 0.2);
    expect(step1.outcome).toBe('moved');
    expect(map.getPosition()).toEqual({ x: 4, y: 6, direction: 'north' });

    const step2 = map.moveForward(dungeon, () => 0.2);
    expect(step2.outcome).toBe('encounter');
    expect(step2.room).toBeDefined();
    expect(step2.room?.enemies.length).toBeGreaterThanOrEqual(2);
    expect(step2.room?.isBossRoom).toBe(false);

    map.markCurrentCellCleared();
    expect(map.getRoomsClearedInFloor()).toBe(1);
    expect(map.getRawGrid()[5][4]).toBe('floor');
  });

  it('atualiza fog of war e fatias visuais 2.5D corretamente', () => {
    const map = new DungeonMapSystem();
    const dungeon = new DungeonSystem();
    map.generateFloor(1, () => 0.5);

    const initialMinimap = map.getMinimapSnapshot();
    expect(initialMinimap.explored[7][4]).toBe(true);
    expect(initialMinimap.explored[6][4]).toBe(true);
    expect(initialMinimap.explored[5][4]).toBe(true);
    expect(initialMinimap.explored[1][4]).toBe(false);
    expect(initialMinimap.cells[5][4]).toBe('encounter');
    expect(initialMinimap.cells[1][4]).toBe('boss');

    const slices = map.getVisibleSlice(3);
    expect(slices.length).toBeGreaterThanOrEqual(3);
    expect(slices[0].depth).toBe(0);
    expect(slices[0].cellType).toBe('start');
    expect(typeof slices[0].leftAheadWall).toBe('boolean');
    expect(typeof slices[0].rightAheadWall).toBe('boolean');
    expect(slices[2].depth).toBe(2);
    expect(slices[2].cellType).toBe('encounter');

    // Avança e recua com moveBackward
    map.moveForward(dungeon, () => 0.5);
    expect(map.getPosition().y).toBe(6);
    expect(map.moveBackward(dungeon, () => 0.5).outcome).toBe('moved');
    expect(map.getPosition().y).toBe(7);
  });
});
