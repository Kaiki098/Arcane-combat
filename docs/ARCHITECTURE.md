# Arquitetura — Arcane Combat

Este documento descreve a arquitetura viva do projeto **Arcane Combat**. Sempre que novos módulos, contratos ou fluxos forem adicionados ou alterados, este arquivo deve ser atualizado.

## 1. Visão Geral em Camadas

O sistema é dividido em quatro camadas desacopladas, garantindo que a visão computacional e as regras puras não dependam de React, Three.js ou DOM e possam ser testadas sem WebGL ou webcam física.

```text
Webcam (MediaStream)
  └─> VisionService (~30 FPS, 320x240)
        ├─> OpenCvProcessor (CLAHE + Motion Energy)
        ├─> HandTracker (MediaPipe HandLandmarker -> 21 landmarks)
        ├─> GestureRecognizer (Lógica pura: ângulos/vetores/polegar + janelas por gesto)
        └─> EventBus / VisionSnapshot
              └─> RunSessionController (src/systems/, TypeScript puro)
                    ├─> SealSystem / TempoSystem / RecipeBook / CombatSystem / RunStatsTracker
                    ├─> DungeonMapSystem / DungeonSystem / PoiSystem / ProgressionSystem / GrimoireStore / ProfileStore / GameState
                    ├─> src/engine/ (React Three Fiber + Three.js, 1ª Pessoa 2.5D, Blender .glb + Billboards)
                    └─> src/ui/ (React 19: Santuário, CombatHud, WebcamPanel, Modais de Evolução/Pausa/Fim)
```

## 2. Estrutura de Diretórios Implementada

```text
scripts/
└── copy-mediapipe-wasm.mjs # Copia binários WASM do MediaPipe para public/wasm/mediapipe/ no postinstall

src/
├── config/          # constants.ts, elements.ts, seals.ts, recipes.ts, tempo.ts, biomes.ts, creatures.ts, dungeonAssets.ts e floors.ts (layouts 13x13)
├── styles/          # main.css (design system Pixel-Art Dark Arcane para todas as telas)
├── types/           # vision.ts, visionPorts.ts, storage.ts, game.ts, events.ts e remote.ts
├── vision/          # CameraManager, OpenCvProcessor, HandTracker, GestureRecognizer, VisionOverlay e VisionService
├── network/         # RemoteProtocol.ts, StateDiffEncoder.ts, WebRtcSignalingTransport.ts e RemoteHostBridge.ts
├── systems/         # Regras puras (EventBus, RunSessionController, SealSystem, TempoSystem, RecipeBook, GrimoireStore, ProfileStore, ProgressionSystem, PoiSystem, CombatSystem, DungeonSystem, DungeonMapSystem, RunStatsTracker, GameState)
├── engine/          # Cena 2.5D em React Three Fiber (DungeonCanvas, FirstPersonRig, BlenderTileMesh, EntityBillboard, AudioController, textureCache, constants)
├── ui/              # React 19 (App.tsx, controller/MobileControllerApp.tsx, context/GameContext.tsx, hooks/useEventBus.ts, BrowserStorage.ts e components/)
└── main.tsx         # Composition Root: roteia ?controller=CODE ou monta <App /> no #root

server/
├── node-signaling.ts    # Servidor WebSocket efêmero local (pnpm dev:signal)
├── cloudflare-worker.ts # Worker + RoomDurableObject para produção global na edge
└── wrangler.toml        # Configuração Cloudflare Workers

blender/
└── arcane_floors.blend # Cenas 3D dos 3 andares (Floor1_Greenhouse, Floor2_Forge, Floor3_Library) na escala 2m/tile

tests/
├── config/          # biomes.test.ts, dungeonAssets.test.ts e floors.test.ts
├── network/         # RemoteProtocol.test.ts e StateDiffEncoder.test.ts
├── vision/          # GestureRecognizer.test.ts e VisionService.test.ts
└── systems/         # EventBus, RunSessionController, SealSystem, TempoSystem, RecipeBook, GrimoireStore, ProfileStore, ProgressionSystem, PoiSystem, CombatSystem, DungeonSystem, DungeonMapSystem, RunStatsTracker e GameState
```

## 3. Contratos Principais

- **Comunicação Visão ↔ Jogo:** O módulo `src/vision/` publica `VisionSnapshot` e eventos via `EventBus` (`src/systems/EventBus.ts`). O jogo consome `stableGesture`, `handDetected` e `motionEnergy` em combate (selos), na tela de escolhas e na exploração (`closed_fist` dissipa Armadilhas Rúnicas à frente).
- **Exploração em Grid 13×13 ↔ HUD & Blender:** Durante `turnPhase === 'exploring'`, `RunSessionController` aceita teclado (`WASD`/Setas/`Q`/`E`/`F`/`Espaço`), gesto `✊` (quando há armadilha à frente) e eventos `'explore:action'` da HUD, navegando nos 3 andares handcrafted (`src/config/floors.ts`, início `(6, 11)`) com salas abertas, ala de Chave, Baú, Altar, Armadilhas Rúnicas (`trap`), Portão Rúnico (`boss_door`), Portal pós-Guardião (`exit`) e Câmara Secreta (`secret_wall`/`secret_cache`). No estilo *Vampire Crawlers*, o minimapa (`DungeonMinimapSnapshot`) revela todo o andar desde o início exceto a Câmara Secreta (`explored[y][x] = false` e `secret_wall` disfarçada como `'wall'`), enquanto `DungeonCanvas` carrega `public/assets/models/floors/floor{1,2,3}_{biome}.glb` e instancia dinamicamente `boss_door.glb`, `secret_wall.glb`, POIs e inimigos `<Billboard>`.
- **Comunicação Jogo ↔ UI de Evolução, POIs e Fim de Run:** Ao concluir combates ou interagir com Altares (`mode: 'shrine'`) e Câmaras Secretas (`mode: 'secret_cache'`), `DungeonScene` emite `'reward:offer'` (montado via `ProgressionSystem` ou `PoiSystem`) e aguarda `'reward:chosen'` do `EvolutionOverlay`. Baús e POIs alimentam `shield` e `nextCombatDamageBonus` em `GameState` (consumidos por `CombatSystem` e exibidos no `HudManager`). Durante toda a expedição, `RunStatsTracker` acumula tempo ativo (pausado via `'game:paused'`), magias lançadas, dano causado/recebido, maior golpe, conjurações rápidas, ritmo médio e ranking por magia. Ao finalizar a partida — por vitória (`markVictory()` no Portal da Vitória do Andar 3 + `ProfileStore.recordVictory()`), derrota (`hp === 0`) ou encerramento manual (`'game:abandon'` via `PauseMenuPanel` → `markAbandoned()`) — `DungeonScene` emite `'game:over'` com `RunSummarySnapshot` e transita o Phaser para `GameOverScene` (cena de espera). `RunSummaryScreen` exibe o relatório completo da expedição com atalhos para reiniciar (`R` → `'game:restart'`), consultar o Grimório (`G`, retornando ao resumo via `body.in-run-summary`) ou voltar ao menu (`ESC` → `'game:exit'`).
- **Inversão de Dependência:** Interfaces em `src/types/visionPorts.ts` e `src/types/storage.ts` (`IKeyValueStorage`) permitem testar `VisionService`, `GrimoireStore` e `ProfileStore` de forma determinística sem webcam ou `localStorage`.

## 4. Estratégia de Testes

Utilizamos **Vitest** com separação estrita entre:
1. **Lógica pura:** `GestureRecognizer`, `SealSystem`, `TempoSystem`, `RecipeBook`, `GrimoireStore`, `ProfileStore`, `ProgressionSystem`, `PoiSystem`, `CombatSystem`, `DungeonSystem`, `DungeonMapSystem`, `RunStatsTracker`, `GameState` e `EventBus`.
2. **Orquestração:** `VisionService` testado com fakes para câmera, OpenCV e MediaPipe.

Consulte os detalhes das decisões em [docs/adr/README.md](./adr/README.md).
