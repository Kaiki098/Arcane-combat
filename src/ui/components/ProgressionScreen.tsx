import React, { useEffect, useState } from 'react';
import { SEAL_DEFINITIONS } from '../../config/seals';
import { DUNGEON_CONFIG } from '../../systems/DungeonSystem';
import { useGameServices } from '../context/GameContext';

export const ProgressionScreen: React.FC = () => {
  const { profile, grimoire, eventBus } = useGameServices();
  const [snap, setSnap] = useState(() => profile.getSnapshot());
  const [discoveredCount, setDiscoveredCount] = useState(() => grimoire.getDiscoveredCount());

  useEffect(() => {
    const sync = () => {
      setSnap(profile.getSnapshot());
      setDiscoveredCount(grimoire.getDiscoveredCount());
    };
    sync();
    const unsubProf = eventBus.on('profile:changed', sync);
    const unsubGrim = eventBus.on('grimoire:changed', sync);
    return () => {
      unsubProf();
      unsubGrim();
    };
  }, [profile, grimoire, eventBus]);

  const { levelInfo, challenges } = snap;
  const xpPct = Math.max(0, Math.min(100, Math.round(levelInfo.progressFraction * 100)));

  const challengeItems = [
    {
      id: 'fast',
      title: 'Conjurador Veloz',
      desc: 'Execute conjurações rápidas em combate',
      current: Math.min(challenges.fastCasts.current, challenges.fastCasts.target),
      target: challenges.fastCasts.target,
      rewardXp: challenges.fastCasts.rewardXp,
      completed: challenges.fastCasts.completed,
    },
    {
      id: 'recipes',
      title: 'Erudito do Grimório',
      desc: 'Descubra receitas arcanas únicas',
      current: Math.min(discoveredCount, challenges.recipes.target),
      target: challenges.recipes.target,
      rewardXp: challenges.recipes.rewardXp,
      completed: challenges.recipes.completed,
    },
    {
      id: 'victory',
      title: 'Conquistador da Torre',
      desc: `Conclua todos os ${DUNGEON_CONFIG.TOTAL_FLOORS} andares`,
      current: Math.min(challenges.towerVictory.current, challenges.towerVictory.target),
      target: challenges.towerVictory.target,
      rewardXp: challenges.towerVictory.rewardXp,
      completed: challenges.towerVictory.completed,
    },
  ];

  return (
    <section className="sanctuary-screen progression-screen">
      <div className="sanctuary-hero-card">
        <div className="grimoire-header">
          <div>
            <span className="webcam-title">PROGRESSÃO DO ARCANISTA</span>
            <h2 className="progression-level-title">{levelInfo.title}</h2>
          </div>
          <span className="sanctuary-level-pill">
            Nível {levelInfo.level} · {levelInfo.xpInLevel}/{levelInfo.xpForNextLevel} XP
          </span>
        </div>

        <div className="calibration-progress-track" title={`Progresso para o Nível ${levelInfo.nextLevel}`}>
          <div className="calibration-progress-fill" style={{ width: `${xpPct}%` }} />
        </div>

        <div className="progression-stats-grid">
          <div className="prog-stat-card">
            <small>Expedições</small>
            <strong>{snap.runs}</strong>
          </div>
          <div className="prog-stat-card">
            <small>Vitórias</small>
            <strong>{snap.victories}</strong>
          </div>
          <div className="prog-stat-card">
            <small>Melhor Andar</small>
            <strong>
              {snap.bestFloor}/{DUNGEON_CONFIG.TOTAL_FLOORS}
            </strong>
          </div>
          <div className="prog-stat-card">
            <small>Receitas</small>
            <strong>
              {discoveredCount}/{grimoire.getTotalCount()}
            </strong>
          </div>
          <div className="prog-stat-card">
            <small>Conjurações Rápidas</small>
            <strong>{snap.fastCasts}</strong>
          </div>
        </div>

        <div className="progression-elements">
          {(['fire', 'ice', 'lightning'] as const).map((el) => {
            const def = SEAL_DEFINITIONS[el];
            const unlocked = snap.unlockedElements.includes(el);
            return (
              <span
                key={el}
                className="grimoire-seal-chip"
                style={{
                  borderColor: unlocked ? def.cssColor : '#475569',
                  opacity: unlocked ? 1 : 0.45,
                }}
              >
                {def.glyph} {def.name} {unlocked ? '✓' : '(Bloqueado)'}
              </span>
            );
          })}
        </div>

        <div className="progression-challenges-section">
          <h3 className="hud-title">Desafios do Arcanista</h3>
          <div className="progression-challenges-grid">
            {challengeItems.map((item) => {
              const pct = Math.round((item.current / item.target) * 100);
              return (
                <div
                  key={item.id}
                  className={`prog-challenge-card ${item.completed ? 'is-completed' : ''}`}
                >
                  <div className="prog-challenge-head">
                    <strong>{item.title}</strong>
                    <span className="sanctuary-level-pill">
                      {item.completed ? 'Concluído ✓' : `+${item.rewardXp} XP`}
                    </span>
                  </div>
                  <p className="grimoire-desc">{item.desc}</p>
                  <div className="prog-challenge-foot">
                    <span>
                      {item.current}/{item.target}
                    </span>
                    <div className="calibration-progress-track">
                      <div className="calibration-progress-fill" style={{ width: `${pct}%` }} />
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
};
