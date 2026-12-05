# Arcane Combat

Dungeon crawler 2D em **primeira pessoa** rodando 100% no navegador, no qual o jogador combina **selos elementais com gestos das mãos** na webcam para descobrir e lançar magias contra inimigos.

---

## Stack Tecnológica

- **TypeScript + Vite + React 19** — linguagem principal, bundler e interface declarativa.
- **React Three Fiber + Three.js (`@react-three/fiber`, `@react-three/drei`)** — cenário 2.5D em primeira pessoa com suporte a modelos `.glb` do Blender e sprites *billboard* pixel art.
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

## Controles por Gestos (Sistema de Selos)

Não há disparo automático nem necessidade de mirar: você monta a sequência de selos e escolhe quando lançar.

- **☝️ 1 Dedo (Indicador):** Selo de **Fogo** *(liberado desde o início)*
- **3 Dedos (Indicador, Médio e Anelar):** Selo de **Gelo** *(desbloqueado na masmorra)*
- **🤙 Shaka (Polegar e Mindinho):** Selo de **Raio** *(desbloqueado na masmorra)*
- **✊ Punho Fechado:** **Reinicia** os selos montados
- **🖐️ Mão Aberta:** **Lança** a magia montada (quanto mais rápido montar e lançar, maior o dano!)
- **Tecla `G`:** Abre/fecha o **Grimório**, onde ficam salvas as magias descobertas
- **Tecla `ESC` (em expedição):** Abre o **Menu da Expedição** (filtros, recalibração, reinício ou encerramento manual para ver o relatório da incursão)
- **Tela de Resultado da Expedição:** Exibida ao vencer, morrer ou encerrar manualmente, com atalhos **`R`** (reiniciar masmorra), **`G`** (consultar grimório) e **`ESC`** (voltar ao menu)

---

## Instalação e Execução

Pré-requisito: **Node.js 20+**, **pnpm** e uma webcam conectada (em `localhost` ou HTTPS).

```bash
# 1. Instalar dependências (o script postinstall copia os arquivos WASM do MediaPipe para public/wasm/mediapipe)
pnpm install

# 2. (Opcional para usar Celular como Câmera/Controle) Em outro terminal, inicie a sinalização WebSocket
pnpm dev:signal

# 3. Iniciar servidor de desenvolvimento (com HTTPS automático para liberar câmera no celular em rede local)
pnpm dev
```

Acesse `https://localhost:5173` (ou o IP da rede exibido no Vite para parear o celular via **Usar Celular (QR)**), clique em **ENTRAR NA TORRE** e autorize o acesso à webcam. Para produção em escala global do servidor de sinalização, use `server/cloudflare-worker.ts` com `server/wrangler.toml` e configure `VITE_SIGNALING_URL`.

---

## Scripts Disponíveis

```bash
pnpm dev        # Servidor de desenvolvimento (Vite + HTTPS local)
pnpm dev:signal # Servidor local de sinalização WebRTC / WebSocket Relay (:8787)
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

---

## Deploy (GitHub Pages)

O repositório conta com pipeline de CI/CD em `.github/workflows/deploy.yml` que executa os testes (`pnpm test`), gera o build com o `base` configurado dinamicamente (`VITE_BASE_PATH`) e publica `dist/` no GitHub Pages a cada push nas branches `main` ou `master` (ou via execução manual `workflow_dispatch`).

Para ativar no repositório do GitHub:
1. Acesse **Settings → Pages**.
2. Em **Build and deployment → Source**, selecione **GitHub Actions**.
3. Para habilitar o controle remoto via celular no GitHub Pages, publique o Worker em `server/` (`pnpm dlx wrangler deploy`) e adicione a variável de repositório **Settings → Secrets and variables → Actions → Variables → `VITE_SIGNALING_URL`** com a URL WebSocket publicada (ex.: `wss://arcane-combat-signaling.<subdominio>.workers.dev/ws`).

