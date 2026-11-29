# Roadmap — Arcane Combat

Este documento organiza a evolução do **Arcane Combat**, separando o escopo obrigatório do **MVP (Fase 1)** das expansões planejadas para as próximas fases.

---

## Fase 1 — MVP (Escopo Atual)

Baseado integralmente em [PROJECT_SPEC.md](../PROJECT_SPEC.md):
- Pipeline de visão computacional 100% no navegador (**OpenCV.js** com CLAHE + energia de movimento; **MediaPipe** `HandLandmarker` com 21 landmarks).
- Reconhecimento dos 3 gestos com estabilização temporal: **Fogo** (mão aberta), **Gelo** (punho fechado) e **Raio** (dois dedos).
- Mira livre controlada pela posição da mão na webcam (retículo suavizado + espelhamento horizontal).
- 3 tipos de inimigos (**Fogo**, **Gelo**, **Neutro**) com efetividade elemental, slow e stun.
- Sobrevivência em arena 2D (Phaser 3) com estética de fantasia medieval, HUD completo, painel da webcam com esqueleto e telas de início/encerramento.
- Suíte de testes automatizados com **Vitest** para lógica pura e contratos de visão.

---

## Fase 2 — Combos e Progressão Roguelite (Inspiração: *Vampire Crawlers*)

Expansões planejadas aproveitando a separação modular em `src/systems/`:

1. **Cadeias de Combo ("Arcane Turboturn"):**
   - Alternar gestos em sequência (ex.: **Gelo** → **Raio** → **Fogo**) ativa multiplicadores crescentes de dano (`1.5x → 2x → 3x`) e reações elementais especiais (como *Condutividade* em alvos congelados ou *Explosão Térmica*).
   - Recompensa o jogador por variar e encadear gestos com precisão na webcam.
2. **Draft de Pergaminhos e Evoluções entre Waves:**
   - Ao finalizar uma wave ou preencher a barra de XP, exibir 3 cartas/pergaminhos de melhoria (ex.: *Fogo Triplo*, *Raio em Cadeia*, *Aura Congelante*, *Fusão Elemental*).
   - Seleção interativa **apontando com o retículo da mão** sobre a carta desejada.
3. **Andares, Chefes e Meta-Progressão:**
   - Estruturar a sobrevivência em andares temáticos culminando em um **Boss** ao final de cada ciclo.
   - Sistema de essências/moedas arcanas persistidas localmente (`localStorage`) para desbloquear melhorias permanentes entre partidas.
