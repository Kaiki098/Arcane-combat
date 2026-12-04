import { afterEach, describe, expect, it, vi } from 'vitest';
import { EventBus } from '../../src/systems/EventBus';
import { GameState } from '../../src/systems/GameState';
import { GrimoireStore } from '../../src/systems/GrimoireStore';
import { ProfileStore } from '../../src/systems/ProfileStore';
import { ProgressionSystem } from '../../src/systems/ProgressionSystem';
import { RunSessionController } from '../../src/systems/RunSessionController';
import type { IKeyValueStorage } from '../../src/types/storage';

function createMemoryStorage(): IKeyValueStorage {
  const store = new Map<string, string>();
  return {
    getItem: (key: string) => store.get(key) ?? null,
    setItem: (key: string, value: string) => {
      store.set(key, value);
    },
  };
}

function createController() {
  let now = 1000;
  const storage = createMemoryStorage();
  const eventBus = new EventBus();
  const gameState = new GameState();
  const grimoire = new GrimoireStore(storage);
  const profile = new ProfileStore(storage);
  const progression = new ProgressionSystem();
  const controller = new RunSessionController({
    eventBus,
    gameState,
    grimoire,
    profile,
    progression,
    now: () => now,
    rng: () => 0.42,
  });

  return {
    controller,
    eventBus,
    gameState,
    advanceNow: (ms: number) => {
      now += ms;
      return now;
    },
  };
}

describe('RunSessionController', () => {
  const controllers: RunSessionController[] = [];

  afterEach(() => {
    while (controllers.length > 0) {
      controllers.pop()?.dispose();
    }
  });

  it('inicializa o andar 1 ao chamar startRun e emite world + state + banner', () => {
    const { controller, eventBus, gameState } = createController();
    controllers.push(controller);

    const onWorld = vi.fn();
    const onBanner = vi.fn();
    eventBus.on('session:world', onWorld);
    eventBus.on('session:banner', onBanner);

    controller.startRun();

    expect(gameState.getSnapshot().floor).toBe(1);
    expect(gameState.getSnapshot().turnPhase).toBe('exploring');
    expect(onWorld).toHaveBeenCalledTimes(1);
    expect(onWorld.mock.calls[0][0].playerX).toBe(6);
    expect(onWorld.mock.calls[0][0].playerY).toBe(11);
    expect(onBanner).toHaveBeenCalledTimes(1);
  });

  it('gira o jogador e emite novo snapshot de mundo', () => {
    const { controller, eventBus } = createController();
    controllers.push(controller);

    controller.startRun();
    const worlds: string[] = [];
    eventBus.on('session:world', (w) => worlds.push(w.direction));

    controller.handleExploreAction('turn_left');
    controller.handleExploreAction('turn_right');

    expect(worlds).toEqual(['west', 'north']);
  });

  it('emite toast e shake ao tentar atravessar uma parede', () => {
    const { controller, eventBus } = createController();
    controllers.push(controller);

    controller.startRun();
    const onToast = vi.fn();
    const onFx = vi.fn();
    eventBus.on('session:toast', onToast);
    eventBus.on('session:fx', onFx);

    // No início (6, 11) virado para norte, recuar bate na parede sul (6, 12)
    controller.handleExploreAction('backward');

    expect(onToast).toHaveBeenCalledWith(
      expect.objectContaining({ text: 'Caminho bloqueado' }),
    );
    expect(onFx).toHaveBeenCalledWith(expect.objectContaining({ kind: 'shake' }));
  });

  it('emite game:over com outcome abandoned ao abandonar a partida', () => {
    const { controller, eventBus, gameState } = createController();
    controllers.push(controller);

    controller.startRun();
    const onOver = vi.fn();
    eventBus.on('game:over', onOver);

    controller.abandonRun();

    expect(gameState.getSnapshot().isGameOver).toBe(true);
    expect(onOver).toHaveBeenCalledWith(
      expect.objectContaining({ outcome: 'abandoned' }),
    );
  });
});
