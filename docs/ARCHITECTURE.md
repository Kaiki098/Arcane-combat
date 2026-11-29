# Arquitetura — Arcane Combat

Este documento descreve a arquitetura viva do projeto **Arcane Combat**. Sempre que novos módulos, contratos ou fluxos forem adicionados ou alterados, este arquivo deve ser atualizado.

## 1. Visão Geral em Camadas

O sistema é dividido em quatro camadas desacopladas, garantindo que a visão computacional não dependa do Phaser 4 e que as regras de jogo possam ser testadas sem DOM, WebGL ou webcam física.

```text
Webcam (MediaStream)
  └─> VisionService (15-20 FPS, 320x240)
        ├─> OpenCvProcessor (CLAHE + Motion Energy)
        ├─> HandTracker (MediaPipe HandLandmarker -> 21 landmarks)
        ├─> GestureRecognizer (Lógica pura: ângulos/vetores + estabilização + mira)
        └─> EventBus / VisionSnapshot
              └─> GameScene (Phaser 4, 60 FPS)
                    ├─> CombatSystem / WaveSystem / GameState
                    └─> HUD & WebcamPanel
```

## 2. Estrutura de Diretórios Implementada

```text
scripts/
└── copy-mediapipe-wasm.mjs # Copia binários WASM do MediaPipe para public/wasm/mediapipe/ no postinstall

src/
├── config/          # constants.ts, elements.ts e spells.ts
├── styles/          # main.css (estética medieval para HUD e painel da webcam)
├── types/           # vision.ts, visionPorts.ts (ICameraManager, IImageProcessor, IHandTracker), game.ts e events.ts
├── vision/          # CameraManager, OpenCvProcessor, HandTracker, GestureRecognizer, VisionOverlay e VisionService
├── systems/         # Regras puras de domínio (EventBus, CombatSystem, WaveSystem, GameState)
├── game/            # PhaserGame + scenes (Boot, Menu, Game, GameOver) + entities (Player, SpellProjectile, Enemy)
├── ui/              # HudManager e WebcamPanel
└── main.ts          # Composition Root: instancia dependências e conecta Visão, Jogo e UI

tests/
├── vision/          # GestureRecognizer.test.ts e VisionService.test.ts
└── systems/         # EventBus.test.ts, CombatSystem.test.ts, WaveSystem.test.ts e GameState.test.ts
```

## 3. Contratos Principais

- **Comunicação Visão ↔ Jogo:** O módulo `src/vision/` publica um `VisionSnapshot` e eventos via `EventBus` (`src/systems/EventBus.ts`). O jogo consome a posição normalizada da mira (`aimNormalized`), o gesto estabilizado (`stableGesture`) e a energia de movimento (`motionEnergy`).
- **Inversão de Dependência:** Interfaces em `src/types/visionPorts.ts` permitem injetar mocks/fakes no `VisionService` durante os testes automatizados.

## 4. Estratégia de Testes

Utilizamos **Vitest** com separação estrita entre:
1. **Lógica pura:** `GestureRecognizer`, `CombatSystem`, `WaveSystem`, `GameState` e `EventBus` testados de forma determinística.
2. **Orquestração:** `VisionService` testado com fakes para câmera, OpenCV e MediaPipe.

Consulte os detalhes das decisões em [docs/adr/README.md](./adr/README.md).
