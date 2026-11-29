# ADR 0003: Mecânica de Mira Livre pela Mão e Disparo com Cooldown

- **Status:** Aceito
- **Data:** 2026-11-28

## Contexto

A especificação define três gestos para selecionar e lançar magias (Mão aberta = Fogo, Punho fechado = Gelo, Dois dedos = Raio), mas o disparo não deve ser automático (auto-aim), exigindo que o jogador mire nos inimigos usando a webcam.

## Decisão

Adotar o modelo **Arena Central + Retículo de Mira Livre**:
1. O mago permanece posicionado no centro da arena enquanto inimigos avançam a partir das bordas.
2. A posição do centro da palma da mão (`landmark 9`) é mapeada para um retículo mágico na arena, com:
   - **Espelhamento horizontal** (`1 - x`), alinhando o movimento físico da mão ao movimento na tela.
   - **Deadzone de borda** (ex.: mapear `[0.15, 0.85]` da câmera para `[0, 1]` da tela) para alcançar todos os cantos sem perder a mão do enquadramento.
   - **Suavização exponencial (Lerp)** a 60 FPS no Phaser para eliminar tremores entre atualizações da visão.
3. Quando um gesto válido está estabilizado e há mira ativa, os projéteis são disparados do mago na direção exata do vetor `(mago -> retículo)`, respeitando o cooldown individual de cada magia.

## Consequências

- **Positivas:** Jogabilidade responsiva e intuitiva usando apenas uma mão, sem exigir teclado para movimentação.
- **Negativas / Cuidados:** Se a mão sair do campo de visão da webcam, os disparos são pausados e o retículo sinaliza ausência de detecção até o retorno da mão.
