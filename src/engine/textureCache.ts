import { useEffect, useState } from 'react';
import * as THREE from 'three';
import { CREATURE_SPRITES } from '../config/creatures';
import { DUNGEON_SPRITE_ASSETS } from '../config/dungeonAssets';

const BASE = import.meta.env.BASE_URL ?? '/';

const keyToPath = new Map<string, string>();
for (const entry of CREATURE_SPRITES) {
  keyToPath.set(entry.key, `${BASE}sprites/creatures/${entry.file}`);
}
for (const entry of DUNGEON_SPRITE_ASSETS) {
  keyToPath.set(entry.key, `${BASE}assets/dungeon/${entry.file}`);
}
keyToPath.set('enemy-fire', `${BASE}sprites/enemy-fire.svg`);
keyToPath.set('enemy-ice', `${BASE}sprites/enemy-ice.svg`);
keyToPath.set('enemy-neutral', `${BASE}assets/dungeon/encounter.png`);

const texturePromiseCache = new Map<string, Promise<THREE.Texture | null>>();
const loadedTextureCache = new Map<string, THREE.Texture>();
const loader = new THREE.TextureLoader();

export function resolveSpritePath(spriteKey: string): string | null {
  return keyToPath.get(spriteKey) ?? null;
}

export function loadPixelTexture(spriteKey: string): Promise<THREE.Texture | null> {
  const existing = loadedTextureCache.get(spriteKey);
  if (existing) return Promise.resolve(existing);

  const pending = texturePromiseCache.get(spriteKey);
  if (pending) return pending;

  const url = resolveSpritePath(spriteKey);
  if (!url) return Promise.resolve(null);

  const promise = new Promise<THREE.Texture | null>((resolve) => {
    loader.load(
      url,
      (tex) => {
        tex.magFilter = THREE.NearestFilter;
        tex.minFilter = THREE.NearestFilter;
        tex.colorSpace = THREE.SRGBColorSpace;
        tex.generateMipmaps = false;
        tex.needsUpdate = true;
        loadedTextureCache.set(spriteKey, tex);
        resolve(tex);
      },
      undefined,
      () => resolve(null),
    );
  });

  texturePromiseCache.set(spriteKey, promise);
  return promise;
}

export function usePixelTexture(spriteKey: string | undefined): THREE.Texture | null {
  const [texture, setTexture] = useState<THREE.Texture | null>(() =>
    spriteKey ? loadedTextureCache.get(spriteKey) ?? null : null,
  );

  useEffect(() => {
    if (!spriteKey) {
      setTexture(null);
      return;
    }
    const cached = loadedTextureCache.get(spriteKey);
    if (cached) {
      setTexture(cached);
      return;
    }
    let active = true;
    loadPixelTexture(spriteKey).then((tex) => {
      if (active) setTexture(tex);
    });
    return () => {
      active = false;
    };
  }, [spriteKey]);

  return texture;
}
