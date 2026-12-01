# ADR 0010: Exploração em Grid (Blobber 1ª Pessoa) Inspirada em Vampire Crawlers

- **Status:** Aceito
- **Data:** 2026-11-30
- **Relacionado:** [ADR 0007](./0007-primeira-pessoa-turboturn-e-combos.md)

## Contexto

Atualmente, o `DungeonSystem` funciona apenas como um contador linear de salas (`1..4` por andar) e a `DungeonScene` executa apenas uma animação curta de zoom (`scale: 1 → 1.24`) em `enterNextRoom()` antes de iniciar o próximo combate. O jogador não consegue caminhar, girar, escolher rotas ou explorar o cenário, o que reduz a imersão de dungeon crawler em primeira pessoa inspirada em *Vampire Crawlers*.

## Decisão

Implementar um sistema completo de **exploração em grid discreto ("blobber" 2.5D)** mantendo a separação estrita entre regras puras (`src/systems/`), renderização (`src/game/`) e interface (`src/ui/`):

1. **Mapa em Grid e Estado do Explorador (`src/systems/`):**
   - Gerar um grid 2D por andar (ex.: `9×9` ou `11×11`) com células tipadas (`wall`, `floor`, `start`, `encounter`, `chest`, `shrine`, `boss`, `exit`), garantindo conectividade entre o ponto inicial, os encontros e a sala do Guardião.
   - Manter posição `(x, y)`, orientação (`north | east | south | west`) e mapa de visibilidade (*fog of war*) para o minimapa.
   - Expor ações puras (`moveForward`, `moveBackward`, `strafeLeft`, `strafeRight`, `turnLeft`, `turnRight`) retornando resultados determinísticos (`blocked`, `moved`, `encounter`, `interactable`, `floor_exit`).

2. **Nova Fase `'exploring'` em `TurnPhase` (`src/types/game.ts` / `GameState`):**
   - Adicionar `'exploring'` ao ciclo de turnos (`exploring → player_turn ↔ enemy_turn → reward → exploring`).
   - Durante `'exploring'`, o `SealSystem` permanece em repouso para evitar conjurações acidentais enquanto o jogador navega.
   - Ao tentar avançar para uma célula com inimigo ou Guardião (*bump-to-combat*), iniciar o combate e posicionar os inimigos daquela sala.

3. **Renderização 2.5D por Profundidade (`src/game/scenes/DungeonScene.ts`):**
   - Substituir o corredor estático de `drawFirstPersonDungeon` por projeção baseada nas **3 células à frente** do jogador no grid (`profundidade 0..3`): parede frontal, paredes laterais fechadas, aberturas de corredores à esquerda/direita, portas e silhuetas/objetos distantes em escala decrescente.
   - Adicionar animação de passo (*tween* de avanço + *head bobbing* sutil na câmera e no cajado) e transição rápida ao girar 90°.

4. **Controles de Locomoção:**
   - **Teclado (padrão *Vampire Crawlers*):** `W`/`↑` (avançar), `S`/`↓` (recuar), `A`/`D` ou `Q`/`E` / `←`/`→` (girar 90° ou *strafe*).
   - **UI tátil opcional:** botões direcionais discretos visíveis apenas na fase `'exploring'` para permitir navegação também por mouse/touch.

5. **Minimapa no HUD (`src/ui/`):**
   - Renderizar um minimapa compacto do andar atual exibindo células já reveladas, seta de posição/direção do jogador, encontros pendentes, pontos de interesse e localização do Guardião.

6. **Testes Automatizados (`tests/systems/`):**
   - Cobrir geração procedural/conectividade do mapa, colisão com paredes, rotações, atualização do *fog of war* e transição para combate no Vitest.

## Consequências

- **Positivas:** Entrega a sensação autêntica de andar pelo cenário em primeira pessoa inspirada em *Vampire Crawlers*, cria ritmo entre exploração e combate e dá agência ao jogador para escolher caminhos no andar.
- **Cuidados:** Garantir na geração do mapa que todo andar tenha caminho válido do início até o Guardião e limpar o estado de gestos ao transicionar de `'exploring'` para `'player_turn'`.
