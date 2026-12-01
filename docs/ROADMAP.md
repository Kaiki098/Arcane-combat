# Roadmap — Arcane Combat

Este documento organiza a evolução do **Arcane Combat**, separando o que já compõe a base atual das expansões planejadas.

---

## Fase 1 — MVP Atual (Implementado)

- Pipeline de visão computacional 100% no navegador (**OpenCV.js** com CLAHE + `cv.absdiff`; **MediaPipe** `HandLandmarker` com 21 landmarks a ~30 FPS).
- **Combate em Primeira Pessoa (2.5D)** com progressão por andares e salas (`DungeonScene`, `DungeonSystem`), incluindo Guardiões no fim de cada andar.
- **Magias por Selos e Lançamento Explícito (`SealSystem`):**
  - Selos elementais: **Fogo (`☝️`)**, **Gelo (`3 dedos`)** e **Raio (`🤙`)**.
  - **Punho (`✊`)** reinicia a criação e **Mão Aberta (`🖐️`)** lança a magia.
- **Descoberta de Receitas e Grimório Persistente (`RecipeBook`, `GrimoireStore`):** 12 receitas ocultas que o jogador descobre experimentando e registra em `localStorage`.
- **Dano por Velocidade (`TempoSystem`):** multiplicador baseado no tempo por selo (*RELÂMPAGO*, *VELOZ*, *NORMAL*, *LENTO*).
- **Progressão Roguelite (`ProgressionSystem`):** começa apenas com Fogo, ensina Gelo e Raio nas salas iniciais e oferece draft de 3 cartas (Dicas, Vitalidade, Carga Extra, Maestria, Recuperação).
- Suíte de testes automatizados com **Vitest** (79 testes).

---

## Fase 2 — Expansões Futuras

1. **4º Elemento (Gesto `✌️` já reservado no `GestureRecognizer`):**
   - Novo selo elemental (ex.: **Terra** ou **Arcano**) expandindo exponencialmente as combinações de 2 e 3 selos no Grimório.
2. **Efeitos Sonoros e Trilha Medieval:**
   - Feedback sonoro ao selar runas, lançar magias, descobrir novas magias e enfrentar chefes.
3. **Meta-Progressão entre Partidas:**
   - Essências arcanas acumuladas para desbloquear melhorias permanentes ou personagens iniciais diferentes.
4. **Calibração Assistida da Webcam:**
   - Tela opcional de calibração rápida para ajustar limiares do polegar (`🤙`) conforme a iluminação e câmera do usuário.
5. **Exploração em Grid (Blobber 1ª Pessoa — [ADR 0010](./adr/0010-exploracao-em-grid-blobber.md)):**
   - Mapa 2D por andar com corredores, bifurcações, baús/altares e Guardião; navegação passo a passo em 90°, *head bobbing*, *bump-to-combat* e minimapa no HUD.
