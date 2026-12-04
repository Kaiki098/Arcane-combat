import React, { useEffect, useRef, useState } from 'react';
import { BIOME_THEMES, getBiomeForFloor } from '../../config/biomes';
import { SEAL_DEFINITIONS, SEAL_ORDER } from '../../config/seals';
import type { SessionBannerEvent, SessionFxEvent, SessionToastEvent } from '../../types/events';
import type { DungeonCellType, Effectiveness, ExploreAction, SpellElement } from '../../types/game';
import { useGameServices } from '../context/GameContext';
import { useGameSnapshot } from '../hooks/useEventBus';

const BASE = import.meta.env.BASE_URL ?? '/';
const TEMPO_METER_SLOW_MS = 1200;

interface FloatingDamagePopup {
  id: number;
  damage: number;
  label: string;
  effectiveness: Effectiveness;
  isCritical: boolean;
}

interface ArcaneBeamEffect {
  id: number;
  color: string;
}

const CELL_COLORS: Record<DungeonCellType, string> = {
  wall: '#1e1b2e',
  floor: '#3b3355',
  start: '#4c3f75',
  encounter: '#dc2626',
  shrine: '#38bdf8',
  chest: '#f59e0b',
  key: '#fde047',
  boss_door: '#9333ea',
  boss: '#991b1b',
  exit: '#10b981',
  secret_wall: '#2e2545',
  secret_cache: '#2dd4bf',
  trap: '#f97316',
};

const MAP_LEGEND: ReadonlyArray<{ label: string; color: string }> = [
  { label: 'Você', color: '#f8cd72' },
  { label: 'Monstros', color: '#dc2626' },
  { label: 'Chave/Portão', color: '#fde047' },
  { label: 'Guardião', color: '#991b1b' },
  { label: 'Portal', color: '#10b981' },
  { label: 'Itens/Altar', color: '#38bdf8' },
  { label: 'Armadilha', color: '#f97316' },
];

function formatCharges(remaining: number, max: number): string {
  return Array.from({ length: max }, (_, idx) => (idx < remaining ? '■' : '□')).join(' ');
}

export const CombatHud: React.FC<{ onOpenPause: () => void; onOpenGrimoire: () => void }> = ({
  onOpenPause,
  onOpenGrimoire,
}) => {
  const { eventBus, gameState } = useGameServices();
  const snap = useGameSnapshot(eventBus, gameState);

  const [banner, setBanner] = useState<SessionBannerEvent | null>(null);
  const [toast, setToast] = useState<SessionToastEvent | null>(null);
  const [flashing, setFlashing] = useState(false);
  const [handDetected, setHandDetected] = useState(true);
  const [staffElement, setStaffElement] = useState<SpellElement | null>(null);
  const [staffRecoil, setStaffRecoil] = useState(false);
  const [beam, setBeam] = useState<ArcaneBeamEffect | null>(null);
  const [popups, setPopups] = useState<FloatingDamagePopup[]>([]);

  const prevHandRef = useRef(true);
  const fxSeqRef = useRef(0);

  useEffect(() => {
    let bannerTimer: ReturnType<typeof setTimeout> | null = null;
    let toastTimer: ReturnType<typeof setTimeout> | null = null;
    let flashTimer: ReturnType<typeof setTimeout> | null = null;
    let beamTimer: ReturnType<typeof setTimeout> | null = null;
    let recoilTimer: ReturnType<typeof setTimeout> | null = null;
    const popupTimers = new Set<ReturnType<typeof setTimeout>>();

    const unsubBanner = eventBus.on('session:banner', (evt) => {
      setBanner(evt);
      if (bannerTimer) clearTimeout(bannerTimer);
      bannerTimer = setTimeout(() => setBanner(null), 2600);
    });

    const unsubToast = eventBus.on('session:toast', (evt) => {
      setToast(evt);
      if (toastTimer) clearTimeout(toastTimer);
      toastTimer = setTimeout(() => setToast(null), 1800);
    });

    const unsubVision = eventBus.on('vision:frame', (vision) => {
      if (vision.handDetected !== prevHandRef.current) {
        prevHandRef.current = vision.handDetected;
        setHandDetected(vision.handDetected);
      }
    });

    const unsubFx = eventBus.on('session:fx', (fx: SessionFxEvent) => {
      if (fx.kind === 'damage_flash') {
        setFlashing(true);
        if (flashTimer) clearTimeout(flashTimer);
        flashTimer = setTimeout(() => setFlashing(false), 220);
      } else if (fx.kind === 'staff_pulse') {
        setStaffElement(fx.element);
      } else if (fx.kind === 'beam') {
        fxSeqRef.current += 1;
        const color = `#${fx.colorHex.toString(16).padStart(6, '0')}`;
        setBeam({ id: fxSeqRef.current, color });
        setStaffRecoil(true);
        if (beamTimer) clearTimeout(beamTimer);
        if (recoilTimer) clearTimeout(recoilTimer);
        beamTimer = setTimeout(() => setBeam(null), 260);
        recoilTimer = setTimeout(() => setStaffRecoil(false), 180);
      } else if (fx.kind === 'floating_damage') {
        fxSeqRef.current += 1;
        const id = fxSeqRef.current;
        setPopups((prev) => [
          ...prev.slice(-4),
          {
            id,
            damage: fx.damage,
            label: fx.label,
            effectiveness: fx.effectiveness,
            isCritical: fx.isCritical,
          },
        ]);
        const t = setTimeout(() => {
          popupTimers.delete(t);
          setPopups((prev) => prev.filter((p) => p.id !== id));
        }, 950);
        popupTimers.add(t);
      }
    });

    return () => {
      unsubBanner();
      unsubToast();
      unsubVision();
      unsubFx();
      if (bannerTimer) clearTimeout(bannerTimer);
      if (toastTimer) clearTimeout(toastTimer);
      if (flashTimer) clearTimeout(flashTimer);
      if (beamTimer) clearTimeout(beamTimer);
      if (recoilTimer) clearTimeout(recoilTimer);
      for (const t of popupTimers) clearTimeout(t);
    };
  }, [eventBus]);

  const sendExplore = (action: ExploreAction) => {
    eventBus.emit('explore:action', action);
  };

  const hpPct = Math.max(0, Math.min(100, Math.round((snap.hp / snap.maxHp) * 100)));
  const biomeTheme = BIOME_THEMES[getBiomeForFloor(snap.floor)];
  const staffOrbColor = staffElement ? SEAL_DEFINITIONS[staffElement].cssColor : '#a78bfa';

  const tempoWindowMs = Math.max(1, snap.sealSequence.length) * TEMPO_METER_SLOW_MS;
  const tempoPct = snap.tempo
    ? Math.max(8, Math.min(100, Math.round((1 - snap.tempo.elapsedMs / tempoWindowMs) * 100)))
    : 0;

  return (
    <div className="hud-root">
      {flashing && <div className="hud-damage-flash" />}

      {beam && (
        <div
          key={beam.id}
          className="hud-arcane-beam"
          style={{
            background: `linear-gradient(315deg, ${beam.color}, transparent 75%)`,
            boxShadow: `0 0 28px ${beam.color}`,
          }}
        />
      )}

      {popups.length > 0 && (
        <div className="hud-floating-damage-layer" aria-live="polite">
          {popups.map((popup) => (
            <div
              key={popup.id}
              className={`hud-damage-popup eff-${popup.effectiveness} ${popup.isCritical ? 'is-crit' : ''}`}
            >
              {popup.damage > 0 && <span className="hud-damage-num">-{popup.damage}</span>}
              {popup.label && <span className="hud-damage-label">{popup.label}</span>}
            </div>
          ))}
        </div>
      )}

      {/* Cajado em 1ª pessoa */}
      <div className={`hud-first-person-staff ${staffRecoil ? 'is-recoiling' : ''}`}>
        <div
          className="hud-staff-orb"
          style={{
            backgroundColor: staffOrbColor,
            boxShadow: `0 0 22px ${staffOrbColor}`,
          }}
        />
        <img
          src={`${BASE}assets/dungeon/staff.png`}
          alt="Cajado Arcano"
          className="hud-staff-img"
        />
      </div>

      <header className="combat-topbar">
        <div className="sanctuary-brand">ARCANE COMBAT</div>
        <div className="sanctuary-subtitle-top">
          ANDAR {snap.floor}/{snap.totalFloors} · {biomeTheme.shortName} · SALA {snap.roomNumber}/
          {snap.totalRoomsInFloor}
        </div>
        <div className="combat-topbar-actions">
          <button type="button" className="arcane-btn combat-menu-btn" onClick={onOpenGrimoire}>
            G &nbsp; GRIMÓRIO
          </button>
          <button type="button" className="arcane-btn combat-menu-btn" onClick={onOpenPause}>
            ESC &nbsp; MENU
          </button>
        </div>
      </header>

      {banner && (
        <div key={banner.id} className="hud-banner">
          {banner.text.split('\n').map((line, idx) => (
            <div key={idx}>{line}</div>
          ))}
        </div>
      )}

      {toast && (
        <div key={toast.id} className="hud-toast" style={{ color: toast.color }}>
          {toast.text}
        </div>
      )}

      {snap.turnPhase === 'player_turn' && !handDetected && (
        <div className="hud-hand-alert">
          Mão fora de alcance — posicione sua mão diante da webcam
        </div>
      )}

      {/* Status do jogador */}
      <div className="hud-status-card">
        <div className="hud-hp-row">
          <span>HP {snap.hp}/{snap.maxHp}</span>
          <div className="hud-buffs-inline">
            {snap.shield > 0 && <span className="hud-shield">Escudo +{snap.shield}</span>}
            {snap.nextCombatDamageBonus > 0 && (
              <span className="hud-empower">
                Sobrecarga +{Math.round(snap.nextCombatDamageBonus * 100)}%
              </span>
            )}
          </div>
        </div>
        <div className="hud-hp-track">
          <div className="hud-hp-fill" style={{ width: `${hpPct}%` }} />
        </div>
        <div className="hud-meta-row">
          <span>Pontos: <strong>{snap.score}</strong></span>
          <span title="Lançamentos no turno">
            Cargas: <strong>{formatCharges(snap.chargesRemaining, snap.maxCharges)}</strong>
          </span>
        </div>
        {snap.lastCast && (
          <div className={`hud-last-cast ${snap.lastCast.fizzled ? 'is-fizzle' : ''}`}>
            Última: <strong>{snap.lastCast.name}</strong> ({snap.lastCast.tierLabel})
          </div>
        )}
      </div>

      {/* Barra inferior de selos e ritmo em combate */}
      {snap.turnPhase === 'player_turn' && (
        <div className="hud-seals-bar">
          <div className="hud-seal-roster">
            {SEAL_ORDER.map((el) => {
              const def = SEAL_DEFINITIONS[el];
              const unlocked = snap.unlockedSeals.includes(el);
              return (
                <span
                  key={el}
                  className={`hud-seal-slot ${unlocked ? 'is-unlocked' : 'is-locked'}`}
                  style={{ borderColor: unlocked ? def.cssColor : '#475569' }}
                  title={unlocked ? `${def.name}: ${def.gestureLabel}` : `${def.name} (Bloqueado)`}
                >
                  {def.glyph} {def.name}
                </span>
              );
            })}
          </div>

          {snap.sealSequence.length === 0 ? (
            <span className="hud-seals-hint">
              Monte uma sequência de selos · 🖐️ Mão aberta lança · ✊ Punho reinicia
            </span>
          ) : (
            <div className="hud-craft-live">
              <div className="hud-seals-active">
                {snap.sealSequence.map((el, i) => {
                  const def = SEAL_DEFINITIONS[el];
                  return (
                    <span
                      key={`${el}-${i}`}
                      className="hud-seal-orb"
                      style={{ borderColor: def.cssColor, color: def.cssColor }}
                    >
                      {def.glyph} {def.name}
                    </span>
                  );
                })}
                {snap.tempo && (
                  <span className="hud-tempo-badge">
                    {snap.tempo.label} ×{snap.tempo.multiplier.toFixed(1)}
                  </span>
                )}
              </div>
              {snap.tempo && (
                <div className="hud-tempo-track">
                  <div className="hud-tempo-fill" style={{ width: `${tempoPct}%` }} />
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* Minimapa, Chave Arcana, Legenda e Controles de Exploração */}
      {snap.minimap && (
        <aside className="hud-minimap-card">
          <div
            className="hud-minimap-grid"
            style={{
              gridTemplateColumns: `repeat(${snap.minimap.width}, 10px)`,
            }}
          >
            {snap.minimap.cells.map((row, y) =>
              row.map((cell, x) => {
                const isPlayer = snap.minimap?.playerX === x && snap.minimap?.playerY === y;
                const explored = snap.minimap?.explored[y]?.[x];
                return (
                  <div
                    key={`${x}-${y}`}
                    className={`hud-minimap-cell ${isPlayer ? 'is-player' : ''}`}
                    style={{
                      backgroundColor: isPlayer
                        ? '#f8cd72'
                        : explored
                          ? CELL_COLORS[cell]
                          : '#09090d',
                    }}
                  />
                );
              }),
            )}
          </div>

          <div
            className={`hud-floor-key-badge ${snap.minimap.hasFloorKey ? 'has-key' : 'key-missing'}`}
          >
            Chave Arcana: {snap.minimap.hasFloorKey ? 'Obtida' : 'Pendente'}
          </div>

          <div className="hud-map-legend">
            {MAP_LEGEND.map((item) => (
              <span key={item.label} className="hud-legend-item">
                <i style={{ backgroundColor: item.color }} />
                {item.label}
              </span>
            ))}
          </div>

          {snap.turnPhase === 'exploring' && (
            <>
              {snap.minimap.trapAhead && (
                <button
                  type="button"
                  className="arcane-btn hud-disarm-btn"
                  onClick={() => sendExplore('disarm')}
                  title="Dissipar Armadilha (F / Espaço / ✊ Punho)"
                >
                  ✦ Dissipar (F / ✊)
                </button>
              )}
              <div className="hud-dpad">
                <button type="button" className="arcane-btn" onClick={() => sendExplore('turn_left')}>
                  ↶
                </button>
                <button type="button" className="arcane-btn" onClick={() => sendExplore('forward')}>
                  ↑
                </button>
                <button type="button" className="arcane-btn" onClick={() => sendExplore('turn_right')}>
                  ↷
                </button>
                <button type="button" className="arcane-btn" onClick={() => sendExplore('strafe_left')}>
                  ←
                </button>
                <button type="button" className="arcane-btn" onClick={() => sendExplore('backward')}>
                  ↓
                </button>
                <button type="button" className="arcane-btn" onClick={() => sendExplore('strafe_right')}>
                  →
                </button>
              </div>
            </>
          )}
        </aside>
      )}
    </div>
  );
};
