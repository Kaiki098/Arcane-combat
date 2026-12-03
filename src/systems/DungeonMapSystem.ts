import { getBiomeForFloor } from '../config/biomes';
import type { BiomeId } from '../config/biomes';
import { BIOME_CREATURES } from '../config/creatures';
import type {
  CardinalDirection,
  DungeonCellType,
  DungeonMinimapSnapshot,
} from '../types/game';
import { DUNGEON_CONFIG } from './DungeonSystem';
import type { DungeonRoom, DungeonSystem } from './DungeonSystem';

export const DUNGEON_GRID_SIZE = 11;
export const DUNGEON_START_X = 5;
export const DUNGEON_START_Y = 9;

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

const LEFT_WING_X = 3;
const RIGHT_WING_X = 7;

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
   * Gera um andar 11×11 com rotas ramificadas (Alas Oeste e Leste), loop central,
   * Portão Rúnico selado pela Chave Arcana, 1 passagem secreta e Portal de Ascensão.
   * Mantém corredores de 1 tile (zero blocos 2×2 abertos) para fidelidade total em 2.5D.
   */
  public generateFloor(floorNumber: number, randomFn: () => number = Math.random): void {
    this.floor = Math.max(1, floorNumber);
    this.roomsClearedInFloor = 0;
    this.hasFloorKey = false;
    this.bossDefeated = false;
    this.cells = createEmptyGrid(this.size, 'wall');
    this.explored = createEmptyGrid(this.size, false);
    this.wallFaces.clear();

    this.playerX = DUNGEON_START_X;
    this.playerY = DUNGEON_START_Y;
    this.direction = 'north';

    // 1. Vestíbulo inicial (Galeria dos Portais) e corredor norte do Guardião
    this.cells[9][5] = 'start';
    this.cells[3][5] = 'boss_door';
    this.cells[2][5] = 'boss';
    this.cells[1][5] = 'exit';

    // 2. Circuito principal de 1 tile: bifurcação sul (y=8), loop central (y=6), convergência norte (y=4)
    for (let x = LEFT_WING_X; x <= RIGHT_WING_X; x++) {
      this.cells[8][x] = 'floor';
      this.cells[6][x] = 'floor';
      this.cells[4][x] = 'floor';
    }

    // Alas verticais conectando y=8 até y=4 (sem blocos 2×2 pois x=4,5,6 permanecem parede em y=7 e y=5)
    for (let y = 4; y <= 8; y++) {
      this.cells[y][LEFT_WING_X] = 'floor';
      this.cells[y][RIGHT_WING_X] = 'floor';
    }

    // 3. Alcova da Chave Arcana: 1 encontro comum obrigatório (Sala 1/2) guardando a Chave
    // na ala sorteada; a ala oposta fica livre para exploração (Altar, Baú e Parede Secreta).
    const keyOnWest = randomFn() < 0.5;
    const keyY = randomFn() < 0.65 ? 5 : 4;
    if (keyOnWest) {
      this.cells[keyY][2] = 'encounter';
      this.cells[keyY][1] = 'key';
    } else {
      this.cells[keyY][8] = 'encounter';
      this.cells[keyY][9] = 'key';
    }

    // 5. Câmara Secreta no lado oposto à Chave (altura sorteada entre y=4, 5 ou 6)
    const secretOptions = [4, 5, 6] as const;
    const secretY = secretOptions[Math.floor(randomFn() * secretOptions.length)] ?? 5;
    const secretOnWest = !keyOnWest;
    if (secretOnWest) {
      this.cells[secretY][2] = 'secret_wall';
      this.cells[secretY][1] = 'secret_cache';
    } else {
      this.cells[secretY][8] = 'secret_wall';
      this.cells[secretY][9] = 'secret_cache';
    }

    // 6. Pontos de interesse (Altar e Baú) distribuídos com variação controlada sem criar blocos 2×2
    const sideBranchCandidates: Array<{ side: 'west' | 'east'; y: number }> = [
      { side: 'west', y: 8 },
      { side: 'east', y: 8 },
    ];
    // Se a câmara secreta ficou em y=6, y=4 no lado dela está separado por parede (y=5) e fica livre
    if (secretY === 6) {
      sideBranchCandidates.push({ side: secretOnWest ? 'west' : 'east', y: 4 });
    }
    // Se a chave ficou em y=4, y=6 no lado dela está separado por parede (y=5) e fica livre
    if (keyY === 4) {
      sideBranchCandidates.push({ side: keyOnWest ? 'west' : 'east', y: 6 });
    }

    // Embaralha candidatos de ramais laterais
    for (let i = sideBranchCandidates.length - 1; i > 0; i--) {
      const j = Math.floor(randomFn() * (i + 1));
      [sideBranchCandidates[i], sideBranchCandidates[j]] = [
        sideBranchCandidates[j],
        sideBranchCandidates[i],
      ];
    }

    const shrineInLoopCenter = randomFn() < 0.6;
    if (shrineInLoopCenter) {
      this.cells[6][5] = 'shrine';
      const chestSlot = sideBranchCandidates[0];
      if (chestSlot) {
        this.carveExternalAlcove(chestSlot.side, chestSlot.y, 'chest', randomFn);
      }
    } else {
      const shrineSlot = sideBranchCandidates[0];
      const chestSlot = sideBranchCandidates[1];
      if (shrineSlot) {
        this.carveExternalAlcove(shrineSlot.side, shrineSlot.y, 'shrine', randomFn);
      } else {
        this.cells[6][5] = 'shrine';
      }
      if (chestSlot) {
        this.carveExternalAlcove(chestSlot.side, chestSlot.y, 'chest', randomFn);
      } else {
        this.cells[6][5] = 'chest';
      }
    }

    // 7. Armadilhas Rúnicas visíveis em 2.5D (1 no Andar 1; 1–2 nos Andares 2–3), sempre contornáveis
    this.placeRunicTraps(randomFn);

    // 8. Pré-gera todas as faces de parede, porta e parede secreta para permanência 360°
    this.pregenerateWallFaces(randomFn);
    this.revealAroundPlayer();
  }

  private placeRunicTraps(randomFn: () => number): void {
    const trapCount = this.floor === 1 ? 1 : randomFn() < 0.65 ? 2 : 1;

    const allLoopSlots: Array<{ x: number; y: number; side: 'west' | 'east' }> = [
      { x: 4, y: 6, side: 'west' },
      { x: 6, y: 6, side: 'east' },
    ];
    const loopSlots = allLoopSlots.filter((s) => this.cells[s.y][s.x] === 'floor');

    const allWingSlots: Array<{ x: number; y: number; side: 'west' | 'east' }> = [
      { x: LEFT_WING_X, y: 7, side: 'west' },
      { x: RIGHT_WING_X, y: 7, side: 'east' },
      { x: LEFT_WING_X, y: 5, side: 'west' },
      { x: RIGHT_WING_X, y: 5, side: 'east' },
    ];
    const wingSlots = allWingSlots.filter((s) => this.cells[s.y][s.x] === 'floor');

    if (trapCount === 1) {
      const combined = [...loopSlots, ...wingSlots];
      const pick = combined[Math.floor(randomFn() * combined.length)];
      if (pick) {
        this.cells[pick.y][pick.x] = 'trap';
      }
      return;
    }

    // Com 2 armadilhas: coloca 1 em um lado do loop e 1 na ala oposta para manter rota limpa alternativa
    const loopPick = loopSlots[Math.floor(randomFn() * loopSlots.length)];
    if (loopPick) {
      this.cells[loopPick.y][loopPick.x] = 'trap';
    }
    const oppositeWings = loopPick
      ? wingSlots.filter((w) => w.side !== loopPick.side)
      : wingSlots;
    const wingPick = oppositeWings[Math.floor(randomFn() * oppositeWings.length)] ?? wingSlots[0];
    if (wingPick) {
      this.cells[wingPick.y][wingPick.x] = 'trap';
    }
  }

  private carveExternalAlcove(
    side: 'west' | 'east',
    y: number,
    rewardType: 'shrine' | 'chest',
    randomFn: () => number,
  ): void {
    const length = randomFn() < 0.5 ? 1 : 2;
    const originX = side === 'west' ? LEFT_WING_X : RIGHT_WING_X;
    const dirX = side === 'west' ? -1 : 1;

    let lastX = originX;
    for (let step = 1; step <= length; step++) {
      const nx = originX + dirX * step;
      if (nx <= 0 || nx >= this.size - 1) break;
      if (this.cells[y][nx] !== 'wall') break;
      this.cells[y][nx] = 'floor';
      lastX = nx;
    }

    if (lastX !== originX && this.cells[y][lastX] === 'floor') {
      this.cells[y][lastX] = rewardType;
    }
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
      cells: this.cells.map((row) => [...row]),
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
