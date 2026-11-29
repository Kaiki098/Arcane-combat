# ADR 0008: Magias por Selos, Descoberta de Receitas e Progressão

- **Status:** Aceito
- **Data:** 2026-11-29
- **Substitui parcialmente:** [ADR 0007](./0007-primeira-pessoa-turboturn-e-combos.md) (disparo automático por gesto, cooldown ergonômico e multiplicador por alternância de gestos)

## Contexto

No modo em primeira pessoa (ADR 0007), cada gesto estabilizado disparava a magia automaticamente. Isso tirava o controle do jogador, gastava ações enquanto ele ainda posicionava a mão e deixava o jogo confuso. Queremos que o jogador **escolha quando lançar**, **crie magias combinando elementos** (estilo selos de Naruto), **descubra receitas por experimentação** e **evolua gradualmente**, começando com uma única magia.

## Decisão

1. **Gestos com papéis distintos** (`RecognizedGesture`):
   - Selos elementais: ☝️ 1 dedo = Fogo, 3 dedos (indicador, médio e anelar) = Gelo, 🤙 shaka (polegar + mindinho) = Raio.
   - 🖐️ mão aberta = **lançar** a magia montada; ✊ punho = **reiniciar** a criação.
   - ✌️ 2 dedos é reconhecido, mas reservado para um futuro elemento.
2. **Receitas por combinação ordenada de selos** (`config/recipes.ts`, `RecipeBook`): até 3 selos, sem o mesmo selo duas vezes seguidas. Combinação sem receita **falha** e gasta 1 carga do turno (`FIZZLE_COSTS_CHARGE`).
3. **`SealSystem` (puro):** máquina de estados que reage apenas à **mudança** do gesto estabilizado (nunca a um gesto sustentado). O cronômetro inicia no primeiro selo e termina no lançamento.
4. **Dano por velocidade de criação** (`TempoSystem`, `config/tempo.ts`): tempo por selo (tempo total ÷ nº de selos) classificado em faixas fixas — RELÂMPAGO ×2.0 (≤500 ms), VELOZ ×1.5 (≤800 ms), NORMAL ×1.0 (≤1200 ms), LENTO ×0.7. Faixas, e não curva contínua, por causa do ruído da webcam.
5. **Descoberta persistente** (`GrimoireStore`): receitas descobertas e dicas reveladas ficam em `localStorage`, via porta `IKeyValueStorage` (lógica pura e testável). A UI nunca revela uma receita antes da descoberta.
6. **Progressão por sala** (`ProgressionSystem`): a partida começa só com o selo de Fogo; as salas 1 e 2 ensinam Gelo e Raio (oferta forçada); depois há um draft de 3 cartas (Pergaminho de Dica, Vitalidade, Carga Extra, Maestria, Recuperação). Selos e melhorias valem apenas para a partida atual; as descobertas persistem.
7. **Reconhecimento de gestos:** o `GestureRecognizer` passa a detectar o polegar (distância ponta do polegar ↔ MCP do indicador normalizada pela palma + retidão das falanges) e usa **janelas de estabilização por gesto**: selos 130 ms, lançamento 160 ms e punho 280 ms (o punho exige mais para não reiniciar quando a mão passa por uma pose fechada ao trocar de selo).
8. **Cadência de visão** de ~18 para ~30 FPS (`FRAME_INTERVAL_MS` 33), pois selos rápidos pedem resposta curta.
9. **Limpeza:** removidos o modo top-down (`GameScene`, `Player`, `SpellProjectile`, `Enemy`, `WaveSystem`), o `ComboSystem` e toda a lógica de mira.

## Consequências

- **Positivas:** controle total do jogador sobre o momento do lançamento; aprendizado gradual; descoberta como motivação de rejogo; dano por habilidade; regras novas isoladas em sistemas puros com testes.
- **Negativas / Cuidados:** o reconhecimento do polegar (🤙) depende da webcam e pode exigir calibração (`THUMB_EXTENDED_RATIO`, `THUMB_STRAIGHT_COS`); a cadência de ~30 FPS pode pesar com o CLAHE ligado em máquinas fracas; os valores de poder das receitas e das faixas de tempo são iniciais e devem ser calibrados em playtest; sequências de 3 selos sem receita são frequentes e podem frustrar sem dicas (mitigado pelo Pergaminho de Dica).
