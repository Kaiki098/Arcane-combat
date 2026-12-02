# ADR 0013: Arco Fechado de 3 Andares, 2 Combates por Andar e Condição de Vitória

- **Status:** Aceito
- **Data:** 2026-12-01
- **Relacionado:** [ADR 0009](./0009-perfil-persistente-e-ui-santuario.md), [ADR 0012](./0012-topologia-rotas-portao-segredos-portal.md)

## Contexto

Com a topologia `11×11` introduzida no ADR 0012, cada andar ainda tinha 4 combates (3 encontros comuns + 1 Guardião) e a Torre ciclava indefinidamente sem condição de vitória. Para um jogo controlado por gestos das mãos na webcam, runs muito extensas geram fadiga física, enquanto a ausência de desfecho enfraquecia o senso de conquista e o registro no `ProfileStore` (que gravava apenas `bestRoom` `1..4`).

## Decisão

1. **Arco Fechado de 3 Andares (`DUNGEON_CONFIG`):**
   - Definir `TOTAL_FLOORS = 3` (*Andar 1: Estufa Fosforescente* → *Andar 2: Forja Efervescente* → *Andar 3: Biblioteca Tempestuosa*) e `ROOMS_PER_FLOOR = 2` (total de **6 combates** por incursão completa).
   - Exportar `isFinalFloor(floor)` em `DungeonSystem.ts`.
2. **2 Combates por Andar na Topologia `11×11` (`DungeonMapSystem`):**
   - Cada andar gera **1 Encontro Comum** (Sala `1/2`) protegendo a alcova da **Chave Arcana** em uma das alas sorteadas, e **1 Guardião único do andar** (Sala `2/2`) atrás do Portão Rúnico.
   - A ala oposta fica dedicada à exploração (Altar, Baú e Parede Secreta), interligada pelo loop central.
   - No Andar 1, vencer o Encontro Comum desbloqueia **Gelo** e derrotar a Guardiã (**Dona Mandrágora**) desbloqueia **Raio**; os 3 combates seguintes (Andar 2 e 1º encontro do Andar 3) oferecem draft de 3 cartas.
3. **Sem Cura Automática entre Andares:**
   - Ao atravessar o Portal de Ascensão para o próximo andar, o HP atual do mago é preservado (cura entre andares fica reservada para futura meta-progressão entre partidas).
4. **Condição de Vitória Definitiva (`GameState`, `DungeonScene`, `GameOverScene`):**
   - Adicionar `RunOutcome = 'ongoing' | 'victory' | 'defeat'` e `markVictory()` no `GameState`.
   - Ao derrotar o Guardião Final no Andar 3 (**Arquivista Trovejante**), o jogo dispensa o draft de cartas e abre o **Portal da Vitória** à frente; pisar nele conclui a run com vitória definitiva, abrindo a tela **`TORRE CONQUISTADA!`** com opção de iniciar nova expedição ou retornar ao Santuário (`StartScreen` escutando `'game:exit'`).
5. **Perfil Persistente e Tela de Progressão (`ProfileStore`, `ProgressionScreen`):**
   - Adicionar `bestFloor`, `victories`, `XP_PER_VICTORY` (`250 XP`) e o desafio único **`Conquistador da Torre`** (`+200 XP`) mantendo retrocompatibilidade total com o schema `version: 1` no `localStorage`.
   - Exibir `MELHOR ANDAR (X / 3)` e `VITÓRIAS` na tela de Progressão.

## Consequências

- **Positivas:** Run enxuta e bem ritmada para sessões por gestos (6 combates), identidade clara para as duas alas (combate/chave vs. exploração), clímax definitivo na Torre do Desatino e meta-objetivo visível no perfil.
- **Cuidados:** Quando o sistema de meta-progressão entre partidas for adicionado no futuro, o ponto de gancho de cura/bônus entre andares ficará centralizado em `DungeonScene.enterFloor()`.
