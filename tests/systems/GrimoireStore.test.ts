import { describe, expect, it } from 'vitest';
import { RECIPES } from '../../src/config/recipes';
import { GRIMOIRE_STORAGE_KEY, GrimoireStore } from '../../src/systems/GrimoireStore';
import type { IKeyValueStorage } from '../../src/types/storage';

class MemoryStorage implements IKeyValueStorage {
  public readonly data = new Map<string, string>();

  public getItem(key: string): string | null {
    return this.data.get(key) ?? null;
  }

  public setItem(key: string, value: string): void {
    this.data.set(key, value);
  }
}

describe('GrimoireStore', () => {
  it('registra a descoberta apenas na primeira vez', () => {
    const store = new GrimoireStore(new MemoryStorage());

    expect(store.isDiscovered('fireball')).toBe(false);
    expect(store.discover('fireball')).toBe(true);
    expect(store.discover('fireball')).toBe(false);
    expect(store.isDiscovered('fireball')).toBe(true);
    expect(store.getDiscoveredCount()).toBe(1);
    expect(store.getTotalCount()).toBe(RECIPES.length);
  });

  it('ignora ids desconhecidos', () => {
    const store = new GrimoireStore(new MemoryStorage());
    expect(store.discover('inexistente')).toBe(false);
    expect(store.getDiscoveredCount()).toBe(0);
  });

  it('persiste descobertas e dicas entre instâncias', () => {
    const storage = new MemoryStorage();
    const first = new GrimoireStore(storage);
    first.discover('fireball');
    first.revealHint('scalding_steam');

    const second = new GrimoireStore(storage);
    expect(second.isDiscovered('fireball')).toBe(true);
    expect(second.getHintLevel('scalding_steam')).toBe(1);
  });

  it('revela dicas selo a selo, nunca o último, e só para receitas não descobertas', () => {
    const store = new GrimoireStore(new MemoryStorage());

    // Receita de 3 selos: no máximo 2 selos revelados
    expect(store.revealHint('arcane_storm')).toBe(true);
    expect(store.revealHint('arcane_storm')).toBe(true);
    expect(store.revealHint('arcane_storm')).toBe(false);
    expect(store.getHintLevel('arcane_storm')).toBe(2);

    // Receita de 1 selo não admite dica
    expect(store.revealHint('fireball')).toBe(false);

    // Receita já descoberta não admite dica
    store.discover('thermal_shock');
    expect(store.revealHint('thermal_shock')).toBe(false);
  });

  it('lista entradas com selos revelados apenas para as não descobertas', () => {
    const store = new GrimoireStore(new MemoryStorage());
    store.revealHint('arcane_storm');
    store.discover('fireball');

    const entries = store.listEntries();
    expect(entries).toHaveLength(RECIPES.length);

    const storm = entries.find((entry) => entry.recipe.id === 'arcane_storm');
    expect(storm).toMatchObject({ discovered: false, sealCount: 3, revealedSeals: ['fire'] });

    const fireball = entries.find((entry) => entry.recipe.id === 'fireball');
    expect(fireball).toMatchObject({ discovered: true, revealedSeals: [] });
  });

  it('começa vazio quando os dados salvos estão corrompidos', () => {
    const storage = new MemoryStorage();
    storage.setItem(GRIMOIRE_STORAGE_KEY, '{ isto nao e json');

    const store = new GrimoireStore(storage);
    expect(store.getDiscoveredCount()).toBe(0);
  });

  it('ignora versão desconhecida e ids inválidos nos dados salvos', () => {
    const wrongVersion = new MemoryStorage();
    wrongVersion.setItem(
      GRIMOIRE_STORAGE_KEY,
      JSON.stringify({ version: 99, discovered: ['fireball'], hints: {} }),
    );
    expect(new GrimoireStore(wrongVersion).getDiscoveredCount()).toBe(0);

    const invalidIds = new MemoryStorage();
    invalidIds.setItem(
      GRIMOIRE_STORAGE_KEY,
      JSON.stringify({
        version: 1,
        discovered: ['fireball', 'fantasma'],
        hints: { arcane_storm: 1, fantasma: 2 },
      }),
    );
    const store = new GrimoireStore(invalidIds);
    expect(store.getDiscoveredCount()).toBe(1);
    expect(store.getHintLevel('arcane_storm')).toBe(1);
    expect(store.getHintLevel('fantasma')).toBe(0);
  });

  it('continua funcionando em memória se o armazenamento falhar ao salvar', () => {
    const failing: IKeyValueStorage = {
      getItem: () => null,
      setItem: () => {
        throw new Error('quota exceeded');
      },
    };

    const store = new GrimoireStore(failing);
    expect(() => store.discover('fireball')).not.toThrow();
    expect(store.isDiscovered('fireball')).toBe(true);
  });

  it('reset() apaga descobertas e dicas', () => {
    const storage = new MemoryStorage();
    const store = new GrimoireStore(storage);
    store.discover('fireball');
    store.revealHint('arcane_storm');

    store.reset();
    expect(store.getDiscoveredCount()).toBe(0);
    expect(store.getHintLevel('arcane_storm')).toBe(0);
    expect(new GrimoireStore(storage).getDiscoveredCount()).toBe(0);
  });
});
