# ADR 0012: Topologia 11×11 com Rotas Ramificadas, Portão Rúnico, Paredes Secretas e Portal de Ascensão

- **Status:** Aceito
- **Data:** 2026-12-01
- **Relacionado:** [ADR 0010](./0010-exploracao-em-grid-blobber.md), [ADR 0011](./0011-cenarios-25d-biomas-torre-do-desatino.md)

## Contexto

A primeira versão do `DungeonMapSystem` gerava um grid `9×9` em espinha dorsal linear (`y = 7 → 1`) com 1–2 becos curtos laterais, minimapa sempre visível sem ocultação real e ascensão automática ao derrotar o Guardião. Esse formato dava pouca agência espacial ao jogador durante a exploração em primeira pessoa.

## Decisão

Reestruturar a geração de andares e a exploração em grid preservando 100% da permanência espacial 360° e da compatibilidade com o motor 2.5D de corredores 1-tile (`BiomeRenderer`):

1. **Grid `11×11` com Rotas Ramificadas e Loop Central (`DungeonMapSystem`):**
   - Spawn fixo no vestíbulo da *Galeria dos Portais* em `(5, 9)` virado para `'north'`, abrindo imediatamente em uma encruzilhada em `T` em `(5, 8)` que divide o andar em **Ala Oeste** (`x = 3`) e **Ala Leste** (`x = 7`), interligadas por um **loop central** (`y = 6`) e convergindo diante da antecâmara do Guardião (`y = 4`).
   - Todas as variações procedurais mantêm o invariante de **zero blocos `2×2` abertos**, preservando perspectiva limpa no `BiomeRenderer`.
2. **Portão Rúnico e Chave Arcana (`boss_door`, `key`):**
   - O corredor do Guardião fica selado em `(5, 3)` pela célula `'boss_door'` (face 2.5D `'boss_door'`), exigindo a **Chave Arcana** (`'key'`) posicionada atrás do 3º encontro (`E3`) em uma alcova sorteada entre Oeste e Leste.
   - A topologia garante pelo menos **2 encontros mínimos** até a Chave (assegurando o desbloqueio guiado de Gelo e Raio no Andar 1 antes do primeiro Guardião), mantendo o 3º encontro como rota opcional de recompensa extra.
   - Ao destrancar `'boss_door'` com a Chave, o jogador avança para a soleira `(5, 3)` vendo o Guardião em `(5, 2)` e o Portal atrás dele antes de iniciar o combate no passo seguinte.
3. **Fog of War Real e Paredes Secretas (`secret_wall`, `secret_cache`):**
   - `revealAroundPlayer()` respeita oclusão de células opacas (`wall`, `boss_door`, `secret_wall`), impedindo vazamento de visão através de paredes ou portas fechadas.
   - `HudManager.renderMinimap()` passa a ocultar completamente células com `explored === false` e desenha `'secret_wall'` não descoberta como parede comum.
   - Cada andar gera 1 passagem secreta (`variant: 'secret_cracked'`) com rachaduras discretas e brilho arcano no 2.5D; ao avançar contra ela, a passagem abre e revela a câmara com `'secret_cache'` (`+250 pts` e `+1 dica` no Grimório, ou `+25% HP` como fallback).
4. **Portal de Ascensão Pós-Guardião (`exit`):**
   - Derrotar o Guardião em `(5, 2)` limpa a célula e retorna à fase `'exploring'`, permitindo explorar o restante do andar ou dar 1 passo ao norte para entrar no Portal de Ascensão (`(5, 1)`) e avançar de andar.
   - O marco único `landmark_boss` passa a ocupar a parede `(5, 0, south)` logo atrás do Portal.

## Consequências

- **Positivas:** Exploração com escolhas reais de rota, senso de descoberta via Fog of War e passagens secretas, objetivo claro por andar (Chave → Portão → Guardião → Portal) e liberdade pós-chefe.
- **Cuidados:** Manter a pré-geração das faces de paredes sólidas adjacentes a `'boss_door'`, `'secret_wall'` e `'secret_cache'` para que, ao abrir passagens, todas as paredes internas já tenham `WallFaceSpec` estável em 360°.
