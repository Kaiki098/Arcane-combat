# ADR 0016 — Migração da Camada de Apresentação para React 19 + React Three Fiber (2.5D)

- **Status:** Aceito (substitui [0006](./0006-migracao-phaser-4-e-pnpm.md) na camada de renderização/UI)
- **Data:** 2026-12-04

## Contexto

A engine anterior em **Phaser 4** simulava perspectiva 2.5D com camadas 2D e mantinha toda a orquestração de partida dentro de `DungeonScene.ts`, enquanto a interface (`src/ui/`) manipulava DOM manualmente via `innerHTML` e `document.getElementById`. Com a evolução do projeto (cenários 3D/2.5D modelados no Blender e futuro empacotamento para desktop via Tauri e mobile via Capacitor), essa estrutura gerava acoplamento e dificuldade de manutenção.

## Decisão

1. **Substituir Phaser 4 por React Three Fiber (`@react-three/fiber` + `@react-three/drei` + `three`):**
   - Toda a renderização 2.5D da masmorra passa a viver em `src/engine/` (`DungeonCanvas`, `FirstPersonRig`, `BlenderTileMesh`, `EntityBillboard`, `AudioController`), usando `TILE_SIZE = 2`, altura `2.5m` e pivô na base (`y = 0`) para compatibilidade direta com arquivos `.glb` exportados do Blender.
   - Inimigos e POIs permanecem em pixel art via `<Billboard>` com `THREE.NearestFilter`, e encontros de combate acontecem no mesmo cenário 3D sem troca de fundo.
2. **Substituir os controladores DOM manuais por React 19 (`src/ui/`):**
   - `index.html` passa a montar apenas `#root`, e as telas do Santuário, HUD de combate, minimapa, modais de evolução/pausa e resumo de run são componentes React conectados ao `EventBus`.
   - Eventos de alta frequência (`vision:frame`, interpolação de câmera e animações no `useFrame`) usam `useRef` para evitar re-renders por frame.
3. **Extrair `RunSessionController` para `src/systems/`:**
   - Toda a máquina de estados da run (exploração, POIs, combate por selos, turnos, progressão) foi extraída de `DungeonScene.ts` para `src/systems/RunSessionController.ts` sem nenhuma dependência de React, Three.js ou Phaser, com testes unitários em Vitest.

## Consequências

- **Positivas:** Remoção completa do `phaser`, suporte nativo a modelos 3D `.glb` do Blender com iluminação dinâmica, UI declarativa e testabilidade completa da orquestração de partida no `vitest`.
- **Atenção:** `src/systems/` e `src/vision/` continuam estritamente proibidos de importar React, R3F ou Three.js.
