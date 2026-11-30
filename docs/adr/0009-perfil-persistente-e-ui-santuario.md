# ADR 0009 — Perfil Persistente e Interface Fullscreen do Santuário e Evoluções

## Status

Aceito

## Contexto

Com a adoção completa do design Pixel-Art Dark Arcane (Figma) no **Arcane Combat**, o sistema passou a contar com quatro telas adicionais de preparação, consulta e recompensa:

1. **Calibração (`Sua mão. Sua magia.`)** — fluxo guiado em 3 etapas (`Câmera`, `Gestos`, `Pronto`).
2. **Grimório (`Grimório do conjurador`)** — visualização fullscreen com filtros, grid de 12 receitas e painel lateral de detalhes (mantendo ocultas as receitas não descobertas).
3. **Progressão (`Todo poder deixa uma marca.`)** — painel de nível/XP, incursões, melhor andar, trilha de elementos e desafios de maestria.
4. **Escolha sua evolução** — seleção de melhorias após limpar uma sala.

Anteriormente, apenas `GrimoireStore` era persistido no navegador, e o overlay de recompensa (`src/game/RewardOverlay.ts`) era renderizado no canvas do Phaser, dificultando responsividade, consistência tipográfica e acessibilidade por teclado.

## Decisão

1. **Perfil persistente (`ProfileStore`):**
   - Criar `src/systems/ProfileStore.ts` como módulo de lógica pura usando a porta `IKeyValueStorage` (mesmo padrão de `GrimoireStore`), persistindo incursões, melhor sala, XP/nível, contagem de conjurações rápidas (`≤ 2s`), elementos despertados historicamente e desafios concluídos.
   - Manter o desbloqueio roguelite de selos por incursão em `ProgressionSystem` (Sala 1 → Gelo, Sala 2 → Raio), preservando o balanceamento da partida enquanto o perfil acumula histórico e experiência.
2. **Migração do overlay de evolução para DOM (`EvolutionOverlay`):**
   - Remover `src/game/RewardOverlay.ts` e substituí-lo por `src/ui/EvolutionOverlay.ts`, desacoplado da `DungeonScene` via eventos `'reward:offer'` e `'reward:chosen'` no `EventBus`.
   - Suportar seleção simultânea por mouse, teclado (`1`/`2`/`3`/`Enter`) e gestos (`☝️`/`3 dedos`/`🤙` + `🖐️`).
   - Adicionar `Barreira Arcana` (`-10%` dano recebido, teto `40%`) e `Conjuração Veloz` (`+15%` bônus em conjurações rápidas) ao pool do `ProgressionSystem`.
3. **Navegação unificada do Santuário (`SanctuaryNav`) e reuso da webcam na Calibração:**
   - Centralizar a navegação entre Início, Calibração, Grimório e Progressão em `src/ui/SanctuaryNav.ts`.
   - Na `CalibrationScreen`, espelhar o canvas `#webcam-overlay-canvas` já processado pelo `VisionService`, evitando duplicar o pipeline OpenCV/MediaPipe ou alocar `cv.Mat` adicionais.

## Consequências

- **Positivas:** Todas as telas compartilham os mesmos tokens CSS, tipografia pixel-art (`Pixelify Sans` / `VT323`) e nitidez em qualquer resolução; `ProfileStore` é 100% testável no Vitest sem DOM; `DungeonScene` fica mais enxuta e desacoplada da renderização de recompensas.
- **Cuidados:** Sempre sincronizar `EventBus` (`profile:changed`, `grimoire:changed`, `reward:offer`, `reward:chosen`) para que a UI reflita imediatamente o estado da partida e do perfil.
