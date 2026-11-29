import { cpSync, existsSync, mkdirSync } from 'node:fs';
import { resolve } from 'node:path';

const srcDir = resolve('node_modules/@mediapipe/tasks-vision/wasm');
const destDir = resolve('public/wasm/mediapipe');

if (existsSync(srcDir)) {
  mkdirSync(destDir, { recursive: true });
  cpSync(srcDir, destDir, { recursive: true });
  console.log('[postinstall] MediaPipe WASM files copied to public/wasm/mediapipe');
} else {
  console.warn('[postinstall] MediaPipe WASM directory not found, skipping copy.');
}
