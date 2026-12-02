# Game Design — Arcane Combat

Este documento detalha as regras de combate, gestos, faixas de tempo, progressão e o catálogo completo de receitas do **Arcane Combat**.

---

## 1. Gestos e Papéis

| Gesto | Papel | Observação |
| :--- | :--- | :--- |
| ☝️ 1 dedo (indicador) | Selo de **Fogo** | Liberado desde o início |
| 3 dedos (indicador + médio + anelar) | Selo de **Gelo** | Desbloqueado ao limpar a Sala 1 |
| 🤙 Shaka (polegar + mindinho) | Selo de **Raio** | Desbloqueado ao limpar a Sala 2 |
| ✊ Punho fechado | **Reiniciar** criação | Exige `280ms` para evitar reset em transições |
| 🖐️ Mão aberta | **Lançar** magia montada | Ignorada se não houver selos montados |
| ✌️ 2 dedos | Reservado | Futuro 4º elemento |

Regras de criação:
- Máximo de **3 selos** por magia.
- Não é permitido repetir o mesmo selo em sequência imediata.
- Combinações sem receita **falham** e consomem 1 carga do turno.

---

## 2. Dano por Velocidade (Tempo por Selo)

O cronômetro inicia quando o primeiro selo é confirmado e para quando o lançamento (`🖐️`) é confirmado.

| Tempo por Selo | Faixa | Multiplicador |
| :--- | :--- | :--- |
| `≤ 500 ms` | **RELÂMPAGO** | `×2.0` |
| `≤ 800 ms` | **VELOZ** | `×1.5` |
| `≤ 1200 ms` | **NORMAL** | `×1.0` |
| `> 1200 ms` | **LENTO** | `×0.7` |

`Dano Final = basePower × efetividade elemental × tempo × maestria × (crítico 1.5x) × (bônus vs slow)`

---

## 3. Estrutura da Run e Progressão

A expedição pela *Torre do Desatino* possui um **arco fechado de 3 andares** (**6 combates** no total, **2 por andar** — 1 encontro comum guardando a Chave Arcana + 1 Guardião único do andar):

- **Andar 1 — Estufa Fosforescente:**
  - *Encontro 1/2 (Comum):* desbloqueio guiado do selo de **Gelo** (3 dedos).
  - *Encontro 2/2 (Guardiã — Dona Mandrágora):* desbloqueio guiado do selo de **Raio** (🤙).
- **Andar 2 — Forja Efervescente:** *Encontro 1/2* + *Guardião (Chef Borbulhão)* — ambos concedem draft de **3 cartas**.
- **Andar 3 — Biblioteca Tempestuosa (Final):** *Encontro 1/2* (draft de 3 cartas) + *Guardião Final (Arquivista Trovejante)* → abre o **Portal da Vitória** encerrando a incursão com vitória definitiva (`+250 XP` e desafio *Conquistador da Torre*).
- **Transição entre andares:** não há cura automática ao atravessar o Portal de Ascensão (a recuperação depende de Altares, Câmara Secreta e cartas de evolução).

Cartas do **draft de 3 escolhas** (por clique, `1/2/3 + Enter` ou gestos `☝️`/`3 dedos`/`🤙` + `🖐️`):
- **Pergaminho de Dica:** revela mais um selo de uma receita ainda não descoberta.
- **Vitalidade:** `+20` vida máxima e cura equivalente.
- **Barreira Arcana:** `-10%` de dano recebido (até `-40%`).
- **Conjuração Veloz:** `+15%` de bônus em conjurações rápidas.
- **Carga Extra:** `+1` lançamento por turno (teto de `6`).
- **Maestria:** `+20%` de dano para uma receita já descoberta.
- **Recuperação:** cura `40%` da vida máxima.

---

## 4. Exploração e Topologia dos Andares (`11×11`)

Cada andar da *Torre do Desatino* é gerado em um grid `11×11` de corredores em primeira pessoa:

- **Rotas Ramificadas com Loop:** A partir do vestíbulo da *Galeria dos Portais*, o jogador encontra uma encruzilhada em `T` dividindo o andar em duas alas (Oeste e Leste) interligadas por um atalho/loop central e convergindo diante da antecâmara do Guardião: uma ala concentra o **Encontro Comum + Chave Arcana**, enquanto a ala oposta é focada em **exploração** (Altar, Baú e Parede Secreta).
- **Chave Arcana e Portão Rúnico:** O acesso à sala do Guardião fica selado por um **Portão Rúnico**. É necessário derrotar o encontro da alcova lateral para coletar a **Chave Arcana** e destrancá-lo.
- **Fog of War e Passagens Secretas:** O minimapa revela apenas áreas efetivamente vistas pelo jogador (respeitando oclusão por paredes e portas). Cada andar esconde **1 parede secreta rachada** com brilho arcano sutil no 2.5D; avançar contra ela abre a **Câmara Secreta** (`+250 pts` + escolha entre **2 relíquias fortes sem penalidade**).
- **Pontos de Interesse (POIs) e Buffs de Exploração:**
  - **Baú Arcano:** concede `+150 pts` e sorteia 1 tesouro mecânico útil: **Escudo Arcano** (`+25`, absorve dano antes do HP), **Sobrecarga Arcana** (`+25%` de dano no próximo combate), **Elixir de Vitalidade** (`+25% HP` quando ferido) ou **Tomo de Sabedoria** (`+1 dica` no Grimório).
  - **Altar Arcano (3 escolhas — mouse, teclado ou gestos):** (1) **Bênção de Restauração** (`+30% HP`), (2) **Pacto de Poder** (`-20% HP máx` não-letal por melhoria permanente forte), ou (3) **Meditação Arcana** (`+1 dica` no Grimório + `+15 Escudo` + `+100 pts`; ou `+30 Escudo` se sem dicas).
  - **Armadilhas Rúnicas:** placas luminosas visíveis no piso 2.5D em corredores contornáveis (`1` no Andar 1, `1–2` nos Andares 2–3). Pisar dispara dano (`10` / `12` / `14`, absorvido por Escudo, mínimo `1 HP`); parar à frente e fazer **Punho (`✊`)**, `F`, `Espaço` ou clicar em **Dissipar** desarma com segurança e concede `+75 pts`.
- **Portal Pós-Guardião:** Derrotar o Guardião libera o **Portal de Ascensão** (Andares 1 e 2) ou o **Portal da Vitória** (Andar 3) logo atrás dele, permitindo continuar explorando o andar antes de avançar ou finalizar em 1 passo.

---

## 5. Catálogo de Receitas (SPOILER)

> [!WARNING]
> **Spoiler:** Esta seção contém todas as 12 combinações secretas de selos. A interface do jogo oculta as receitas não descobertas no Grimório (`???`).

| Selos | Magia | Elemento | Alvo | Poder Base | Efeito |
| :--- | :--- | :--- | :--- | :---: | :--- |
| `☝️` | Bola de Fogo | Fogo | Foco | 24 | — |
| `3 dedos` | Lança de Gelo | Gelo | Foco | 20 | *Slow* (ataque −35%) |
| `🤙` | Raio | Raio | Foco | 18 | *Stun* (sem ataque) |
| `☝️ → 3 dedos` | Vapor Escaldante | Fogo | Todos | 18 | *Slow* |
| `☝️ → 🤙` | Plasma Ígneo | Fogo | Foco | 40 | *Stun* |
| `3 dedos → ☝️` | Choque Térmico | Fogo | Foco | 34 | Crítico garantido |
| `3 dedos → 🤙` | Supercondutor | Raio | Todos | 22 | `+60%` vs alvos com *Slow* |
| `🤙 → ☝️` | Brasa Voltaica | Fogo | Todos | 21 | — |
| `🤙 → 3 dedos` | Tempestade de Granizo | Gelo | Todos | 18 | *Slow* |
| `☝️ → 🤙 → ☝️` | Tempestade Arcana | Fogo | Todos | 38 | — |
| `3 dedos → ☝️ → 🤙` | Cataclismo Elemental | Raio | Todos | 52 | *Stun* |
| `3 dedos → 🤙 → 3 dedos` | Prisma Congelante | Gelo | Foco | 58 | *Stun* |
