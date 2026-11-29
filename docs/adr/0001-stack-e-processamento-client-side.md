# ADR 0001: Stack Principal e Processamento 100% Client-Side

- **Status:** Aceito
- **Data:** 2026-11-28

## Contexto

O projeto precisa rodar integralmente no navegador (sem backend, sem Python e sem serviços externos de reconhecimento), combinando renderização de jogo 2D de fantasia medieval com captura e processamento de gestos via webcam em tempo real.

## Decisão

Adotar a seguinte stack:
- **TypeScript + Vite** como linguagem e bundler principal.
- **Phaser 3** para engine 2D (cenas, física Arcade, partículas, tweens e animações).
- **MediaPipe Tasks Vision (`HandLandmarker`)** para detecção dos 21 landmarks da mão via WebAssembly/GPU.
- **OpenCV.js (`@techstark/opencv-js`)** para processamento de imagem no pipeline de visão.

## Consequências

- **Positivas:** Execução local com baixa latência, privacidade do vídeo do usuário (nada sai do navegador), tipagem estática forte e ecossistema maduro para jogos 2D.
- **Negativas / Cuidados:** Necessidade de gerenciar corretamente arquivos `.wasm` e modelos `.task` no build do Vite, além de cuidar da performance na main thread.
