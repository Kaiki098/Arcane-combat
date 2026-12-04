import { useEffect, useState } from 'react';
import type { EventBus } from '../../systems/EventBus';
import type { GameState } from '../../systems/GameState';
import type { AppEventMap, AppEventName } from '../../types/events';
import type { GameStateSnapshot } from '../../types/game';

export function useEventListener<K extends AppEventName>(
  eventBus: EventBus,
  event: K,
  handler: (payload: AppEventMap[K]) => void,
): void {
  useEffect(() => {
    return eventBus.on(event, handler);
  }, [eventBus, event, handler]);
}

export function useGameSnapshot(
  eventBus: EventBus,
  gameState: GameState,
): GameStateSnapshot {
  const [snapshot, setSnapshot] = useState<GameStateSnapshot>(() => gameState.getSnapshot());

  useEffect(() => {
    setSnapshot(gameState.getSnapshot());
    return eventBus.on('game:state', (next) => {
      setSnapshot(next);
    });
  }, [eventBus, gameState]);

  return snapshot;
}
