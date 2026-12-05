# ADR 0018 — Controle Remoto por Celular via QR Code (WebRTC P2P + Fallback WebSocket Escalável)

- **Status:** Aceito
- **Data:** 2026-12-04

## Contexto

Jogadores em computadores sem webcam ou usando o jogo em uma **Smart TV** precisam de uma forma prática de capturar gestos e controlar a exploração sem instalar aplicativos nativos e sem exigir que o servidor processe vídeo. Além disso, a solução precisa escalar para muitos usuários simultâneos e funcionar atrás de redes restritas.

## Decisão

1. **Mesmo App com Lazy-Loading (`?controller=<CODE>`):**
   - `src/main.tsx` detecta o parâmetro de URL `?controller=` e carrega dinamicamente `<MobileControllerApp />` (`src/ui/controller/MobileControllerApp.tsx`), evitando baixar Three.js/R3F no celular.
   - O celular executa o `VisionService` (MediaPipe + OpenCV) localmente e envia apenas pacotes compactados via `StateDiffEncoder` (`src/network/StateDiffEncoder.ts`), além de oferecer um D-pad e botões touch de selos como fallback sem câmera.
2. **Transporte Híbrido (`WebRtcSignalingTransport` + `RemoteHostBridge`):**
   - Usa `IRemoteControllerTransport` (`src/types/remote.ts`) para abstrair o canal de entrada.
   - O pareamento via QR Code negocia um `RTCDataChannel` P2P (latência mínima, custo zero de tráfego no servidor). Caso o WebRTC não abra em `3.5s` por bloqueio de NAT/firewall, alterna automaticamente para `ws_relay` sobre o mesmo WebSocket.
3. **Sinalização Efêmera Escalável (`server/`):**
   - `server/node-signaling.ts` provê servidor local/self-hosted em Node (`pnpm dev:signal`) proxyado em `/ws` pelo Vite (com HTTPS local automático via `@vitejs/plugin-basic-ssl` para liberar `getUserMedia` na rede Wi-Fi).
   - `server/cloudflare-worker.ts` + `server/wrangler.toml` implementam o mesmo protocolo via **Cloudflare Workers + Durable Objects** (`RoomDurableObject`), isolando cada sala na edge com TTL de 5 minutos e limite de 1 host + 1 controle.

## Consequências

- **Positivas:** Servidores não processam vídeo; P2P absorve a maior parte do tráfego; fallback WebSocket garante funcionamento em redes corporativas/acadêmicas; `IRemoteControllerTransport` deixa o caminho pronto para futuros transportes nativos (Bluetooth BLE/LAN no Tauri/Capacitor).
- **Cuidados:** Navegadores móveis exigem HTTPS para acessar a câmera em IPs de rede local (atendido em dev pelo `@vitejs/plugin-basic-ssl`).
