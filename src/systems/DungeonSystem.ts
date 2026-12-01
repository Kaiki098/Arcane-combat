import { ENEMY_ARCHETYPES } from '../config/elements';
import type { EnemyArchetype, EnemyElement } from '../types/game';

export interface RoomEnemySpec {
  archetype: EnemyArchetype;
  scaledHp: number;
  attackDamage: number;
  isBoss: boolean;
}

export interface DungeonRoom {
  floor: number;
  roomNumber: number;
  totalRoomsInFloor: number;
  isBossRoom: boolean;
  enemies: RoomEnemySpec[];
}

export const DUNGEON_CONFIG = {
  ROOMS_PER_FLOOR: 4,
} as const;

export class DungeonSystem {
  private floor = 1;
  private roomNumber = 0;

  public reset(): void {
    this.floor = 1;
    this.roomNumber = 0;
  }

  public getFloor(): number {
    return this.floor;
  }

  public getRoomNumber(): number {
    return this.roomNumber;
  }

  public pickElement(randomValue = Math.random()): EnemyElement {
    if (randomValue < 0.36) return 'ice';
    if (randomValue < 0.72) return 'fire';
    return 'neutral';
  }

  public advanceRoom(randomFn: () => number = Math.random): DungeonRoom {
    if (this.roomNumber >= DUNGEON_CONFIG.ROOMS_PER_FLOOR) {
      this.floor += 1;
      this.roomNumber = 1;
    } else {
      this.roomNumber += 1;
    }

    const isBossRoom = this.roomNumber === DUNGEON_CONFIG.ROOMS_PER_FLOOR;
    return this.createRoomSpec(this.floor, this.roomNumber, isBossRoom, randomFn);
  }

  public createRoomSpec(
    floor: number,
    roomNumber: number,
    isBossRoom: boolean,
    randomFn: () => number = Math.random,
  ): DungeonRoom {
    const hpScale = 1 + (floor - 1) * 0.25;
    const dmgScale = 1 + (floor - 1) * 0.15;

    if (isBossRoom) {
      const bossElement = this.pickElement(randomFn());
      const bossArch = ENEMY_ARCHETYPES[bossElement];
      const minionElement = this.pickElement(randomFn());
      const minionArch = ENEMY_ARCHETYPES[minionElement];

      return {
        floor,
        roomNumber,
        totalRoomsInFloor: DUNGEON_CONFIG.ROOMS_PER_FLOOR,
        isBossRoom: true,
        enemies: [
          {
            archetype: {
              ...bossArch,
              name: `Guardião ${bossArch.name}`,
              scoreValue: bossArch.scoreValue * 2,
            },
            scaledHp: Math.round(bossArch.baseHp * 2.1 * hpScale),
            attackDamage: Math.round(bossArch.contactDamage * 1.45 * dmgScale),
            isBoss: true,
          },
          {
            archetype: minionArch,
            scaledHp: Math.round(minionArch.baseHp * hpScale),
            attackDamage: Math.round(minionArch.contactDamage * dmgScale),
            isBoss: false,
          },
        ],
      };
    }

    const enemyCount = roomNumber === 1 && floor === 1 ? 2 : randomFn() < 0.45 ? 3 : 2;
    const enemies: RoomEnemySpec[] = [];

    for (let i = 0; i < enemyCount; i++) {
      const el = this.pickElement(randomFn());
      const arch = ENEMY_ARCHETYPES[el];
      enemies.push({
        archetype: arch,
        scaledHp: Math.round(arch.baseHp * hpScale),
        attackDamage: Math.round(arch.contactDamage * dmgScale),
        isBoss: false,
      });
    }

    return {
      floor,
      roomNumber,
      totalRoomsInFloor: DUNGEON_CONFIG.ROOMS_PER_FLOOR,
      isBossRoom: false,
      enemies,
    };
  }
}
