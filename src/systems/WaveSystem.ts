import { WAVE_CONFIG } from '../config/constants';
import { ENEMY_ARCHETYPES } from '../config/elements';
import type { EnemyArchetype, EnemyElement } from '../types/game';

export interface SpawnInstruction {
  archetype: EnemyArchetype;
  scaledHp: number;
  scaledSpeed: number;
  wave: number;
}

export class WaveSystem {
  private elapsedMs = 0;
  private spawnAccumulatorMs = 0;
  private currentWave = 1;

  public reset(): void {
    this.elapsedMs = 0;
    this.spawnAccumulatorMs = 0;
    this.currentWave = 1;
  }

  public getWave(): number {
    return this.currentWave;
  }

  public getSpawnIntervalMs(): number {
    const reduction = (this.currentWave - 1) * WAVE_CONFIG.SPAWN_ACCELERATION_PER_WAVE_MS;
    return Math.max(
      WAVE_CONFIG.MIN_SPAWN_INTERVAL_MS,
      WAVE_CONFIG.INITIAL_SPAWN_INTERVAL_MS - reduction,
    );
  }

  public pickEnemyElement(randomValue = Math.random()): EnemyElement {
    if (randomValue < 0.36) return 'ice';
    if (randomValue < 0.72) return 'fire';
    return 'neutral';
  }

  public update(deltaMs: number, randomValue = Math.random()): SpawnInstruction | null {
    if (deltaMs <= 0) return null;

    this.elapsedMs += deltaMs;
    this.currentWave = Math.floor(this.elapsedMs / WAVE_CONFIG.WAVE_DURATION_MS) + 1;

    this.spawnAccumulatorMs += deltaMs;
    const interval = this.getSpawnIntervalMs();

    if (this.spawnAccumulatorMs < interval) {
      return null;
    }

    this.spawnAccumulatorMs -= interval;
    const element = this.pickEnemyElement(randomValue);
    const archetype = ENEMY_ARCHETYPES[element];

    const hpScale = 1 + (this.currentWave - 1) * 0.14;
    const speedScale = Math.min(1.8, 1 + (this.currentWave - 1) * 0.06);

    return {
      archetype,
      scaledHp: Math.round(archetype.baseHp * hpScale),
      scaledSpeed: Math.round(archetype.baseSpeed * speedScale),
      wave: this.currentWave,
    };
  }
}
