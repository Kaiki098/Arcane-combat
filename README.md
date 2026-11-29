# Arcane Combat

Jogo 2D de fantasia medieval rodando 100% no navegador no qual o jogador utiliza gestos das mãos capturados pela webcam para **mirar livremente** e lançar magias elementais contra hordas de inimigos.

---

## Stack Tecnológica

- **TypeScript + Vite** — linguagem principal e bundler.
- **Phaser 4** — engine 2D (arena, física Arcade, partículas, cenas e animações).
- **MediaPipe Tasks Vision (`HandLandmarker`)** — rastreamento em tempo real dos 21 landmarks da mão via WebAssembly/GPU.
- **OpenCV.js (`@techstark/opencv-js`)** — processamento de imagem real integrado ao pipeline de visão.
- **Vitest** — testes unitários e de orquestração.

Todo o processamento de visão computacional ocorre **localmente no navegador**, sem backend ou serviços externos.

---

## Como o OpenCV.js é utilizado

O módulo `src/vision/OpenCvProcessor.ts` aplica duas etapas reais de visão computacional sobre frames reduzidos (`320x240`):

1. **Pré-processamento adaptativo de iluminação (CLAHE):** converte o frame para o espaço de cor `YCrCb`, aplica *Contrast Limited Adaptive Histogram Equalization* apenas no canal de luminância `Y` e converte de volta para `RGBA` antes do MediaPipe. Isso melhora a detecção dos dedos em ambientes escuros ou com contraluz (pode ser alternado em tempo real no painel da webcam pelo botão **CLAHE: ON/OFF**).
2. **Detecção de energia de movimento (`cv.absdiff`):** compara o frame atual e o anterior em escala de cinza para calcular um índice normalizado (`0..1`) de movimento exibido como telemetria no painel da webcam.
3. **Gestão segura de memória WASM:** todas as matrizes `cv.Mat`, `MatVector` e instância `CLAHE` são pré-alocadas em `init()` e liberadas explicitamente em `dispose()`, evitando vazamentos de memória no heap WebAssembly.

---

## Controles por Gestos e Combos (Primeira Pessoa)

O combate ocorre em **primeira pessoa** pelo sistema **Turboturn** (sem necessidade de mirar com o braço). Alterne os gestos para acumular multiplicadores (`x1.0 → x1.5 → x2.0...`) e ativar reações elementais:

- **Fogo (Mão Aberta):** dano elevado; **SUPER EFETIVO!** contra inimigos de Gelo.
- **Gelo (Punho Fechado):** reduz o dano do ataque inimigo (*Slow*); **SUPER EFETIVO!** contra inimigos de Fogo.
- **Raio (Dois Dedos — indicador e médio):** atordoa (*Stun*) impedindo o inimigo de atacar no turno.
- **Reações Elementais:** `Gelo → Fogo` (*Choque Térmico* — crítico garantido), `Gelo → Raio` (*Supercondutor* — dano em área) e `Fogo → Raio → Fogo` (*Tempestade Arcana* — dano em área).

---

## Instalação e Execução

Pré-requisito: **Node.js 20+**, **pnpm** e uma webcam conectada (em `localhost` ou HTTPS).

```bash
# 1. Instalar dependências (o script postinstall copia os arquivos WASM do MediaPipe para public/wasm/mediapipe)
pnpm install

# 2. Iniciar servidor de desenvolvimento
pnpm dev
```

Acesse `http://localhost:5173` no navegador, clique em **INICIAR BATALHA** e autorize o acesso à webcam. Você pode encerrar ou reativar a câmera a qualquer momento pelo botão no painel **Visão Arcana**.

---

## Scripts Disponíveis

```bash
pnpm dev        # Servidor de desenvolvimento (Vite)
pnpm typecheck  # Verificação estrita de tipos (tsc --noEmit)
pnpm test       # Executa a suíte de testes automatizados (Vitest)
pnpm test:watch # Executa os testes em modo watch
pnpm build      # Verifica tipos e gera o build de produção em dist/
pnpm preview    # Pré-visualiza o build de produção localmente
```

---

## Documentação e Arquitetura

Toda a documentação técnica, decisões arquiteturais (ADRs) e roadmap estão organizados em [docs/README.md](./docs/README.md):

- [Arquitetura do Sistema](./docs/ARCHITECTURE.md)
- [Architecture Decision Records (ADRs)](./docs/adr/README.md)
- [Roadmap (Fase 2+)](./docs/ROADMAP.md)
