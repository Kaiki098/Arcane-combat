import React from 'react';
import { createRoot } from 'react-dom/client';
import { RemoteHostBridge } from './network/RemoteHostBridge';
import { normalizeRoomCode } from './network/RemoteProtocol';
import { WebRtcSignalingTransport } from './network/WebRtcSignalingTransport';
import { EventBus } from './systems/EventBus';
import { GameState } from './systems/GameState';
import { GrimoireStore } from './systems/GrimoireStore';
import { ProfileStore } from './systems/ProfileStore';
import { ProgressionSystem } from './systems/ProgressionSystem';
import { RunSessionController } from './systems/RunSessionController';
import { BrowserStorage } from './ui/BrowserStorage';
import { CameraManager } from './vision/CameraManager';
import { GestureRecognizer } from './vision/GestureRecognizer';
import { HandTracker } from './vision/HandTracker';
import { OpenCvProcessor } from './vision/OpenCvProcessor';
import { VisionOverlay } from './vision/VisionOverlay';
import { VisionService } from './vision/VisionService';
import './styles/main.css';

async function bootstrap(): Promise<void> {
  const rootEl = document.getElementById('root');
  if (!rootEl) {
    throw new Error('Elemento #root não encontrado no index.html');
  }

  const params = new URLSearchParams(window.location.search);
  const controllerParam = params.get('controller');
  if (controllerParam !== null) {
    const { MobileControllerApp } = await import('./ui/controller/MobileControllerApp');
    const roomCode = normalizeRoomCode(controllerParam) ?? 'ARCANE';
    createRoot(rootEl).render(
      <React.StrictMode>
        <MobileControllerApp initialRoomCode={roomCode} />
      </React.StrictMode>,
    );
    return;
  }

  const { App } = await import('./ui/App');
  const storage = new BrowserStorage();
  const eventBus = new EventBus();
  const gameState = new GameState();
  const grimoire = new GrimoireStore(storage);
  const profile = new ProfileStore(storage);
  const progression = new ProgressionSystem();

  const overlayCanvas = document.createElement('canvas');
  overlayCanvas.width = 240;
  overlayCanvas.height = 180;

  const visionService = new VisionService({
    camera: new CameraManager(),
    processor: new OpenCvProcessor(),
    tracker: new HandTracker(),
    recognizer: new GestureRecognizer(),
    overlay: new VisionOverlay(overlayCanvas),
    eventBus,
  });

  const sessionController = new RunSessionController({
    eventBus,
    gameState,
    grimoire,
    profile,
    progression,
  });

  const remoteBridge = new RemoteHostBridge(
    new WebRtcSignalingTransport(),
    eventBus,
    visionService,
  );

  createRoot(rootEl).render(
    <React.StrictMode>
      <App
        services={{
          eventBus,
          gameState,
          grimoire,
          profile,
          progression,
          visionService,
          sessionController,
          remoteBridge,
          overlayCanvas,
        }}
      />
    </React.StrictMode>,
  );
}

void bootstrap();
