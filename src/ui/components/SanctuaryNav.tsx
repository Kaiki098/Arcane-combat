import React, { useEffect, useState } from 'react';
import { useGameServices } from '../context/GameContext';
import type { SanctuaryTab } from '../context/GameContext';

interface SanctuaryNavProps {
  activeTab: SanctuaryTab;
  onSelectTab: (tab: SanctuaryTab) => void;
  onStartExpedition: () => void;
}

export const SanctuaryNav: React.FC<SanctuaryNavProps> = ({
  activeTab,
  onSelectTab,
  onStartExpedition,
}) => {
  const { profile, eventBus } = useGameServices();
  const [levelInfo, setLevelInfo] = useState(() => profile.getLevelInfo());

  useEffect(() => {
    setLevelInfo(profile.getLevelInfo());
    return eventBus.on('profile:changed', () => {
      setLevelInfo(profile.getLevelInfo());
    });
  }, [profile, eventBus]);

  const navButton = (tab: SanctuaryTab, label: string) => (
    <button
      key={tab}
      type="button"
      className={`arcane-btn ${activeTab === tab ? 'active' : ''}`}
      onClick={() => onSelectTab(tab)}
    >
      {label}
    </button>
  );

  return (
    <header className="sanctuary-topbar">
      <div className="sanctuary-brand">ARCANE COMBAT</div>
      <nav className="sanctuary-nav-tabs" aria-label="Navegação do Santuário">
        {navButton('home', 'Início')}
        {navButton('calibration', 'Calibração')}
        {navButton('grimoire', 'Grimório')}
        {navButton('progression', 'Progressão')}
      </nav>
      <div className="sanctuary-topbar-right">
        <span className="sanctuary-level-pill">
          Nv. {levelInfo.level} · {levelInfo.totalXp} XP
        </span>
        <button
          type="button"
          className="sanctuary-cta sanctuary-cta-sm"
          onClick={onStartExpedition}
        >
          ENTRAR NA TORRE
        </button>
      </div>
    </header>
  );
};
