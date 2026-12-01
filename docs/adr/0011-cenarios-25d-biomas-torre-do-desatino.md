# ADR 0011: Cenários 2.5D Pixel-Art em 3 Camadas (Biomas da Torre do Desatino)

- **Status:** Aceito
- **Data:** 2026-11-30
- **Relacionado:** [ADR 0010](./0010-exploracao-em-grid-blobber.md)

## Contexto

Com a exploração em grid 2.5D implementada, todos os andares compartilhavam o mesmo corredor genérico de pedra. Os novos designs conceituais da *Torre do Desatino* (Figma) definem quatro ambientes distintos em pixel-art com leitura clara de profundidade em 3 camadas (Fundo, Arena elevada e Primeiro Plano).

## Decisão

1. **Configuração Pura de Biomas (`src/config/biomes.ts`):**
   - Definir os 4 biomas (`greenhouse`, `portal_gallery`, `forge`, `library`) com paletas extraídas dos designs conceituais e mapeamento cíclico por andar (`1: Estufa Fosforescente`, `2: Forja Efervescente`, `3: Biblioteca Tempestuosa`, ciclando em `4+`).
   - Utilizar a **Galeria dos Portais (`portal_gallery`)** na célula inicial (`start`) de cada andar como ponto de partida e transição visual.
2. **Renderizador Híbrido 3D/2.5D (`src/game/renderers/BiomeRenderer.ts`):**
   - **Modo `'exploring'` (Paredes e Corredores 3D Reais):** Projeta o frustum `VisibleSlice` (`d = 0..3`) com paredes laterais trapezoidais temáticas por bioma, corredores laterais recuados (`leftAheadWall` / `rightAheadWall`), pilares de quina, paredes frontais sólidas na profundidade exata, piso em perspectiva com dolly-in suave ao caminhar e a arte oficial do Figma enquadrada no fundo aberto.
   - **Modo `'combat'` (Arena Oficial do Figma):** Abre para os 4 cenários limpos (`1504×680`, `public/assets/biomes/*.png`) exportados do Figma (`#13:34`, `#13:92217`, `#13:119751`, `#13:157876`) atrás dos sprites das criaturas (`DungeonEnemy`) ancorados com sombra de contato em pixels.
   - **Camada Ambiental Viva (`depth = 18`):** Esporos na Estufa, pulso nos 3 portais na Galeria, bolhas do caldeirão na Forja e brilho tempestuoso/partículas na Biblioteca.
3. **Testes e HUD:**
   - Exibir o nome do bioma no banner de andar e no `HudManager`.
   - Cobrir o mapeamento de andares/células e integridade das paletas em `tests/config/biomes.test.ts`.

## Consequências

- **Positivas:** Identidade visual forte por andar fiel aos designs do Figma, total compatibilidade com curvas/aberturas dinâmicas do grid 2.5D e código da `DungeonScene` mais enxuto.
- **Cuidados:** Manter o throttle da atualização ambiental (`AMBIENT_RENDER_INTERVAL_MS = 120ms`) para preservar 60 FPS no Phaser junto ao pipeline da webcam.
