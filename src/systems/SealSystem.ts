import { SEAL_CONFIG, gestureToSeal } from '../config/seals';
import type { SpellElement } from '../types/game';
import type { RecognizedGesture } from '../types/vision';

export type SealRejectReason = 'locked' | 'repeat' | 'full';

export type SealEvent =
  | { type: 'seal_added'; element: SpellElement; sequence: SpellElement[] }
  | { type: 'seal_rejected'; element: SpellElement; reason: SealRejectReason }
  | { type: 'reset'; hadSeals: boolean }
  | { type: 'release'; sequence: SpellElement[]; elapsedMs: number };

export interface SealInput {
  /** Gesto já estabilizado pelo GestureRecognizer */
  gesture: RecognizedGesture;
  handDetected: boolean;
  nowMs: number;
}

/**
 * Máquina de estados da criação de magias por selos.
 *
 * Reage apenas à MUDANÇA do gesto estabilizado (nunca a um gesto sustentado):
 * - selo desbloqueado: adiciona à sequência (o primeiro inicia o cronômetro);
 * - punho: reinicia a criação;
 * - mão aberta: lança a sequência montada (ignorada se não houver selos).
 */
export class SealSystem {
  private sequence: SpellElement[] = [];
  private startedAtMs: number | null = null;
  private lastGesture: RecognizedGesture = 'none';
  private handLostSinceMs: number | null = null;

  public reset(): void {
    this.clear();
    this.lastGesture = 'none';
    this.handLostSinceMs = null;
  }

  public getSequence(): SpellElement[] {
    return [...this.sequence];
  }

  /** Tempo decorrido desde o primeiro selo (0 se não há selos montados). */
  public getElapsedMs(nowMs: number): number {
    if (this.startedAtMs === null) return 0;
    return Math.max(0, nowMs - this.startedAtMs);
  }

  public update(input: SealInput, unlocked: ReadonlySet<SpellElement>): SealEvent[] {
    const events: SealEvent[] = [];

    if (!input.handDetected) {
      if (this.handLostSinceMs === null) {
        this.handLostSinceMs = input.nowMs;
      }
      if (
        this.sequence.length > 0 &&
        input.nowMs - this.handLostSinceMs >= SEAL_CONFIG.HAND_LOST_RESET_MS
      ) {
        this.clear();
        events.push({ type: 'reset', hadSeals: true });
      }
      this.lastGesture = 'none';
      return events;
    }

    this.handLostSinceMs = null;

    if (input.gesture === this.lastGesture) {
      return events;
    }
    this.lastGesture = input.gesture;

    if (input.gesture === 'closed_fist') {
      const hadSeals = this.sequence.length > 0;
      this.clear();
      events.push({ type: 'reset', hadSeals });
      return events;
    }

    if (input.gesture === 'open_palm') {
      if (this.sequence.length === 0 || this.startedAtMs === null) {
        return events;
      }
      const sequence = [...this.sequence];
      const elapsedMs = Math.max(0, input.nowMs - this.startedAtMs);
      this.clear();
      events.push({ type: 'release', sequence, elapsedMs });
      return events;
    }

    const element = gestureToSeal(input.gesture);
    if (!element) {
      return events;
    }

    if (!unlocked.has(element)) {
      events.push({ type: 'seal_rejected', element, reason: 'locked' });
      return events;
    }

    if (this.sequence[this.sequence.length - 1] === element) {
      events.push({ type: 'seal_rejected', element, reason: 'repeat' });
      return events;
    }

    if (this.sequence.length >= SEAL_CONFIG.MAX_SEALS) {
      events.push({ type: 'seal_rejected', element, reason: 'full' });
      return events;
    }

    if (this.startedAtMs === null) {
      this.startedAtMs = input.nowMs;
    }
    this.sequence.push(element);
    events.push({ type: 'seal_added', element, sequence: [...this.sequence] });
    return events;
  }

  private clear(): void {
    this.sequence = [];
    this.startedAtMs = null;
  }
}
