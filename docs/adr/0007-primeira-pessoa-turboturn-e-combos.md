# ADR 0007: Combate em Primeira Pessoa (Blobber 2.5D) e Sistema Turboturn

- **Status:** Parcialmente substituído pelo [ADR 0008](./0008-jutsus-por-selos-descoberta-e-progressao.md)
- **Data:** 2026-11-28
- **Substitui:** [ADR 0003](./0003-mecanica-de-mira-e-disparo.md)

## Contexto

Na validação prática do protótipo, o formato de arena top-down com retículo de mira manual exigia movimentação constante do braço e não refletia a proposta desejada de um Dungeon Crawler em primeira pessoa inspirado em *Vampire Crawlers*.

## Decisão

1. **Perspectiva em Primeira Pessoa ("Blobber" 2.5D):** Substituir a arena top-down pela `DungeonScene`, renderizando corredores de masmorra em perspectiva 2.5D com inimigos à frente e avanço entre salas e andares (`DungeonSystem`).
2. **Remoção da Mira Manual:** Eliminar o retículo controlado pela posição da mão no combate; as magias partem em primeira pessoa diretamente contra o inimigo frontal em foco (ou em área nas reações elementais).
3. **Combate por Turnos Rápidos ("Arcane Turboturn"):** Adotar `ComboSystem` com 4 cargas por turno, multiplicadores crescentes ao alternar gestos diferentes (`1.0x → 1.5x → 2.0x...`) e reações elementais (*Choque Térmico*, *Supercondutor*, *Tempestade Arcana*).
4. **Cooldown Ergonômico:** Permitir conjuração mais rápida (`320ms`) ao alternar de gesto e maior intervalo (`780ms`) ao repetir o mesmo gesto, incentivando combos dinâmicos sem desperdício acidental de cargas.

## Consequências

- **Positivas:** Experiência mais fiel a *Vampire Crawlers*, maior conforto ergonômico na webcam e foco total nos combos de gestos das mãos.
- **Negativas / Cuidados:** `GameScene` e `Player`/`SpellProjectile` top-down tornam-se legados e podem ser removidos em limpeza futura; `GestureRecognizer` mantém `computeAimPoint` para compatibilidade/testes, embora não seja usado no combate.
