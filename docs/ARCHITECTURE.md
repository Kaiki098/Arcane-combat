# Arquitetura — Arcane Combat

Este documento descreve a arquitetura viva do projeto **Arcane Combat**. Sempre que novos módulos, contratos ou fluxos forem adicionados ou alterados, este arquivo deve ser atualizado.

## 1. Visão Geral em Camadas

O sistema é dividido em quatro camadas desacopladas, garantindo que a visão computacional não dependa do Phaser 4 e que as regras de jogo possam ser testadas sem DOM, WebGL ou webcam física.

```text
Webcam (MediaStream)
  └─> VisionService (~30 FPS, 320x240)
        ├─> OpenCvProcessor (CLAHE + Motion Energy)
        ├─> HandTracker (MediaPipe HandLandmarker -> 21 landmarks)
        ├─> GestureRecognizer (Lógica pura: ângulos/vetores/polegar + janelas por gesto)
        └─> EventBus / VisionSnapshot
              └─> DungeonScene (Phaser 4, 1ª Pessoa 2.5D)
                    ├─> SealSystem / TempoSystem / RecipeBook / CombatSystem
                    ├─> DungeonMapSystem / DungeonSystem / ProgressionSystem / GrimoireStore / ProfileStore / GameState
                    └─> HUD (Minimapa, Selos & Tempo), SanctuaryNav, CalibrationScreen, GrimoirePanel, ProgressionScreen, EvolutionOverlay & WebcamPanel
```

## 2. Estrutura de Diretórios Implementada

```text
scripts/
└── copy-mediapipe-wasm.mjs # Copia binários WASM do MediaPipe para public/wasm/mediapipe/ no postinstall

src/
├── config/          # constants.ts, elements.ts, seals.ts, recipes.ts, tempo.ts, biomes.ts e creatures.ts
├── styles/          # main.css (design system Pixel-Art Dark Arcane para todas as telas)
├── types/           # vision.ts, visionPorts.ts, storage.ts, game.ts e events.ts
├── vision/          # CameraManager, OpenCvProcessor, HandTracker, GestureRecognizer, VisionOverlay e VisionService
├── systems/         # Regras puras (EventBus, SealSystem, TempoSystem, RecipeBook, GrimoireStore, ProfileStore, ProgressionSystem, CombatSystem, DungeonSystem, DungeonMapSystem, GameState)
├── game/            # PhaserGame + audio (bgm) + scenes (Boot, Menu, DungeonScene, GameOver) + entities (DungeonEnemy) + renderers (BiomeRenderer)
├── ui/              # StartScreen, SanctuaryNav, CalibrationScreen, GrimoirePanel, ProgressionScreen, EvolutionOverlay, HudManager, PauseMenuPanel, BrowserStorage, WebcamPanel e pixelIcons
└── main.ts          # Composition Root: instancia dependências e conecta Visão, Jogo, Perfil, Grimório e UI

tests/
├── config/          # biomes.test.ts
├── vision/          # GestureRecognizer.test.ts e VisionService.test.ts
└── systems/         # EventBus, SealSystem, TempoSystem, RecipeBook, GrimoireStore, ProfileStore, ProgressionSystem, CombatSystem, DungeonSystem, DungeonMapSystem e GameState
```

## 3. Contratos Principais

- **Comunicação Visão ↔ Jogo:** O módulo `src/vision/` publica `VisionSnapshot` e eventos via `EventBus` (`src/systems/EventBus.ts`). O jogo consome `stableGesture`, `handDetected` e `motionEnergy` sem depender de mira manual.
- **Exploração em Grid ↔ HUD:** Durante `turnPhase === 'exploring'`, `DungeonScene` aceita teclado (`WASD`/Setas/`Q`/`E`) e eventos `'explore:action'` emitidos pelos botões da HUD, navegando em um grid `11×11` de 3 andares (`DUNGEON_CONFIG.TOTAL_FLOORS = 3`, `ROOMS_PER_FLOOR = 2`: 1 encontro comum guardando a Chave Arcana + 1 Guardião único por andar), com ala oposta de exploração, loop central, Portão Rúnico (`boss_door`), parede secreta (`secret_wall` / `secret_cache`) e Portal pós-Guardião (`exit`). `DungeonMapSystem` projeta fatias 2.5D com oclusão e Fog of War real para o `BiomeRenderer` e publica `DungeonMinimapSnapshot` (`hasFloorKey`, `bossDefeated`) no `GameState`.
- **Comunicação Jogo ↔ UI de Evolução e Fim de Run:** Ao concluir um combate, `DungeonScene` emite `'reward:offer'` (com contexto de andar, sala e chefe) no `EventBus` e aguarda `'reward:chosen'` emitido por `EvolutionOverlay`. Ao derrotar o Guardião Final do Andar 3 e atravessar o Portal da Vitória, `GameState.markVictory()` marca `runOutcome: 'victory'`, `ProfileStore.recordVictory()` persiste `bestFloor`/`victories`/XP e `GameOverScene` exibe a tela de Vitória ou Derrota com retorno ao Santuário (`'game:exit'`).
- **Inversão de Dependência:** Interfaces em `src/types/visionPorts.ts` e `src/types/storage.ts` (`IKeyValueStorage`) permitem testar `VisionService`, `GrimoireStore` e `ProfileStore` de forma determinística sem webcam ou `localStorage`.

## 4. Estratégia de Testes

Utilizamos **Vitest** com separação estrita entre:
1. **Lógica pura:** `GestureRecognizer`, `SealSystem`, `TempoSystem`, `RecipeBook`, `GrimoireStore`, `ProfileStore`, `ProgressionSystem`, `CombatSystem`, `DungeonSystem`, `DungeonMapSystem`, `GameState` e `EventBus`.
2. **Orquestração:** `VisionService` testado com fakes para câmera, OpenCV e MediaPipe.

Consulte os detalhes das decisões em [docs/adr/README.md](./adr/README.md).
