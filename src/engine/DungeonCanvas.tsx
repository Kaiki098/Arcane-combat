import React, { useEffect, useState } from 'react';
import { Canvas, useFrame } from '@react-three/fiber';
import { BIOME_THEMES } from '../config/biomes';
import type { EventBus } from '../systems/EventBus';
import type { RunSessionController } from '../systems/RunSessionController';
import type { SessionWorldSnapshot } from '../types/events';
import { BlenderTileMesh } from './BlenderTileMesh';
import {
  GLOBAL_MODEL_URLS,
  TILE_SIZE,
  WALL_HEIGHT,
  getBiomeFloorModelUrl,
  getBiomeWallModelUrl,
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
  const isInCombat = world.enemies.some((e) => !e.isDead);
  const wallModelUrl = getBiomeWallModelUrl(world.biome);
  const floorModelUrl = getBiomeFloorModelUrl(world.biome);

  return (
    <Canvas
      shadows
      dpr={[1, 2]}
      camera={{ fov: 70, near: 0.1, far: 45 }}
      style={{ width: '100%', height: '100%', display: 'block' }}
    >
      <color attach="background" args={[bgHex]} />
      <fogExp2 attach="fog" args={[bgHex, 0.1]} />
      <hemisphereLight args={['#ffffff', '#3a2c54', 1.15]} />

      <SessionTicker controller={sessionController} isPaused={isPaused} />

      <FirstPersonRig
        eventBus={eventBus}
        playerX={world.playerX}
        playerY={world.playerY}
        direction={world.direction}
        biome={world.biome}
        isPaused={isPaused}
      />

      {/* Grid modular 11x11 (paredes, portas, pisos e tetos) */}
      <group>
        {world.cells.map((row, y) =>
          row.map((cell, x) => {
            const wx = x * TILE_SIZE;
            const wz = y * TILE_SIZE;
            if (cell === 'wall' || cell === 'boss_door' || cell === 'secret_wall') {
              return (
                <BlenderTileMesh
                  key={`tile-${x}-${y}-${cell}`}
                  kind={cell}
                  biome={world.biome}
                  primaryModelUrl={wallModelUrl}
                  fallbackModelUrl={GLOBAL_MODEL_URLS.wall}
                  position={[wx, 0, wz]}
                />
              );
            }
            return (
              <React.Fragment key={`floor-${x}-${y}`}>
                <BlenderTileMesh
                  kind="floor"
                  biome={world.biome}
                  primaryModelUrl={floorModelUrl}
                  fallbackModelUrl={GLOBAL_MODEL_URLS.floor}
                  position={[wx, 0, wz]}
                />
                <mesh position={[wx, WALL_HEIGHT + 0.02, wz]} rotation={[Math.PI / 2, 0, 0]}>
                  <planeGeometry args={[TILE_SIZE, TILE_SIZE]} />
                  <meshStandardMaterial color={ceilHex} roughness={0.95} metalness={0.05} />
                </mesh>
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
