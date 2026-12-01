import { getBiomeForFloor } from '../config/biomes';
import type { BiomeId } from '../config/biomes';
import type {
  CardinalDirection,
  DungeonCellType,
  DungeonMinimapSnapshot,
} from '../types/game';
import type { DungeonRoom, DungeonSystem } from './DungeonSystem';

export const DUNGEON_GRID_SIZE = 9;

export type WallVariant =
  | 'plain'
  | 'lantern'
  | 'detail_a'
  | 'detail_b'
  | 'landmark_portals'
  | 'landmark_boss';

/** Aparência imutável de uma face específica de parede no mundo ("x,y,face"). */
export interface WallFaceSpec {
  id: string;
  biome: BiomeId;
  variant: WallVariant;
  seed: number;
}

export interface VisibleSlice {
  depth: number;
  inBounds: boolean;
  isWall: boolean;
  leftWall: boolean;
  rightWall: boolean;
  leftAheadWall: boolean;
  rightAheadWall: boolean;
  cellType: DungeonCellType;
  /** Bioma físico desta célula (ex.: vestíbulo start = portal_gallery, restante = bioma do andar) */
  cellBiome: BiomeId;
  /** Face exata da parede frontal quando isWall === true */
  frontFace: WallFaceSpec | null;
  /** Face exata da parede esquerda quando leftWall === true */
  leftFace: WallFaceSpec | null;
  /** Face exata da parede direita quando rightWall === true */
  rightFace: WallFaceSpec | null;
  /** Face exata visível ao fundo de uma abertura lateral esquerda */
  leftOpeningBackFace: WallFaceSpec | null;
  /** Face exata visível ao fundo de uma abertura lateral direita */
  rightOpeningBackFace: WallFaceSpec | null;
}

export type MoveOutcome =
  | 'moved'
  | 'turned'
  | 'blocked'
  | 'encounter'
  | 'boss'
  | 'shrine'
  | 'chest';

export interface MoveResult {
  outcome: MoveOutcome;
  x: number;
  y: number;
  direction: CardinalDirection;
  room?: DungeonRoom;
}

const DIRECTION_ORDER: readonly CardinalDirection[] = ['north', 'east', 'south', 'west'];

const DIRECTION_DELTA: Record<CardinalDirection, { dx: number; dy: number }> = {
  north: { dx: 0, dy: -1 },
  east: { dx: 1, dy: 0 },
  south: { dx: 0, dy: 1 },
  west: { dx: -1, dy: 0 },
};

function oppositeDirection(dir: CardinalDirection): CardinalDirection {
  const idx = DIRECTION_ORDER.indexOf(dir);
  return DIRECTION_ORDER[(idx + 2) % 4];
}

function createEmptyGrid<T>(size: number, fill: T): T[][] {
  return Array.from({ length: size }, () => Array.from({ length: size }, () => fill));
}

function wallFaceKey(x: number, y: number, face: CardinalDirection): string {
  return `${x},${y},${face}`;
}

export class DungeonMapSystem {
  private readonly size = DUNGEON_GRID_SIZE;
  private cells: DungeonCellType[][] = createEmptyGrid(this.size, 'wall');
  private explored: boolean[][] = createEmptyGrid(this.size, false);
  private wallFaces = new Map<string, WallFaceSpec>();
  private playerX = 4;
  private playerY = 7;
  private direction: CardinalDirection = 'north';
  private floor = 1;
  private roomsClearedInFloor = 0;

  public generateFloor(floorNumber: number, randomFn: () => number = Math.random): void {
    this.floor = Math.max(1, floorNumber);
    this.roomsClearedInFloor = 0;
    this.cells = createEmptyGrid(this.size, 'wall');
    this.explored = createEmptyGrid(this.size, false);
    this.wallFaces.clear();

    // Espinha dorsal controlada do sul (y=7) ao norte (y=1) com curvas suaves
    let curX = 4;
    this.playerX = curX;
    this.playerY = 7;
    this.direction = 'north';

    const spineByY = new Map<number, number>();
    spineByY.set(7, curX);
    this.cells[7][curX] = 'start';

    for (let y = 6; y >= 1; y--) {
      const roll = randomFn();
      let nextX = curX;
      if (y > 1 && y < 6) {
        if (roll < 0.32 && curX > 2) {
          nextX = curX - 1;
        } else if (roll > 0.68 && curX < 6) {
          nextX = curX + 1;
        }
      }

      if (nextX !== curX) {
        this.cells[y + 1][nextX] =
          this.cells[y + 1][nextX] === 'wall' ? 'floor' : this.cells[y + 1][nextX];
      }

      curX = nextX;
      spineByY.set(y, curX);
      this.cells[y][curX] = 'floor';
    }

    // Encontros principais (3 encontros + 1 boss = 4 salas por andar)
    const encounterRows = [5, 3, 2];
    for (const row of encounterRows) {
      const ex = spineByY.get(row) ?? 4;
      this.cells[row][ex] = 'encounter';
    }

    const bossX = spineByY.get(1) ?? 4;
    this.cells[1][bossX] = 'boss';

    // 1 a 2 ramificações laterais curtas com santuário de cura ou baú arcano
    this.carveSideBranch(4, spineByY.get(4) ?? 4, randomFn() < 0.5 ? -1 : 1, 'shrine', randomFn);
    if (randomFn() < 0.75) {
      this.carveSideBranch(6, spineByY.get(6) ?? 4, randomFn() < 0.5 ? -1 : 1, 'chest', randomFn);
    }

    // Pré-gera todas as faces de parede expostas para permanência espacial 100% consistente
    this.pregenerateWallFaces(bossX, randomFn);
    this.revealAroundPlayer();
  }

  private pregenerateWallFaces(bossX: number, randomFn: () => number): void {
    const floorBiome = getBiomeForFloor(this.floor);

    for (let y = 0; y < this.size; y++) {
      for (let x = 0; x < this.size; x++) {
        if (this.cells[y][x] !== 'wall') continue;

        for (let faceIdx = 0; faceIdx < DIRECTION_ORDER.length; faceIdx++) {
          const face = DIRECTION_ORDER[faceIdx];
          const delta = DIRECTION_DELTA[face];
          const nx = x + delta.dx;
          const ny = y + delta.dy;

          if (!this.inBounds(nx, ny) || this.cells[ny][nx] === 'wall') continue;

          const id = wallFaceKey(x, y, face);
          const neighborCell = this.cells[ny][nx];
          const biome: BiomeId = neighborCell === 'start' ? 'portal_gallery' : floorBiome;
          const seed = ((x * 73 + y * 151 + faceIdx * 37 + this.floor * 29) & 0x7fffffff) % 1000;

          let variant: WallVariant;
          if (neighborCell === 'start' && face === 'north') {
            // Parede sul atrás do início: marco único dos 3 portais da Galeria
            variant = 'landmark_portals';
          } else if (nx === bossX && ny === 1 && face === 'south') {
            // Parede norte atrás do Guardião: marco único do bioma (caldeirão, vitral, portal)
            variant = 'landmark_boss';
          } else {
            const roll = randomFn();
            if (roll < 0.34) {
              variant = 'plain';
            } else if (roll < 0.58) {
              variant = 'lantern';
            } else if (roll < 0.8) {
              variant = 'detail_a';
            } else {
              variant = 'detail_b';
            }
          }

          this.wallFaces.set(id, { id, biome, variant, seed });
        }
      }
    }
  }

  private getWallFace(x: number, y: number, face: CardinalDirection): WallFaceSpec {
    const id = wallFaceKey(x, y, face);
    const existing = this.wallFaces.get(id);
    if (existing) return existing;

    // Fallback determinístico caso esteja fora dos limites do grid
    return {
      id,
      biome: getBiomeForFloor(this.floor),
      variant: 'plain',
      seed: Math.abs(x * 31 + y * 17) % 1000,
    };
  }

  private carveSideBranch(
    y: number,
    originX: number,
    dirX: -1 | 1,
    rewardType: 'shrine' | 'chest',
    randomFn: () => number,
  ): void {
    const length = randomFn() < 0.5 ? 1 : 2;
    let lastX = originX;
    for (let step = 1; step <= length; step++) {
      const nx = originX + dirX * step;
      if (nx <= 0 || nx >= this.size - 1) break;
      if (this.cells[y][nx] === 'wall') {
        this.cells[y][nx] = 'floor';
      }
      lastX = nx;
    }

    if (lastX !== originX && this.cells[y][lastX] === 'floor') {
      this.cells[y][lastX] = rewardType;
    }
  }

  public getFloor(): number {
    return this.floor;
  }

  public getPosition(): { x: number; y: number; direction: CardinalDirection } {
    return { x: this.playerX, y: this.playerY, direction: this.direction };
  }

  public getRoomsClearedInFloor(): number {
    return this.roomsClearedInFloor;
  }

  /** Retorna todas as faces de parede pré-geradas do andar atual (útil para testes). */
  public getAllWallFaces(): ReadonlyMap<string, WallFaceSpec> {
    return this.wallFaces;
  }

  public turnLeft(): MoveResult {
    const idx = DIRECTION_ORDER.indexOf(this.direction);
    this.direction = DIRECTION_ORDER[(idx + 3) % 4];
    this.revealAroundPlayer();
    return {
      outcome: 'turned',
      x: this.playerX,
      y: this.playerY,
      direction: this.direction,
    };
  }

  public turnRight(): MoveResult {
    const idx = DIRECTION_ORDER.indexOf(this.direction);
    this.direction = DIRECTION_ORDER[(idx + 1) % 4];
    this.revealAroundPlayer();
    return {
      outcome: 'turned',
      x: this.playerX,
      y: this.playerY,
      direction: this.direction,
    };
  }

  public moveForward(
    dungeonSystem: DungeonSystem,
    randomFn: () => number = Math.random,
  ): MoveResult {
    return this.stepInDirection(this.direction, dungeonSystem, randomFn);
  }

  public moveBackward(
    dungeonSystem: DungeonSystem,
    randomFn: () => number = Math.random,
  ): MoveResult {
    const back = oppositeDirection(this.direction);
    return this.stepInDirection(back, dungeonSystem, randomFn);
  }

  public strafeLeft(
    dungeonSystem: DungeonSystem,
    randomFn: () => number = Math.random,
  ): MoveResult {
    const idx = DIRECTION_ORDER.indexOf(this.direction);
    const left = DIRECTION_ORDER[(idx + 3) % 4];
    return this.stepInDirection(left, dungeonSystem, randomFn);
  }

  public strafeRight(
    dungeonSystem: DungeonSystem,
    randomFn: () => number = Math.random,
  ): MoveResult {
    const idx = DIRECTION_ORDER.indexOf(this.direction);
    const right = DIRECTION_ORDER[(idx + 1) % 4];
    return this.stepInDirection(right, dungeonSystem, randomFn);
  }

  private stepInDirection(
    moveDir: CardinalDirection,
    dungeonSystem: DungeonSystem,
    randomFn: () => number,
  ): MoveResult {
    const delta = DIRECTION_DELTA[moveDir];
    const nx = this.playerX + delta.dx;
    const ny = this.playerY + delta.dy;

    if (!this.inBounds(nx, ny) || this.cells[ny][nx] === 'wall') {
      return {
        outcome: 'blocked',
        x: this.playerX,
        y: this.playerY,
        direction: this.direction,
      };
    }

    this.playerX = nx;
    this.playerY = ny;
    this.revealAroundPlayer();

    const cell = this.cells[ny][nx];
    if (cell === 'encounter' || cell === 'boss') {
      const isBoss = cell === 'boss';
      const roomNumber = isBoss ? 4 : Math.min(3, this.roomsClearedInFloor + 1);
      const room = dungeonSystem.createRoomSpec(this.floor, roomNumber, isBoss, randomFn);
      return {
        outcome: isBoss ? 'boss' : 'encounter',
        x: this.playerX,
        y: this.playerY,
        direction: this.direction,
        room,
      };
    }

    if (cell === 'shrine') {
      this.cells[ny][nx] = 'floor';
      return {
        outcome: 'shrine',
        x: this.playerX,
        y: this.playerY,
        direction: this.direction,
      };
    }

    if (cell === 'chest') {
      this.cells[ny][nx] = 'floor';
      return {
        outcome: 'chest',
        x: this.playerX,
        y: this.playerY,
        direction: this.direction,
      };
    }

    return {
      outcome: 'moved',
      x: this.playerX,
      y: this.playerY,
      direction: this.direction,
    };
  }

  public markCurrentCellCleared(): void {
    const current = this.cells[this.playerY]?.[this.playerX];
    if (current === 'encounter' || current === 'boss') {
      this.cells[this.playerY][this.playerX] = 'floor';
      this.roomsClearedInFloor += 1;
    }
  }

  /**
   * Retorna fatias visuais à frente do jogador com as faces exatas pré-geradas no mundo.
   */
  public getVisibleSlice(maxDepth = 3): VisibleSlice[] {
    const forwardDir = this.direction;
    const backDir = oppositeDirection(forwardDir);
    const dirIdx = DIRECTION_ORDER.indexOf(forwardDir);
    const leftCardinal = DIRECTION_ORDER[(dirIdx + 3) % 4];
    const rightCardinal = DIRECTION_ORDER[(dirIdx + 1) % 4];

    const forward = DIRECTION_DELTA[forwardDir];
    const leftDir = DIRECTION_DELTA[leftCardinal];
    const rightDir = DIRECTION_DELTA[rightCardinal];
    const floorBiome = getBiomeForFloor(this.floor);

    const slices: VisibleSlice[] = [];
    for (let depth = 0; depth <= maxDepth; depth++) {
      const cx = this.playerX + forward.dx * depth;
      const cy = this.playerY + forward.dy * depth;
      const inBounds = this.inBounds(cx, cy);
      const cellType: DungeonCellType = inBounds ? this.cells[cy][cx] : 'wall';
      const isWall = !inBounds || cellType === 'wall';

      const lx = cx + leftDir.dx;
      const ly = cy + leftDir.dy;
      const rx = cx + rightDir.dx;
      const ry = cy + rightDir.dy;

      const leftWall = !this.inBounds(lx, ly) || this.cells[ly][lx] === 'wall';
      const rightWall = !this.inBounds(rx, ry) || this.cells[ry][rx] === 'wall';

      const lax = lx + forward.dx;
      const lay = ly + forward.dy;
      const rax = rx + forward.dx;
      const ray = ry + forward.dy;
      const leftAheadWall = !this.inBounds(lax, lay) || this.cells[lay][lax] === 'wall';
      const rightAheadWall = !this.inBounds(rax, ray) || this.cells[ray][rax] === 'wall';

      const frontFace = isWall ? this.getWallFace(cx, cy, backDir) : null;
      const leftFace = !isWall && leftWall ? this.getWallFace(lx, ly, rightCardinal) : null;
      const rightFace = !isWall && rightWall ? this.getWallFace(rx, ry, leftCardinal) : null;
      const leftOpeningBackFace =
        !isWall && !leftWall && leftAheadWall ? this.getWallFace(lax, lay, backDir) : null;
      const rightOpeningBackFace =
        !isWall && !rightWall && rightAheadWall ? this.getWallFace(rax, ray, backDir) : null;

      slices.push({
        depth,
        inBounds,
        isWall,
        leftWall,
        rightWall,
        leftAheadWall,
        rightAheadWall,
        cellType,
        cellBiome: cellType === 'start' ? 'portal_gallery' : floorBiome,
        frontFace,
        leftFace,
        rightFace,
        leftOpeningBackFace,
        rightOpeningBackFace,
      });

      if (isWall) break;
    }

    return slices;
  }

  public getMinimapSnapshot(): DungeonMinimapSnapshot {
    return {
      width: this.size,
      height: this.size,
      playerX: this.playerX,
      playerY: this.playerY,
      direction: this.direction,
      cells: this.cells.map((row) => [...row]),
      explored: this.explored.map((row) => [...row]),
    };
  }

  public getRawGrid(): DungeonCellType[][] {
    return this.cells.map((row) => [...row]);
  }

  private revealAroundPlayer(): void {
    for (let dy = -1; dy <= 1; dy++) {
      for (let dx = -1; dx <= 1; dx++) {
        const rx = this.playerX + dx;
        const ry = this.playerY + dy;
        if (this.inBounds(rx, ry)) {
          this.explored[ry][rx] = true;
        }
      }
    }

    const forward = DIRECTION_DELTA[this.direction];
    for (let step = 1; step <= 2; step++) {
      const fx = this.playerX + forward.dx * step;
      const fy = this.playerY + forward.dy * step;
      if (!this.inBounds(fx, fy)) break;
      this.explored[fy][fx] = true;
      if (this.cells[fy][fx] === 'wall') break;
    }
  }

  private inBounds(x: number, y: number): boolean {
    return x >= 0 && x < this.size && y >= 0 && y < this.size;
  }
}
