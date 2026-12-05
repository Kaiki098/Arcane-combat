import React, { useState } from 'react';
import { useGameServices } from '../context/GameContext';

interface PauseModalProps {
  isOpen: boolean;
  onResume: () => void;
  onRestart: () => void;
  onOpenCalibration: () => void;
  onOpenRemotePairing: () => void;
  onAbandon: () => void;
}

export const PauseModal: React.FC<PauseModalProps> = ({
  isOpen,
  onResume,
  onRestart,
  onOpenCalibration,
  onOpenRemotePairing,
  onAbandon,
}) => {
  const { visionService } = useGameServices();
  const [clahe, setClahe] = useState(() => visionService.isClaheEnabled());
  const [camActive, setCamActive] = useState(() => visionService.isRunning());

  if (!isOpen) return null;

  const toggleClahe = () => {
    const next = !visionService.isClaheEnabled();
    visionService.setClaheEnabled(next);
    setClahe(next);
  };

  const toggleCam = async () => {
    if (visionService.isRunning()) {
      visionService.stop();
      setCamActive(false);
    } else {
      await visionService.start().catch(() => {});
      setCamActive(visionService.isRunning());
    }
  };

  return (
    <aside className="pause-menu-panel" role="dialog" aria-label="Menu do Jogo">
      <div className="pause-menu-card">
        <div className="grimoire-header">
          <span className="webcam-title">MENU DA EXPEDIÇÃO</span>
        </div>
        <p className="pause-menu-sub">Configurações de Visão e Controle de Partida</p>

        <div className="pause-menu-section">
          <button
            type="button"
            className={`arcane-btn ${clahe ? 'active' : ''}`}
            onClick={toggleClahe}
          >
            Filtro CLAHE (OpenCV): {clahe ? 'ON' : 'OFF'}
          </button>
          <button type="button" className="arcane-btn" onClick={toggleCam}>
            {camActive ? 'Desligar Webcam' : 'Ligar Webcam'}
          </button>
          <button type="button" className="arcane-btn" onClick={onOpenCalibration}>
            Recalibrar Gestos
          </button>
          <button type="button" className="arcane-btn" onClick={onOpenRemotePairing}>
            Usar Celular (QR Code)
          </button>
        </div>

        <div className="pause-menu-divider" />

        <div className="pause-menu-section">
          <button type="button" className="sanctuary-cta pause-menu-cta" onClick={onResume}>
            CONTINUAR EXPEDIÇÃO
          </button>
          <button type="button" className="arcane-btn" onClick={onRestart}>
            Reiniciar Expedição
          </button>
          <button type="button" className="arcane-btn danger" onClick={onAbandon}>
            Abandonar Expedição
          </button>
        </div>
      </div>
    </aside>
  );
};
