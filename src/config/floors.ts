import type { DungeonCellType } from '../types/game';

export const DUNGEON_GRID_SIZE = 13;
export const DUNGEON_START_X = 6;
export const DUNGEON_START_Y = 11;

export interface FloorLayoutDefinition {
  floor: number;
  name: string;
  ascii: readonly string[];
}

export interface ParsedFloorLayout {
  floor: number;
  name: string;
  width: number;
  height: number;
  startX: number;
  startY: number;
  cells: DungeonCellType[][];
}

const CHAR_TO_CELL: Record<string, DungeonCellType> = {
  '#': 'wall',
  '.': 'floor',
  S: 'start',
  E: 'encounter',
  K: 'key',
  C: 'chest',
  A: 'shrine',
  T: 'trap',
  X: 'secret_wall',
  $: 'secret_cache',
  D: 'boss_door',
  B: 'boss',
  P: 'exit',
};

/**
 * Layouts fixos (handcrafted) dos 3 andares da Torre do Desatino (13x13),
 * inspirados na exploração tática e visível de Vampire Crawlers.
 */
export const FLOOR_LAYOUTS: Record<number, FloorLayoutDefinition> = {
  1: {
    floor: 1,
    name: 'O Pátio da Flora',
    ascii: [
      '#############',
      '######P######',
      '#####.B.#####',
      '######D######',
      '#K.E.....A..#',
      '####.###.#.##',
      '#..#.....#.##',
      '#C.#.....#T##',
      '#..#.....#X$#',
      '#....#.#...##',
      '####.....####',
      '######S######',
      '#############',
    ],
  },
  2: {
    floor: 2,
    name: 'Salão das Caldeiras',
    ascii: [
      '#############',
      '######P######',
      '#####.B.#####',
      '######D######',
      '#..T.....E.K#',
      '#.####.######',
      '#...#...#...#',
      '#A.......C..#',
      '#...#...#...#',
      '######.###.##',
      '#$X..T......#',
      '######S######',
      '#############',
    ],
  },
  3: {
    floor: 3,
    name: 'A Nave da Catedral Arcana',
    ascii: [
      '#############',
      '######P######',
      '####..B..####',
      '######D######',
      '#A..#...#.E.#',
      '#...#...#.#K#',
      '#.#...T...###',
      '#C..T.....###',
      '#.#.......###',
      '######.######',
      '####......X$#',
      '#####.S.#####',
      '#############',
    ],
  },
};

export function parseFloorLayout(floorNumber: number): ParsedFloorLayout {
  const def = FLOOR_LAYOUTS[floorNumber] ?? FLOOR_LAYOUTS[1];
  const height = def.ascii.length;
  const width = def.ascii[0]?.length ?? DUNGEON_GRID_SIZE;
  let startX = DUNGEON_START_X;
  let startY = DUNGEON_START_Y;

  const cells: DungeonCellType[][] = def.ascii.map((row, y) => {
    if (row.length !== width) {
      throw new Error(`Layout do andar ${def.floor} linha ${y} tem largura ${row.length}, esperado ${width}.`);
    }
    return Array.from(row).map((ch, x) => {
      const cell = CHAR_TO_CELL[ch];
      if (!cell) {
        throw new Error(`Caractere inválido '${ch}' no layout do andar ${def.floor} em (${x}, ${y}).`);
      }
      if (cell === 'start') {
        startX = x;
        startY = y;
      }
      return cell;
    });
  });

  return {
    floor: def.floor,
    name: def.name,
    width,
    height,
    startX,
    startY,
    cells,
  };
}
