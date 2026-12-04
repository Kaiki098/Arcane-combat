import React, { useEffect, useState } from 'react';
import { SEAL_DEFINITIONS } from '../../config/seals';
import { useGameServices } from '../context/GameContext';
import type { SanctuaryTab } from '../context/GameContext';

interface StartScreenProps {
  onNavigate: (tab: SanctuaryTab) => void;
  onStartExpedition: () => void;
}

export const StartScreen: React.FC<StartScreenProps> = ({
  onNavigate,
  onStartExpedition,
}) => {
  const { grimoire, profile, eventBus } = useGameServices();
  const [discoveredCount, setDiscoveredCount] = useState(() => grimoire.getDiscoveredCount());
  const totalCount = grimoire.getTotalCount();
  const [stats, setStats] = useState(() => profile.getSnapshot());

  useEffect(() => {
    const unsubGrim = eventBus.on('grimoire:changed', () => {
      setDiscoveredCount(grimoire.getDiscoveredCount());
    });
    const unsubProf = eventBus.on('profile:changed', () => {
      setStats(profile.getSnapshot());
    });
    return () => {
      unsubGrim();
      unsubProf();
    };
  }, [grimoire, profile, eventBus]);

  return (
    <section className="sanctuary-screen start-screen">
      <div className="sanctuary-hero-card">
        <span className="sanctuary-badge">VISÃO COMPUTACIONAL · 2.5D REACT THREE FIBER</span>
        <h1 className="sanctuary-title">A TORRE DO DESATINO</h1>
        <p className="sanctuary-lead">
          Conjure selos elementais com as mãos diante da webcam, combine receitas arcanas em
          ritmo rápido e enfrente os guardiões de cada bioma em corredores 2.5D.
        </p>

        <div className="start-seals-grid">
          {(['fire', 'ice', 'lightning'] as const).map((el) => {
            const def = SEAL_DEFINITIONS[el];
            return (
              <div
                key={el}
                className="start-seal-pill"
                style={{ borderColor: def.cssColor }}
              >
                <span className="seal-glyph">{def.glyph}</span>
                <div>
                  <strong>{def.name}</strong>
                  <small>{def.gestureLabel}</small>
                </div>
              </div>
            );
          })}
        </div>

        <div className="start-actions-row">
          <button type="button" className="sanctuary-cta" onClick={onStartExpedition}>
            INICIAR EXPEDIÇÃO
          </button>
          <button
            type="button"
            className="arcane-btn"
            onClick={() => onNavigate('calibration')}
          >
            Calibrar Gestos
          </button>
          <button
            type="button"
            className="arcane-btn"
            onClick={() => onNavigate('grimoire')}
          >
            Grimório ({discoveredCount}/{totalCount})
          </button>
        </div>

        <div className="start-stats-strip">
          <span>Melhor Andar: <strong>{stats.bestFloor}</strong></span>
          <span>Vitórias: <strong>{stats.victories}</strong></span>
          <span>Partidas: <strong>{stats.runs}</strong></span>
        </div>
      </div>
    </section>
  );
};
