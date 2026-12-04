import { getBiomeForFloor } from '../config/biomes';
import type { BiomeId } from '../config/biomes';
import { BIOME_CREATURES } from '../config/creatures';
import {
  DUNGEON_GRID_SIZE,
  DUNGEON_START_X,
  DUNGEON_START_Y,
  parseFloorLayout,
} from '../config/floors';
import type {
  CardinalDirection,
  DungeonCellType,
  DungeonMinimapSnapshot,
} from '../types/game';
import { DUNGEON_CONFIG } from './DungeonSystem';
import type { DungeonRoom, DungeonSystem } from './DungeonSystem';

export { DUNGEON_GRID_SIZE, DUNGEON_START_X, DUNGEON_START_Y };

export type WallVariant =
  | 'plain'
  | 'lantern'
  | 'detail_a'
  | 'detail_b'
  | 'landmark_portals'
  | 'landmark_boss'
  | 'boss_door'
  | 'secret_cracked';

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
  /** Sprite da criatura principal visível à distância em células de combate */
  previewSpriteKey?: string;
}

export type MoveOutcome =
  | 'moved'
  | 'turned'
  | 'blocked'
  | 'encounter'
  | 'boss'
  | 'shrine'
  | 'chest'
  | 'key_collected'
  | 'door_locked'
  | 'door_unlocked'
  | 'secret_revealed'
  | 'secret_cache'
  | 'trap_triggered'
  | 'trap_disarmed'
  | 'floor_exit';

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

/** Células que bloqueiam linha de visão 2.5D e Fog of War até serem abertas. */
export function isOpaqueCell(cell: DungeonCellType): boolean {
  return cell === 'wall' || cell === 'boss_door' || cell === 'secret_wall';
}

export class DungeonMapSystem {
  private readonly size = DUNGEON_GRID_SIZE;
  private cells: DungeonCellType[][] = createEmptyGrid(this.size, 'wall');
  private explored: boolean[][] = createEmptyGrid(this.size, false);
  private wallFaces = new Map<string, WallFaceSpec>();
  private playerX = DUNGEON_START_X;
  private playerY = DUNGEON_START_Y;
  private direction: CardinalDirection = 'north';
  private floor = 1;
  private roomsClearedInFloor = 0;
  private hasFloorKey = false;
  private bossDefeated = false;

  /**
   * Carrega o layout fixo (handcrafted) do andar 13×13 (Vampire Crawlers style).
   * O mapa inteiro aparece revelado no minimapa desde o início, ocultando apenas a Câmara Secreta ($).
   */
  public generateFloor(floorNumber: number, randomFn: () => number = Math.random): void {
    this.floor = Math.max(1, floorNumber);
    this.roomsClearedInFloor = 0;
    this.hasFloorKey = false;
    this.bossDefeated = false;
    this.wallFaces.clear();

    const parsed = parseFloorLayout(this.floor);
    this.cells = parsed.cells;
    this.explored = this.cells.map((row) =>
      row.map((cell) => cell !== 'secret_cache'),
    );

    this.playerX = parsed.startX;
    this.playerY = parsed.startY;
    this.direction = 'north';

    this.pregenerateWallFaces(randomFn);
    this.revealAroundPlayer();
  }

  private pregenerateWallFaces(randomFn: () => number): void {
    const floorBiome = getBiomeForFloor(this.floor);

    for (let y = 0; y < this.size; y++) {
      for (let x = 0; x < this.size; x++) {
        const cell = this.cells[y][x];
        if (!isOpaqueCell(cell)) continue;

        for (let faceIdx = 0; faceIdx < DIRECTION_ORDER.length; faceIdx++) {
          const face = DIRECTION_ORDER[faceIdx];
          const delta = DIRECTION_DELTA[face];
          const nx = x + delta.dx;
          const ny = y + delta.dy;

          if (!this.inBounds(nx, ny)) continue;
          const neighborCell = this.cells[ny][nx];

          // Para paredes sólidas, pré-gera face voltada para qualquer espaço não-parede
          // (inclusive boss_door, secret_wall e secret_cache, garantindo faces prontas ao abrir).
          if (cell === 'wall') {
            if (neighborCell === 'wall') continue;

            const id = wallFaceKey(x, y, face);
            const biome: BiomeId = neighborCell === 'start' ? 'portal_gallery' : floorBiome;
            const seed = ((x * 73 + y * 151 + faceIdx * 37 + this.floor * 29) & 0x7fffffff) % 1000;

            let variant: WallVariant;
            if (neighborCell === 'start' && face === 'north') {
              // Parede sul atrás do início: marco único dos 3 portais da Galeria
              variant = 'landmark_portals';
            } else if (neighborCell === 'exit' && face === 'south') {
              // Parede norte atrás do Portal de Ascensão / Guardião: marco único do bioma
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
            continue;
          }

          // Para Portão Rúnico ou Parede Secreta, gera faces voltadas para corredores abertos
          if (isOpaqueCell(neighborCell)) continue;

          const id = wallFaceKey(x, y, face);
          const seed = ((x * 73 + y * 151 + faceIdx * 37 + this.floor * 29) & 0x7fffffff) % 1000;
          const variant: WallVariant = cell === 'boss_door' ? 'boss_door' : 'secret_cracked';
          this.wallFaces.set(id, { id, biome: floorBiome, variant, seed });
        }
      }
    }
  }

  private clearWallFacesAt(x: number, y: number): void {
    for (const face of DIRECTION_ORDER) {
      this.wallFaces.delete(wallFaceKey(x, y, face));
    }
  }

  private getWallFace(x: number, y: number, face: CardinalDirection): WallFaceSpec {
    const id = wallFaceKey(x, y, face);
    const existing = this.wallFaces.get(id);
    if (existing) return existing;

    return {
      id,
      biome: getBiomeForFloor(this.floor),
      variant: 'plain',
      seed: Math.abs(x * 31 + y * 17) % 1000,
    };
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

  public hasKey(): boolean {
    return this.hasFloorKey;
  }

  public isBossDefeated(): boolean {
    return this.bossDefeated;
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

  /** Retorna true quando há uma Armadilha Rúnica imediatamente à frente (depth = 1). */
  public hasTrapAhead(): boolean {
    const delta = DIRECTION_DELTA[this.direction];
    const nx = this.playerX + delta.dx;
    const ny = this.playerY + delta.dy;
    return this.inBounds(nx, ny) && this.cells[ny][nx] === 'trap';
  }

  /** Dissipa com segurança a Armadilha Rúnica à frente sem pisar nela. */
  public disarmTrapAhead(): MoveResult {
    const delta = DIRECTION_DELTA[this.direction];
    const nx = this.playerX + delta.dx;
    const ny = this.playerY + delta.dy;
    if (!this.inBounds(nx, ny) || this.cells[ny][nx] !== 'trap') {
      return {
        outcome: 'blocked',
        x: this.playerX,
        y: this.playerY,
        direction: this.direction,
      };
    }

    this.cells[ny][nx] = 'floor';
    this.revealAroundPlayer();
    return {
      outcome: 'trap_disarmed',
      x: this.playerX,
      y: this.playerY,
      direction: this.direction,
    };
  }

  private stepInDirection(
    moveDir: CardinalDirection,
    dungeonSystem: DungeonSystem,
    randomFn: () => number,
  ): MoveResult {
    const delta = DIRECTION_DELTA[moveDir];
    const nx = this.playerX + delta.dx;
    const ny = this.playerY + delta.dy;

    if (!this.inBounds(nx, ny)) {
      return {
        outcome: 'blocked',
        x: this.playerX,
        y: this.playerY,
        direction: this.direction,
      };
    }

    const targetCell = this.cells[ny][nx];

    if (targetCell === 'wall') {
      return {
        outcome: 'blocked',
        x: this.playerX,
        y: this.playerY,
        direction: this.direction,
      };
    }

    // Portão Rúnico: exige a Chave Arcana do andar; ao abrir, avança para a soleira
    if (targetCell === 'boss_door') {
      if (!this.hasFloorKey) {
        return {
          outcome: 'door_locked',
          x: this.playerX,
          y: this.playerY,
          direction: this.direction,
        };
      }
      this.cells[ny][nx] = 'floor';
      this.clearWallFacesAt(nx, ny);
      this.playerX = nx;
      this.playerY = ny;
      this.revealAroundPlayer();
      return {
        outcome: 'door_unlocked',
        x: this.playerX,
        y: this.playerY,
        direction: this.direction,
      };
    }

    // Parede secreta: abre ao empurrar/avançar contra ela e revela a câmara oculta
    if (targetCell === 'secret_wall') {
      this.cells[ny][nx] = 'floor';
      this.clearWallFacesAt(nx, ny);
      this.playerX = nx;
      this.playerY = ny;
      this.revealAroundPlayer();
      return {
        outcome: 'secret_revealed',
        x: this.playerX,
        y: this.playerY,
        direction: this.direction,
      };
    }

    this.playerX = nx;
    this.playerY = ny;
    this.revealAroundPlayer();

    if (targetCell === 'encounter' || targetCell === 'boss') {
      const isBoss = targetCell === 'boss';
      const roomNumber = isBoss ? DUNGEON_CONFIG.ROOMS_PER_FLOOR : 1;
      const room = dungeonSystem.createRoomSpec(this.floor, roomNumber, isBoss, randomFn);
      return {
        outcome: isBoss ? 'boss' : 'encounter',
        x: this.playerX,
        y: this.playerY,
        direction: this.direction,
        room,
      };
    }

    if (targetCell === 'key') {
      this.hasFloorKey = true;
      this.cells[ny][nx] = 'floor';
      return {
        outcome: 'key_collected',
        x: this.playerX,
        y: this.playerY,
        direction: this.direction,
      };
    }

    if (targetCell === 'shrine') {
      this.cells[ny][nx] = 'floor';
      return {
        outcome: 'shrine',
        x: this.playerX,
        y: this.playerY,
        direction: this.direction,
      };
    }

    if (targetCell === 'chest') {
      this.cells[ny][nx] = 'floor';
      return {
        outcome: 'chest',
        x: this.playerX,
        y: this.playerY,
        direction: this.direction,
      };
    }

    if (targetCell === 'secret_cache') {
      this.cells[ny][nx] = 'floor';
      return {
        outcome: 'secret_cache',
        x: this.playerX,
        y: this.playerY,
        direction: this.direction,
      };
    }

    if (targetCell === 'trap') {
      this.cells[ny][nx] = 'floor';
      return {
        outcome: 'trap_triggered',
        x: this.playerX,
        y: this.playerY,
        direction: this.direction,
      };
    }

    if (targetCell === 'exit') {
      return {
        outcome: 'floor_exit',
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
      if (current === 'boss') {
        this.bossDefeated = true;
      }
      this.cells[this.playerY][this.playerX] = 'floor';
      this.roomsClearedInFloor += 1;
      this.revealAroundPlayer();
    }
  }

  /**
   * Retorna fatias visuais à frente do jogador com as faces exatas pré-geradas no mundo.
   * Portões trancados e paredes secretas se comportam como superfícies opacas até serem abertos.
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
      const isWall = !inBounds || isOpaqueCell(cellType);

      const lx = cx + leftDir.dx;
      const ly = cy + leftDir.dy;
      const rx = cx + rightDir.dx;
      const ry = cy + rightDir.dy;

      const leftWall = !this.inBounds(lx, ly) || isOpaqueCell(this.cells[ly][lx]);
      const rightWall = !this.inBounds(rx, ry) || isOpaqueCell(this.cells[ry][rx]);

      const lax = lx + forward.dx;
      const lay = ly + forward.dy;
      const rax = rx + forward.dx;
      const ray = ry + forward.dy;
      const leftAheadWall = !this.inBounds(lax, lay) || isOpaqueCell(this.cells[lay][lax]);
      const rightAheadWall = !this.inBounds(rax, ray) || isOpaqueCell(this.cells[ray][rax]);

      const frontFace = isWall ? this.getWallFace(cx, cy, backDir) : null;
      const leftFace = !isWall && leftWall ? this.getWallFace(lx, ly, rightCardinal) : null;
      const rightFace = !isWall && rightWall ? this.getWallFace(rx, ry, leftCardinal) : null;
      const leftOpeningBackFace =
        !isWall && !leftWall && leftAheadWall ? this.getWallFace(lax, lay, backDir) : null;
      const rightOpeningBackFace =
        !isWall && !rightWall && rightAheadWall ? this.getWallFace(rax, ray, backDir) : null;

      const previewSpriteKey =
        cellType === 'boss'
          ? BIOME_CREATURES[floorBiome].boss.spriteKey
          : cellType === 'encounter'
            ? BIOME_CREATURES[floorBiome].commons[0]?.spriteKey
            : undefined;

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
        previewSpriteKey,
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
      // Mantém paredes secretas disfarçadas como parede comum no minimapa até serem reveladas
      cells: this.cells.map((row) =>
        row.map((cell) => (cell === 'secret_wall' ? 'wall' : cell)),
      ),
      explored: this.explored.map((row) => [...row]),
      hasFloorKey: this.hasFloorKey,
      bossDefeated: this.bossDefeated,
      trapAhead: this.hasTrapAhead(),
    };
  }

  public getRawGrid(): DungeonCellType[][] {
    return this.cells.map((row) => [...row]);
  }

  /**
   * Atualiza o Fog of War respeitando oclusão por paredes, Portão Rúnico e paredes secretas:
   * - Revela a posição atual e os 4 vizinhos ortogonais imediatos.
   * - Revela diagonais apenas quando há linha de visão livre por um dos ortogonais.
   * - Projeta linha de visão frontal até 3 tiles com paredes laterais, parando em células opacas.
   */
  private revealAroundPlayer(): void {
    this.markExplored(this.playerX, this.playerY);

    for (const dir of DIRECTION_ORDER) {
      const d = DIRECTION_DELTA[dir];
      this.markExplored(this.playerX + d.dx, this.playerY + d.dy);
    }

    for (const dy of [-1, 1] as const) {
      for (const dx of [-1, 1] as const) {
        const horizOpen =
          this.inBounds(this.playerX + dx, this.playerY) &&
          !isOpaqueCell(this.cells[this.playerY][this.playerX + dx]);
        const vertOpen =
          this.inBounds(this.playerX, this.playerY + dy) &&
          !isOpaqueCell(this.cells[this.playerY + dy][this.playerX]);
        if (horizOpen || vertOpen) {
          this.markExplored(this.playerX + dx, this.playerY + dy);
        }
      }
    }

    const dirIdx = DIRECTION_ORDER.indexOf(this.direction);
    const forward = DIRECTION_DELTA[this.direction];
    const left = DIRECTION_DELTA[DIRECTION_ORDER[(dirIdx + 3) % 4]];
    const right = DIRECTION_DELTA[DIRECTION_ORDER[(dirIdx + 1) % 4]];

    for (let step = 1; step <= 3; step++) {
      const fx = this.playerX + forward.dx * step;
      const fy = this.playerY + forward.dy * step;
      if (!this.inBounds(fx, fy)) break;
      this.markExplored(fx, fy);
      if (isOpaqueCell(this.cells[fy][fx])) break;

      this.markExplored(fx + left.dx, fy + left.dy);
      this.markExplored(fx + right.dx, fy + right.dy);
    }
  }

  private markExplored(x: number, y: number): void {
    if (this.inBounds(x, y)) {
      this.explored[y][x] = true;
    }
  }

  private inBounds(x: number, y: number): boolean {
    return x >= 0 && x < this.size && y >= 0 && y < this.size;
  }
}
