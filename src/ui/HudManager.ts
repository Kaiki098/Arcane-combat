import { SEAL_DEFINITIONS, SEAL_ORDER } from '../config/seals';
import type { EventBus } from '../systems/EventBus';
import type { GameStateSnapshot, SpellElement, TurnPhase } from '../types/game';
import type { VisionSnapshot } from '../types/vision';

const TURN_LABELS: Record<TurnPhase, string> = {
  player_turn: 'SEU TURNO — monte sua magia',
  enemy_turn: 'TURNO INIMIGO',
  advancing: 'Avançando pela masmorra...',
  reward: 'RECOMPENSA',
};

/** Tempo por selo (ms) a partir do qual a barra de pulso arcano zera. */
const TEMPO_METER_SLOW_MS = 1200;

export class HudManager {
  private readonly unsubscribers: Array<() => void> = [];
  private hpFillEl!: HTMLDivElement;
  private hpTextEl!: HTMLDivElement;
  private scoreEl!: HTMLDivElement;
  private locationEl!: HTMLDivElement;
  private chargesEl!: HTMLDivElement;
  private turnEl!: HTMLDivElement;
  private sequenceEl!: HTMLDivElement;
  private tempoLabelEl!: HTMLElement;
  private tempoFillEl!: HTMLDivElement;
  private lastCastEl!: HTMLDivElement;
  private handAlertEl!: HTMLDivElement;
  private readonly sealSlots = new Map<SpellElement, HTMLDivElement>();

  constructor(
    private readonly root: HTMLElement,
    private readonly eventBus: EventBus,
  ) {
    this.renderBaseMarkup();
    this.bindEvents();
  }

  private renderBaseMarkup(): void {
    const sealSlotsMarkup = SEAL_ORDER.map((element) => {
      const seal = SEAL_DEFINITIONS[element];
      return `
        <div class="spell-slot seal-slot spell-${element}" data-seal="${element}">
          <div class="spell-name" style="color: ${seal.cssColor}">
            <span class="seal-glyph">${seal.glyph}</span> ${seal.name}
          </div>
          <div class="spell-gesture">${seal.gestureLabel}</div>
        </div>
      `;
    }).join('');

    this.root.innerHTML = `
      <div class="hud-top">
        <div class="hud-card">
          <div class="hud-title">Vitalidade do Mago</div>
          <div class="hp-bar-wrap">
            <div id="hud-hp-fill" class="hp-bar-fill" style="width: 100%"></div>
          </div>
          <div id="hud-hp-text" class="hp-text">100 / 100</div>
        </div>

        <div class="hud-card hud-stats">
          <div>
            <div class="hud-title">Masmorra</div>
            <div id="hud-location" class="stat-value">Andar 1 • 1/4</div>
          </div>
          <div>
            <div class="hud-title">Lançamentos</div>
            <div id="hud-charges" class="stat-value">● ● ● ●</div>
          </div>
          <div>
            <div class="hud-title">Pontuação</div>
            <div id="hud-score" class="stat-value">0</div>
          </div>
        </div>
      </div>

      <div id="hud-turn" class="turn-banner"></div>

      <div class="hud-bottom">
        <div class="hud-bottom-left">
          <div class="hud-card craft-card">
            <div class="craft-head">
              <span class="hud-title">Criação de Magia</span>
              <strong id="hud-tempo-label" class="tempo-label">—</strong>
            </div>
            <div id="hud-sequence" class="craft-sequence"></div>
            <div class="tempo-track"><div id="hud-tempo-fill" class="tempo-fill"></div></div>
            <div id="hud-last-cast" class="last-cast"></div>
          </div>
          <div class="spell-bar">${sealSlotsMarkup}</div>
        </div>
        <div class="hud-bottom-right">
          <div id="hud-hand-alert" class="hand-alert">
            Mão fora de alcance — posicione sua mão diante da webcam
          </div>
          <div class="hud-hint">✊ reinicia • 🖐️ lança</div>
        </div>
      </div>
    `;

    this.hpFillEl = this.root.querySelector('#hud-hp-fill') as HTMLDivElement;
    this.hpTextEl = this.root.querySelector('#hud-hp-text') as HTMLDivElement;
    this.scoreEl = this.root.querySelector('#hud-score') as HTMLDivElement;
    this.locationEl = this.root.querySelector('#hud-location') as HTMLDivElement;
    this.chargesEl = this.root.querySelector('#hud-charges') as HTMLDivElement;
    this.turnEl = this.root.querySelector('#hud-turn') as HTMLDivElement;
    this.sequenceEl = this.root.querySelector('#hud-sequence') as HTMLDivElement;
    this.tempoLabelEl = this.root.querySelector('#hud-tempo-label') as HTMLElement;
    this.tempoFillEl = this.root.querySelector('#hud-tempo-fill') as HTMLDivElement;
    this.lastCastEl = this.root.querySelector('#hud-last-cast') as HTMLDivElement;
    this.handAlertEl = this.root.querySelector('#hud-hand-alert') as HTMLDivElement;

    for (const element of SEAL_ORDER) {
      const slot = this.root.querySelector(`[data-seal="${element}"]`) as HTMLDivElement;
      this.sealSlots.set(element, slot);
    }
  }

  private bindEvents(): void {
    this.unsubscribers.push(
      this.eventBus.on('game:start', () => {
        this.root.classList.remove('hidden');
      }),
      this.eventBus.on('game:restart', () => {
        this.root.classList.remove('hidden');
      }),
      this.eventBus.on('game:over', () => {
        this.root.classList.add('hidden');
      }),
      this.eventBus.on('game:state', (snapshot: GameStateSnapshot) => {
        this.updateGameState(snapshot);
      }),
      this.eventBus.on('vision:frame', (vision: VisionSnapshot) => {
        this.handAlertEl.classList.toggle('visible', !vision.handDetected);
      }),
    );
  }

  private updateGameState(state: GameStateSnapshot): void {
    const pct = Math.max(0, Math.min(100, (state.hp / state.maxHp) * 100));
    this.hpFillEl.style.width = `${pct}%`;
    this.hpTextEl.textContent = `${state.hp} / ${state.maxHp}`;
    this.scoreEl.textContent = String(state.score);
    this.locationEl.textContent = `Andar ${state.floor} • ${state.roomNumber}/${state.totalRoomsInFloor}`;

    this.chargesEl.textContent = Array.from({ length: state.maxCharges }, (_, i) =>
      i < state.chargesRemaining ? '●' : '○',
    ).join(' ');

    this.turnEl.textContent = TURN_LABELS[state.turnPhase];
    this.turnEl.className = `turn-banner turn-${state.turnPhase}`;

    this.renderSequence(state);
    this.renderTempo(state);
    this.renderLastCast(state);

    const unlocked = new Set(state.unlockedSeals);
    for (const [element, slot] of this.sealSlots.entries()) {
      const seal = SEAL_DEFINITIONS[element];
      const isUnlocked = unlocked.has(element);
      slot.classList.toggle('locked', !isUnlocked);
      slot.classList.toggle('active', isUnlocked && state.activeGesture === seal.gesture);
      const glyph = slot.querySelector('.seal-glyph');
      if (glyph) glyph.textContent = isUnlocked ? seal.glyph : '🔒';
    }
  }

  private renderSequence(state: GameStateSnapshot): void {
    const slots = Array.from({ length: 3 }, (_, index) => {
      const element = state.sealSequence[index];
      if (!element) return '<span class="rune-slot empty">◌</span>';
      const seal = SEAL_DEFINITIONS[element];
      return `<span class="rune-slot filled" style="border-color: ${seal.cssColor}; color: ${seal.cssColor}">${seal.glyph}</span>`;
    });
    this.sequenceEl.innerHTML = slots.join('<span class="rune-arrow">→</span>');
  }

  private renderTempo(state: GameStateSnapshot): void {
    const tempo = state.tempo;
    if (!tempo || state.sealSequence.length === 0) {
      this.tempoLabelEl.textContent = '—';
      this.tempoLabelEl.className = 'tempo-label';
      this.tempoFillEl.style.width = '0%';
      this.tempoFillEl.className = 'tempo-fill';
      return;
    }

    const msPerSeal = tempo.elapsedMs / Math.max(1, state.sealSequence.length);
    const fill = Math.max(0, Math.min(1, 1 - msPerSeal / TEMPO_METER_SLOW_MS));

    this.tempoLabelEl.textContent = `${tempo.label} ×${tempo.multiplier.toFixed(1)}`;
    this.tempoLabelEl.className = `tempo-label tier-${tempo.tierId}`;
    this.tempoFillEl.style.width = `${Math.round(fill * 100)}%`;
    this.tempoFillEl.className = `tempo-fill tier-${tempo.tierId}`;
  }

  private renderLastCast(state: GameStateSnapshot): void {
    const cast = state.lastCast;
    if (!cast) {
      this.lastCastEl.textContent = 'Monte selos e abra a mão para lançar.';
      this.lastCastEl.className = 'last-cast';
      return;
    }

    if (cast.fizzled) {
      this.lastCastEl.textContent = `Falhou: combinação sem efeito (${cast.tierLabel})`;
      this.lastCastEl.className = 'last-cast fizzled';
      return;
    }

    this.lastCastEl.textContent = cast.discovered
      ? `Descoberta: ${cast.name}! (${cast.tierLabel})`
      : `${cast.name} — ${cast.tierLabel}`;
    this.lastCastEl.className = cast.discovered ? 'last-cast discovered' : 'last-cast';
  }

  public dispose(): void {
    for (const unsub of this.unsubscribers) {
      unsub();
    }
    this.unsubscribers.length = 0;
  }
}
