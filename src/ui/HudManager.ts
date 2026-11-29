import { SPELL_DEFINITIONS } from '../config/spells';
import type { EventBus } from '../systems/EventBus';
import type { GameStateSnapshot, SpellElement } from '../types/game';
import type { VisionSnapshot } from '../types/vision';

const SPELL_ICONS: Record<SpellElement, string> = {
  fire: '🔥 Fogo',
  ice: '❄️ Gelo',
  lightning: '⚡ Raio',
};

export class HudManager {
  private readonly unsubscribers: Array<() => void> = [];
  private hpFillEl!: HTMLDivElement;
  private hpTextEl!: HTMLDivElement;
  private scoreEl!: HTMLDivElement;
  private locationEl!: HTMLDivElement;
  private chargesEl!: HTMLDivElement;
  private comboChainEl!: HTMLDivElement;
  private comboMultEl!: HTMLDivElement;
  private handAlertEl!: HTMLDivElement;
  private readonly spellSlots = new Map<SpellElement, HTMLDivElement>();

  constructor(
    private readonly root: HTMLElement,
    private readonly eventBus: EventBus,
  ) {
    this.renderBaseMarkup();
    this.bindEvents();
  }

  private renderBaseMarkup(): void {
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
            <div class="hud-title">Cargas Turboturn</div>
            <div id="hud-charges" class="stat-value">● ● ● ●</div>
          </div>
          <div>
            <div class="hud-title">Pontuação</div>
            <div id="hud-score" class="stat-value">0</div>
          </div>
        </div>
      </div>

      <div class="hud-bottom">
        <div class="hud-bottom-left">
          <div class="hud-card combo-bar">
            <div class="combo-header">
              <span class="hud-title">Cadeia de Combo</span>
              <strong id="hud-combo-mult" class="combo-mult">x1.0</strong>
            </div>
            <div id="hud-combo-chain" class="combo-chain">Aguardando gesto...</div>
          </div>
          <div class="spell-bar">
            ${(['fire', 'ice', 'lightning'] as const)
              .map((el) => {
                const spell = SPELL_DEFINITIONS[el];
                return `
                  <div class="spell-slot spell-${el}" data-spell="${el}">
                    <div class="spell-name" style="color: ${spell.cssColor}">${spell.name}</div>
                    <div class="spell-gesture">${spell.gestureLabel}</div>
                  </div>
                `;
              })
              .join('')}
          </div>
        </div>
        <div id="hud-hand-alert" class="hand-alert">
          Mão fora de alcance — posicione sua mão diante da webcam
        </div>
      </div>
    `;

    this.hpFillEl = this.root.querySelector('#hud-hp-fill') as HTMLDivElement;
    this.hpTextEl = this.root.querySelector('#hud-hp-text') as HTMLDivElement;
    this.scoreEl = this.root.querySelector('#hud-score') as HTMLDivElement;
    this.locationEl = this.root.querySelector('#hud-location') as HTMLDivElement;
    this.chargesEl = this.root.querySelector('#hud-charges') as HTMLDivElement;
    this.comboChainEl = this.root.querySelector('#hud-combo-chain') as HTMLDivElement;
    this.comboMultEl = this.root.querySelector('#hud-combo-mult') as HTMLDivElement;
    this.handAlertEl = this.root.querySelector('#hud-hand-alert') as HTMLDivElement;

    for (const el of ['fire', 'ice', 'lightning'] as const) {
      const slot = this.root.querySelector(`[data-spell="${el}"]`) as HTMLDivElement;
      this.spellSlots.set(el, slot);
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

    const dots = Array.from({ length: state.maxCharges }, (_, i) =>
      i < state.chargesRemaining ? '●' : '○',
    ).join(' ');
    this.chargesEl.textContent =
      state.turnPhase === 'enemy_turn' ? 'Turno Inimigo' : dots;

    this.comboMultEl.textContent = `x${state.comboMultiplier.toFixed(1)}`;
    this.comboChainEl.textContent =
      state.comboChain.length > 0
        ? state.comboChain.map((el) => SPELL_ICONS[el]).join(' → ')
        : 'Alterne gestos para multiplicar o dano!';

    for (const [element, slot] of this.spellSlots.entries()) {
      slot.classList.toggle('active', state.activeSpell === element);
    }
  }

  public dispose(): void {
    for (const unsub of this.unsubscribers) {
      unsub();
    }
    this.unsubscribers.length = 0;
  }
}
