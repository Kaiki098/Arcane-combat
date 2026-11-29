# ADR 0006: Migração para Phaser 4 e Gerenciador de Pacotes pnpm

- **Status:** Aceito
- **Data:** 2026-11-28
- **Substitui parcialmente:** [ADR 0001](./0001-stack-e-processamento-client-side.md)

## Contexto

Inicialmente o projeto foi configurado com Phaser 3 e `npm`. Com o lançamento estável do **Phaser 4** (nova arquitetura de renderização WebGL baseada em Render Nodes e sistema unificado de filtros/tint) e a preferência por um gerenciador de pacotes mais rápido e determinístico, decidiu-se atualizar a engine e o gerenciador de pacotes ainda no estágio inicial do MVP.

## Decisão

1. Atualizar a engine 2D para **Phaser 4 (`^4.0.0`)**, ajustando qualquer API alterada na migração v3 → v4 (como imports ESM ou tinting/efeitos, quando aplicável).
2. Adotar **pnpm** (`packageManager: pnpm@11.28.5`) como gerenciador de pacotes oficial do repositório, substituindo `package-lock.json` por `pnpm-lock.yaml`.

## Consequências

- **Positivas:** Engine 2D na versão mais recente com renderizador WebGL moderno, instalações mais rápidas e `node_modules` estrito via `pnpm`.
- **Negativas / Cuidados:** Todos os scripts de desenvolvimento, teste e build devem ser executados com `pnpm` (`pnpm dev`, `pnpm test`, `pnpm build`).
