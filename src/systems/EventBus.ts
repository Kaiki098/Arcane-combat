import type { AppEventMap, AppEventName } from '../types/events';

type EventListener<T> = (payload: T) => void;

export class EventBus {
  private readonly listeners = new Map<AppEventName, Set<EventListener<unknown>>>();

  public on<K extends AppEventName>(
    event: K,
    listener: EventListener<AppEventMap[K]>,
  ): () => void {
    let bucket = this.listeners.get(event);
    if (!bucket) {
      bucket = new Set();
      this.listeners.set(event, bucket);
    }
    bucket.add(listener as EventListener<unknown>);

    return () => {
      this.off(event, listener);
    };
  }

  public off<K extends AppEventName>(
    event: K,
    listener: EventListener<AppEventMap[K]>,
  ): void {
    const bucket = this.listeners.get(event);
    if (!bucket) return;
    bucket.delete(listener as EventListener<unknown>);
    if (bucket.size === 0) {
      this.listeners.delete(event);
    }
  }

  public emit<K extends AppEventName>(event: K, payload: AppEventMap[K]): void {
    const bucket = this.listeners.get(event);
    if (!bucket) return;
    for (const listener of Array.from(bucket)) {
      listener(payload);
    }
  }

  public listenerCount(event: AppEventName): number {
    return this.listeners.get(event)?.size ?? 0;
  }

  public clear(): void {
    this.listeners.clear();
  }
}
