import type {
  CardinalDirection,
  DungeonCellType,
  DungeonMinimapSnapshot,
} from '../types/game';
import type { DungeonRoom, DungeonSystem } from './DungeonSystem';

export const DUNGEON_GRID_SIZE = 9;

export interface VisibleSlice {
  depth: number;
  inBounds: boolean;
  isWall: boolean;
  leftWall: boolean;
  rightWall: boolean;
  leftAheadWall: boolean;
  rightAheadWall: boolean;
  cellType: DungeonCellType;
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

function createEmptyGrid<T>(size: number, fill: T): T[][] {
  return Array.from({ length: size }, () => Array.from({ length: size }, () => fill));
}

export class DungeonMapSystem {
  private readonly size = DUNGEON_GRID_SIZE;
  private cells: DungeonCellType[][] = createEmptyGrid(this.size, 'wall');
  private explored: boolean[][] = createEmptyGrid(this.size, false);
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
      if (y > 1 && y < 7) {
        if (roll < 0.32 && curX > 2) {
          nextX = curX - 1;
        } else if (roll > 0.68 && curX < 6) {
          nextX = curX + 1;
        }
      }

      // Se houve deslocamento lateral, escava a conexão horizontal primeiro
      if (nextX !== curX) {
        this.cells[y + 1][nextX] = this.cells[y + 1][nextX] === 'wall' ? 'floor' : this.cells[y + 1][nextX];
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

    this.revealAroundPlayer();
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
    const idx = DIRECTION_ORDER.indexOf(this.direction);
    const back = DIRECTION_ORDER[(idx + 2) % 4];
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
      const roomNumber = isBoss
        ? 4
        : Math.min(3, this.roomsClearedInFloor + 1);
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
   * Retorna fatias visuais à frente do jogador para renderização 2.5D.
   */
  public getVisibleSlice(maxDepth = 3): VisibleSlice[] {
    const forward = DIRECTION_DELTA[this.direction];
    const dirIdx = DIRECTION_ORDER.indexOf(this.direction);
    const leftDir = DIRECTION_DELTA[DIRECTION_ORDER[(dirIdx + 3) % 4]];
    const rightDir = DIRECTION_DELTA[DIRECTION_ORDER[(dirIdx + 1) % 4]];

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

      slices.push({
        depth,
        inBounds,
        isWall,
        leftWall,
        rightWall,
        leftAheadWall,
        rightAheadWall,
        cellType,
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

  /** Retorna cópia completa do grid (útil para testes de conectividade). */
  public getRawGrid(): DungeonCellType[][] {
    return this.cells.map((row) => [...row]);
  }

  private revealAroundPlayer(): void {
    // Revela célula atual, vizinhas ortogonais e 2 passos à frente na linha de visão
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
