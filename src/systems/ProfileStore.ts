import type { SpellElement } from '../types/game';
import type { IKeyValueStorage } from '../types/storage';

export const PROFILE_STORAGE_KEY = 'arcane-combat:profile:v1';

export const PROFILE_CONFIG = {
  XP_PER_LEVEL: 1000,
  XP_PER_ROOM: 90,
  XP_PER_DISCOVERY: 60,
  XP_PER_VICTORY: 250,
  CHALLENGE_FAST_CAST_TARGET: 10,
  CHALLENGE_FAST_CAST_XP: 80,
  CHALLENGE_RECIPES_TARGET: 8,
  CHALLENGE_RECIPES_XP: 120,
  CHALLENGE_TOWER_VICTORY_TARGET: 1,
  CHALLENGE_TOWER_VICTORY_XP: 200,
} as const;

const LEVEL_TITLES = [
  'Iniciado das Chamas',
  'Aprendiz das Chamas',
  'Conjurador Elemental',
  'Mestre dos Selos',
  'Arquimago Arcano',
] as const;

interface ProfileData {
  version: 1;
  runs: number;
  bestRoom: number;
  bestFloor?: number;
  victories?: number;
  xp: number;
  fastCasts: number;
  unlockedElements: SpellElement[];
  claimedChallenges: string[];
}

export interface ProfileLevelInfo {
  level: number;
  nextLevel: number;
  title: string;
  shortTitle: string;
  xpInLevel: number;
  xpForNextLevel: number;
  totalXp: number;
  progressFraction: number;
}

export interface ProfileSnapshot {
  runs: number;
  bestRoom: number;
  bestFloor: number;
  victories: number;
  fastCasts: number;
  unlockedElements: readonly SpellElement[];
  levelInfo: ProfileLevelInfo;
  challenges: {
    fastCasts: { current: number; target: number; rewardXp: number; completed: boolean };
    recipes: { target: number; rewardXp: number; completed: boolean };
    towerVictory: { current: number; target: number; rewardXp: number; completed: boolean };
  };
}

/**
 * Perfil persistente do conjurador (incursões, melhor andar, vitórias, XP/nível, desafios).
 * Usa porta IKeyValueStorage para manter a lógica pura e testável sem DOM.
 */
export class ProfileStore {
  private runs = 0;
  private bestRoom = 0;
  private bestFloor = 0;
  private victories = 0;
  private xp = 0;
  private fastCasts = 0;
  private unlockedElements = new Set<SpellElement>(['fire']);
  private claimedChallenges = new Set<string>();

  constructor(private readonly storage: IKeyValueStorage) {
    this.load();
  }

  public recordRunStart(): void {
    this.runs += 1;
    if (this.bestFloor < 1) {
      this.bestFloor = 1;
    }
    this.save();
  }

  public recordFloorReached(floor: number): void {
    const safeFloor = Math.max(1, Math.floor(floor));
    if (safeFloor > this.bestFloor) {
      this.bestFloor = safeFloor;
      this.save();
    }
  }

  public recordRoomCleared(roomNumber: number, floor?: number): void {
    if (roomNumber > this.bestRoom) {
      this.bestRoom = roomNumber;
    }
    if (typeof floor === 'number') {
      const safeFloor = Math.max(1, Math.floor(floor));
      if (safeFloor > this.bestFloor) {
        this.bestFloor = safeFloor;
      }
    }
    this.xp += PROFILE_CONFIG.XP_PER_ROOM;
    this.save();
  }

  public recordVictory(totalFloors: number): void {
    const safeFloor = Math.max(1, Math.floor(totalFloors));
    this.victories += 1;
    if (safeFloor > this.bestFloor) {
      this.bestFloor = safeFloor;
    }
    this.xp += PROFILE_CONFIG.XP_PER_VICTORY;

    if (
      this.victories >= PROFILE_CONFIG.CHALLENGE_TOWER_VICTORY_TARGET &&
      !this.claimedChallenges.has('tower_victory')
    ) {
      this.claimedChallenges.add('tower_victory');
      this.xp += PROFILE_CONFIG.CHALLENGE_TOWER_VICTORY_XP;
    }
    this.save();
  }

  public recordElementUnlocked(element: SpellElement): void {
    if (!this.unlockedElements.has(element)) {
      this.unlockedElements.add(element);
      this.save();
    }
  }

  public recordFastCast(): void {
    this.fastCasts += 1;
    if (
      this.fastCasts >= PROFILE_CONFIG.CHALLENGE_FAST_CAST_TARGET &&
      !this.claimedChallenges.has('fast_casts')
    ) {
      this.claimedChallenges.add('fast_casts');
      this.xp += PROFILE_CONFIG.CHALLENGE_FAST_CAST_XP;
    }
    this.save();
  }

  public recordRecipeDiscovered(totalDiscovered: number): void {
    this.xp += PROFILE_CONFIG.XP_PER_DISCOVERY;
    if (
      totalDiscovered >= PROFILE_CONFIG.CHALLENGE_RECIPES_TARGET &&
      !this.claimedChallenges.has('recipes')
    ) {
      this.claimedChallenges.add('recipes');
      this.xp += PROFILE_CONFIG.CHALLENGE_RECIPES_XP;
    }
    this.save();
  }

  public getLevelInfo(): ProfileLevelInfo {
    const perLevel = PROFILE_CONFIG.XP_PER_LEVEL;
    const level = Math.floor(this.xp / perLevel) + 1;
    const xpInLevel = this.xp % perLevel;
    const titleIndex = Math.min(level - 1, LEVEL_TITLES.length - 1);
    const title = LEVEL_TITLES[titleIndex];
    const shortTitle = title.split(' ')[0].toUpperCase();

    return {
      level,
      nextLevel: level + 1,
      title,
      shortTitle,
      xpInLevel,
      xpForNextLevel: perLevel,
      totalXp: this.xp,
      progressFraction: xpInLevel / perLevel,
    };
  }

  public getSnapshot(): ProfileSnapshot {
    return {
      runs: this.runs,
      bestRoom: this.bestRoom,
      bestFloor: this.bestFloor,
      victories: this.victories,
      fastCasts: this.fastCasts,
      unlockedElements: Array.from(this.unlockedElements),
      levelInfo: this.getLevelInfo(),
      challenges: {
        fastCasts: {
          current: Math.min(this.fastCasts, PROFILE_CONFIG.CHALLENGE_FAST_CAST_TARGET),
          target: PROFILE_CONFIG.CHALLENGE_FAST_CAST_TARGET,
          rewardXp: PROFILE_CONFIG.CHALLENGE_FAST_CAST_XP,
          completed: this.claimedChallenges.has('fast_casts'),
        },
        recipes: {
          target: PROFILE_CONFIG.CHALLENGE_RECIPES_TARGET,
          rewardXp: PROFILE_CONFIG.CHALLENGE_RECIPES_XP,
          completed: this.claimedChallenges.has('recipes'),
        },
        towerVictory: {
          current: Math.min(this.victories, PROFILE_CONFIG.CHALLENGE_TOWER_VICTORY_TARGET),
          target: PROFILE_CONFIG.CHALLENGE_TOWER_VICTORY_TARGET,
          rewardXp: PROFILE_CONFIG.CHALLENGE_TOWER_VICTORY_XP,
          completed: this.claimedChallenges.has('tower_victory'),
        },
      },
    };
  }

  public reset(): void {
    this.runs = 0;
    this.bestRoom = 0;
    this.bestFloor = 0;
    this.victories = 0;
    this.xp = 0;
    this.fastCasts = 0;
    this.unlockedElements = new Set<SpellElement>(['fire']);
    this.claimedChallenges.clear();
    this.save();
  }

  private load(): void {
    try {
      const raw = this.storage.getItem(PROFILE_STORAGE_KEY);
      if (!raw) return;

      const data = JSON.parse(raw) as Partial<ProfileData>;
      if (data.version !== 1) return;

      if (typeof data.runs === 'number' && data.runs >= 0) this.runs = Math.floor(data.runs);
      if (typeof data.bestRoom === 'number' && data.bestRoom >= 0) {
        this.bestRoom = Math.floor(data.bestRoom);
      }
      if (typeof data.bestFloor === 'number' && data.bestFloor >= 0) {
        this.bestFloor = Math.floor(data.bestFloor);
      }
      if (typeof data.victories === 'number' && data.victories >= 0) {
        this.victories = Math.floor(data.victories);
      }
      if (typeof data.xp === 'number' && data.xp >= 0) this.xp = Math.floor(data.xp);
      if (typeof data.fastCasts === 'number' && data.fastCasts >= 0) {
        this.fastCasts = Math.floor(data.fastCasts);
      }
      if (Array.isArray(data.unlockedElements)) {
        for (const el of data.unlockedElements) {
          if (el === 'fire' || el === 'ice' || el === 'lightning') {
            this.unlockedElements.add(el);
          }
        }
      }
      if (Array.isArray(data.claimedChallenges)) {
        for (const id of data.claimedChallenges) {
          if (typeof id === 'string') this.claimedChallenges.add(id);
        }
      }
    } catch {
      this.runs = 0;
      this.bestRoom = 0;
      this.bestFloor = 0;
      this.victories = 0;
      this.xp = 0;
      this.fastCasts = 0;
      this.unlockedElements = new Set<SpellElement>(['fire']);
      this.claimedChallenges.clear();
    }
  }

  private save(): void {
    const data: ProfileData = {
      version: 1,
      runs: this.runs,
      bestRoom: this.bestRoom,
      bestFloor: this.bestFloor,
      victories: this.victories,
      xp: this.xp,
      fastCasts: this.fastCasts,
      unlockedElements: Array.from(this.unlockedElements),
      claimedChallenges: Array.from(this.claimedChallenges),
    };
    try {
      this.storage.setItem(PROFILE_STORAGE_KEY, JSON.stringify(data));
    } catch {
      // Armazenamento indisponível: mantém apenas em memória
    }
  }
}
