# Regras do Projeto — Arcane Combat

Este arquivo define diretrizes obrigatórias para qualquer agente de IA atuando neste repositório.

## 1. Documentação Sempre Atualizada (`docs/`)

Toda documentação técnica do projeto deve residir em `docs/` e ser mantida sincronizada com o código:

1. **Novas decisões arquiteturais ou de design:**
   - Sempre que tomar ou alterar uma decisão técnica relevante (ex.: troca de biblioteca, mudança na mecânica de mira/gestos, alteração de contratos entre módulos, estratégia de performance ou testes), crie um novo ADR em `docs/adr/NNNN-titulo-curto.md` seguindo o padrão existente.
   - Atualize a tabela de índice em `docs/adr/README.md`.
2. **Mudanças estruturais ou de fluxo:**
   - Ao adicionar, remover ou renomear módulos em `src/` ou alterar contratos em `src/types/`, atualize `docs/ARCHITECTURE.md`.
3. **Instruções de uso, build e testes:**
   - Ao alterar scripts, dependências ou passos de execução/testes, mantenha o `README.md` na raiz atualizado.
4. **Regra de conclusão:**
   - Nenhuma tarefa que modifique arquitetura, contratos, mecânicas ou configuração do projeto deve ser considerada concluída sem verificar se `docs/` e `README.md` refletem o estado atual do código.

## 2. Qualidade, Arquitetura e Testes

- Mantenha a separação estrita entre visão computacional (`src/vision/`), regras puras (`src/systems/`), engine Phaser (`src/game/`) e interface (`src/ui/`). Não importe Phaser dentro de `src/vision/` ou `src/systems/`.
- Toda lógica pura nova ou modificada (`GestureRecognizer`, `CombatSystem`, `WaveSystem`, `GameState`, `EventBus`) deve possuir testes automatizados correspondentes em `tests/` e passar no `vitest`.
- Qualquer uso de `cv.Mat` no `OpenCvProcessor` deve reutilizar buffers pré-alocados ou garantir liberação explícita via `.delete()` / `dispose()`.
