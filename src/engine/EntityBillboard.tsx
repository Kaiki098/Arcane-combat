import React, { useEffect, useRef } from 'react';
import { Billboard } from '@react-three/drei';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import type { CombatEnemyState, CorridorEnemyPreview, SessionFxEvent } from '../types/events';
import type { EventBus } from '../systems/EventBus';
import type { CardinalDirection, DungeonCellType } from '../types/game';
import {
  DIRECTION_FORWARD_VECTOR,
  DIRECTION_RIGHT_VECTOR,
  TILE_SIZE,
} from './constants';
import { usePixelTexture } from './textureCache';

interface CombatEnemyBillboardProps {
  enemy: CombatEnemyState;
  playerX: number;
  playerY: number;
  direction: CardinalDirection;
  eventBus: EventBus;
}

export const CombatEnemyBillboard: React.FC<CombatEnemyBillboardProps> = React.memo(
  ({ enemy, playerX, playerY, direction, eventBus }) => {
    const groupRef = useRef<THREE.Group>(null);
    const lungeRef = useRef(0);
    const texture = usePixelTexture(enemy.archetype.spriteKey ?? 'dungeon-feat-encounter');

    useEffect(() => {
      return eventBus.on('session:fx', (fx: SessionFxEvent) => {
        if (fx.kind === 'enemy_lunge' && fx.enemyId === enemy.id) {
          lungeRef.current = 1;
        }
      });
    }, [eventBus, enemy.id]);

    const fwd = DIRECTION_FORWARD_VECTOR[direction];
    const right = DIRECTION_RIGHT_VECTOR[direction];
    const baseDist = 1.45;
    const baseX = playerX * TILE_SIZE + fwd.dx * baseDist + right.dx * enemy.slotOffset * 0.95;
    const baseZ = playerY * TILE_SIZE + fwd.dz * baseDist + right.dz * enemy.slotOffset * 0.95;

    useFrame(({ clock }, delta) => {
      const group = groupRef.current;
      if (!group) return;
      const t = clock.getElapsedTime();
      const hover = Math.sin(t * 2.8 + enemy.slotOffset) * 0.04;
      if (lungeRef.current > 0.01) {
        lungeRef.current *= Math.exp(-10 * Math.min(delta, 0.1));
      } else {
        lungeRef.current = 0;
      }

      const lungeDist = lungeRef.current * 0.45;
      group.position.set(
        baseX - fwd.dx * lungeDist,
        0.95 + hover,
        baseZ - fwd.dz * lungeDist,
      );
    });

    if (enemy.isDead) return null;

    const hpRatio = Math.max(0, Math.min(1, enemy.hp / enemy.maxHp));
    const statusTint =
      enemy.statusEffect?.type === 'stun'
        ? '#fde047'
        : enemy.statusEffect?.type === 'slow'
          ? '#67e8f9'
          : '#ffffff';

    return (
      <group ref={groupRef} position={[baseX, 0.95, baseZ]}>
        <Billboard follow lockX={false} lockY={false} lockZ={false}>
          <mesh>
            <planeGeometry args={[1.15, 1.15]} />
            <meshBasicMaterial
              key={texture ? texture.uuid : 'solid'}
              map={texture ?? undefined}
              color={texture ? statusTint : enemy.archetype.colorHex}
              transparent
              alphaTest={0.1}
            />
          </mesh>

          {/* Barra de HP acima da criatura */}
          <mesh position={[0, 0.72, 0.01]}>
            <planeGeometry args={[0.92, 0.1]} />
            <meshBasicMaterial color="#0b0914" />
          </mesh>
          <mesh position={[-(0.86 * (1 - hpRatio)) / 2, 0.72, 0.02]}>
            <planeGeometry args={[Math.max(0.01, 0.86 * hpRatio), 0.06]} />
            <meshBasicMaterial color={enemy.isFocused ? '#ef4444' : '#f59e0b'} />
          </mesh>
        </Billboard>

        {enemy.isFocused && (
          <mesh position={[0, -0.88, 0]} rotation={[-Math.PI / 2, 0, 0]}>
            <ringGeometry args={[0.45, 0.56, 24]} />
            <meshBasicMaterial color={enemy.archetype.accentHex} transparent opacity={0.75} />
          </mesh>
        )}
      </group>
    );
  },
);

export const CorridorEnemyBillboard: React.FC<{ preview: CorridorEnemyPreview }> = React.memo(
  ({ preview }) => {
    const groupRef = useRef<THREE.Group>(null);
    const texture = usePixelTexture(preview.spriteKey);
    const wx = preview.x * TILE_SIZE;
    const wz = preview.y * TILE_SIZE;

    useFrame(({ clock }) => {
      if (!groupRef.current) return;
      groupRef.current.position.y = 0.95 + Math.sin(clock.getElapsedTime() * 2.2 + preview.x) * 0.05;
    });

    return (
      <group ref={groupRef} position={[wx, 0.95, wz]}>
        <Billboard follow>
          <mesh>
            <planeGeometry args={[1.25, 1.25]} />
            <meshBasicMaterial
              key={texture ? texture.uuid : 'solid'}
              map={texture ?? undefined}
              color={texture ? '#ffffff' : '#ef4444'}
              transparent
              alphaTest={0.1}
            />
          </mesh>
        </Billboard>
      </group>
    );
  },
);

const POI_SPRITE_BY_CELL: Partial<Record<DungeonCellType, string>> = {
  chest: 'dungeon-feat-chest',
  secret_cache: 'dungeon-feat-secret-cache',
  shrine: 'dungeon-feat-shrine',
  key: 'dungeon-feat-key',
  trap: 'dungeon-feat-trap',
  exit: 'dungeon-feat-exit',
};

export const PoiBillboard: React.FC<{
  cellType: DungeonCellType;
  x: number;
  y: number;
}> = React.memo(({ cellType, x, y }) => {
  const spriteKey = POI_SPRITE_BY_CELL[cellType];
  const texture = usePixelTexture(spriteKey);
  if (!spriteKey) return null;

  const isTrap = cellType === 'trap';
  const wx = x * TILE_SIZE;
  const wz = y * TILE_SIZE;

  if (isTrap) {
    return (
      <mesh position={[wx, 0.03, wz]} rotation={[-Math.PI / 2, 0, 0]}>
        <planeGeometry args={[1.35, 1.35]} />
        <meshBasicMaterial
          key={texture ? texture.uuid : 'solid'}
          map={texture ?? undefined}
          color={texture ? '#ffffff' : '#f87171'}
          transparent
          alphaTest={0.1}
        />
      </mesh>
    );
  }

  return (
    <group position={[wx, 0.8, wz]}>
      <Billboard follow>
        <mesh>
          <planeGeometry args={[1.15, 1.15]} />
          <meshBasicMaterial
            key={texture ? texture.uuid : 'solid'}
            map={texture ?? undefined}
            color={texture ? '#ffffff' : '#fbbf24'}
            transparent
            alphaTest={0.1}
          />
        </mesh>
      </Billboard>
    </group>
  );
});
