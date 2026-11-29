# ADR 0002: Papel Funcional do OpenCV.js (CLAHE e Detecção de Movimento)

- **Status:** Aceito
- **Data:** 2026-11-28

## Contexto

O MediaPipe `HandLandmarker` já realiza a detecção da mão e extração dos 21 landmarks diretamente. Entretanto, o uso do OpenCV.js é obrigatório no projeto e não deve ser apenas decorativo, ao mesmo tempo em que `cv.Mat` não possui Garbage Collector e pode causar vazamento de memória no heap WebAssembly se usado sem controle.

## Decisão

Integrar o `OpenCV.js` no `OpenCvProcessor` com duas responsabilidades reais sobre frames reduzidos (`320x240`):
1. **Pré-processamento adaptativo de iluminação (CLAHE):** Converter o frame RGBA para `YCrCb`, aplicar CLAHE (*Contrast Limited Adaptive Histogram Equalization*) apenas no canal de luminância `Y`, recombinar e devolver para RGBA antes do MediaPipe. Isso melhora a detecção dos dedos em ambientes escuros ou com contraluz.
2. **Detecção de energia de movimento:** Calcular `cv.absdiff` entre o frame atual e o anterior em escala de cinza para gerar um índice normalizado (`0..1`) de movimento, exibido como feedback visual no painel da webcam.
3. **Gerenciamento estrito de memória:** Pré-alocar todos os `cv.Mat` necessários na inicialização e reutilizá-los no loop, liberando apenas no `dispose()`.

## Consequências

- **Positivas:** Uso tecnicamente justificável do OpenCV.js, melhoria real na robustez da detecção em baixa luz e zero alocação repetida de memória WASM por frame.
- **Negativas / Cuidados:** Aumento no tamanho do bundle inicial (WASM do OpenCV) e necessidade de manter `try/finally` e `dispose()` rigorosos em qualquer manutenção do processador.
