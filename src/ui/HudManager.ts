import { BIOME_THEMES, getBiomeForFloor } from '../config/biomes';
import { SEAL_DEFINITIONS, SEAL_ORDER } from '../config/seals';
import type { EventBus } from '../systems/EventBus';
import type {
  DungeonMinimapSnapshot,
  ExploreAction,
  GameStateSnapshot,
  SpellElement,
} from '../types/game';
import type { VisionSnapshot } from '../types/vision';

/** Tempo por selo (ms) a partir do qual a barra de pulso arcano zera. */
const TEMPO_METER_SLOW_MS = 1200;

export class HudManager {
  private readonly unsubscribers: Array<() => void> = [];
  private hpFillEl!: HTMLDivElement;
  private hpTextEl!: HTMLDivElement;
  private buffsRowEl!: HTMLDivElement;
  private scoreEl!: HTMLDivElement;
  private locationEl!: HTMLDivElement;
  private chargesEl!: HTMLDivElement;
  private sequenceEl!: HTMLDivElement;
  private tempoLabelEl!: HTMLElement;
  private tempoFillEl!: HTMLDivElement;
  private lastCastEl!: HTMLDivElement;
  private handAlertEl!: HTMLDivElement;
  private minimapCanvasEl!: HTMLCanvasElement;
  private floorKeyEl!: HTMLDivElement;
  private exploreControlsEl!: HTMLDivElement;
  private disarmBtnEl!: HTMLButtonElement;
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
            ${seal.name.toUpperCase()}
          </div>
          <div class="spell-gesture">${seal.gestureLabel}</div>
        </div>
      `;
    }).join('');

    this.root.innerHTML = `
      <div class="hud-top">
        <div class="hud-card hud-hp-card">
          <div class="hud-title">Vitalidade do Mago</div>
          <div class="hp-bar-wrap">
            <div id="hud-hp-fill" class="hp-bar-fill" style="width: 100%"></div>
          </div>
          <div class="hp-meta-row">
            <div id="hud-hp-text" class="hp-text">100 / 100</div>
            <div id="hud-buffs-row" class="hud-buffs-row"></div>
          </div>
        </div>

        <div class="hud-card hud-stats">
          <div>
            <div class="hud-title">Masmorra</div>
            <div id="hud-location" class="stat-value">ANDAR 1/3 · ESTUFA</div>
          </div>
          <div>
            <div class="hud-title">Lançamentos</div>
            <div id="hud-charges" class="stat-value charges-squares">■ ■ ■ ■</div>
          </div>
          <div>
            <div class="hud-title">Pontuação</div>
            <div id="hud-score" class="stat-value">0</div>
          </div>
        </div>
      </div>

      <aside class="hud-card hud-map-panel" aria-label="Mapa da masmorra">
        <div class="hud-title">Mapa do Andar</div>
        <canvas id="hud-minimap" class="hud-minimap" width="154" height="154" title="Mapa do andar"></canvas>
        <div id="hud-floor-key" class="floor-key-badge key-missing">Chave Arcana: Pendente</div>
        <div class="map-legend">
          <div class="map-legend-item"><span class="legend-dot player"></span><span>Você</span></div>
          <div class="map-legend-item"><span class="legend-dot monster"></span><span>Monstros</span></div>
          <div class="map-legend-item"><span class="legend-dot key"></span><span>Chave / Portão</span></div>
          <div class="map-legend-item"><span class="legend-dot boss"></span><span>Guardião</span></div>
          <div class="map-legend-item"><span class="legend-dot portal"></span><span>Portal</span></div>
          <div class="map-legend-item"><span class="legend-dot item"></span><span>Itens / Altar</span></div>
          <div class="map-legend-item"><span class="legend-dot trap"></span><span>Armadilha</span></div>
        </div>
      </aside>

      <div id="hud-hand-alert" class="hand-alert">
        Mão fora de alcance — posicione sua mão diante da webcam
      </div>

      <div id="hud-explore-controls" class="explore-controls hidden">
        <button type="button" id="btn-disarm-trap" class="explore-btn explore-disarm-btn hidden" data-explore="disarm" title="Dissipar Armadilha (F / Espaço / ✊ Punho)">✦ Dissipar (F / ✊)</button>
        <button type="button" class="explore-btn" data-explore="turn_left" title="Girar à esquerda (A / ←)">↺</button>
        <button type="button" class="explore-btn" data-explore="forward" title="Avançar (W / ↑)">↑</button>
        <button type="button" class="explore-btn" data-explore="turn_right" title="Girar à direita (D / →)">↻</button>
        <button type="button" class="explore-btn" data-explore="backward" title="Recuar (S / ↓)">↓</button>
      </div>

      <div class="hud-bottom">
        <div class="hud-card craft-bar-full">
          <div class="craft-left">
            <div class="craft-head">
              <span class="hud-title">Criação de Magia</span>
              <strong id="hud-tempo-label" class="tempo-label">—</strong>
            </div>
            <div class="craft-main-row">
              <div id="hud-sequence" class="craft-sequence"></div>
              <div class="craft-copy">
                <div id="hud-last-cast" class="last-cast">Use W/A/S/D ou Setas para explorar.</div>
                <div class="craft-subhint">Exploração: WASD / F ou ✊ dissipa armadilha · Combate: Selos + Mão aberta</div>
                <div class="tempo-track"><div id="hud-tempo-fill" class="tempo-fill"></div></div>
              </div>
            </div>
          </div>
          <div class="spell-bar">${sealSlotsMarkup}</div>
        </div>
      </div>
    `;

    this.hpFillEl = this.root.querySelector('#hud-hp-fill') as HTMLDivElement;
    this.hpTextEl = this.root.querySelector('#hud-hp-text') as HTMLDivElement;
    this.buffsRowEl = this.root.querySelector('#hud-buffs-row') as HTMLDivElement;
    this.scoreEl = this.root.querySelector('#hud-score') as HTMLDivElement;
    this.locationEl = this.root.querySelector('#hud-location') as HTMLDivElement;
    this.chargesEl = this.root.querySelector('#hud-charges') as HTMLDivElement;
    this.sequenceEl = this.root.querySelector('#hud-sequence') as HTMLDivElement;
    this.tempoLabelEl = this.root.querySelector('#hud-tempo-label') as HTMLElement;
    this.tempoFillEl = this.root.querySelector('#hud-tempo-fill') as HTMLDivElement;
    this.lastCastEl = this.root.querySelector('#hud-last-cast') as HTMLDivElement;
    this.handAlertEl = this.root.querySelector('#hud-hand-alert') as HTMLDivElement;
    this.minimapCanvasEl = this.root.querySelector('#hud-minimap') as HTMLCanvasElement;
    this.floorKeyEl = this.root.querySelector('#hud-floor-key') as HTMLDivElement;
    this.exploreControlsEl = this.root.querySelector('#hud-explore-controls') as HTMLDivElement;
    this.disarmBtnEl = this.root.querySelector('#btn-disarm-trap') as HTMLButtonElement;

    this.exploreControlsEl.querySelectorAll<HTMLButtonElement>('[data-explore]').forEach((btn) => {
      btn.addEventListener('click', () => {
        const action = btn.dataset.explore as ExploreAction | undefined;
        if (action) {
          this.eventBus.emit('explore:action', action);
        }
      });
    });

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
        document.body.classList.remove('in-sanctuary', 'in-run-summary');
        document.body.classList.add('in-combat');
        this.root.classList.remove('hidden');
      }),
      this.eventBus.on('game:over', () => {
        document.body.classList.remove('in-combat');
        this.root.classList.add('hidden');
      }),
      this.eventBus.on('game:exit', () => {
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

    const buffPills: string[] = [];
    if (state.shield > 0) {
      buffPills.push(`<span class="buff-pill shield">Escudo +${state.shield}</span>`);
    }
    if (state.nextCombatDamageBonus > 0) {
      buffPills.push(
        `<span class="buff-pill empower">+${Math.round(state.nextCombatDamageBonus * 100)}% Dano</span>`,
      );
    }
    this.buffsRowEl.innerHTML = buffPills.join('');

    this.scoreEl.textContent = String(state.score);
    const biomeShort = BIOME_THEMES[getBiomeForFloor(state.floor)].shortName;
    const isExploring = state.turnPhase === 'exploring';
    this.exploreControlsEl.classList.toggle('hidden', !isExploring);
    this.disarmBtnEl.classList.toggle('hidden', !(isExploring && Boolean(state.minimap?.trapAhead)));
    this.locationEl.textContent =
      isExploring
        ? `ANDAR ${state.floor}/${state.totalFloors} · ${biomeShort}`
        : `ANDAR ${state.floor}/${state.totalFloors} · ${biomeShort} (${state.roomNumber}/${state.totalRoomsInFloor})`;

    this.chargesEl.textContent = Array.from({ length: state.maxCharges }, (_, i) =>
      i < state.chargesRemaining ? '■' : '□',
    ).join(' ');

    this.renderSequence(state);
    this.renderTempo(state);
    this.renderLastCast(state);
    this.renderFloorKeyStatus(state.minimap, state.floor, state.totalFloors);
    this.renderMinimap(state.minimap);

    const unlocked = new Set(state.unlockedSeals);
    for (const [element, slot] of this.sealSlots.entries()) {
      const seal = SEAL_DEFINITIONS[element];
      const isUnlocked = unlocked.has(element);
      slot.classList.toggle('locked', !isUnlocked);
      slot.classList.toggle('active', isUnlocked && state.activeGesture === seal.gesture);
      const gestureEl = slot.querySelector('.spell-gesture');
      if (gestureEl) {
        gestureEl.textContent = isUnlocked ? seal.gestureLabel : 'BLOQUEADO';
      }
    }
  }

  private renderSequence(state: GameStateSnapshot): void {
    const slots = Array.from({ length: 3 }, (_, index) => {
      const element = state.sealSequence[index];
      if (!element) return '<span class="rune-slot empty">+</span>';
      const seal = SEAL_DEFINITIONS[element];
      return `<span class="rune-slot filled" style="border-color: ${seal.cssColor}; color: ${seal.cssColor}">${seal.glyph}</span>`;
    });
    this.sequenceEl.innerHTML = slots.join('<span class="rune-arrow">&gt;</span>');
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
      this.lastCastEl.textContent =
        state.turnPhase === 'exploring'
          ? 'Use W/A/S/D ou Setas para caminhar pela masmorra.'
          : 'Monte selos e abra a mão para lançar.';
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

  private renderFloorKeyStatus(
    minimap: DungeonMinimapSnapshot | null,
    floor = 1,
    totalFloors = 3,
  ): void {
    if (!minimap) {
      this.floorKeyEl.textContent = 'Chave Arcana: Pendente';
      this.floorKeyEl.className = 'floor-key-badge key-missing';
      return;
    }

    if (minimap.bossDefeated) {
      this.floorKeyEl.textContent =
        floor >= totalFloors ? 'Portal da Vitória aberto' : 'Portal de Ascensão aberto';
      this.floorKeyEl.className = 'floor-key-badge portal-open';
    } else if (minimap.hasFloorKey) {
      this.floorKeyEl.textContent = 'Chave Arcana: Obtida';
      this.floorKeyEl.className = 'floor-key-badge key-found';
    } else {
      this.floorKeyEl.textContent = 'Chave Arcana: Pendente';
      this.floorKeyEl.className = 'floor-key-badge key-missing';
    }
  }

  private renderMinimap(minimap: DungeonMinimapSnapshot | null): void {
    const ctx = this.minimapCanvasEl.getContext('2d');
    if (!ctx) return;

    const w = this.minimapCanvasEl.width;
    const h = this.minimapCanvasEl.height;
    ctx.fillStyle = '#090711';
    ctx.fillRect(0, 0, w, h);

    if (!minimap) return;

    const cellSize = Math.floor(w / minimap.width);
    const offsetX = Math.floor((w - cellSize * minimap.width) / 2);
    const offsetY = Math.floor((h - cellSize * minimap.height) / 2);

    for (let y = 0; y < minimap.height; y++) {
      for (let x = 0; x < minimap.width; x++) {
        const isExplored = minimap.explored[y][x];
        // Fog of War real: células ainda não vistas permanecem ocultas na escuridão
        if (!isExplored) continue;

        const cell = minimap.cells[y][x];
        const cx = offsetX + x * cellSize;
        const cy = offsetY + y * cellSize;

        // Paredes secretas não abertas aparecem exatamente como parede comum no minimapa
        if (cell === 'wall' || cell === 'secret_wall') {
          ctx.fillStyle = '#1d1530';
          ctx.fillRect(cx + 1, cy + 1, cellSize - 2, cellSize - 2);
          continue;
        }

        // Piso caminhável explorado
        ctx.fillStyle = cell === 'start' ? '#463770' : '#564180';
        ctx.fillRect(cx + 1, cy + 1, cellSize - 2, cellSize - 2);

        const midX = cx + cellSize / 2;
        const midY = cy + cellSize / 2;

        if (cell === 'boss_door') {
          ctx.fillStyle = '#7e22ce';
          ctx.fillRect(cx + 2, cy + 3, cellSize - 4, cellSize - 6);
          ctx.strokeStyle = '#ffd54f';
          ctx.lineWidth = 1.5;
          ctx.strokeRect(cx + 2, cy + 3, cellSize - 4, cellSize - 6);
        } else if (cell === 'key') {
          const r = Math.max(3, cellSize * 0.34);
          ctx.fillStyle = '#fde047';
          ctx.beginPath();
          ctx.moveTo(midX, midY - r);
          ctx.lineTo(midX + r, midY);
          ctx.lineTo(midX, midY + r);
          ctx.lineTo(midX - r, midY);
          ctx.closePath();
          ctx.fill();
        } else if (cell === 'boss') {
          ctx.fillStyle = '#ef4444';
          ctx.fillRect(cx + 2, cy + 2, cellSize - 4, cellSize - 4);
          ctx.strokeStyle = '#ffd54f';
          ctx.lineWidth = 1.5;
          ctx.strokeRect(cx + 2, cy + 2, cellSize - 4, cellSize - 4);
        } else if (cell === 'exit') {
          ctx.fillStyle = '#68f2b8';
          ctx.fillRect(cx + 2, cy + 2, cellSize - 4, cellSize - 4);
          ctx.fillStyle = '#162847';
          ctx.fillRect(cx + 4, cy + 4, cellSize - 8, cellSize - 8);
          ctx.fillStyle = '#fef08a';
          ctx.fillRect(midX - 1.5, midY - 1.5, 3, 3);
        } else if (cell === 'encounter') {
          ctx.fillStyle = '#f97316';
          ctx.beginPath();
          ctx.arc(midX, midY, Math.max(3, cellSize * 0.28), 0, Math.PI * 2);
          ctx.fill();
        } else if (cell === 'shrine') {
          ctx.fillStyle = '#4ade80';
          ctx.fillRect(midX - 1.5, cy + 3, 3, cellSize - 6);
          ctx.fillRect(cx + 3, midY - 1.5, cellSize - 6, 3);
        } else if (cell === 'chest') {
          ctx.fillStyle = '#facc15';
          ctx.fillRect(cx + 3, cy + 3, cellSize - 6, cellSize - 6);
        } else if (cell === 'secret_cache') {
          ctx.fillStyle = '#68f2b8';
          ctx.fillRect(cx + 3, cy + 3, cellSize - 6, cellSize - 6);
          ctx.fillStyle = '#fde047';
          ctx.fillRect(midX - 1.5, midY - 1.5, 3, 3);
        } else if (cell === 'trap') {
          ctx.strokeStyle = '#f43f5e';
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(cx + 3, cy + 3);
          ctx.lineTo(cx + cellSize - 3, cy + cellSize - 3);
          ctx.moveTo(cx + cellSize - 3, cy + 3);
          ctx.lineTo(cx + 3, cy + cellSize - 3);
          ctx.stroke();
        }
      }
    }

    // Seta indicando posição e orientação do jogador
    const px = offsetX + minimap.playerX * cellSize + cellSize / 2;
    const py = offsetY + minimap.playerY * cellSize + cellSize / 2;
    const r = Math.max(3, cellSize * 0.36);

    ctx.fillStyle = '#fef08a';
    ctx.beginPath();
    if (minimap.direction === 'north') {
      ctx.moveTo(px, py - r);
      ctx.lineTo(px + r * 0.85, py + r * 0.75);
      ctx.lineTo(px - r * 0.85, py + r * 0.75);
    } else if (minimap.direction === 'south') {
      ctx.moveTo(px, py + r);
      ctx.lineTo(px + r * 0.85, py - r * 0.75);
      ctx.lineTo(px - r * 0.85, py - r * 0.75);
    } else if (minimap.direction === 'east') {
      ctx.moveTo(px + r, py);
      ctx.lineTo(px - r * 0.75, py + r * 0.85);
      ctx.lineTo(px - r * 0.75, py - r * 0.85);
    } else {
      ctx.moveTo(px - r, py);
      ctx.lineTo(px + r * 0.75, py + r * 0.85);
      ctx.lineTo(px + r * 0.75, py - r * 0.85);
    }
    ctx.closePath();
    ctx.fill();
  }

  public dispose(): void {
    for (const unsub of this.unsubscribers) {
      unsub();
    }
    this.unsubscribers.length = 0;
  }
}
