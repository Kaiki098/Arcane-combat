# ADR 0017 — Ambientes Handcrafted 13×13 (Estilo Vampire Crawlers) e Cenários por Andar no Blender

- **Status:** Aceito (substitui parcialmente o [ADR 0012](./0012-topologia-rotas-portao-segredos-portal.md))
- **Data:** 2026-12-04

## Contexto

Com a adoção do **React Three Fiber** (ADR 0016) e do pipeline no **Blender**, a geração procedural 11×11 estritamente em corredores de 1 tile limitava a criação de salas amplas, arquitetura vertical (pés-direitos duplos, arcos e pilares decorativos) e otimização de rota inspirada em **Vampire Crawlers**. Além disso, para editar detalhes ricos no Blender, os cenários estáticos precisam estar sincronizados 1:1 com a malha lógica de colisão.

## Decisão

1. **Layouts fixos 13×13 em `src/config/floors.ts`:**
   - Substituir a geração procedural de `DungeonMapSystem.generateFloor()` pelo carregamento determinístico de `FLOOR_LAYOUTS` (`13×13`, início em `(6, 11)`), incluindo salas abertas (`2×2+`), corredores táticos, desvios opcionais de armadilhas e arenas distintas para cada andar.
2. **Visibilidade total do mapa exceto Câmaras Secretas:**
   - No estilo *Vampire Crawlers*, o minimapa exibe todo o andar desde o início (`explored[y][x] = cell !== 'secret_cache'`), mantendo as **Câmaras Secretas (`secret_cache`) ocultas** e a parede secreta (`secret_wall`) disfarçada como `'wall'` em `getMinimapSnapshot()`, enquanto `getRawGrid()` mantém `'secret_wall'` para o cenário 3D renderizar `secret_wall.glb`.
3. **Arquivo único no Blender (`blender/arcane_floors.blend`) e 1 `.glb` estático por andar:**
   - Cada andar corresponde a uma Scene (`Floor1_Greenhouse`, `Floor2_Forge`, `Floor3_Library`) dentro de `blender/arcane_floors.blend`, posicionando cada célula `(x, y)` em `(x * 2.0, -y * 2.0, 0.0)` (alinhamento exato com `(x * 2, 0, y * 2)` após `export_yup=True`).
   - Toda geometria estática (`Geometry_Export`) é exportada para `public/assets/models/floors/floor{1,2,3}_{biome}.glb` e carregada de uma vez por `DungeonCanvas.tsx` via `FloorEnvironmentModel`, ficando os elementos dinâmicos (`boss_door`, `secret_wall`, POIs e inimigos `<Billboard>`) sob controle reativo do R3F.

## Consequências

- **Positivas:** Suporte a salas abertas e arquitetura vertical rica modelada diretamente no Blender sem quebrar colisão; redução de *draw calls* ao renderizar um único `.glb` por andar; exploração tática com leitura completa de rotas no minimapa mantendo segredos ocultos.
- **Cuidados:** Ao mover ou abrir novas passagens no Blender, manter o ASCII correspondente em `src/config/floors.ts` (e os testes em `tests/config/floors.test.ts`) sincronizado na escala `2.0m` por célula.
