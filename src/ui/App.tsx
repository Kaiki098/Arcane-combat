import React, { useCallback, useEffect, useState } from 'react';
import { audioController } from '../engine/AudioController';
import { DungeonCanvas } from '../engine/DungeonCanvas';
import type { RunSummarySnapshot } from '../types/game';
import { CalibrationScreen } from './components/CalibrationScreen';
import { CombatHud } from './components/CombatHud';
import { EvolutionModal } from './components/EvolutionModal';
import { GrimoirePanel } from './components/GrimoirePanel';
import { PauseModal } from './components/PauseModal';
import { ProgressionScreen } from './components/ProgressionScreen';
import { RemotePairingModal } from './components/RemotePairingModal';
import { RunSummaryModal } from './components/RunSummaryModal';
import { SanctuaryNav } from './components/SanctuaryNav';
import { StartScreen } from './components/StartScreen';
import { WebcamPanel } from './components/WebcamPanel';
import { GameProvider, useGameServices } from './context/GameContext';
import type { GameServices, SanctuaryTab } from './context/GameContext';

const AppShell: React.FC = () => {
  const { eventBus, sessionController, visionService, remoteBridge } = useGameServices();
  const [mode, setMode] = useState<'sanctuary' | 'expedition'>('sanctuary');
  const [tab, setTab] = useState<SanctuaryTab>('home');
  const [isPaused, setIsPaused] = useState(false);
  const [showRemotePairing, setShowRemotePairing] = useState(false);
  const [runSummary, setRunSummary] = useState<RunSummarySnapshot | null>(null);
  const [showSummaryGrimoire, setShowSummaryGrimoire] = useState(false);

  useEffect(() => {
    document.body.classList.toggle('in-sanctuary', mode === 'sanctuary');
    document.body.classList.toggle('in-combat', mode === 'expedition');
  }, [mode]);

  useEffect(() => {
    const unsubOver = eventBus.on('game:over', (summary) => {
      setIsPaused(false);
      setShowSummaryGrimoire(false);
      setRunSummary(summary);
    });
    return () => {
      unsubOver();
    };
  }, [eventBus]);

  const startExpedition = useCallback(() => {
    audioController.ensurePlaying();
    if (!visionService.isRunning() && !remoteBridge.getStatus().peerConnected) {
      void visionService.start().catch(() => {});
    }
    setRunSummary(null);
    setShowSummaryGrimoire(false);
    setIsPaused(false);
    setMode('expedition');
    sessionController.startRun();
  }, [sessionController, visionService, remoteBridge]);

  const togglePause = useCallback(() => {
    if (mode !== 'expedition' || runSummary) return;
    setIsPaused((prev) => {
      const next = !prev;
      eventBus.emit('game:paused', next);
      return next;
    });
  }, [mode, runSummary, eventBus]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key.toLowerCase() === 'g' && mode === 'expedition' && !runSummary && !isPaused) {
        e.preventDefault();
        setShowSummaryGrimoire((prev) => {
          const next = !prev;
          eventBus.emit('game:paused', next);
          return next;
        });
        return;
      }

      if (e.key !== 'Escape') return;
      if (showRemotePairing) {
        e.preventDefault();
        setShowRemotePairing(false);
        return;
      }
      if (showSummaryGrimoire) {
        e.preventDefault();
        setShowSummaryGrimoire(false);
        if (!runSummary) {
          eventBus.emit('game:paused', false);
        }
        return;
      }
      if (mode === 'expedition' && !runSummary) {
        e.preventDefault();
        togglePause();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [mode, runSummary, isPaused, showRemotePairing, showSummaryGrimoire, togglePause, eventBus]);

  const handleAbandon = () => {
    setIsPaused(false);
    eventBus.emit('game:paused', false);
    sessionController.abandonRun();
  };

  const handleBackToSanctuary = () => {
    setRunSummary(null);
    setShowSummaryGrimoire(false);
    setIsPaused(false);
    setMode('sanctuary');
    setTab('home');
  };

  return (
    <div id="app" className="r3f-app-root">
      {mode === 'sanctuary' ? (
        <>
          <SanctuaryNav
            activeTab={tab}
            onSelectTab={setTab}
            onStartExpedition={startExpedition}
          />
          <main className="sanctuary-main">
            {tab === 'home' && (
              <StartScreen onNavigate={setTab} onStartExpedition={startExpedition} />
            )}
            {tab === 'calibration' && <CalibrationScreen onDone={startExpedition} />}
            {tab === 'grimoire' && <GrimoirePanel />}
            {tab === 'progression' && <ProgressionScreen />}
          </main>
        </>
      ) : (
        <div className="expedition-stage">
          <div className="dungeon-canvas-layer">
            <DungeonCanvas
              eventBus={eventBus}
              sessionController={sessionController}
              isPaused={isPaused || showSummaryGrimoire || Boolean(runSummary)}
            />
          </div>
          <CombatHud
            onOpenPause={togglePause}
            onOpenGrimoire={() => {
              eventBus.emit('game:paused', true);
              setShowSummaryGrimoire(true);
            }}
          />
          <EvolutionModal />
          <PauseModal
            isOpen={isPaused}
            onResume={togglePause}
            onRestart={startExpedition}
            onOpenCalibration={() => {
              setIsPaused(false);
              setMode('sanctuary');
              setTab('calibration');
            }}
            onOpenRemotePairing={() => {
              setShowRemotePairing(true);
            }}
            onAbandon={handleAbandon}
          />
          <RunSummaryModal
            summary={runSummary}
            shortcutsEnabled={!showSummaryGrimoire && !showRemotePairing}
            onRestart={startExpedition}
            onOpenGrimoire={() => setShowSummaryGrimoire(true)}
            onBackToSanctuary={handleBackToSanctuary}
          />
          {showSummaryGrimoire && (
            <div className="run-summary-grimoire-overlay" role="dialog" aria-label="Grimório">
              <div className="run-summary-grimoire-inner">
                <div className="run-summary-grimoire-topbar">
                  <button
                    type="button"
                    className="arcane-btn"
                    onClick={() => {
                      setShowSummaryGrimoire(false);
                      if (!runSummary) {
                        eventBus.emit('game:paused', false);
                      }
                    }}
                  >
                    {runSummary ? '[ESC] Voltar ao Resumo' : '[ESC / G] Voltar à Expedição'}
                  </button>
                </div>
                <GrimoirePanel />
              </div>
            </div>
          )}
        </div>
      )}

      <WebcamPanel onOpenRemotePairing={() => setShowRemotePairing(true)} />
      <RemotePairingModal isOpen={showRemotePairing} onClose={() => setShowRemotePairing(false)} />
    </div>
  );
};

export const App: React.FC<{ services: GameServices }> = ({ services }) => {
  return (
    <GameProvider services={services}>
      <AppShell />
    </GameProvider>
  );
};
