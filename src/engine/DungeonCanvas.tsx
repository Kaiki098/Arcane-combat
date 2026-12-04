import React, { useEffect, useMemo, useState } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import { BIOME_THEMES } from '../config/biomes';
import type { BiomeId } from '../config/biomes';
import type { EventBus } from '../systems/EventBus';
import type { RunSessionController } from '../systems/RunSessionController';
import type { SessionWorldSnapshot } from '../types/events';
import {
  BlenderTileMesh,
  FloorEnvironmentModel,
  useModelAvailable,
} from './BlenderTileMesh';
import {
  GLOBAL_MODEL_URLS,
  TILE_SIZE,
  WALL_HEIGHT,
  getBiomeFloorModelUrl,
  getBiomeWallModelUrl,
  getFloorEnvironmentModelUrl,
} from './constants';
import {
  CombatEnemyBillboard,
  CorridorEnemyBillboard,
  PoiBillboard,
} from './EntityBillboard';
import { FirstPersonRig } from './FirstPersonRig';

interface DungeonCanvasProps {
  eventBus: EventBus;
  sessionController: RunSessionController;
  isPaused: boolean;
}

const SessionTicker: React.FC<{
  controller: RunSessionController;
  isPaused: boolean;
}> = ({ controller, isPaused }) => {
  useFrame(() => {
    if (!isPaused) {
      controller.tick(performance.now());
    }
  });
  return null;
};

function createCeilingPixelTexture(biome: BiomeId): THREE.CanvasTexture | null {
  if (typeof document === 'undefined') return null;
  const theme = BIOME_THEMES[biome];
  const shades = theme.ceilShades.map((hex) => `#${hex.toString(16).padStart(6, '0')}`);
  const size = 16;
  const canvas = document.createElement('canvas');
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext('2d');
  if (!ctx) return null;

  ctx.fillStyle = shades[1];
  ctx.fillRect(0, 0, size, size);

  ctx.fillStyle = shades[3];
  for (let i = 0; i < size; i++) {
    ctx.fillRect(i, 0, 1, 1);
    ctx.fillRect(i, 8, 1, 1);
    ctx.fillRect(0, i, 1, 1);
    ctx.fillRect(8, i, 1, 1);
  }
  ctx.fillStyle = shades[0];
  ctx.fillRect(3, 3, 2, 2);
  ctx.fillRect(11, 11, 2, 2);

  const tex = new THREE.CanvasTexture(canvas);
  tex.magFilter = THREE.NearestFilter;
  tex.minFilter = THREE.NearestFilter;
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.generateMipmaps = false;
  tex.needsUpdate = true;
  return tex;
}

export const DungeonCanvas: React.FC<DungeonCanvasProps> = ({
  eventBus,
  sessionController,
  isPaused,
}) => {
  const [world, setWorld] = useState<SessionWorldSnapshot>(() =>
    sessionController.getWorldSnapshot(),
  );

  useEffect(() => {
    return eventBus.on('session:world', (next) => {
      setWorld(next);
    });
  }, [eventBus]);

  const theme = BIOME_THEMES[world.biome];
  const bgHex = `#${theme.bgHex.toString(16).padStart(6, '0')}`;
  const ceilHex = `#${theme.ceilShades[1].toString(16).padStart(6, '0')}`;
  const ceilTex = useMemo(() => createCeilingPixelTexture(world.biome), [world.biome]);
  const isInCombat = world.enemies.some((e) => !e.isDead);
  const wallModelUrl = getBiomeWallModelUrl(world.biome);
  const floorModelUrl = getBiomeFloorModelUrl(world.biome);
  const floorEnvUrl = getFloorEnvironmentModelUrl(world.floor, world.biome);
  const hasFloorEnv = useModelAvailable(floorEnvUrl);

  return (
    <Canvas
      shadows
      dpr={0.55}
      gl={{ antialias: false, powerPreference: 'high-performance' }}
      camera={{ fov: 70, near: 0.1, far: 45 }}
      style={{ width: '100%', height: '100%', display: 'block', imageRendering: 'pixelated' }}
    >
      <color attach="background" args={[bgHex]} />
      <fogExp2 attach="fog" args={[bgHex, 0.12]} />
      <hemisphereLight args={['#ffffff', '#3a2c54', 1.25]} />

      <SessionTicker controller={sessionController} isPaused={isPaused} />

      <FirstPersonRig
        eventBus={eventBus}
        playerX={world.playerX}
        playerY={world.playerY}
        direction={world.direction}
        biome={world.biome}
        isPaused={isPaused}
      />

      {/* Cenário handcrafted do andar inteiro (.glb) + elementos dinâmicos (portas, segredos, POIs) */}
      {hasFloorEnv && <FloorEnvironmentModel url={floorEnvUrl} />}

      <group>
        {world.cells.map((row, y) =>
          row.map((cell, x) => {
            const wx = x * TILE_SIZE;
            const wz = y * TILE_SIZE;

            if (cell === 'boss_door' || cell === 'secret_wall') {
              const primaryUrl =
                cell === 'boss_door'
                  ? GLOBAL_MODEL_URLS.boss_door
                  : GLOBAL_MODEL_URLS.secret_wall;
              return (
                <BlenderTileMesh
                  key={`door-${x}-${y}-${cell}`}
                  kind={cell}
                  biome={world.biome}
                  primaryModelUrl={primaryUrl}
                  fallbackModelUrl={GLOBAL_MODEL_URLS.wall}
                  position={[wx, 0, wz]}
                />
              );
            }

            if (cell === 'wall') {
              if (hasFloorEnv) return null;
              return (
                <BlenderTileMesh
                  key={`wall-${x}-${y}`}
                  kind="wall"
                  biome={world.biome}
                  primaryModelUrl={wallModelUrl}
                  fallbackModelUrl={GLOBAL_MODEL_URLS.wall}
                  position={[wx, 0, wz]}
                />
              );
            }

            return (
              <React.Fragment key={`cell-${x}-${y}`}>
                {!hasFloorEnv && (
                  <>
                    <BlenderTileMesh
                      kind="floor"
                      biome={world.biome}
                      primaryModelUrl={floorModelUrl}
                      fallbackModelUrl={GLOBAL_MODEL_URLS.floor}
                      position={[wx, 0, wz]}
                    />
                    <mesh position={[wx, WALL_HEIGHT + 0.02, wz]} rotation={[Math.PI / 2, 0, 0]}>
                      <planeGeometry args={[TILE_SIZE, TILE_SIZE]} />
                      <meshStandardMaterial
                        key={ceilTex ? ceilTex.uuid : 'ceil-solid'}
                        map={ceilTex ?? undefined}
                        color={ceilTex ? '#ffffff' : ceilHex}
                        roughness={0.95}
                        metalness={0.02}
                      />
                    </mesh>
                  </>
                )}
                {world.explored[y]?.[x] && (
                  <PoiBillboard cellType={cell} x={x} y={y} />
                )}
              </React.Fragment>
            );
          }),
        )}
      </group>

      {/* Inimigos visíveis no corredor antes do combate */}
      {!isInCombat && (
        <group>
          {world.corridorPreviews.map((preview) => (
            <CorridorEnemyBillboard
              key={`preview-${preview.x}-${preview.y}`}
              preview={preview}
            />
          ))}
        </group>
      )}

      {/* Inimigos ativos no mesmo cenário 3D durante o combate */}
      {isInCombat && (
        <group>
          {world.enemies.map((enemy) => (
            <CombatEnemyBillboard
              key={enemy.id}
              enemy={enemy}
              playerX={world.playerX}
              playerY={world.playerY}
              direction={world.direction}
              eventBus={eventBus}
            />
          ))}
        </group>
      )}
    </Canvas>
  );
};
