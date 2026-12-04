import React, { useEffect, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import * as THREE from 'three';
import { BIOME_THEMES } from '../config/biomes';
import type { BiomeId } from '../config/biomes';
import type { EventBus } from '../systems/EventBus';
import type { CardinalDirection, ExploreAction } from '../types/game';
import { DIRECTION_YAW, EYE_HEIGHT, TILE_SIZE } from './constants';

interface FirstPersonRigProps {
  eventBus: EventBus;
  playerX: number;
  playerY: number;
  direction: CardinalDirection;
  biome: BiomeId;
  isPaused: boolean;
}

function shortestAngleDiff(current: number, target: number): number {
  let diff = (target - current) % (Math.PI * 2);
  if (diff > Math.PI) diff -= Math.PI * 2;
  if (diff < -Math.PI) diff += Math.PI * 2;
  return diff;
}

export const FirstPersonRig: React.FC<FirstPersonRigProps> = ({
  eventBus,
  playerX,
  playerY,
  direction,
  biome,
  isPaused,
}) => {
  const { camera } = useThree();
  const torchRef = useRef<THREE.PointLight>(null);

  const targetPos = useRef(new THREE.Vector3(playerX * TILE_SIZE, EYE_HEIGHT, playerY * TILE_SIZE));
  const currentPos = useRef(new THREE.Vector3(playerX * TILE_SIZE, EYE_HEIGHT, playerY * TILE_SIZE));
  const targetYaw = useRef(DIRECTION_YAW[direction]);
  const currentYaw = useRef(DIRECTION_YAW[direction]);
  const bobPhase = useRef(0);
  const shakeAmount = useRef(0);
  const initialized = useRef(false);

  useEffect(() => {
    targetPos.current.set(playerX * TILE_SIZE, EYE_HEIGHT, playerY * TILE_SIZE);
    targetYaw.current = DIRECTION_YAW[direction];

    if (!initialized.current) {
      initialized.current = true;
      currentPos.current.copy(targetPos.current);
      currentYaw.current = targetYaw.current;
      camera.position.copy(currentPos.current);
      camera.rotation.set(0, currentYaw.current, 0, 'YXZ');
    }
  }, [playerX, playerY, direction, camera]);

  useEffect(() => {
    return eventBus.on('session:fx', (fx) => {
      if (fx.kind === 'shake') {
        shakeAmount.current = Math.max(shakeAmount.current, fx.intensity * 0.08);
      }
    });
  }, [eventBus]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.repeat || isPaused) return;
      let action: ExploreAction | null = null;
      switch (e.code) {
        case 'KeyW':
        case 'ArrowUp':
          action = 'forward';
          break;
        case 'KeyS':
        case 'ArrowDown':
          action = 'backward';
          break;
        case 'KeyA':
        case 'ArrowLeft':
          action = 'turn_left';
          break;
        case 'KeyD':
        case 'ArrowRight':
          action = 'turn_right';
          break;
        case 'KeyQ':
          action = 'strafe_left';
          break;
        case 'KeyE':
          action = 'strafe_right';
          break;
        case 'KeyF':
        case 'Space':
          action = 'disarm';
          break;
      }
      if (action) {
        e.preventDefault();
        eventBus.emit('explore:action', action);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [eventBus, isPaused]);

  useFrame(({ clock }, delta) => {
    const dt = Math.min(delta, 0.1);
    const posLerp = 1 - Math.exp(-13 * dt);
    const rotLerp = 1 - Math.exp(-15 * dt);

    currentPos.current.lerp(targetPos.current, posLerp);
    const yawDiff = shortestAngleDiff(currentYaw.current, targetYaw.current);
    currentYaw.current += yawDiff * rotLerp;

    const remainingDist = currentPos.current.distanceTo(targetPos.current);
    let bobOffset = 0;
    if (remainingDist > 0.02) {
      bobPhase.current += dt * 18;
      bobOffset = Math.sin(bobPhase.current) * Math.min(0.055, remainingDist * 0.06);
    } else {
      bobPhase.current = 0;
    }

    let shakeX = 0;
    let shakeY = 0;
    if (shakeAmount.current > 0.001) {
      shakeX = (Math.random() - 0.5) * shakeAmount.current;
      shakeY = (Math.random() - 0.5) * shakeAmount.current;
      shakeAmount.current *= Math.exp(-14 * dt);
    } else {
      shakeAmount.current = 0;
    }

    camera.position.set(
      currentPos.current.x + shakeX,
      currentPos.current.y + bobOffset + shakeY,
      currentPos.current.z,
    );
    camera.rotation.set(0, currentYaw.current, 0, 'YXZ');

    if (torchRef.current) {
      torchRef.current.position.set(currentPos.current.x, currentPos.current.y + 0.15, currentPos.current.z);
      torchRef.current.intensity = 2.6 + Math.sin(clock.getElapsedTime() * 6.5) * 0.18;
    }
  });

  const warmHex = BIOME_THEMES[biome].warmHex;

  return (
    <pointLight
      ref={torchRef}
      color={warmHex}
      intensity={2.6}
      distance={14}
      decay={1.6}
      castShadow
    />
  );
};
