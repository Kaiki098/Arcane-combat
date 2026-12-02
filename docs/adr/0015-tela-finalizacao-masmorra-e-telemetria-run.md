# ADR 0015: Tela de Finalização da Masmorra (HTML/CSS) e Telemetria de Run

- **Status:** Aceito
- **Data:** 2026-12-02
- **Relacionado:** [ADR 0009](./0009-perfil-persistente-e-ui-santuario.md), [ADR 0013](./0013-arco-tres-andares-dois-combates-vitoria.md)

## Contexto

Até o ADR 0013, o fim da partida era renderizado diretamente no canvas Phaser por `GameOverScene` com um painel simples contendo apenas pontuação, inimigos derrotados e andar, cobrindo apenas Vitória e Derrota — enquanto sair pelo menu de pausa retornava abruptamente ao Santuário sem resumo da expedição. Com o design oficial de *"Masmorra concluída • Pixel art"* no Figma (`node 17:2`), a tela de resultado passou a exigir telemetria rica da run (tempo de expedição, dano causado/recebido, maior golpe, conjurações rápidas, ranking de dano por magia, magia em destaque, recompensas de XP/receitas e ritmo médio de conjuração), integração direta com o Grimório (`[G]`), atalhos de teclado (`R`, `ESC`) e cobertura dos três desfechos: vitória, derrota e encerramento manual.

## Decisão

1. **Rastreador Puro de Telemetria (`src/systems/RunStatsTracker.ts`):**
   - Criar `RunStatsTracker` sem dependências de Phaser ou DOM, com relógio injetável e suporte a `pause()` / `resume()` (sincronizado ao menu de pausa via `'game:paused'`).
   - Consolidar métricas de combate por receita (`SpellDamageStat`) e gerar `RunSummarySnapshot` imutável com ranking ordenado por dano total (desempate por lançamentos), participação percentual e largura proporcional ao líder.
   - Definir conjuração rápida pelas faixas rápidas do `TempoSystem` (**RELÂMPAGO** e **VELOZ**).
2. **Desfecho de Encerramento Manual (`GameState`, `PauseMenuPanel`, `DungeonScene`):**
   - Estender `RunOutcome` para `'ongoing' | 'victory' | 'defeat' | 'abandoned'` e adicionar `GameState.markAbandoned()`.
   - Atualizar o botão de saída do `PauseMenuPanel` para **ENCERRAR EXPEDIÇÃO**, emitindo `'game:abandon'` para que `DungeonScene` finalize a run com telemetria completa e publique `'game:over'` com `RunSummarySnapshot`.
3. **Tela Fullscreen HTML/CSS (`src/ui/RunSummaryScreen.ts`) + Cena de Espera (`GameOverScene`):**
   - Implementar `#run-summary-screen` em `index.html` / `src/styles/main.css` / `src/ui/RunSummaryScreen.ts` fiel ao Figma `#17:2` (incluindo o sprite pixel-art do baú de vitória exportado para `public/sprites/ui/victory-chest.png` e ilustrações pixel-art SVG dedicadas para Derrota e Encerramento Manual).
   - Simplificar `GameOverScene` para uma cena de espera do Phaser (análoga à `MenuScene`), responsável apenas por manter a `DungeonScene` encerrada e reagir a `'game:restart'` e `'game:exit'`.
   - Garantir abertura do `GrimoirePanel` (`z-index: 52`) acima da tela de resultado (`z-index: 46`) e retorno preservado ao resumo via classe `body.in-run-summary`.

## Consequências

- **Positivas:** Toda a lógica de agregação e formatação de métricas fica isolada e coberta por testes unitários determinísticos em Vitest; a UI de resultado alcança paridade visual com o Figma e com as demais telas fullscreen do Santuário; os três fluxos de encerramento (vitória, derrota e retirada manual) compartilham um único contrato coeso.
- **Cuidados:** Novas fontes de dano ao jogador ou de ganho de XP adicionadas futuramente em `DungeonScene` devem continuar alimentando `RunStatsTracker.recordDamageTaken()` e `ProfileStore` (cujo delta de XP compõe `xpEarned`).
