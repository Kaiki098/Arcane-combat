import './styles/main.css';
import { createPhaserGame } from './game/PhaserGame';
import { EventBus } from './systems/EventBus';
import { GameState } from './systems/GameState';
import { GrimoireStore } from './systems/GrimoireStore';
import { ProgressionSystem } from './systems/ProgressionSystem';
import { BrowserStorage } from './ui/BrowserStorage';
import { GrimoirePanel } from './ui/GrimoirePanel';
import { HudManager } from './ui/HudManager';
import { WebcamPanel } from './ui/WebcamPanel';
import { CameraManager } from './vision/CameraManager';
import { GestureRecognizer } from './vision/GestureRecognizer';
import { HandTracker } from './vision/HandTracker';
import { OpenCvProcessor } from './vision/OpenCvProcessor';
import { VisionOverlay } from './vision/VisionOverlay';
import { VisionService } from './vision/VisionService';

function bootstrap(): void {
  const eventBus = new EventBus();
  const gameState = new GameState();
  const grimoire = new GrimoireStore(new BrowserStorage());
  const progression = new ProgressionSystem();

  const overlayCanvas = document.getElementById('webcam-overlay-canvas') as HTMLCanvasElement;
  const hudRoot = document.getElementById('hud-root') as HTMLElement;
  const gameContainer = document.getElementById('game-container') as HTMLElement;

  const visionService = new VisionService({
    camera: new CameraManager(),
    processor: new OpenCvProcessor(),
    tracker: new HandTracker(),
    recognizer: new GestureRecognizer(),
    overlay: new VisionOverlay(overlayCanvas),
    eventBus,
  });

  const hudManager = new HudManager(hudRoot, eventBus);
  const webcamPanel = new WebcamPanel(visionService, eventBus);
  const grimoirePanel = new GrimoirePanel(grimoire, eventBus);

  const phaserGame = createPhaserGame({
    parent: gameContainer,
    eventBus,
    gameState,
    grimoire,
    progression,
    requestCameraStart: () => visionService.start(),
  });

  window.addEventListener('beforeunload', () => {
    visionService.dispose();
    hudManager.dispose();
    webcamPanel.dispose();
    grimoirePanel.dispose();
    phaserGame.destroy(true);
    eventBus.clear();
  });
}

bootstrap();
