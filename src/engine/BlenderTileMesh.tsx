import React, { Component, ReactNode, Suspense, useEffect, useMemo, useState } from 'react';
import { useGLTF } from '@react-three/drei';
import * as THREE from 'three';
import { BIOME_THEMES } from '../config/biomes';
import type { BiomeId } from '../config/biomes';
import { TILE_SIZE, WALL_HEIGHT } from './constants';
import { usePixelTexture } from './textureCache';

export type TileMeshKind = 'wall' | 'floor' | 'boss_door' | 'secret_wall';

interface BlenderTileMeshProps {
  kind: TileMeshKind;
  biome: BiomeId;
  primaryModelUrl: string;
  fallbackModelUrl: string;
  position: [number, number, number];
}

const availabilityCache = new Map<string, Promise<boolean>>();

function checkModelAvailable(url: string): Promise<boolean> {
  const cached = availabilityCache.get(url);
  if (cached) return cached;

  const promise = fetch(url, { method: 'GET' })
    .then(async (res) => {
      if (!res.ok) return false;
      const contentType = res.headers.get('content-type') ?? '';
      if (contentType.includes('text/html')) return false;
      const buffer = await res.arrayBuffer();
      if (buffer.byteLength < 12) return false;
      const view = new DataView(buffer);
      return view.getUint32(0, true) === 0x46546c67;
    })
    .catch(() => false);

  availabilityCache.set(url, promise);
  return promise;
}

function useResolvedModelUrl(primaryUrl: string, fallbackUrl: string): string | null {
  const [resolved, setResolved] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    void (async () => {
      if (await checkModelAvailable(primaryUrl)) {
        if (active) setResolved(primaryUrl);
        return;
      }
      if (await checkModelAvailable(fallbackUrl)) {
        if (active) setResolved(fallbackUrl);
        return;
      }
      if (active) setResolved(null);
    })();
    return () => {
      active = false;
    };
  }, [primaryUrl, fallbackUrl]);

  return resolved;
}

interface ErrorBoundaryProps {
  fallback: ReactNode;
  children: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
}

class ModelErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = { hasError: false };

  static getDerivedStateFromError(): ErrorBoundaryState {
    return { hasError: true };
  }

  render() {
    if (this.state.hasError) {
      return this.props.fallback;
    }
    return this.props.children;
  }
}

function enforceNearestFiltering(mat: THREE.Material): void {
  const std = mat as THREE.MeshStandardMaterial;
  const maps = [std.map, std.emissiveMap];
  for (const tex of maps) {
    if (!tex) continue;
    tex.magFilter = THREE.NearestFilter;
    tex.minFilter = THREE.NearestFilter;
    tex.generateMipmaps = false;
    tex.needsUpdate = true;
  }

  if (std.emissiveMap) {
    std.emissiveIntensity = Math.max(std.emissiveIntensity ?? 1, 1.5);
  }

  if (std.transparent || std.alphaTest > 0) {
    std.side = THREE.DoubleSide;
    std.alphaTest = Math.max(std.alphaTest, 0.45);
    std.transparent = false;
    std.depthWrite = true;
    std.depthTest = true;
    std.needsUpdate = true;
  }
}

function GLTFInstance({ url }: { url: string }) {
  const { scene } = useGLTF(url);

  const clonedScene = useMemo(() => {
    const clone = scene.clone(true);
    clone.traverse((obj) => {
      if ((obj as THREE.Mesh).isMesh) {
        const mesh = obj as THREE.Mesh;
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        if (Array.isArray(mesh.material)) {
          mesh.material.forEach(enforceNearestFiltering);
        } else if (mesh.material) {
          enforceNearestFiltering(mesh.material);
        }
      }
    });
    return clone;
  }, [scene]);

  return <primitive object={clonedScene} />;
}

function getWallSpriteKey(kind: TileMeshKind, biome: BiomeId): string | undefined {
  if (kind === 'boss_door') return 'dungeon-wall-boss-door';
  if (kind === 'secret_wall') return 'dungeon-wall-secret-cracked';
  if (kind === 'floor') return undefined;
  switch (biome) {
    case 'greenhouse':
      return 'dungeon-wall-greenhouse';
    case 'forge':
      return 'dungeon-wall-forge';
    case 'library':
      return 'dungeon-wall-library';
    case 'portal_gallery':
      return 'dungeon-wall-gallery';
  }
}

const GeometricFallback: React.FC<{ kind: TileMeshKind; biome: BiomeId }> = ({ kind, biome }) => {
  const theme = BIOME_THEMES[biome];
  const wallTex = usePixelTexture(getWallSpriteKey(kind, biome));

  if (kind === 'floor') {
    return (
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, 0]} receiveShadow>
        <planeGeometry args={[TILE_SIZE, TILE_SIZE]} />
        <meshStandardMaterial color={theme.floorShades[1]} roughness={0.92} metalness={0.05} />
      </mesh>
    );
  }

  const fallbackColor =
    kind === 'boss_door'
      ? theme.warmHex
      : kind === 'secret_wall'
        ? theme.trimShades[0]
        : theme.wallShades[0];

  return (
    <mesh position={[0, WALL_HEIGHT / 2, 0]} castShadow receiveShadow>
      <boxGeometry args={[TILE_SIZE, WALL_HEIGHT, TILE_SIZE]} />
      <meshStandardMaterial
        key={wallTex ? wallTex.uuid : 'solid'}
        map={wallTex ?? undefined}
        color={wallTex ? '#ffffff' : fallbackColor}
        roughness={0.9}
        metalness={0.02}
      />
    </mesh>
  );
};

export function useModelAvailable(url: string): boolean {
  const [available, setAvailable] = useState(false);

  useEffect(() => {
    let active = true;
    void checkModelAvailable(url).then((ok) => {
      if (active) setAvailable(ok);
    });
    return () => {
      active = false;
    };
  }, [url]);

  return available;
}

export const FloorEnvironmentModel: React.FC<{ url: string }> = React.memo(({ url }) => {
  return (
    <ModelErrorBoundary fallback={null}>
      <Suspense fallback={null}>
        <GLTFInstance url={url} />
      </Suspense>
    </ModelErrorBoundary>
  );
});

export const BlenderTileMesh: React.FC<BlenderTileMeshProps> = React.memo(
  ({ kind, biome, primaryModelUrl, fallbackModelUrl, position }) => {
    const modelUrl = useResolvedModelUrl(primaryModelUrl, fallbackModelUrl);
    const fallback = <GeometricFallback kind={kind} biome={biome} />;

    return (
      <group position={position}>
        {modelUrl ? (
          <ModelErrorBoundary fallback={fallback}>
            <Suspense fallback={fallback}>
              <GLTFInstance url={modelUrl} />
            </Suspense>
          </ModelErrorBoundary>
        ) : (
          fallback
        )}
      </group>
    );
  },
);
