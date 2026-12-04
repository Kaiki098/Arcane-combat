import { describe, expect, it } from 'vitest';
import {
  DUNGEON_GRID_SIZE,
  DUNGEON_START_X,
  DUNGEON_START_Y,
  DungeonMapSystem,
} from '../../src/systems/DungeonMapSystem';
import { DungeonSystem } from '../../src/systems/DungeonSystem';
import type { CardinalDirection, DungeonCellType } from '../../src/types/game';

function createSeededRng(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 0xffffffff;
  };
}

function findCells(
  grid: DungeonCellType[][],
  target: DungeonCellType,
): Array<{ x: number; y: number }> {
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

const DIRS = [
  { dx: 0, dy: -1, dir: 'north' as const },
  { dx: 1, dy: 0, dir: 'east' as const },
  { dx: 0, dy: 1, dir: 'south' as const },
  { dx: -1, dy: 0, dir: 'west' as const },
];

function bfsReachable(
  grid: DungeonCellType[][],
  startX: number,
  startY: number,
  blockedTypes: ReadonlySet<DungeonCellType> = new Set(['wall']),
): Set<string> {
  const visited = new Set<string>([`${startX},${startY}`]);
  const queue: Array<{ x: number; y: number }> = [{ x: startX, y: startY }];

  while (queue.length > 0) {
    const cur = queue.shift()!;
    for (const d of DIRS) {
      const nx = cur.x + d.dx;
      const ny = cur.y + d.dy;
      if (nx < 0 || ny < 0 || nx >= grid[0].length || ny >= grid.length) continue;
      if (blockedTypes.has(grid[ny][nx])) continue;
      const key = `${nx},${ny}`;
      if (!visited.has(key)) {
        visited.add(key);
        queue.push({ x: nx, y: ny });
      }
    }
  }
  return visited;
}

/** 0-1 BFS: calcula o mínimo de células 'encounter' necessárias entre origem e destino. */
function minEncountersToReach(
  grid: DungeonCellType[][],
  startX: number,
  startY: number,
  targetX: number,
  targetY: number,
): number {
  const h = grid.length;
  const w = grid[0].length;
  const dist = Array.from({ length: h }, () => Array.from({ length: w }, () => Infinity));
  dist[startY][startX] = 0;
  const deque: Array<{ x: number; y: number }> = [{ x: startX, y: startY }];

  while (deque.length > 0) {
    const cur = deque.shift()!;
    const curDist = dist[cur.y][cur.x];
    for (const d of DIRS) {
      const nx = cur.x + d.dx;
      const ny = cur.y + d.dy;
      if (nx < 0 || ny < 0 || nx >= w || ny >= h) continue;
      const cell = grid[ny][nx];
      if (cell === 'wall' || cell === 'boss_door' || cell === 'secret_wall') continue;
      const cost = cell === 'encounter' ? 1 : 0;
      if (curDist + cost < dist[ny][nx]) {
        dist[ny][nx] = curDist + cost;
        if (cost === 0) {
          deque.unshift({ x: nx, y: ny });
        } else {
          deque.push({ x: nx, y: ny });
        }
      }
    }
  }
  return dist[targetY][targetX];
}

/** Helper de navegação por caminho mínimo no teste (limpa encontros no caminho quando autorizado). */
function faceDirection(map: DungeonMapSystem, target: CardinalDirection): void {
  for (let i = 0; i < 4; i++) {
    if (map.getPosition().direction === target) return;
    map.turnRight();
  }
}

function walkTo(
  map: DungeonMapSystem,
  dungeon: DungeonSystem,
  targetX: number,
  targetY: number,
  options: { allowBlocked?: ReadonlySet<DungeonCellType>; clearEncounters?: boolean } = {},
): ReturnType<DungeonMapSystem['moveForward']> | null {
  const blocked = options.allowBlocked ?? new Set<DungeonCellType>(['wall', 'boss_door', 'secret_wall']);
  const start = map.getPosition();
  const grid = map.getRawGrid();
  const parent = new Map<string, { px: number; py: number; dir: CardinalDirection }>();
  const startKey = `${start.x},${start.y}`;
  const targetKey = `${targetX},${targetY}`;
  const visited = new Set<string>([startKey]);
  const queue: Array<{ x: number; y: number }> = [{ x: start.x, y: start.y }];

  while (queue.length > 0) {
    const cur = queue.shift()!;
    if (`${cur.x},${cur.y}` === targetKey) break;
    for (const d of DIRS) {
      const nx = cur.x + d.dx;
      const ny = cur.y + d.dy;
      if (nx < 0 || ny < 0 || nx >= grid[0].length || ny >= grid.length) continue;
      const nextKey = `${nx},${ny}`;
      if (visited.has(nextKey)) continue;
      const cell = grid[ny][nx];
      if (nextKey !== targetKey && blocked.has(cell)) continue;
      visited.add(nextKey);
      parent.set(nextKey, { px: cur.x, py: cur.y, dir: d.dir });
      queue.push({ x: nx, y: ny });
    }
  }

  expect(visited.has(targetKey)).toBe(true);

  const steps: CardinalDirection[] = [];
  let cursor = targetKey;
  while (cursor !== startKey) {
    const step = parent.get(cursor)!;
    steps.push(step.dir);
    cursor = `${step.px},${step.py}`;
  }
  steps.reverse();

  let lastResult: ReturnType<DungeonMapSystem['moveForward']> | null = null;
  for (const dir of steps) {
    faceDirection(map, dir);
    lastResult = map.moveForward(dungeon, () => 0.25);
    if (options.clearEncounters && (lastResult.outcome === 'encounter' || lastResult.outcome === 'boss')) {
      map.markCurrentCellCleared();
    }
  }
  return lastResult;
}

describe('DungeonMapSystem (Topologia 13×13)', () => {
  it('carrega andares 13×13 com conectividade total, salas abertas e invariantes de progressão', () => {
    const map = new DungeonMapSystem();

    for (const floor of [1, 2, 3]) {
      map.generateFloor(floor, createSeededRng(floor * 97 + 13));
      const grid = map.getRawGrid();
      const pos = map.getPosition();

      expect(grid).toHaveLength(DUNGEON_GRID_SIZE);
      expect(grid[0]).toHaveLength(DUNGEON_GRID_SIZE);
      expect(pos).toEqual({ x: DUNGEON_START_X, y: DUNGEON_START_Y, direction: 'north' });
      expect(map.hasKey()).toBe(false);
      expect(map.isBossDefeated()).toBe(false);

      const bosses = findCells(grid, 'boss');
      const doors = findCells(grid, 'boss_door');
      const exits = findCells(grid, 'exit');
      const keys = findCells(grid, 'key');
      const encounters = findCells(grid, 'encounter');
      const secretWalls = findCells(grid, 'secret_wall');
      const secretCaches = findCells(grid, 'secret_cache');
      const shrines = findCells(grid, 'shrine');
      const chests = findCells(grid, 'chest');

      expect(bosses).toHaveLength(1);
      expect(doors).toHaveLength(1);
      expect(exits).toHaveLength(1);
      expect(keys).toHaveLength(1);
      expect(encounters).toHaveLength(1);
      expect(secretWalls).toHaveLength(1);
      expect(secretCaches).toHaveLength(1);
      expect(shrines.length).toBeGreaterThanOrEqual(1);
      expect(chests.length).toBeGreaterThanOrEqual(1);

      // 1. Conectividade completa considerando portas/paredes secretas abertas
      const allReachable = bfsReachable(grid, pos.x, pos.y, new Set(['wall']));
      for (const list of [bosses, doors, exits, keys, encounters, secretWalls, secretCaches, shrines, chests]) {
        for (const c of list) {
          expect(allReachable.has(`${c.x},${c.y}`)).toBe(true);
        }
      }

      // 2. Presença de salas abertas (pelo menos um bloco 2×2 aberto por andar, estilo Vampire Crawlers)
      let hasOpenRoom2x2 = false;
      for (let y = 0; y < DUNGEON_GRID_SIZE - 1; y++) {
        for (let x = 0; x < DUNGEON_GRID_SIZE - 1; x++) {
          if (
            grid[y][x] !== 'wall' &&
            grid[y][x + 1] !== 'wall' &&
            grid[y + 1][x] !== 'wall' &&
            grid[y + 1][x + 1] !== 'wall'
          ) {
            hasOpenRoom2x2 = true;
          }
        }
      }
      expect(hasOpenRoom2x2).toBe(true);

      // 3. Invariantes de tranca: impossível atingir boss/exit sem passar por boss_door
      const withoutDoor = bfsReachable(grid, pos.x, pos.y, new Set(['wall', 'boss_door']));
      expect(withoutDoor.has(`${bosses[0].x},${bosses[0].y}`)).toBe(false);
      expect(withoutDoor.has(`${exits[0].x},${exits[0].y}`)).toBe(false);

      // Impossível atingir exit sem passar pelo boss
      const withoutBoss = bfsReachable(grid, pos.x, pos.y, new Set(['wall', 'boss']));
      expect(withoutBoss.has(`${exits[0].x},${exits[0].y}`)).toBe(false);

      // 4. Invariante de pacing: 1 encontro protege a Chave Arcana, enquanto Altar/Baú são exploráveis antes
      const minToKey = minEncountersToReach(grid, pos.x, pos.y, keys[0].x, keys[0].y);
      expect(minToKey).toBe(1);
      const reachableWithoutCombat = bfsReachable(
        grid,
        pos.x,
        pos.y,
        new Set(['wall', 'boss_door', 'encounter', 'boss']),
      );
      expect(reachableWithoutCombat.has(`${keys[0].x},${keys[0].y}`)).toBe(false);
      expect(reachableWithoutCombat.has(`${shrines[0].x},${shrines[0].y}`)).toBe(true);
      expect(reachableWithoutCombat.has(`${chests[0].x},${chests[0].y}`)).toBe(true);
    }
  });

  it('gera layouts distintos e determinísticos para os andares 1, 2 e 3', () => {
    const signatures = new Set<string>();
    const map = new DungeonMapSystem();
    for (const floor of [1, 2, 3]) {
      map.generateFloor(floor, createSeededRng(floor * 7919));
      signatures.add(map.getRawGrid().map((r) => r.join(',')).join('|'));
    }
    expect(signatures.size).toBe(3);
  });

  it('executa rotações de 90 graus e detecta colisão em paredes', () => {
    const map = new DungeonMapSystem();
    const dungeon = new DungeonSystem();
    map.generateFloor(1, createSeededRng(101));

    expect(map.getPosition().direction).toBe('north');
    expect(map.turnRight().direction).toBe('east');
    // A leste de (6, 11) é parede
    expect(map.moveForward(dungeon).outcome).toBe('blocked');
    expect(map.getPosition()).toEqual({ x: DUNGEON_START_X, y: DUNGEON_START_Y, direction: 'east' });

    expect(map.turnRight().direction).toBe('south');
    expect(map.turnRight().direction).toBe('west');
    expect(map.turnRight().direction).toBe('north');
    expect(map.turnLeft().direction).toBe('west');
    expect(map.turnRight().direction).toBe('north');
  });

  it('bloqueia Portão Rúnico sem chave, destranca com Chave Arcana e libera Portal de Ascensão após vencer Guardião', () => {
    const map = new DungeonMapSystem();
    const dungeon = new DungeonSystem();
    map.generateFloor(1, createSeededRng(42));

    const grid = map.getRawGrid();
    const door = findCells(grid, 'boss_door')[0];
    const boss = findCells(grid, 'boss')[0];
    const exit = findCells(grid, 'exit')[0];
    const key = findCells(grid, 'key')[0];

    // 1. Vai até a frente do Portão Rúnico (5,4) sem chave
    walkTo(map, dungeon, door.x, door.y + 1, { clearEncounters: true });
    faceDirection(map, 'north');

    // A face frontal deve ser o Portão Rúnico (Boss já aparece no mapa estilo Vampire Crawlers)
    const beforeUnlockSlices = map.getVisibleSlice(3);
    expect(beforeUnlockSlices[1].isWall).toBe(true);
    expect(beforeUnlockSlices[1].frontFace?.variant).toBe('boss_door');
    expect(map.getMinimapSnapshot().explored[boss.y][boss.x]).toBe(true);

    // Tenta avançar sem chave -> door_locked, não move
    const lockedAttempt = map.moveForward(dungeon);
    expect(lockedAttempt.outcome).toBe('door_locked');
    expect(map.getPosition()).toEqual({ x: door.x, y: door.y + 1, direction: 'north' });

    // 2. Vai coletar a Chave Arcana
    const keyResult = walkTo(map, dungeon, key.x, key.y, { clearEncounters: true });
    expect(keyResult?.outcome).toBe('key_collected');
    expect(map.hasKey()).toBe(true);
    expect(map.getMinimapSnapshot().hasFloorKey).toBe(true);

    // 3. Retorna à frente do Portão Rúnico e destranca
    walkTo(map, dungeon, door.x, door.y + 1, { clearEncounters: true });
    faceDirection(map, 'north');
    const unlockResult = map.moveForward(dungeon);
    expect(unlockResult.outcome).toBe('door_unlocked');
    // Avança para a soleira (5,3) ficando cara a cara com o Guardião sem disparar combate no mesmo passo
    expect(map.getPosition()).toEqual({ x: door.x, y: door.y, direction: 'north' });
    expect(map.getRawGrid()[door.y][door.x]).toBe('floor');

    // Da soleira, enxerga Boss (depth 1, com sprite real), Portal de Ascensão (depth 2) e landmark_boss ao fundo (depth 3)
    const afterUnlockSlices = map.getVisibleSlice(3);
    expect(afterUnlockSlices[1].cellType).toBe('boss');
    expect(afterUnlockSlices[1].previewSpriteKey).toBe('creature-dona-mandragora');
    expect(afterUnlockSlices[2].cellType).toBe('exit');
    expect(afterUnlockSlices[3].frontFace?.variant).toBe('landmark_boss');
    expect(map.getMinimapSnapshot().explored[boss.y][boss.x]).toBe(true);

    // 4. Enfrenta e derrota o Guardião
    const bossStep = map.moveForward(dungeon, () => 0.2);
    expect(bossStep.outcome).toBe('boss');
    expect(bossStep.room?.isBossRoom).toBe(true);
    map.markCurrentCellCleared();
    expect(map.isBossDefeated()).toBe(true);
    expect(map.getMinimapSnapshot().bossDefeated).toBe(true);
    expect(map.getRawGrid()[boss.y][boss.x]).toBe('floor');

    // 5. Entra no Portal de Ascensão à frente
    const exitStep = map.moveForward(dungeon);
    expect(exitStep.outcome).toBe('floor_exit');
    expect(map.getPosition()).toEqual({ x: exit.x, y: exit.y, direction: 'north' });
  });

  it('mantém Câmara Secreta oculta no Fog of War até empurrar a parede rachada e coletar o tesouro', () => {
    const map = new DungeonMapSystem();
    const dungeon = new DungeonSystem();
    map.generateFloor(2, createSeededRng(77));

    const grid = map.getRawGrid();
    const secretWall = findCells(grid, 'secret_wall')[0];
    const secretCache = findCells(grid, 'secret_cache')[0];
    // Corredor adjacente à parede secreta no Andar 2 (X=(2,10), corredor à direita em (3,10))
    const approachX = secretWall.x + 1;
    const faceToSecret: CardinalDirection = 'west';

    walkTo(map, dungeon, approachX, secretWall.y, { clearEncounters: true });
    faceDirection(map, faceToSecret);

    // Antes de abrir: parece parede rachada na visão 2.5D, aparece disfarçada como 'wall' no minimapa
    // e mantém a Câmara Secreta oculta até empurrar a parede secreta
    const slicesBefore = map.getVisibleSlice(3);
    expect(slicesBefore[1].isWall).toBe(true);
    expect(slicesBefore[1].frontFace?.variant).toBe('secret_cracked');
    const minimapBefore = map.getMinimapSnapshot();
    expect(minimapBefore.cells[secretWall.y][secretWall.x]).toBe('wall');
    expect(minimapBefore.explored[secretCache.y][secretCache.x]).toBe(false);

    // Avança contra a parede secreta -> abre passagem e revela a câmara secreta
    const revealResult = map.moveForward(dungeon);
    expect(revealResult.outcome).toBe('secret_revealed');
    expect(map.getPosition()).toEqual({ x: secretWall.x, y: secretWall.y, direction: faceToSecret });
    expect(map.getRawGrid()[secretWall.y][secretWall.x]).toBe('floor');
    expect(map.getMinimapSnapshot().explored[secretCache.y][secretCache.x]).toBe(true);

    // Visão 2.5D agora enxerga o tesouro secreto à frente com paredes internas pré-geradas
    const slicesAfter = map.getVisibleSlice(3);
    expect(slicesAfter[0].leftFace).not.toBeNull();
    expect(slicesAfter[0].rightFace).not.toBeNull();
    expect(slicesAfter[1].cellType).toBe('secret_cache');

    // Coleta o tesouro secreto
    const cacheResult = map.moveForward(dungeon);
    expect(cacheResult.outcome).toBe('secret_cache');
    expect(map.getRawGrid()[secretCache.y][secretCache.x]).toBe('floor');
  });

  it('mantém permanência espacial absoluta 360° das paredes e marcos únicos', () => {
    const map = new DungeonMapSystem();
    const dungeon = new DungeonSystem();
    map.generateFloor(1, createSeededRng(42));

    // Garante marcos únicos no andar inteiro
    const faces = Array.from(map.getAllWallFaces().values());
    expect(faces.filter((f) => f.variant === 'landmark_portals')).toHaveLength(1);
    expect(faces.filter((f) => f.variant === 'landmark_boss')).toHaveLength(1);

    const northSlices = map.getVisibleSlice(3);
    const leftAtStart = northSlices[0].leftFace;
    const rightAtStart = northSlices[0].rightFace;
    expect(leftAtStart).not.toBeNull();
    expect(rightAtStart).not.toBeNull();

    // Mapa inteiro revelado desde o início (estilo Vampire Crawlers), exceto secret_cache
    const initialMinimap = map.getMinimapSnapshot();
    const [secretCache1] = findCells(map.getRawGrid(), 'secret_cache');
    expect(initialMinimap.explored[DUNGEON_START_Y][DUNGEON_START_X]).toBe(true);
    expect(initialMinimap.explored[2][6]).toBe(true);
    expect(initialMinimap.explored[1][6]).toBe(true);
    expect(initialMinimap.explored[secretCache1.y][secretCache1.x]).toBe(false);

    // Vira 90° à esquerda (Oeste): a antiga parede esquerda vira exatamente a parede frontal
    map.turnLeft();
    const westSlices = map.getVisibleSlice(3);
    expect(westSlices[1].isWall).toBe(true);
    expect(westSlices[1].frontFace).toEqual(leftAtStart);

    // Desvira 90° à direita (Norte): a parede esquerda permanece idêntica
    map.turnRight();
    const northAgain = map.getVisibleSlice(3);
    expect(northAgain[0].leftFace).toEqual(leftAtStart);
    expect(northAgain[0].rightFace).toEqual(rightAtStart);

    // Vira 90° à direita (Leste): a antiga parede direita vira exatamente a parede frontal
    map.turnRight();
    const eastSlices = map.getVisibleSlice(3);
    expect(eastSlices[1].isWall).toBe(true);
    expect(eastSlices[1].frontFace).toEqual(rightAtStart);

    // Vira mais 90° à direita (Sul): encara o marco único dos 3 portais atrás do início
    map.turnRight();
    const southSlices = map.getVisibleSlice(3);
    expect(southSlices[1].isWall).toBe(true);
    expect(southSlices[1].frontFace?.variant).toBe('landmark_portals');
    expect(southSlices[1].frontFace?.biome).toBe('portal_gallery');

    // Volta para Norte, avança 1 passo para (6, 10) na entrada do pátio e vira 180°: vestíbulo start continua portal_gallery
    map.turnRight();
    map.turnRight();
    expect(map.moveForward(dungeon, () => 0.5).outcome).toBe('moved');
    // Em (6, 10) olhando Norte: espaço aberto esquerda, direita e à frente (6, 9)
    const forkSlices = map.getVisibleSlice(3);
    expect(forkSlices[0].leftWall).toBe(false);
    expect(forkSlices[0].rightWall).toBe(false);
    expect(forkSlices[1].isWall).toBe(false);

    map.turnRight();
    map.turnRight();
    const lookingBack = map.getVisibleSlice(3);
    expect(lookingBack[1].cellBiome).toBe('portal_gallery');
    expect(lookingBack[2].frontFace?.variant).toBe('landmark_portals');
  });

  it('posiciona Armadilhas Rúnicas contornáveis e permite desarmar à frente ou disparar ao pisar', () => {
    const map = new DungeonMapSystem();
    const dungeon = new DungeonSystem();

    // 1. Invariante em múltiplas seeds: Andar 1 tem 1 armadilha, Andares 2–3 têm 1–2,
    // e sempre existe caminho livre de armadilhas até o Portão Rúnico
    for (let floor = 1; floor <= 3; floor++) {
      for (let seed = 1; seed <= 12; seed++) {
        map.generateFloor(floor, createSeededRng(floor * 1000 + seed * 37));
        const grid = map.getRawGrid();
        const traps = findCells(grid, 'trap');
        if (floor === 1) {
          expect(traps).toHaveLength(1);
        } else {
          expect(traps.length).toBeGreaterThanOrEqual(1);
          expect(traps.length).toBeLessThanOrEqual(2);
        }

        const door = findCells(grid, 'boss_door')[0];
        const safeReach = bfsReachable(
          grid,
          DUNGEON_START_X,
          DUNGEON_START_Y,
          new Set(['wall', 'boss_door', 'secret_wall', 'trap']),
        );
        expect(safeReach.has(`${door.x},${door.y + 1}`)).toBe(true);
      }
    }

    // 2. Desarme seguro à frente (depth = 1)
    map.generateFloor(1, createSeededRng(42));
    const trap = findCells(map.getRawGrid(), 'trap')[0];
    const grid = map.getRawGrid();
    const adjacent = DIRS.find((d) => {
      const ax = trap.x - d.dx;
      const ay = trap.y - d.dy;
      return grid[ay]?.[ax] === 'floor';
    })!;

    walkTo(map, dungeon, trap.x - adjacent.dx, trap.y - adjacent.dy, {
      allowBlocked: new Set(['wall', 'boss_door', 'secret_wall', 'trap']),
      clearEncounters: true,
    });
    faceDirection(map, adjacent.dir);
    expect(map.hasTrapAhead()).toBe(true);
    expect(map.getMinimapSnapshot().trapAhead).toBe(true);

    const disarmRes = map.disarmTrapAhead();
    expect(disarmRes.outcome).toBe('trap_disarmed');
    expect(map.hasTrapAhead()).toBe(false);
    expect(map.getRawGrid()[trap.y][trap.x]).toBe('floor');

    // 3. Disparar armadilha ao pisar direto sem desarmar
    map.generateFloor(1, createSeededRng(42));
    const trap2 = findCells(map.getRawGrid(), 'trap')[0];
    const stepRes = walkTo(map, dungeon, trap2.x, trap2.y, {
      allowBlocked: new Set(['wall', 'boss_door', 'secret_wall']),
      clearEncounters: true,
    });
    expect(stepRes?.outcome).toBe('trap_triggered');
    expect(map.getRawGrid()[trap2.y][trap2.x]).toBe('floor');
  });
});
