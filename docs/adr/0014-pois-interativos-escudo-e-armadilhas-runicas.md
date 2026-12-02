# ADR 0014: POIs Interativos, Escudo Arcano, Sobrecarga e Armadilhas Rúnicas com Desarme por Gesto

- **Status:** Aceito
- **Data:** 2026-12-01
- **Relacionado:** [ADR 0012](./0012-topologia-rotas-portao-segredos-portal.md), [ADR 0013](./0013-arco-tres-andares-dois-combates-vitoria.md)

## Contexto

Com a ala oposta à Chave Arcana dedicada à exploração (ADR 0013), os Pontos de Interesse antigos (Baú concedendo apenas `+150 pts` e Altar curando `+20%` passivamente) não ofereciam escolhas táticas nem impacto mecânico relevante para os 6 combates da Torre. Além disso, a visão computacional permanecia inativa durante toda a fase `'exploring'`.

## Decisão

1. **Módulo Puro `PoiSystem` (`src/systems/PoiSystem.ts`):**
   - Centralizar toda a lógica de recompensas e ofertas de exploração de forma pura e determinística (sem Phaser/DOM, com RNG injetável).
   - **Baú Arcano (`rollChestReward`):** concede `+150 pts` e sorteia 1 tesouro mecânico útil sem desperdício entre **Escudo Arcano** (`+25`), **Sobrecarga Arcana** (`+25%` dano no próximo combate), **Elixir de Vitalidade** (`+25% HP`, apenas se ferido) e **Tomo de Sabedoria** (`+1 dica` no Grimório, apenas se houver receitas ocultas reveláveis).
   - **Altar Arcano (`buildShrineOffer`):** reutiliza `EvolutionOverlay` (`mode: 'shrine'`, teclado/mouse/gestos) com 3 escolhas de risco × recompensa: **Bênção de Restauração** (`+30% HP`), **Pacto de Poder** (`-20% HP máx` não-letal por upgrade permanente forte) e **Meditação Arcana** (`+1 dica` + `+15 Escudo` + `+100 pts`, fallback `+30 Escudo`).
   - **Câmara Secreta de Elite (`buildSecretCacheOffer`):** concede `+250 pts` e abre `EvolutionOverlay` (`mode: 'secret_cache'`, layout `.two-cards`) com 2 escolhas fortes sem penalidade de HP (Relíquia Permanente vs. Tomo Proibido / Égide da Torre).
2. **Escudo Arcano e Sobrecarga no Estado e Combate (`GameState`, `CombatSystem`, `HudManager`):**
   - Adicionar `shield` (absorve dano em combate e armadilhas antes do HP) e `nextCombatDamageBonus` (multiplicador extra em `CombatSystem.calculateRecipeDamage` consumido ao concluir o combate) em `GameState`, com pílulas visuais na barra de Vitalidade.
   - Adicionar `applyNonLethalDamage(amount, bypassShield)` garantindo piso de `1 HP` fora de combate (armadilhas respeitam Escudo; Pacto de Altar ignora Escudo).
3. **Armadilhas Rúnicas 2.5D e Desarme por Gesto (`DungeonMapSystem`, `BiomeRenderer`, `DungeonScene`):**
   - Gerar `1` armadilha (`'trap'`) no Andar 1 e `1–2` nos Andares 2–3 em corredores sempre contornáveis pelo loop central.
   - Renderizar placa rúnica carmesim no piso em 2.5D (`BiomeRenderer.drawDistantFeature`) e ícone `X` no minimapa.
   - Pisar direto dispara `trap_triggered` causando `10 + (andar - 1) × 2` de dano (absorvido por Escudo, mínimo `1 HP`).
   - Parar de frente para a armadilha (`trapAhead === true`) exibe o botão `✦ Dissipar (F / ✊)` e permite desarmar via gesto **Punho Fechado (`✊`)** na webcam, tecla `F`/`Espaço` ou clique, removendo a runa com `+75 pts`.

## Consequências

- **Positivas:** Ala de exploração passa a gerar decisões táticas reais que impactam os combates; o `EvolutionOverlay` é reutilizado sem duplicar UI; a visão computacional ganha sua primeira interação direta durante a exploração 2.5D.
- **Cuidados:** Manter o cooldown (`600ms`) no desarme por `closed_fist` e isolar `pendingRewardSource ('combat' | 'poi')` em `DungeonScene` para que escolhas de Altar/Câmara Secreta nunca interfiram no estado de combate ou do Guardião.
