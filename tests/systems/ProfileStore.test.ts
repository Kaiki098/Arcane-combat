import { describe, expect, it } from 'vitest';
import {
  PROFILE_CONFIG,
  PROFILE_STORAGE_KEY,
  ProfileStore,
} from '../../src/systems/ProfileStore';
import type { IKeyValueStorage } from '../../src/types/storage';

function createStorage(initial?: Record<string, string>): IKeyValueStorage {
  const data = new Map<string, string>(Object.entries(initial ?? {}));
  return {
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => {
      data.set(key, value);
    },
  };
}

describe('ProfileStore', () => {
  it('inicia no nível 1 com apenas Fogo desbloqueado', () => {
    const store = new ProfileStore(createStorage());
    const snap = store.getSnapshot();

    expect(snap.runs).toBe(0);
    expect(snap.bestRoom).toBe(0);
    expect(snap.bestFloor).toBe(0);
    expect(snap.victories).toBe(0);
    expect(snap.unlockedElements).toEqual(['fire']);
    expect(snap.levelInfo.level).toBe(1);
    expect(snap.levelInfo.xpInLevel).toBe(0);
    expect(snap.challenges.towerVictory.completed).toBe(false);
  });

  it('persiste incursões, melhor andar, vitórias, elementos e XP entre instâncias', () => {
    const storage = createStorage();
    const store = new ProfileStore(storage);

    store.recordRunStart();
    store.recordFloorReached(2);
    store.recordRoomCleared(1, 2);
    store.recordElementUnlocked('ice');
    store.recordRoomCleared(2, 2);
    store.recordFloorReached(1); // não deve sobrescrever o melhor andar (2)

    const reloaded = new ProfileStore(storage);
    const snap = reloaded.getSnapshot();

    expect(snap.runs).toBe(1);
    expect(snap.bestRoom).toBe(2);
    expect(snap.bestFloor).toBe(2);
    expect(snap.victories).toBe(0);
    expect(snap.unlockedElements).toEqual(['fire', 'ice']);
    expect(snap.levelInfo.totalXp).toBe(PROFILE_CONFIG.XP_PER_ROOM * 2);
  });

  it('registra vitória na Torre, concede XP e completa desafio Conquistador da Torre uma única vez', () => {
    const storage = createStorage();
    const store = new ProfileStore(storage);

    store.recordVictory(3);
    expect(store.getSnapshot().victories).toBe(1);
    expect(store.getSnapshot().bestFloor).toBe(3);
    expect(store.getSnapshot().challenges.towerVictory.completed).toBe(true);
    expect(store.getLevelInfo().totalXp).toBe(
      PROFILE_CONFIG.XP_PER_VICTORY + PROFILE_CONFIG.CHALLENGE_TOWER_VICTORY_XP,
    );

    // Segunda vitória dá XP de vitória novamente, mas não repete o bônus do desafio
    store.recordVictory(3);
    const reloaded = new ProfileStore(storage);
    expect(reloaded.getSnapshot().victories).toBe(2);
    expect(reloaded.getLevelInfo().totalXp).toBe(
      PROFILE_CONFIG.XP_PER_VICTORY * 2 + PROFILE_CONFIG.CHALLENGE_TOWER_VICTORY_XP,
    );
  });

  it('carrega perfis v1 legados sem bestFloor ou victories mantendo retrocompatibilidade', () => {
    const legacy = JSON.stringify({
      version: 1,
      runs: 4,
      bestRoom: 3,
      xp: 450,
      fastCasts: 5,
      unlockedElements: ['fire', 'ice'],
      claimedChallenges: [],
    });
    const store = new ProfileStore(createStorage({ [PROFILE_STORAGE_KEY]: legacy }));
    const snap = store.getSnapshot();

    expect(snap.runs).toBe(4);
    expect(snap.bestRoom).toBe(3);
    expect(snap.bestFloor).toBe(0);
    expect(snap.victories).toBe(0);
    expect(snap.levelInfo.totalXp).toBe(450);
  });

  it('concede XP bônus uma única vez ao concluir desafios de maestria', () => {
    const store = new ProfileStore(createStorage());

    for (let i = 0; i < PROFILE_CONFIG.CHALLENGE_FAST_CAST_TARGET + 2; i++) {
      store.recordFastCast();
    }
    expect(store.getSnapshot().challenges.fastCasts.completed).toBe(true);
    expect(store.getLevelInfo().totalXp).toBe(PROFILE_CONFIG.CHALLENGE_FAST_CAST_XP);

    store.recordRecipeDiscovered(PROFILE_CONFIG.CHALLENGE_RECIPES_TARGET);
    expect(store.getSnapshot().challenges.recipes.completed).toBe(true);
    expect(store.getLevelInfo().totalXp).toBe(
      PROFILE_CONFIG.CHALLENGE_FAST_CAST_XP +
        PROFILE_CONFIG.XP_PER_DISCOVERY +
        PROFILE_CONFIG.CHALLENGE_RECIPES_XP,
    );
  });

  it('sobe de nível corretamente ao acumular XP', () => {
    const store = new ProfileStore(createStorage());
    const roomsForLevelUp = Math.ceil(PROFILE_CONFIG.XP_PER_LEVEL / PROFILE_CONFIG.XP_PER_ROOM);
    for (let i = 1; i <= roomsForLevelUp; i++) {
      store.recordRoomCleared(i);
    }

    const info = store.getLevelInfo();
    expect(info.level).toBe(2);
    expect(info.nextLevel).toBe(3);
    expect(info.xpInLevel).toBeGreaterThanOrEqual(0);
    expect(info.xpInLevel).toBeLessThan(PROFILE_CONFIG.XP_PER_LEVEL);
  });

  it('recupera de forma segura quando o storage está corrompido', () => {
    const storage = createStorage({ [PROFILE_STORAGE_KEY]: '{invalid-json' });
    const store = new ProfileStore(storage);

    expect(store.getSnapshot().runs).toBe(0);
    expect(store.getLevelInfo().level).toBe(1);
  });

  it('reset() limpa o perfil e persiste o estado inicial', () => {
    const storage = createStorage();
    const store = new ProfileStore(storage);
    store.recordRunStart();
    store.recordRoomCleared(2, 3);
    store.recordVictory(3);
    store.recordElementUnlocked('lightning');

    store.reset();

    const reloaded = new ProfileStore(storage);
    expect(reloaded.getSnapshot().runs).toBe(0);
    expect(reloaded.getSnapshot().bestRoom).toBe(0);
    expect(reloaded.getSnapshot().bestFloor).toBe(0);
    expect(reloaded.getSnapshot().victories).toBe(0);
    expect(reloaded.getSnapshot().unlockedElements).toEqual(['fire']);
  });
});
