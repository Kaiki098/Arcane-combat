import { describe, expect, it, vi } from 'vitest';
import { EventBus } from '../../src/systems/EventBus';

describe('EventBus', () => {
  it('emite eventos tipados para todos os listeners inscritos', () => {
    const bus = new EventBus();
    const fn1 = vi.fn();
    const fn2 = vi.fn();

    bus.on('vision:status', fn1);
    bus.on('vision:status', fn2);

    bus.emit('vision:status', { status: 'active', message: 'OK' });

    expect(fn1).toHaveBeenCalledTimes(1);
    expect(fn1).toHaveBeenCalledWith({ status: 'active', message: 'OK' });
    expect(fn2).toHaveBeenCalledTimes(1);
  });

  it('remove listener corretamente via unsubscribe sem afetar outros', () => {
    const bus = new EventBus();
    const fn1 = vi.fn();
    const fn2 = vi.fn();

    const unsub1 = bus.on('game:start', fn1);
    bus.on('game:start', fn2);

    expect(bus.listenerCount('game:start')).toBe(2);
    unsub1();
    expect(bus.listenerCount('game:start')).toBe(1);

    bus.emit('game:start', undefined);
    expect(fn1).not.toHaveBeenCalled();
    expect(fn2).toHaveBeenCalledTimes(1);
  });

  it('limpa todos os listeners ao chamar clear()', () => {
    const bus = new EventBus();
    bus.on('game:start', vi.fn());
    bus.on('game:restart', vi.fn());

    bus.clear();
    expect(bus.listenerCount('game:start')).toBe(0);
    expect(bus.listenerCount('game:restart')).toBe(0);
  });
});
