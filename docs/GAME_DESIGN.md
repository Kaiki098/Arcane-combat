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

## 3. Progressão por Sala

- **Sala 1 → 2:** Desbloqueio guiado do selo de **Gelo** (3 dedos).
- **Sala 2 → 3:** Desbloqueio guiado do selo de **Raio** (🤙).
- **Salas seguintes:** Draft de **3 cartas** (seleção por clique ou gestos `☝️`/`3 dedos`/`🤙` + `🖐️`):
  - **Pergaminho de Dica:** revela mais um selo de uma receita ainda não descoberta.
  - **Vitalidade:** `+20` vida máxima e cura equivalente.
  - **Carga Extra:** `+1` lançamento por turno (teto de `6`).
  - **Maestria:** `+20%` de dano para uma receita já descoberta.
  - **Recuperação:** cura `40%` da vida máxima.

---

## 4. Catálogo de Receitas (SPOILER)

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
