import { describe, expect, it } from 'vitest';
import { WAVE_CONFIG } from '../../src/config/constants';
import { WaveSystem } from '../../src/systems/WaveSystem';

describe('WaveSystem', () => {
  it('gera spawn ao acumular o intervalo inicial e distribui os três elementos', () => {
    const wave = new WaveSystem();

    expect(wave.update(500, 0.1)).toBeNull();
    const iceSpawn = wave.update(WAVE_CONFIG.INITIAL_SPAWN_INTERVAL_MS, 0.1);
    expect(iceSpawn?.archetype.element).toBe('ice');
    expect(iceSpawn?.wave).toBe(1);

    const fireSpawn = wave.update(WAVE_CONFIG.INITIAL_SPAWN_INTERVAL_MS, 0.5);
    expect(fireSpawn?.archetype.element).toBe('fire');

    const neutralSpawn = wave.update(WAVE_CONFIG.INITIAL_SPAWN_INTERVAL_MS, 0.9);
    expect(neutralSpawn?.archetype.element).toBe('neutral');
  });

  it('avança waves ao longo do tempo e respeita piso mínimo de intervalo', () => {
    const wave = new WaveSystem();

    // Avança 10 waves
    wave.update(WAVE_CONFIG.WAVE_DURATION_MS * 10, 0.2);
    expect(wave.getWave()).toBe(11);
    expect(wave.getSpawnIntervalMs()).toBe(WAVE_CONFIG.MIN_SPAWN_INTERVAL_MS);

    wave.reset();
    expect(wave.getWave()).toBe(1);
    expect(wave.getSpawnIntervalMs()).toBe(WAVE_CONFIG.INITIAL_SPAWN_INTERVAL_MS);
  });
});
