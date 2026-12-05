# Architecture Decision Records (ADRs)

Este diretório armazena todas as decisões arquiteturais relevantes do projeto **Arcane Combat**.

## Índice de ADRs

| ID | Título | Status |
| :--- | :--- | :--- |
| [0001](./0001-stack-e-processamento-client-side.md) | Stack principal e processamento 100% client-side | Aceito |
| [0002](./0002-uso-real-opencv-clahe-e-motion.md) | Papel funcional do OpenCV.js (CLAHE e detecção de movimento) | Aceito |
| [0003](./0003-mecanica-de-mira-e-disparo.md) | Mecânica de mira livre pela mão e disparo com cooldown | Substituído pelo 0007 |
| [0004](./0004-arquitetura-desacoplada-e-loop-visao.md) | Arquitetura desacoplada, EventBus e separação de FPS | Aceito |
| [0005](./0005-estrategia-de-testes-automatizados.md) | Estratégia de testes automatizados com Vitest e Ports/Adapters | Aceito |
| [0006](./0006-migracao-phaser-4-e-pnpm.md) | Migração para Phaser 4 e gerenciador de pacotes pnpm | Substituído pelo 0016 (mantém pnpm) |
| [0007](./0007-primeira-pessoa-turboturn-e-combos.md) | Combate em primeira pessoa (Blobber 2.5D) e sistema Turboturn | Parcialmente substituído pelo 0008 |
| [0008](./0008-jutsus-por-selos-descoberta-e-progressao.md) | Magias por selos, descoberta de receitas e progressão | Aceito |
| [0009](./0009-perfil-persistente-e-ui-santuario.md) | Perfil persistente e interface fullscreen do Santuário e Evoluções | Aceito |
| [0010](./0010-exploracao-em-grid-blobber.md) | Exploração em grid (Blobber 1ª pessoa) inspirada em Vampire Crawlers | Aceito |
| [0011](./0011-cenarios-25d-biomas-torre-do-desatino.md) | Cenários 2.5D pixel-art em 3 camadas (Biomas da Torre do Desatino) | Aceito |
| [0012](./0012-topologia-rotas-portao-segredos-portal.md) | Topologia 11×11 com rotas ramificadas, portão rúnico, segredos e portal | Parcialmente substituído pelo 0017 |
| [0013](./0013-arco-tres-andares-dois-combates-vitoria.md) | Arco fechado de 3 andares, 2 combates por andar e condição de vitória | Aceito |
| [0014](./0014-pois-interativos-escudo-e-armadilhas-runicas.md) | POIs interativos, Escudo Arcano, Sobrecarga e Armadilhas Rúnicas | Aceito |
| [0015](./0015-tela-finalizacao-masmorra-e-telemetria-run.md) | Tela de finalização da masmorra (HTML/CSS) e telemetria de run | Aceito |
| [0016](./0016-migracao-react-r3f.md) | Migração para React 19 + React Three Fiber (2.5D) e RunSessionController | Aceito |
| [0017](./0017-ambientes-handcrafted-blender.md) | Ambientes handcrafted 13×13 (Vampire Crawlers) e cenários por andar no Blender | Aceito |
| [0018](./0018-controle-remoto-celular-webrtc-escalavel.md) | Controle remoto por celular via QR Code (WebRTC P2P + Fallback WS) | Aceito |

---

## Como criar um novo ADR

Sempre que uma decisão arquitetural importante for tomada ou alterada:
1. Crie um arquivo `docs/adr/NNNN-titulo-curto.md` seguindo a numeração sequencial.
2. Use a estrutura: **Status**, **Contexto**, **Decisão** e **Consequências**.
3. Adicione uma linha na tabela acima.
