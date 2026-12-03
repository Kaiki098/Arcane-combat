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
2. **Pré-geração de Faces de Parede (`DungeonMapSystem`) + Renderizador Unificado (`BiomeRenderer`):**
   - **Faces Imutáveis no Mundo (`WallFaceSpec`):** Ao gerar cada andar, `DungeonMapSystem.generateFloor()` pré-calcula e congela o estilo (`plain`, `lantern`, `detail_a`, `detail_b`, além dos marcos únicos `landmark_portals` atrás do `start` e `landmark_boss` atrás do Guardião), bioma e `seed` de cada face exposta `"(x, y, face)"`.
   - **Modo `'exploring'` & `'combat'` (Corredor 2.5D Unificado):** Paredes frontais, laterais esquerdas, laterais direitas e paredes ao fundo de aberturas laterais são desenhadas com texturas `public/assets/dungeon/*.png` pela função `drawWallFace` sobre `WallQuad`, garantindo **permanência espacial absoluta em 360°** e continuidade visual sem troca de cenário ao iniciar o combate. Nas células de combate (`encounter` e `boss`), o corredor exibe o sprite real da criatura principal (`previewSpriteKey`) antes do encontro e, ao entrar, todos os inimigos (`DungeonEnemy`) surgem diante do mesmo corredor 2.5D.
   - **Camada Ambiental Viva (`depth = 18`):** Esporos na Estufa, bolhas na Forja e partículas mágicas na Biblioteca.
3. **Testes e HUD:**
   - Exibir o nome do bioma no banner de andar e no `HudManager`.
   - Cobrir o mapeamento de andares/células e integridade das paletas em `tests/config/biomes.test.ts`.

## Consequências

- **Positivas:** Identidade visual forte por andar fiel aos designs do Figma, total compatibilidade com curvas/aberturas dinâmicas do grid 2.5D e código da `DungeonScene` mais enxuto.
- **Cuidados:** Manter o throttle da atualização ambiental (`AMBIENT_RENDER_INTERVAL_MS = 120ms`) para preservar 60 FPS no Phaser junto ao pipeline da webcam.
