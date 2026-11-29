# ADR 0004: Arquitetura Desacoplada, EventBus e Separação de FPS

- **Status:** Aceito
- **Data:** 2026-11-28

## Contexto

Rodar OpenCV.js e MediaPipe a 60 FPS na thread principal comprometeria a fluidez da renderização do Phaser 3. Além disso, acoplar diretamente a lógica de visão às cenas do Phaser dificultaria manutenção, evolução de magias/inimigos e testes automatizados.

## Decisão

1. **Separação em camadas:** `vision/`, `systems/`, `game/`, `ui/`, `config/` e `types/`.
2. **Desacoplamento de taxas de atualização:** O pipeline de visão (`VisionService`) opera com throttling entre **15 e 20 FPS** em resolução `320x240`, enquanto o Phaser 3 renderiza a **60 FPS** interpolando a posição da mira.
3. **Comunicação via contratos:** A camada de visão emite eventos e atualizações de `VisionSnapshot` através de um `EventBus` tipado (`src/systems/EventBus.ts`), sem importar classes do Phaser.
4. **Reconhecimento robusto de gestos:** Uso de ângulos entre vetores das falanges e distâncias normalizadas pelo tamanho da palma (invariante à distância e inclinação), combinados com janela de estabilização temporal (~180ms) para evitar trocas acidentais de magia.

## Consequências

- **Positivas:** Renderização fluida a 60 FPS, baixo acoplamento, facilidade para adicionar novas magias/inimigos e possibilidade de testar regras sem UI.
- **Negativas / Cuidados:** Pequeno overhead de abstração inicial para manter os contratos em `src/types/` sincronizados entre produtores e consumidores.
