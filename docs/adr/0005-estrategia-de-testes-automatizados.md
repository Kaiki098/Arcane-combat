# ADR 0005: Estratégia de Testes Automatizados com Vitest e Ports/Adapters

- **Status:** Aceito
- **Data:** 2026-11-28

## Contexto

Aplicações que combinam Phaser 3, DOM, webcam e binários WASM são difíceis de testar de forma automatizada se a lógica de negócio estiver misturada com APIs de navegador.

## Decisão

1. Adotar **Vitest** como framework de testes unitários e de integração leve.
2. Isolar toda a lógica de domínio em módulos TypeScript puros (sem dependências de DOM, Phaser ou WASM):
   - `GestureRecognizer` (classificação geométrica, histerese temporal, espelhamento e deadzone da mira).
   - `CombatSystem`, `WaveSystem`, `GameState` e `EventBus`.
3. Aplicar **Inversão de Dependência (Ports & Adapters)** na camada de visão (`src/types/visionPorts.ts`: `ICameraManager`, `IImageProcessor`, `IHandTracker`), permitindo testar o `VisionService` com mocks/fakes sem webcam física.

## Consequências

- **Positivas:** Suíte rápida e determinística rodando em Node/CI, alta confiança contra regressões em cálculos elementais, estabilização de gestos e tratamento de erros de câmera.
- **Negativas / Cuidados:** Cenas visuais do Phaser (`BootScene`, `GameScene`) e renderização de canvas (`VisionOverlay`) continuam exigindo verificação manual no navegador.
