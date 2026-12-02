import './styles/main.css';
import { createPhaserGame } from './game/PhaserGame';
import { EventBus } from './systems/EventBus';
import { GameState } from './systems/GameState';
import { GrimoireStore } from './systems/GrimoireStore';
import { ProfileStore } from './systems/ProfileStore';
import { ProgressionSystem } from './systems/ProgressionSystem';
import { BrowserStorage } from './ui/BrowserStorage';
import { CalibrationScreen } from './ui/CalibrationScreen';
import { EvolutionOverlay } from './ui/EvolutionOverlay';
import { GrimoirePanel } from './ui/GrimoirePanel';
import { HudManager } from './ui/HudManager';
import { PauseMenuPanel } from './ui/PauseMenuPanel';
import { ProgressionScreen } from './ui/ProgressionScreen';
import { RunSummaryScreen } from './ui/RunSummaryScreen';
import { SanctuaryNav } from './ui/SanctuaryNav';
import { StartScreen } from './ui/StartScreen';
import { WebcamPanel } from './ui/WebcamPanel';
import { CameraManager } from './vision/CameraManager';
import { GestureRecognizer } from './vision/GestureRecognizer';
import { HandTracker } from './vision/HandTracker';
import { OpenCvProcessor } from './vision/OpenCvProcessor';
import { VisionOverlay } from './vision/VisionOverlay';
import { VisionService } from './vision/VisionService';

function bootstrap(): void {
  const storage = new BrowserStorage();
  const eventBus = new EventBus();
  const gameState = new GameState();
  const grimoire = new GrimoireStore(storage);
  const profile = new ProfileStore(storage);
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

  const startCamera = () => visionService.start();

  const hudManager = new HudManager(hudRoot, eventBus);
  const webcamPanel = new WebcamPanel(visionService, eventBus);
  const grimoirePanel = new GrimoirePanel(grimoire, progression, eventBus);
  const startScreen = new StartScreen(eventBus, grimoire, startCamera);
  const calibrationScreen = new CalibrationScreen(visionService, eventBus);
  const progressionScreen = new ProgressionScreen(profile, grimoire, eventBus);
  const evolutionOverlay = new EvolutionOverlay(eventBus);
  const runSummaryScreen = new RunSummaryScreen(eventBus);
  const pauseMenu = new PauseMenuPanel(visionService, eventBus);

  const sanctuaryNav = new SanctuaryNav(profile, eventBus, {
    onOpenHome: () => {
      startScreen.show();
    },
    onOpenCalibration: () => {
      calibrationScreen.show();
    },
    onOpenGrimoire: () => {
      grimoirePanel.show();
    },
    onOpenProgression: () => {
      progressionScreen.show();
    },
    onCloseAllOverlays: () => {
      calibrationScreen.hide();
      grimoirePanel.hide();
      progressionScreen.hide();
    },
  });

  calibrationScreen.setCallbacks(
    () => sanctuaryNav.navigate('home'),
    () => void startScreen.enterDungeon(),
  );
  progressionScreen.setCallbacks(
    () => sanctuaryNav.navigate('home'),
    () => void startScreen.enterDungeon(),
  );
  grimoirePanel.setOnClose(() => {
    sanctuaryNav.navigate('home');
  });
  pauseMenu.setOnOpenCalibration(() => {
    calibrationScreen.show();
  });
  runSummaryScreen.setOnOpenGrimoire(() => {
    grimoirePanel.show();
  });

  const phaserGame = createPhaserGame({
    parent: gameContainer,
    eventBus,
    gameState,
    grimoire,
    profile,
    progression,
    requestCameraStart: startCamera,
  });

  window.addEventListener('beforeunload', () => {
    visionService.dispose();
    sanctuaryNav.dispose();
    calibrationScreen.dispose();
    progressionScreen.dispose();
    evolutionOverlay.dispose();
    runSummaryScreen.dispose();
    pauseMenu.dispose();
    startScreen.dispose();
    hudManager.dispose();
    webcamPanel.dispose();
    grimoirePanel.dispose();
    phaserGame.destroy(true);
    eventBus.clear();
  });
}

bootstrap();
