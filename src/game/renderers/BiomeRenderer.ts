import Phaser from 'phaser';
import { BIOME_THEMES } from '../../config/biomes';
import type { BiomeId, BiomeTheme } from '../../config/biomes';
import { GAME_HEIGHT, GAME_WIDTH } from '../../config/constants';
import { getFeatureTextureKey, getWallTextureKey } from '../../config/dungeonAssets';
import type { VisibleSlice, WallFaceSpec } from '../../systems/DungeonMapSystem';

export type RenderMode = 'exploring' | 'combat';

export interface BiomeRenderOptions {
  mode: RenderMode;
  offsetX?: number;
  offsetY?: number;
  /** Interpolação de avanço 3D (0..1) durante a animação de passo */
  stepProgress?: number;
  timeMs?: number;
}

interface FrameRect {
  l: number;
  r: number;
  t: number;
  b: number;
}

interface Point2D {
  x: number;
  y: number;
}

/** Quadrilátero projetado em tela com coordenadas UV canônicas (u: esquerda→direita no mundo, v: teto→chão). */
interface WallQuad {
  tl: Point2D;
  tr: Point2D;
  br: Point2D;
  bl: Point2D;
}

interface UClip {
  uMin: number;
  uMax: number;
}

const FULL_U_CLIP: UClip = { uMin: 0, uMax: 1 };
const BOOK_PALETTE = [0xff7c57, 0xf8cd72, 0x5de2e7, 0x68f2b8, 0xba91ff, 0xf472b6] as const;
const DEPTH_TINTS = [0xffffff, 0xc8bedb, 0x9386ab, 0x63577a] as const;
const WALL_SIDE_STRIPS = 14;

const BASE_FRAMES: readonly FrameRect[] = [
  { l: 0, r: GAME_WIDTH, t: 0, b: GAME_HEIGHT },
  { l: 215, r: GAME_WIDTH - 215, t: 84, b: GAME_HEIGHT - 120 },
  { l: 386, r: GAME_WIDTH - 386, t: 162, b: GAME_HEIGHT - 224 },
  { l: 502, r: GAME_WIDTH - 502, t: 216, b: GAME_HEIGHT - 298 },
  { l: 574, r: GAME_WIDTH - 574, t: 250, b: GAME_HEIGHT - 344 },
];

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

/**
 * Renderizador 3D/2.5D unificado por faces pré-geradas no mundo:
 * - Em 'exploring': cada parede (frontal, lateral esquerda, lateral direita ou fundo de abertura)
 *   é renderizada pela mesma função `drawWallFace(quad, faceSpec)`, garantindo 100% de
 *   permanência visual ao girar 90°/180° e caminhar pelo andar.
 * - Em 'combat': exibe a arte oficial completa do Figma (1504×680) atrás das criaturas.
 */
export class BiomeRenderer {
  private readonly scene: Phaser.Scene;
  private readonly backdropImage: Phaser.GameObjects.Image;
  private readonly corridorGraphics: Phaser.GameObjects.Graphics;
  private readonly fgGraphics: Phaser.GameObjects.Graphics;
  private readonly wallImagePool: Phaser.GameObjects.Image[] = [];
  private readonly featureImagePool: Phaser.GameObjects.Image[] = [];
  private wallPoolCursor = 0;
  private featurePoolCursor = 0;
  private currentTextureKey = '';

  constructor(scene: Phaser.Scene) {
    this.scene = scene;
    const initialKey = BIOME_THEMES.portal_gallery.textureKey;
    const key = scene.textures.exists(initialKey) ? initialKey : '__DEFAULT';
    this.backdropImage = scene.add
      .image(GAME_WIDTH / 2, GAME_HEIGHT / 2, key)
      .setDepth(0);
    this.currentTextureKey = key;

    this.corridorGraphics = scene.add.graphics().setDepth(2);
    this.fgGraphics = scene.add.graphics().setDepth(18);
  }

  public render(
    biomeId: BiomeId,
    slices: VisibleSlice[],
    options: BiomeRenderOptions,
  ): void {
    const theme = BIOME_THEMES[biomeId];
    const mode = options.mode;
    const offsetX = options.offsetX ?? 0;
    const offsetY = options.offsetY ?? 0;
    const stepProgress = Math.max(0, Math.min(1, options.stepProgress ?? 0));
    const timeMs = options.timeMs ?? 0;

    const g = this.corridorGraphics;
    const fg = this.fgGraphics;
    g.clear();
    fg.clear();
    this.resetSpritePools();

    if (
      this.scene.textures.exists(theme.textureKey) &&
      this.currentTextureKey !== theme.textureKey
    ) {
      this.backdropImage.setTexture(theme.textureKey);
      this.currentTextureKey = theme.textureKey;
    }

    if (mode === 'combat') {
      this.renderCombatBackdrop(offsetX, offsetY);
      this.drawAmbientEffects(fg, biomeId, offsetX, offsetY, timeMs);
      return;
    }

    // Em exploração, o cenário 3D usa apenas as faces pré-geradas no mundo (sem imagem flutuante)
    this.backdropImage.setVisible(false);
    this.renderExploration3D(g, theme, slices, offsetX, offsetY, stepProgress, timeMs);
    this.drawAmbientEffects(fg, biomeId, offsetX, offsetY, timeMs);
  }

  public destroy(): void {
    this.backdropImage.destroy();
    this.corridorGraphics.destroy();
    this.fgGraphics.destroy();
    for (const img of this.wallImagePool) img.destroy();
    for (const img of this.featureImagePool) img.destroy();
    this.wallImagePool.length = 0;
    this.featureImagePool.length = 0;
  }

  private resetSpritePools(): void {
    this.wallPoolCursor = 0;
    this.featurePoolCursor = 0;
    for (const img of this.wallImagePool) img.setVisible(false);
    for (const img of this.featureImagePool) img.setVisible(false);
  }

  private acquireWallImage(texKey: string): Phaser.GameObjects.Image {
    let img = this.wallImagePool[this.wallPoolCursor];
    if (!img) {
      img = this.scene.add.image(0, 0, texKey).setOrigin(0, 0).setDepth(3);
      this.wallImagePool.push(img);
    } else if (img.texture.key !== texKey) {
      img.setTexture(texKey);
    }
    this.wallPoolCursor += 1;
    img.setVisible(true).setAlpha(1);
    return img;
  }

  private acquireFeatureImage(texKey: string): Phaser.GameObjects.Image {
    let img = this.featureImagePool[this.featurePoolCursor];
    if (!img) {
      img = this.scene.add.image(0, 0, texKey).setOrigin(0.5, 1).setDepth(5);
      this.featureImagePool.push(img);
    } else if (img.texture.key !== texKey) {
      img.setTexture(texKey);
    }
    this.featurePoolCursor += 1;
    img.setVisible(true).setAlpha(1).setCrop();
    return img;
  }

  // ---------------------------------------------------------------------------
  // Modo Combate — Arena Oficial do Figma
  // ---------------------------------------------------------------------------

  private renderCombatBackdrop(offsetX: number, offsetY: number): void {
    const texW = this.backdropImage.width || 1504;
    const texH = this.backdropImage.height || 680;
    const coverScale = Math.max(GAME_WIDTH / texW, GAME_HEIGHT / texH) * 1.04;

    this.backdropImage
      .setVisible(true)
      .setAlpha(1)
      .setScale(coverScale)
      .setPosition(GAME_WIDTH / 2 + offsetX * 0.5, GAME_HEIGHT / 2 + offsetY * 0.5);
  }

  // ---------------------------------------------------------------------------
  // Modo Exploração — Projeção 3D Consistente a Partir de WallFaceSpec
  // ---------------------------------------------------------------------------

  private renderExploration3D(
    g: Phaser.GameObjects.Graphics,
    fallbackTheme: BiomeTheme,
    slices: VisibleSlice[],
    offsetX: number,
    offsetY: number,
    stepProgress: number,
    timeMs: number,
  ): void {
    // Fundo profundo para o horizonte além da profundidade máxima
    g.fillStyle(fallbackTheme.bgHex, 1);
    g.fillRect(0, 0, GAME_WIDTH, GAME_HEIGHT);

    const frames: FrameRect[] = BASE_FRAMES.map((base, idx) => {
      const target = idx > 0 ? BASE_FRAMES[idx - 1] : base;
      const dolly = idx === 0 ? 0 : stepProgress * 0.55;
      const depthWeight = Math.max(0.18, 1 - idx * 0.22);
      const shiftX = offsetX * depthWeight;
      const shiftY = offsetY * depthWeight;
      return {
        l: lerp(base.l, target.l, dolly) + shiftX,
        r: lerp(base.r, target.r, dolly) + shiftX,
        t: lerp(base.t, target.t, dolly) + shiftY,
        b: lerp(base.b, target.b, dolly) + shiftY,
      };
    });

    // Névoa escura no fundo se o corredor continuar aberto além do horizonte visível
    const lastSlice = slices[slices.length - 1];
    if (lastSlice && !lastSlice.isWall) {
      const fEnd = frames[Math.min(slices.length, frames.length - 1)];
      g.fillStyle(0x090612, 1);
      g.fillRect(fEnd.l, fEnd.t, fEnd.r - fEnd.l, fEnd.b - fEnd.t);
    }

    // Desenha de trás para frente
    for (let i = slices.length - 1; i >= 0; i--) {
      const slice = slices[i];
      const f0 = frames[i];
      const f1 = frames[i + 1] ?? frames[frames.length - 1];

      if (slice.isWall) {
        if (slice.frontFace) {
          const frontQuad: WallQuad = {
            tl: { x: f0.l, y: f0.t },
            tr: { x: f0.r, y: f0.t },
            br: { x: f0.r, y: f0.b },
            bl: { x: f0.l, y: f0.b },
          };
          this.drawWallFace(g, frontQuad, slice.frontFace, i, timeMs, FULL_U_CLIP);
        }
        continue;
      }

      const cellTheme = BIOME_THEMES[slice.cellBiome];
      this.drawCeiling3D(g, cellTheme, slice.cellBiome, f0, f1, i);
      this.drawFloor3D(g, cellTheme, slice.cellBiome, f0, f1, i);

      // Lateral Esquerda: u=0 na borda próxima (f0.l), u=1 na borda distante (f1.l)
      if (slice.leftWall && slice.leftFace) {
        const leftQuad: WallQuad = {
          tl: { x: f0.l, y: f0.t },
          tr: { x: f1.l, y: f1.t },
          br: { x: f1.l, y: f1.b },
          bl: { x: f0.l, y: f0.b },
        };
        this.drawWallFace(g, leftQuad, slice.leftFace, i, timeMs, FULL_U_CLIP);
      } else {
        this.drawSideCorridorOpening3D(
          g,
          cellTheme,
          f0,
          f1,
          'left',
          i,
          slice.leftOpeningBackFace,
          timeMs,
        );
      }

      // Lateral Direita: u=0 na borda distante (f1.r), u=1 na borda próxima (f0.r)
      if (slice.rightWall && slice.rightFace) {
        const rightQuad: WallQuad = {
          tl: { x: f1.r, y: f1.t },
          tr: { x: f0.r, y: f0.t },
          br: { x: f0.r, y: f0.b },
          bl: { x: f1.r, y: f1.b },
        };
        this.drawWallFace(g, rightQuad, slice.rightFace, i, timeMs, FULL_U_CLIP);
      } else {
        this.drawSideCorridorOpening3D(
          g,
          cellTheme,
          f0,
          f1,
          'right',
          i,
          slice.rightOpeningBackFace,
          timeMs,
        );
      }

      if (i > 0) {
        this.drawDistantFeature(g, slice, f1, i, timeMs);
      }
    }
  }

  // ---------------------------------------------------------------------------
  // Teto e Piso 3D
  // ---------------------------------------------------------------------------

  private drawCeiling3D(
    g: Phaser.GameObjects.Graphics,
    theme: BiomeTheme,
    biomeId: BiomeId,
    f0: FrameRect,
    f1: FrameRect,
    depth: number,
  ): void {
    g.fillStyle(theme.ceilShades[depth] ?? theme.bgHex, 1);
    this.fillQuad(g, f0.l, f0.t, f0.r, f0.t, f1.r, f1.t, f1.l, f1.t);

    g.lineStyle(4, 0x0b0716, 0.72);
    g.lineBetween(f1.l, f1.t, f1.r, f1.t);

    if (biomeId === 'forge' && depth <= 1) {
      const midT = (f0.t + f1.t) * 0.5;
      const midL = (f0.l + f1.l) * 0.5;
      const midR = (f0.r + f1.r) * 0.5;
      g.lineStyle(6, 0xd98a54, 0.8);
      g.lineBetween(midL, midT, midR, midT);
      g.lineStyle(2, 0xf8cd72, 0.85);
      g.lineBetween(midL, midT - 2, midR, midT - 2);
    }
  }

  private drawFloor3D(
    g: Phaser.GameObjects.Graphics,
    theme: BiomeTheme,
    biomeId: BiomeId,
    f0: FrameRect,
    f1: FrameRect,
    depth: number,
  ): void {
    g.fillStyle(theme.floorShades[depth] ?? theme.bgHex, 1);
    this.fillQuad(g, f1.l, f1.b, f1.r, f1.b, f0.r, f0.b, f0.l, f0.b);

    const midY = (f0.b + f1.b) * 0.5;
    const midL = (f0.l + f1.l) * 0.5;
    const midR = (f0.r + f1.r) * 0.5;
    g.lineStyle(4, 0x150e26, 0.78);
    g.lineBetween(f1.l, f1.b, f1.r, f1.b);
    g.lineStyle(2, 0x1d1433, 0.6);
    g.lineBetween(midL, midY, midR, midY);

    g.lineStyle(2, 0x19112b, 0.58);
    for (const frac of [0.22, 0.5, 0.78]) {
      const topX = f1.l + (f1.r - f1.l) * frac;
      const botX = f0.l + (f0.r - f0.l) * frac;
      g.lineBetween(topX, f1.b, botX, f0.b);
    }

    if (biomeId === 'forge') {
      g.lineStyle(depth === 0 ? 5 : 3, 0xf8cd72, 0.88);
      g.lineBetween(f1.l, f1.b, f1.r, f1.b);
    }
  }

  // ---------------------------------------------------------------------------
  // Corredor Lateral Aberto (Usa a Face Pré-Gerada Real ao Fundo!)
  // ---------------------------------------------------------------------------

  private drawSideCorridorOpening3D(
    g: Phaser.GameObjects.Graphics,
    theme: BiomeTheme,
    f0: FrameRect,
    f1: FrameRect,
    side: 'left' | 'right',
    depth: number,
    backFace: WallFaceSpec | null,
    timeMs: number,
  ): void {
    const isLeft = side === 'left';
    const outerX = isLeft ? f0.l : f0.r;
    const innerX = isLeft ? f1.l : f1.r;
    const leftX = Math.min(outerX, innerX);
    const width = Math.abs(innerX - outerX);
    if (width <= 1) return;

    const corridorW1 = Math.max(1, f1.r - f1.l);

    // 1. Parede real vista ao fundo do corredor lateral (mesma WallFaceSpec que verá ao virar!)
    if (backFace) {
      if (isLeft) {
        const backQuad: WallQuad = {
          tl: { x: f1.l - corridorW1, y: f1.t },
          tr: { x: f1.l, y: f1.t },
          br: { x: f1.l, y: f1.b },
          bl: { x: f1.l - corridorW1, y: f1.b },
        };
        const uMin = Math.max(0, 1 - width / corridorW1);
        this.drawWallFace(g, backQuad, backFace, Math.min(3, depth + 1), timeMs, {
          uMin,
          uMax: 1,
        });
      } else {
        const backQuad: WallQuad = {
          tl: { x: f1.r, y: f1.t },
          tr: { x: f1.r + corridorW1, y: f1.t },
          br: { x: f1.r + corridorW1, y: f1.b },
          bl: { x: f1.r, y: f1.b },
        };
        const uMax = Math.min(1, width / corridorW1);
        this.drawWallFace(g, backQuad, backFace, Math.min(3, depth + 1), timeMs, {
          uMin: 0,
          uMax,
        });
      }
    } else {
      g.fillStyle(0x090612, 1);
      g.fillRect(leftX, f1.t, width, f1.b - f1.t);
    }

    // 2. Cunha de teto continuando para o corredor lateral
    g.fillStyle(theme.ceilShades[Math.min(3, depth + 1)] ?? 0x0d0919, 1);
    if (isLeft) {
      this.fillTri(g, f0.l, f0.t, f1.l, f1.t, f0.l, f1.t);
    } else {
      this.fillTri(g, f1.r, f1.t, f0.r, f0.t, f0.r, f1.t);
    }

    // 3. Cunha de piso continuando para o corredor lateral
    g.fillStyle(theme.floorShades[Math.min(3, depth + 1)] ?? 0x261b3b, 1);
    if (isLeft) {
      this.fillTri(g, f0.l, f1.b, f1.l, f1.b, f0.l, f0.b);
    } else {
      this.fillTri(g, f1.r, f1.b, f0.r, f1.b, f0.r, f0.b);
    }

    // Soleira sutil na entrada do corredor lateral
    g.lineStyle(3, theme.accentHex, depth === 0 ? 0.65 : 0.32);
    g.lineBetween(leftX, f1.b, leftX + width, f1.b);

    // 4. Pilar de quina separando o corredor principal do vão lateral
    const pillarW = Math.max(8, 16 - depth * 3);
    const pillarX = isLeft ? innerX - pillarW : innerX;
    g.fillStyle(theme.trimShades[depth] ?? 0x4b3a69, 0.95);
    g.fillRect(pillarX, f1.t, pillarW, f1.b - f1.t);
    g.lineStyle(2, 0x0a0714, 0.85);
    g.strokeRect(pillarX, f1.t, pillarW, f1.b - f1.t);
  }

  // ---------------------------------------------------------------------------
  // Renderizador Unificado de Superfície de Parede (Frontal, Lateral ou Recuada)
  // ---------------------------------------------------------------------------

  private drawWallFace(
    g: Phaser.GameObjects.Graphics,
    quad: WallQuad,
    spec: WallFaceSpec,
    depth: number,
    timeMs: number,
    clip: UClip,
  ): void {
    const texKey = getWallTextureKey(spec);
    if (this.scene.textures.exists(texKey)) {
      this.drawTexturedWallFace(quad, texKey, depth, clip);
      if (spec.variant === 'lantern') {
        const p = this.projectQuad(quad, 0.5, 0.36);
        const shade = Math.max(0.35, 1 - depth * 0.2);
        const pulse = (0.14 + 0.06 * Math.sin(timeMs * 0.005 + p.x)) * shade;
        this.fgGraphics.fillStyle(0xf8cd72, pulse);
        this.fgGraphics.fillCircle(p.x, p.y, 28 * shade);
      }
      return;
    }

    const theme = BIOME_THEMES[spec.biome];
    const shade = Math.max(0.35, 1 - depth * 0.2);

    // 1. Base de pedra, cornija superior, rodapé inferior e pilastras laterais (u=0..0.06 e 0.94..1)
    g.fillStyle(theme.wallShades[Math.min(3, depth)] ?? theme.bgHex, 1);
    this.fillUV(g, quad, 0, 0, 1, 1, clip);

    g.fillStyle(theme.trimShades[Math.min(3, depth)] ?? 0x3a2c54, 0.48);
    this.fillUV(g, quad, 0, 0, 1, 0.08, clip);
    this.fillUV(g, quad, 0, 0.91, 1, 1, clip);
    this.fillUV(g, quad, 0, 0, 0.06, 1, clip);
    this.fillUV(g, quad, 0.94, 0, 1, 1, clip);

    // Cursos horizontais de alvenaria
    g.lineStyle(2, 0x0e0a1a, 0.45);
    for (const v of [0.24, 0.48, 0.72]) {
      this.lineUV(g, quad, 0, v, 1, v, clip);
    }

    // 2. Desenha o motivo fixo desta face (`spec.variant` + `spec.biome` + `spec.seed`)
    switch (spec.variant) {
      case 'plain':
        this.drawPlainMasonryDetails(g, quad, spec, shade, clip);
        break;
      case 'lantern':
        this.drawLanternWall(g, quad, spec, shade, timeMs, clip);
        break;
      case 'detail_a':
        this.drawBiomeDetailA(g, quad, spec, shade, timeMs, clip);
        break;
      case 'detail_b':
        this.drawBiomeDetailB(g, quad, spec, shade, timeMs, clip);
        break;
      case 'landmark_portals':
        this.drawLandmarkPortals(g, quad, shade, timeMs, clip);
        break;
      case 'landmark_boss':
        this.drawLandmarkBoss(g, quad, spec.biome, shade, timeMs, clip);
        break;
      case 'boss_door':
        this.drawBossDoorFace(g, quad, spec, shade, timeMs, clip);
        break;
      case 'secret_cracked':
        this.drawSecretCrackedWall(g, quad, spec, shade, timeMs, clip);
        break;
    }

    // Contorno vertical nas arestas visíveis da face
    g.lineStyle(2, 0x0b0716, 0.85);
    if (clip.uMin <= 0.001) this.lineUV(g, quad, 0, 0, 0, 1, clip);
    if (clip.uMax >= 0.999) this.lineUV(g, quad, 1, 0, 1, 1, clip);
  }

  private drawTexturedWallFace(
    quad: WallQuad,
    texKey: string,
    depth: number,
    clip: UClip,
  ): void {
    const tint = DEPTH_TINTS[Math.min(DEPTH_TINTS.length - 1, depth)] ?? 0xffffff;
    const isRect =
      Math.abs(quad.tl.y - quad.tr.y) < 0.5 && Math.abs(quad.bl.y - quad.br.y) < 0.5;

    if (isRect) {
      this.placeCroppedWallImage(
        texKey,
        quad.tl.x,
        quad.tr.x,
        quad.tl.y,
        quad.bl.y,
        clip.uMin,
        clip.uMax,
        tint,
      );
      return;
    }

    const uSpan = clip.uMax - clip.uMin;
    if (uSpan <= 0.001) return;

    for (let s = 0; s < WALL_SIDE_STRIPS; s++) {
      const u0 = clip.uMin + (s / WALL_SIDE_STRIPS) * uSpan;
      const u1 = clip.uMin + ((s + 1) / WALL_SIDE_STRIPS) * uSpan;
      const uMid = (u0 + u1) * 0.5;
      const x0 = lerp(quad.tl.x, quad.tr.x, u0);
      const x1 = lerp(quad.tl.x, quad.tr.x, u1);
      const topY = lerp(quad.tl.y, quad.tr.y, uMid);
      const botY = lerp(quad.bl.y, quad.br.y, uMid);
      const minX = Math.min(x0, x1);
      const maxX = Math.max(x0, x1) + 0.75;
      this.placeCroppedWallImage(texKey, minX, maxX, topY, botY, u0, u1, tint);
    }
  }

  private placeCroppedWallImage(
    texKey: string,
    leftX: number,
    rightX: number,
    topY: number,
    botY: number,
    u0: number,
    u1: number,
    tint: number,
  ): void {
    const uSpan = u1 - u0;
    const targetW = rightX - leftX;
    const targetH = botY - topY;
    if (uSpan <= 0.001 || targetW <= 0.5 || targetH <= 0.5) return;

    const img = this.acquireWallImage(texKey);
    const texW = img.width || 256;
    const texH = img.height || 256;

    const totalDisplayW = targetW / uSpan;
    const scaleX = totalDisplayW / texW;
    const scaleY = targetH / texH;
    const cropX = Math.max(0, Math.floor(u0 * texW));
    const cropW = Math.max(1, Math.min(texW - cropX, Math.ceil(uSpan * texW)));

    img
      .setPosition(leftX - u0 * totalDisplayW, topY)
      .setScale(scaleX, scaleY)
      .setCrop(cropX, 0, cropW, texH)
      .setTint(tint)
      .setDepth(3 + this.wallPoolCursor * 0.001);
  }

  private drawPlainMasonryDetails(
    g: Phaser.GameObjects.Graphics,
    quad: WallQuad,
    spec: WallFaceSpec,
    shade: number,
    clip: UClip,
  ): void {
    const theme = BIOME_THEMES[spec.biome];
    // Tijolos destacados determinísticos a partir do seed fixo da face
    g.fillStyle(theme.trimShades[1], 0.24 * shade);
    const uA = 0.14 + (spec.seed % 3) * 0.12;
    const uB = 0.54 + ((spec.seed >> 2) % 3) * 0.1;
    this.fillUV(g, quad, uA, 0.25, uA + 0.18, 0.47, clip);
    this.fillUV(g, quad, uB, 0.49, uB + 0.2, 0.71, clip);
  }

  private drawLanternWall(
    g: Phaser.GameObjects.Graphics,
    quad: WallQuad,
    spec: WallFaceSpec,
    shade: number,
    timeMs: number,
    clip: UClip,
  ): void {
    this.drawPlainMasonryDetails(g, quad, spec, shade, clip);
    // Arco de pedra sutil + suporte e lanterna centrados (u = 0.5)
    g.fillStyle(0x161026, 0.85);
    this.fillUV(g, quad, 0.44, 0.24, 0.56, 0.3, clip);
    this.drawLanternUV(g, quad, 0.5, 0.42, shade, timeMs, clip);
  }

  private drawBiomeDetailA(
    g: Phaser.GameObjects.Graphics,
    quad: WallQuad,
    spec: WallFaceSpec,
    shade: number,
    timeMs: number,
    clip: UClip,
  ): void {
    if (spec.biome === 'greenhouse') {
      // Vitral arqueado estrelado + vinhas verde-menta + flor laranja
      g.fillStyle(0x16283d, shade);
      this.fillUV(g, quad, 0.2, 0.16, 0.8, 0.68, clip);
      g.fillStyle(0x387272, shade);
      this.fillUV(g, quad, 0.16, 0.13, 0.84, 0.18, clip);
      this.fillUV(g, quad, 0.16, 0.66, 0.84, 0.71, clip);
      this.fillUV(g, quad, 0.47, 0.16, 0.53, 0.68, clip);
      this.fillUV(g, quad, 0.2, 0.4, 0.8, 0.45, clip);

      // Estrelas fixas pelo seed
      const sOff = (spec.seed % 10) * 0.01;
      g.fillStyle(0x68f2b8, 0.92 * shade);
      this.fillUV(g, quad, 0.28 + sOff, 0.25, 0.33 + sOff, 0.3, clip);
      this.fillUV(g, quad, 0.64 - sOff, 0.52, 0.69 - sOff, 0.57, clip);

      // Vinha e flor laranja na lateral fixa (u=0.14..0.32)
      g.fillStyle(0x2c6e63, shade);
      this.fillUV(g, quad, 0.14, 0.08, 0.23, 0.58, clip);
      g.fillStyle(0x68f2b8, 0.9 * shade);
      this.fillUV(g, quad, 0.18, 0.14, 0.27, 0.24, clip);
      g.fillStyle(0xff7c57, shade);
      this.fillUV(g, quad, 0.2, 0.26, 0.32, 0.38, clip);
      g.fillStyle(0xfef08a, shade);
      this.fillUV(g, quad, 0.24, 0.3, 0.28, 0.34, clip);
    } else if (spec.biome === 'forge') {
      // Tanque cilíndrico de cobre + tubo dourado em L + prateleira de poções
      g.fillStyle(0xb56343, shade);
      this.fillUV(g, quad, 0.18, 0.12, 0.82, 0.32, clip);
      g.fillStyle(0xff8c5a, 0.88 * shade);
      this.fillUV(g, quad, 0.22, 0.15, 0.78, 0.22, clip);
      g.fillStyle(0xf8cd72, shade);
      this.fillUV(g, quad, 0.28, 0.12, 0.33, 0.32, clip);
      this.fillUV(g, quad, 0.67, 0.12, 0.72, 0.32, clip);

      // Tubo dourado descendo para prateleira
      g.fillStyle(0xf8cd72, 0.9 * shade);
      this.fillUV(g, quad, 0.22, 0.38, 0.78, 0.43, clip);
      this.fillUV(g, quad, 0.22, 0.38, 0.29, 0.78, clip);

      // Prateleira com frascos de poção verde e laranja
      g.fillStyle(0x4b335c, shade);
      this.fillUV(g, quad, 0.36, 0.66, 0.78, 0.72, clip);
      g.fillStyle(0x68f2b8, 0.95 * shade);
      this.fillUV(g, quad, 0.42, 0.54, 0.54, 0.66, clip);
      g.fillStyle(0xff7c57, 0.95 * shade);
      this.fillUV(g, quad, 0.6, 0.56, 0.71, 0.66, clip);
    } else if (spec.biome === 'library') {
      // Mezanino em 2 níveis com estantes de livros coloridos (seed fixo no mundo!)
      this.drawBookshelfSection(g, quad, 0.12, 0.1, 0.88, 0.45, spec.seed, shade, clip);
      // Guarda-corpo roxo-claro
      g.fillStyle(0x8d70bc, shade);
      this.fillUV(g, quad, 0.08, 0.46, 0.92, 0.51, clip);
      g.fillStyle(0x23193b, 1);
      this.fillUV(g, quad, 0.08, 0.51, 0.92, 0.57, clip);
      g.fillStyle(0x6c5691, shade);
      for (let p = 0; p < 5; p++) {
        const pu = 0.14 + p * 0.17;
        this.fillUV(g, quad, pu, 0.47, pu + 0.05, 0.57, clip);
      }
      this.drawBookshelfSection(g, quad, 0.12, 0.59, 0.88, 0.89, spec.seed + 17, shade, clip);
    } else {
      // Galeria dos Portais: friso dourado + bandeirinhas laranja e menta + lanterna
      g.fillStyle(0xf8cd72, 0.92 * shade);
      this.fillUV(g, quad, 0.06, 0.12, 0.94, 0.16, clip);
      g.fillStyle(0xff7c57, 0.92 * shade);
      this.fillUV(g, quad, 0.18, 0.16, 0.34, 0.34, clip);
      g.fillStyle(0x68f2b8, 0.92 * shade);
      this.fillUV(g, quad, 0.66, 0.16, 0.82, 0.34, clip);
      this.drawLanternUV(g, quad, 0.5, 0.46, shade, timeMs, clip);
    }
  }

  private drawBiomeDetailB(
    g: Phaser.GameObjects.Graphics,
    quad: WallQuad,
    spec: WallFaceSpec,
    shade: number,
    timeMs: number,
    clip: UClip,
  ): void {
    if (spec.biome === 'greenhouse') {
      // Jardineira de pedra + cogumelos bioluminescentes + flores + lanterna
      this.drawLanternUV(g, quad, 0.5, 0.34, shade, timeMs, clip);
      g.fillStyle(0x2e2348, 1);
      this.fillUV(g, quad, 0.22, 0.72, 0.78, 0.91, clip);
      g.fillStyle(0x68f2b8, 0.88 * shade);
      this.fillUV(g, quad, 0.18, 0.68, 0.82, 0.74, clip);
      g.fillStyle(0x5de2e7, 0.94 * shade);
      this.fillUV(g, quad, 0.28, 0.58, 0.54, 0.68, clip);
      g.fillStyle(0xff7c57, 0.95 * shade);
      this.fillUV(g, quad, 0.6, 0.55, 0.74, 0.68, clip);
      g.fillStyle(0xfef08a, shade);
      this.fillUV(g, quad, 0.65, 0.59, 0.69, 0.63, clip);
    } else if (spec.biome === 'forge') {
      // Fornalha arqueada acesa com grade preta e moldura de cobre
      const glow = (0.72 + 0.22 * Math.sin(timeMs * 0.006 + spec.seed)) * shade;
      g.fillStyle(0xd98a54, 0.85 * shade);
      this.fillUV(g, quad, 0.08, 0.16, 0.92, 0.22, clip);
      g.fillStyle(0x1f142b, 1);
      this.fillUV(g, quad, 0.24, 0.36, 0.76, 0.84, clip);
      g.fillStyle(0xff7c57, glow);
      this.fillUV(g, quad, 0.3, 0.42, 0.7, 0.8, clip);
      g.fillStyle(0xf8cd72, glow);
      this.fillUV(g, quad, 0.38, 0.5, 0.62, 0.76, clip);
      // Grade preta
      g.fillStyle(0x140d1e, 1);
      this.fillUV(g, quad, 0.42, 0.42, 0.46, 0.8, clip);
      this.fillUV(g, quad, 0.54, 0.42, 0.58, 0.8, clip);
      this.fillUV(g, quad, 0.3, 0.6, 0.7, 0.65, clip);
    } else if (spec.biome === 'library') {
      // Estante superior + lanterna central + pilha de livros na base
      this.drawBookshelfSection(g, quad, 0.14, 0.1, 0.86, 0.42, spec.seed + 5, shade, clip);
      this.drawLanternUV(g, quad, 0.5, 0.54, shade, timeMs, clip);
      g.fillStyle(0x5de2e7, 0.9 * shade);
      this.fillUV(g, quad, 0.24, 0.82, 0.76, 0.9, clip);
      g.fillStyle(0xff7c57, 0.9 * shade);
      this.fillUV(g, quad, 0.28, 0.74, 0.72, 0.82, clip);
      g.fillStyle(0xf8cd72, 0.9 * shade);
      this.fillUV(g, quad, 0.32, 0.67, 0.68, 0.74, clip);
    } else {
      // Galeria dos Portais: lanterna grande em suporte de ferro + vaso bioluminescente
      g.fillStyle(0xf8cd72, 0.9 * shade);
      this.fillUV(g, quad, 0.06, 0.12, 0.94, 0.16, clip);
      this.drawLanternUV(g, quad, 0.5, 0.42, shade, timeMs, clip);
      g.fillStyle(0x1f1533, 1);
      this.fillUV(g, quad, 0.32, 0.76, 0.68, 0.91, clip);
      g.fillStyle(0x68f2b8, 0.92 * shade);
      this.fillUV(g, quad, 0.46, 0.6, 0.54, 0.76, clip);
      this.fillUV(g, quad, 0.34, 0.66, 0.66, 0.71, clip);
    }
  }

  /** Marco único da parede sul do início: os 3 portais coloridos da Galeria dos Portais. */
  private drawLandmarkPortals(
    g: Phaser.GameObjects.Graphics,
    quad: WallQuad,
    shade: number,
    timeMs: number,
    clip: UClip,
  ): void {
    g.fillStyle(0xf8cd72, 0.92 * shade);
    this.fillUV(g, quad, 0.08, 0.12, 0.92, 0.16, clip);

    const portals = [
      { u0: 0.14, u1: 0.34, color: 0x68f2b8, inner: 0x163832, phase: 0 },
      { u0: 0.4, u1: 0.6, color: 0xff7c57, inner: 0x4a1d1f, phase: 1.8 },
      { u0: 0.66, u1: 0.86, color: 0x5de2e7, inner: 0x152b42, phase: 3.4 },
    ];

    for (const p of portals) {
      const pulse = (0.78 + 0.2 * Math.sin(timeMs * 0.004 + p.phase)) * shade;
      g.fillStyle(p.color, pulse);
      this.fillUV(g, quad, p.u0, 0.26, p.u1, 0.91, clip);
      g.fillStyle(p.inner, 1);
      this.fillUV(g, quad, p.u0 + 0.035, 0.32, p.u1 - 0.035, 0.89, clip);
    }
  }

  /** Marco único atrás da sala do Guardião (Boss): ícone principal de cada bioma do Figma. */
  private drawLandmarkBoss(
    g: Phaser.GameObjects.Graphics,
    quad: WallQuad,
    biome: BiomeId,
    shade: number,
    timeMs: number,
    clip: UClip,
  ): void {
    if (biome === 'greenhouse') {
      // Dois vitrais estrelados flanqueando o grande Portal Verde-Menta da Estufa
      for (const [u0, u1] of [
        [0.12, 0.34],
        [0.66, 0.88],
      ] as const) {
        g.fillStyle(0x16283d, shade);
        this.fillUV(g, quad, u0, 0.16, u1, 0.68, clip);
        g.fillStyle(0x387272, shade);
        this.fillUV(g, quad, u0, 0.14, u1, 0.19, clip);
        this.fillUV(g, quad, u0, 0.65, u1, 0.7, clip);
      }
      g.fillStyle(0x68f2b8, 0.95 * shade);
      this.fillUV(g, quad, 0.4, 0.24, 0.6, 0.91, clip);
      g.fillStyle(0x111a2b, 1);
      this.fillUV(g, quad, 0.44, 0.3, 0.56, 0.9, clip);
    } else if (biome === 'forge') {
      // Grande Caldeirão de Cobre borbulhando poção verde + tubos dourados
      g.fillStyle(0xf8cd72, 0.92 * shade);
      this.fillUV(g, quad, 0.34, 0.08, 0.39, 0.48, clip);
      this.fillUV(g, quad, 0.61, 0.08, 0.66, 0.48, clip);
      g.fillStyle(0xb56343, shade);
      this.fillUV(g, quad, 0.28, 0.46, 0.72, 0.88, clip);
      g.fillStyle(0x68f2b8, 0.95 * shade);
      this.fillUV(g, quad, 0.31, 0.38, 0.69, 0.49, clip);
    } else {
      // Grande Vitral Gótico tempestuoso com cruz dourada, raio turquesa e tomo flutuante
      g.fillStyle(0xba91ff, shade);
      this.fillUV(g, quad, 0.28, 0.1, 0.72, 0.84, clip);
      g.fillStyle(0x1b1538, 1);
      this.fillUV(g, quad, 0.32, 0.15, 0.68, 0.79, clip);
      g.fillStyle(0xf8cd72, 0.9 * shade);
      this.fillUV(g, quad, 0.49, 0.15, 0.51, 0.79, clip);
      this.fillUV(g, quad, 0.32, 0.46, 0.68, 0.49, clip);
      const flash = Math.sin(timeMs * 0.0055) > 0.6 ? 0.95 : 0.45;
      g.fillStyle(0x5de2e7, flash * shade);
      this.fillUV(g, quad, 0.54, 0.2, 0.6, 0.42, clip);
      // Tomo flutuante
      g.fillStyle(0xfef08a, 0.95 * shade);
      this.fillUV(g, quad, 0.42, 0.66, 0.49, 0.74, clip);
      this.fillUV(g, quad, 0.51, 0.66, 0.58, 0.74, clip);
    }
  }

  /** Portão Rúnico que protege a sala do Guardião até ser aberto com a Chave Arcana. */
  private drawBossDoorFace(
    g: Phaser.GameObjects.Graphics,
    quad: WallQuad,
    spec: WallFaceSpec,
    shade: number,
    timeMs: number,
    clip: UClip,
  ): void {
    const theme = BIOME_THEMES[spec.biome];
    const pulse = (0.72 + 0.25 * Math.sin(timeMs * 0.005)) * shade;

    // Moldura de pedra escura e folhas metálicas do portão
    g.fillStyle(0x140d22, 1);
    this.fillUV(g, quad, 0.14, 0.1, 0.86, 0.91, clip);
    g.fillStyle(0x281c3f, shade);
    this.fillUV(g, quad, 0.2, 0.16, 0.8, 0.91, clip);

    // Arco e colunas douradas reforçadas
    g.fillStyle(0xc9a24b, 0.9 * shade);
    this.fillUV(g, quad, 0.14, 0.1, 0.86, 0.16, clip);
    this.fillUV(g, quad, 0.14, 0.1, 0.2, 0.91, clip);
    this.fillUV(g, quad, 0.8, 0.1, 0.86, 0.91, clip);

    // Divisão central e grades verticais
    g.fillStyle(0x100a1c, 1);
    this.fillUV(g, quad, 0.485, 0.16, 0.515, 0.91, clip);
    for (const barU of [0.3, 0.4, 0.6, 0.7]) {
      g.fillStyle(0x3f2d5e, shade);
      this.fillUV(g, quad, barU - 0.015, 0.18, barU + 0.015, 0.89, clip);
    }

    // Travessas horizontais rúnicas
    g.fillStyle(0xc9a24b, 0.75 * shade);
    this.fillUV(g, quad, 0.2, 0.34, 0.8, 0.38, clip);
    this.fillUV(g, quad, 0.2, 0.68, 0.8, 0.72, clip);

    // Fechadura / Selo central brilhando com aura do bioma e ouro
    g.fillStyle(theme.accentHex, pulse * 0.45);
    this.fillUV(g, quad, 0.39, 0.41, 0.61, 0.63, clip);
    g.fillStyle(0xf8cd72, pulse);
    this.fillUV(g, quad, 0.43, 0.44, 0.57, 0.6, clip);
    g.fillStyle(0x140d22, 1);
    this.fillUV(g, quad, 0.475, 0.48, 0.525, 0.53, clip);
    this.fillUV(g, quad, 0.485, 0.52, 0.515, 0.575, clip);
  }

  /** Parede secreta rachada: parece alvenaria normal mas deixa vazar fios discretos de luz arcana. */
  private drawSecretCrackedWall(
    g: Phaser.GameObjects.Graphics,
    quad: WallQuad,
    spec: WallFaceSpec,
    shade: number,
    timeMs: number,
    clip: UClip,
  ): void {
    this.drawPlainMasonryDetails(g, quad, spec, shade, clip);

    const theme = BIOME_THEMES[spec.biome];
    const shimmer = (0.45 + 0.35 * Math.sin(timeMs * 0.0045 + spec.seed)) * shade;

    // Fenda escura principal em degraus (estilo pixel-art)
    g.fillStyle(0x090512, 0.95);
    this.fillUV(g, quad, 0.47, 0.22, 0.51, 0.38, clip);
    this.fillUV(g, quad, 0.5, 0.36, 0.55, 0.52, clip);
    this.fillUV(g, quad, 0.45, 0.5, 0.51, 0.68, clip);
    this.fillUV(g, quad, 0.49, 0.66, 0.54, 0.8, clip);
    // Ramificação lateral curta da rachadura
    this.fillUV(g, quad, 0.37, 0.48, 0.46, 0.52, clip);
    this.fillUV(g, quad, 0.54, 0.42, 0.63, 0.46, clip);

    // Fio sutil de luz arcana vazando pela fenda
    g.fillStyle(theme.accentHex, shimmer);
    this.fillUV(g, quad, 0.482, 0.24, 0.5, 0.37, clip);
    this.fillUV(g, quad, 0.512, 0.38, 0.535, 0.51, clip);
    this.fillUV(g, quad, 0.468, 0.52, 0.495, 0.66, clip);
    this.fillUV(g, quad, 0.502, 0.67, 0.525, 0.78, clip);

    // Pequeno ponto dourado no núcleo da fissura
    g.fillStyle(0xfef08a, shimmer * 0.9);
    this.fillUV(g, quad, 0.49, 0.49, 0.52, 0.53, clip);
  }


  private drawBookshelfSection(
    g: Phaser.GameObjects.Graphics,
    quad: WallQuad,
    u0: number,
    v0: number,
    u1: number,
    v1: number,
    seed: number,
    shade: number,
    clip: UClip,
  ): void {
    g.fillStyle(0x1b1330, 0.96);
    this.fillUV(g, quad, u0, v0, u1, v1, clip);

    const rows = 2;
    const rowH = (v1 - v0) / rows;
    const cols = 6;
    const colW = (u1 - u0 - 0.04) / cols;

    for (let r = 0; r < rows; r++) {
      const rvTop = v0 + r * rowH + 0.02;
      const rvBot = v0 + (r + 1) * rowH - 0.03;
      g.fillStyle(0x523f78, shade);
      this.fillUV(g, quad, u0, rvBot, u1, rvBot + 0.025, clip);

      for (let c = 0; c < cols; c++) {
        const bu0 = u0 + 0.02 + c * colW;
        const bu1 = bu0 + colW * 0.78;
        const color = BOOK_PALETTE[(seed + r * 5 + c * 3) % BOOK_PALETTE.length];
        const heightOffset = ((seed + c) % 2) * 0.02;
        g.fillStyle(color, 0.92 * shade);
        this.fillUV(g, quad, bu0, rvTop + heightOffset, bu1, rvBot, clip);
      }
    }
  }

  private drawLanternUV(
    g: Phaser.GameObjects.Graphics,
    quad: WallQuad,
    u: number,
    v: number,
    shade: number,
    timeMs: number,
    clip: UClip,
  ): void {
    if (u < clip.uMin || u > clip.uMax) return;
    const p = this.projectQuad(quad, u, v);
    const pulse = (0.14 + 0.07 * Math.sin(timeMs * 0.005 + p.x)) * shade;

    g.fillStyle(0x221836, 1);
    this.fillUV(g, quad, u - 0.06, v - 0.08, u + 0.06, v + 0.09, clip);
    g.fillStyle(0xf8cd72, shade);
    this.fillUV(g, quad, u - 0.035, v - 0.05, u + 0.035, v + 0.05, clip);
    g.fillStyle(0xf8cd72, pulse);
    g.fillCircle(p.x, p.y, 26 * shade);
  }

  // ---------------------------------------------------------------------------
  // Marcadores à Distância & Camada Ambiental Viva
  // ---------------------------------------------------------------------------

  private drawDistantFeature(
    g: Phaser.GameObjects.Graphics,
    slice: VisibleSlice,
    f1: FrameRect,
    depth: number,
    timeMs: number,
  ): void {
    if (
      slice.cellType !== 'encounter' &&
      slice.cellType !== 'boss' &&
      slice.cellType !== 'shrine' &&
      slice.cellType !== 'chest' &&
      slice.cellType !== 'key' &&
      slice.cellType !== 'exit' &&
      slice.cellType !== 'secret_cache' &&
      slice.cellType !== 'trap'
    ) {
      return;
    }

    const cx = Math.round((f1.l + f1.r) * 0.5);
    const cy = Math.round(f1.b - 6);
    const scale = 1 / (depth + 0.25);

    if (slice.cellType !== 'trap') {
      const sw = Math.round(76 * scale);
      const sh = Math.round(12 * scale);
      g.fillStyle(0x0b0716, 0.68);
      g.fillRect(cx - sw / 2, cy - sh / 2, sw, sh);
    }

    const featKey = getFeatureTextureKey(slice.cellType);
    if (featKey && this.scene.textures.exists(featKey)) {
      const img = this.acquireFeatureImage(featKey);
      const tint = DEPTH_TINTS[Math.min(DEPTH_TINTS.length - 1, depth)] ?? 0xffffff;
      const sliceH = Math.max(32, f1.b - f1.t);
      const sliceW = Math.max(32, f1.r - f1.l);
      const featDepth = 4 + (4 - depth) * 0.25;

      if (slice.cellType === 'trap') {
        const targetW = sliceW * 0.64;
        const targetH = targetW * 0.5;
        const texW = img.width || 256;
        const texH = img.height || 128;
        const pulse = 0.84 + 0.16 * Math.sin(timeMs * 0.008);
        img
          .setOrigin(0.5, 1)
          .setPosition(cx, f1.b + Math.round(4 * scale))
          .setScale(targetW / texW, targetH / texH)
          .setTint(tint)
          .setAlpha(pulse)
          .setDepth(featDepth);
      } else {
        const sizeFactor =
          slice.cellType === 'exit'
            ? 0.88
            : slice.cellType === 'boss'
              ? 0.82
              : slice.cellType === 'encounter' || slice.cellType === 'shrine'
                ? 0.72
                : 0.58;
        const targetSize = sliceH * sizeFactor;
        const bob =
          slice.cellType === 'key' || slice.cellType === 'encounter' || slice.cellType === 'boss'
            ? Math.sin(timeMs * 0.005 + depth) * 4 * scale
            : 0;
        const texW = img.width || 256;
        const texH = img.height || 256;
        img
          .setOrigin(0.5, 1)
          .setPosition(cx, cy + bob)
          .setScale(targetSize / texW, targetSize / texH)
          .setTint(tint)
          .setDepth(featDepth);
      }
      return;
    }

    if (slice.cellType === 'encounter' || slice.cellType === 'boss') {
      const isBoss = slice.cellType === 'boss';
      const bodyColor = isBoss ? 0x7f1d1d : 0x3b1f47;
      const eyeColor = isBoss ? 0xffd54f : 0xf87171;
      const r = Math.round((isBoss ? 44 : 30) * scale);
      g.fillStyle(bodyColor, 0.94);
      g.fillCircle(cx, cy - r * 0.95, r);
      g.lineStyle(2, eyeColor, 0.85);
      g.strokeCircle(cx, cy - r * 0.95, r);
      g.fillStyle(eyeColor, 1);
      g.fillCircle(cx - r * 0.32, cy - r * 1.05, Math.max(2, Math.round(4 * scale)));
      g.fillCircle(cx + r * 0.32, cy - r * 1.05, Math.max(2, Math.round(4 * scale)));
    } else if (slice.cellType === 'shrine') {
      const s = Math.round(32 * scale);
      g.fillStyle(0x68f2b8, 0.25);
      g.fillCircle(cx, cy - s * 0.7, s * 1.35);
      g.fillStyle(0x4ade80, 0.95);
      g.fillRect(cx - Math.round(s * 0.36), cy - s * 1.1, Math.round(s * 0.72), s);
      g.fillStyle(0xd1fae5, 1);
      g.fillRect(cx - Math.round(s * 0.14), cy - s * 0.9, Math.round(s * 0.28), Math.round(s * 0.55));
    } else if (slice.cellType === 'chest' || slice.cellType === 'secret_cache') {
      const isSecret = slice.cellType === 'secret_cache';
      const w = Math.round((isSecret ? 52 : 46) * scale);
      const h = Math.round((isSecret ? 34 : 30) * scale);
      if (isSecret) {
        const pulse = 0.22 + 0.12 * Math.sin(timeMs * 0.006);
        g.fillStyle(0x68f2b8, pulse);
        g.fillCircle(cx, cy - h * 0.6, Math.round(w * 0.85));
      }
      g.fillStyle(isSecret ? 0x3b1d5a : 0x78350f, 1);
      g.fillRect(cx - w / 2, cy - h, w, h);
      g.lineStyle(2, isSecret ? 0x68f2b8 : 0xfbbf24, 1);
      g.strokeRect(cx - w / 2, cy - h, w, h);
      g.fillStyle(0xfef08a, 1);
      g.fillRect(cx - 4, cy - h * 0.55, 8, 6);
    } else if (slice.cellType === 'key') {
      const bob = Math.sin(timeMs * 0.0055) * 6 * scale;
      const pedW = Math.round(36 * scale);
      const pedH = Math.round(20 * scale);
      // Pedestal de pedra
      g.fillStyle(0x2d2148, 1);
      g.fillRect(cx - pedW / 2, cy - pedH, pedW, pedH);
      g.lineStyle(2, 0xc9a24b, 0.9);
      g.strokeRect(cx - pedW / 2, cy - pedH, pedW, pedH);

      // Chave Arcana flutuante
      const ky = Math.round(cy - pedH - 22 * scale + bob);
      const kr = Math.max(4, Math.round(11 * scale));
      g.fillStyle(0xfde047, 0.25);
      g.fillCircle(cx, ky, kr * 2.1);
      g.lineStyle(Math.max(2, Math.round(3 * scale)), 0xfde047, 1);
      g.strokeCircle(cx, ky - kr * 0.6, kr * 0.72);
      g.fillStyle(0xf8cd72, 1);
      const shaftW = Math.max(3, Math.round(5 * scale));
      const shaftH = Math.max(8, Math.round(20 * scale));
      g.fillRect(cx - shaftW / 2, ky, shaftW, shaftH);
      g.fillRect(cx + shaftW / 2, ky + Math.round(shaftH * 0.45), Math.max(3, Math.round(7 * scale)), Math.max(2, Math.round(4 * scale)));
      g.fillRect(cx + shaftW / 2, ky + Math.round(shaftH * 0.75), Math.max(2, Math.round(5 * scale)), Math.max(2, Math.round(4 * scale)));
    } else if (slice.cellType === 'exit') {
      const pulse = 0.72 + 0.22 * Math.sin(timeMs * 0.0055);
      const pw = Math.round(78 * scale);
      const ph = Math.round(118 * scale);
      const py = cy - ph;
      // Halo externo menta/turquesa
      g.fillStyle(0x68f2b8, 0.22 * pulse);
      g.fillCircle(cx, cy - ph * 0.52, Math.round(pw * 0.85));
      // Moldura dourada do portal
      g.fillStyle(0xf8cd72, 0.92);
      g.fillRect(cx - pw / 2, py, pw, ph);
      // Vórtice interno ciano -> índigo
      const pad = Math.max(4, Math.round(8 * scale));
      g.fillStyle(0x5de2e7, pulse);
      g.fillRect(cx - pw / 2 + pad, py + pad, pw - pad * 2, ph - pad);
      const innerPad = Math.max(8, Math.round(18 * scale));
      g.fillStyle(0x162847, 0.95);
      g.fillRect(cx - pw / 2 + innerPad, py + innerPad, pw - innerPad * 2, ph - innerPad);
      // Núcleo pulsante
      g.fillStyle(0xfef08a, pulse);
      g.fillCircle(cx, cy - ph * 0.5, Math.max(4, Math.round(12 * scale)));
    } else if (slice.cellType === 'trap') {
      // Placa rúnica no piso com losango carmesim pulsante e faíscas
      const pulse = 0.65 + 0.35 * Math.sin(timeMs * 0.008);
      const tw = Math.round(92 * scale);
      const th = Math.round(24 * scale);
      const plateY = cy + Math.round(4 * scale);

      g.fillStyle(0x2a0f22, 0.95);
      this.fillQuad(
        g,
        cx - tw * 0.42,
        plateY - th,
        cx + tw * 0.42,
        plateY - th,
        cx + tw * 0.56,
        plateY + th * 0.35,
        cx - tw * 0.56,
        plateY + th * 0.35,
      );
      g.lineStyle(Math.max(2, Math.round(3 * scale)), 0xf43f5e, pulse);
      g.strokeRect(cx - tw * 0.42, plateY - th * 0.82, tw * 0.84, th * 0.95);
      // Runa em X brilhando no centro
      g.lineStyle(Math.max(2, Math.round(2.5 * scale)), 0xff7c57, pulse);
      g.lineBetween(cx - tw * 0.24, plateY - th * 0.62, cx + tw * 0.24, plateY - th * 0.08);
      g.lineBetween(cx + tw * 0.24, plateY - th * 0.62, cx - tw * 0.24, plateY - th * 0.08);
      // Faíscas verticais sutis indicando perigo
      const sparkLift = ((timeMs * 0.03) % 18) * scale;
      g.fillStyle(0xfef08a, pulse * 0.9);
      g.fillRect(cx - Math.round(14 * scale), plateY - th - sparkLift, Math.max(2, Math.round(4 * scale)), Math.max(2, Math.round(4 * scale)));
      g.fillRect(cx + Math.round(12 * scale), plateY - th - sparkLift * 0.7, Math.max(2, Math.round(4 * scale)), Math.max(2, Math.round(4 * scale)));
    }
  }

  private drawAmbientEffects(
    fg: Phaser.GameObjects.Graphics,
    biomeId: BiomeId,
    offsetX: number,
    offsetY: number,
    timeMs: number,
  ): void {
    const ox = offsetX * 0.5;
    const oy = offsetY * 0.5;

    if (biomeId === 'greenhouse') {
      for (let i = 0; i < 8; i++) {
        const sx = (120 + i * 155 + Math.sin(timeMs * 0.0011 + i * 1.7) * 28) % GAME_WIDTH;
        const sy = 140 + ((i * 83 + timeMs * 0.015) % 420);
        fg.fillStyle(i % 2 === 0 ? 0x68f2b8 : 0x5de2e7, 0.6);
        fg.fillRect(sx + ox * 0.2, sy + oy * 0.2, 5, 5);
      }
    } else if (biomeId === 'forge') {
      const base = (timeMs * 0.0018) % 1;
      for (let b = 0; b < 4; b++) {
        const bp = (base + b * 0.25) % 1;
        const bx = GAME_WIDTH * 0.5 + (b - 1.5) * 48 + ox * 0.3;
        const by = GAME_HEIGHT * 0.42 - bp * 96 + oy * 0.3;
        fg.fillStyle(0x68f2b8, (1 - bp) * 0.65);
        fg.fillRect(bx - 3, by - 3, 6, 6);
      }
    } else if (biomeId === 'library') {
      for (let i = 0; i < 6; i++) {
        const mx = (170 + i * 190 + Math.cos(timeMs * 0.0013 + i) * 22) % GAME_WIDTH;
        const my = 150 + ((i * 97 + timeMs * 0.012) % 360);
        fg.fillStyle(i % 2 === 0 ? 0x5de2e7 : 0xf8cd72, 0.6);
        fg.fillRect(mx + ox * 0.2, my + oy * 0.2, 5, 5);
      }
    }
  }

  // ---------------------------------------------------------------------------
  // Helpers de Projeção Bilinear UV sobre WallQuad
  // ---------------------------------------------------------------------------

  private projectQuad(quad: WallQuad, u: number, v: number): Point2D {
    const topX = lerp(quad.tl.x, quad.tr.x, u);
    const topY = lerp(quad.tl.y, quad.tr.y, u);
    const botX = lerp(quad.bl.x, quad.br.x, u);
    const botY = lerp(quad.bl.y, quad.br.y, u);
    return {
      x: lerp(topX, botX, v),
      y: lerp(topY, botY, v),
    };
  }

  private fillUV(
    g: Phaser.GameObjects.Graphics,
    quad: WallQuad,
    u0: number,
    v0: number,
    u1: number,
    v1: number,
    clip: UClip,
  ): void {
    const cu0 = Math.max(u0, clip.uMin);
    const cu1 = Math.min(u1, clip.uMax);
    if (cu1 <= cu0) return;

    const p1 = this.projectQuad(quad, cu0, v0);
    const p2 = this.projectQuad(quad, cu1, v0);
    const p3 = this.projectQuad(quad, cu1, v1);
    const p4 = this.projectQuad(quad, cu0, v1);
    this.fillQuad(g, p1.x, p1.y, p2.x, p2.y, p3.x, p3.y, p4.x, p4.y);
  }

  private lineUV(
    g: Phaser.GameObjects.Graphics,
    quad: WallQuad,
    u0: number,
    v0: number,
    u1: number,
    v1: number,
    clip: UClip,
  ): void {
    const cu0 = Math.max(Math.min(u0, u1), clip.uMin);
    const cu1 = Math.min(Math.max(u0, u1), clip.uMax);
    if (u0 === u1) {
      if (u0 < clip.uMin || u0 > clip.uMax) return;
      const p1 = this.projectQuad(quad, u0, v0);
      const p2 = this.projectQuad(quad, u1, v1);
      g.lineBetween(p1.x, p1.y, p2.x, p2.y);
      return;
    }
    if (cu1 <= cu0) return;
    const p1 = this.projectQuad(quad, cu0, v0);
    const p2 = this.projectQuad(quad, cu1, v1);
    g.lineBetween(p1.x, p1.y, p2.x, p2.y);
  }

  private fillQuad(
    g: Phaser.GameObjects.Graphics,
    x1: number,
    y1: number,
    x2: number,
    y2: number,
    x3: number,
    y3: number,
    x4: number,
    y4: number,
  ): void {
    g.beginPath();
    g.moveTo(x1, y1);
    g.lineTo(x2, y2);
    g.lineTo(x3, y3);
    g.lineTo(x4, y4);
    g.closePath();
    g.fillPath();
  }

  private fillTri(
    g: Phaser.GameObjects.Graphics,
    x1: number,
    y1: number,
    x2: number,
    y2: number,
    x3: number,
    y3: number,
  ): void {
    g.beginPath();
    g.moveTo(x1, y1);
    g.lineTo(x2, y2);
    g.lineTo(x3, y3);
    g.closePath();
    g.fillPath();
  }
}
