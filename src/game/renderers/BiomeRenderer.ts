import Phaser from 'phaser';
import { BIOME_THEMES } from '../../config/biomes';
import type { BiomeId, BiomeTheme } from '../../config/biomes';
import { GAME_HEIGHT, GAME_WIDTH } from '../../config/constants';
import type { VisibleSlice } from '../../systems/DungeonMapSystem';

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

const BOOK_PALETTE = [0xff7c57, 0xf8cd72, 0x5de2e7, 0x68f2b8, 0xc084fc, 0xf472b6] as const;

const BASE_FRAMES: readonly FrameRect[] = [
  { l: 0, r: GAME_WIDTH, t: 0, b: GAME_HEIGHT },
  { l: 210, r: GAME_WIDTH - 210, t: 88, b: GAME_HEIGHT - 122 },
  { l: 382, r: GAME_WIDTH - 382, t: 164, b: GAME_HEIGHT - 224 },
  { l: 500, r: GAME_WIDTH - 500, t: 218, b: GAME_HEIGHT - 298 },
  { l: 572, r: GAME_WIDTH - 572, t: 252, b: GAME_HEIGHT - 344 },
];

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

/**
 * Renderizador 3D/2.5D híbrido:
 * - Em 'exploring': projeta paredes 3D reais (trapézios laterais, vãos laterais recuados,
 *   paredes frontais por profundidade e piso em perspectiva com dolly-in), enquadrando
 *   a arte oficial do Figma no fundo aberto do corredor.
 * - Em 'combat': abre para a arena oficial do Figma em tela cheia atrás dos monstros.
 */
export class BiomeRenderer {
  private readonly scene: Phaser.Scene;
  private readonly backdropImage: Phaser.GameObjects.Image;
  private readonly corridorGraphics: Phaser.GameObjects.Graphics;
  private readonly fgGraphics: Phaser.GameObjects.Graphics;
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

    // Atualiza textura oficial do Figma se mudou de bioma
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

    this.renderExploration3D(g, theme, biomeId, slices, offsetX, offsetY, stepProgress, timeMs);
    this.drawAmbientEffects(fg, biomeId, offsetX, offsetY, timeMs);
  }

  public destroy(): void {
    this.backdropImage.destroy();
    this.corridorGraphics.destroy();
    this.fgGraphics.destroy();
  }

  // ---------------------------------------------------------------------------
  // Modo Combate — Arena Limpa do Figma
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
  // Modo Exploração — Corredores e Paredes 3D Reais
  // ---------------------------------------------------------------------------

  private renderExploration3D(
    g: Phaser.GameObjects.Graphics,
    theme: BiomeTheme,
    biomeId: BiomeId,
    slices: VisibleSlice[],
    offsetX: number,
    offsetY: number,
    stepProgress: number,
    timeMs: number,
  ): void {
    // Calcula frames 3D com dolly-in suave (interpolando d -> d-1) e giro do ponto de fuga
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

    // Posiciona a arte oficial do Figma no fundo aberto do corredor (ou oculta se bloqueado a 1 passo)
    const lastSlice = slices[slices.length - 1];
    const blockedClose = Boolean(slices[1]?.isWall);
    if (blockedClose) {
      this.backdropImage.setVisible(false);
    } else {
      const vistaIdx = lastSlice?.isWall ? slices.length - 1 : slices.length;
      const vistaRect = frames[Math.min(vistaIdx, frames.length - 1)];
      const vistaW = Math.max(200, vistaRect.r - vistaRect.l);
      const vistaH = Math.max(120, vistaRect.b - vistaRect.t);
      const texW = this.backdropImage.width || 1504;
      const texH = this.backdropImage.height || 680;
      const fitScale = Math.max(vistaW / texW, vistaH / texH) * 1.12;
      this.backdropImage
        .setVisible(true)
        .setAlpha(0.92)
        .setScale(fitScale)
        .setPosition((vistaRect.l + vistaRect.r) / 2, (vistaRect.t + vistaRect.b) / 2);
    }

    // Se o corredor termina em fundo aberto, adiciona neblina suave nas bordas do fundo
    if (lastSlice && !lastSlice.isWall) {
      const fEnd = frames[Math.min(slices.length, frames.length - 1)];
      g.lineStyle(3, theme.trimShades[3], 0.65);
      g.strokeRect(fEnd.l, fEnd.t, fEnd.r - fEnd.l, fEnd.b - fEnd.t);
    }

    // Desenha fatias 3D de trás para frente
    for (let i = slices.length - 1; i >= 0; i--) {
      const slice = slices[i];
      const f0 = frames[i];
      const f1 = frames[i + 1] ?? frames[frames.length - 1];

      if (slice.isWall) {
        this.drawFrontWall3D(g, theme, biomeId, f0, i, timeMs);
        continue;
      }

      // Teto 3D em perspectiva
      this.drawCeiling3D(g, theme, f0, f1, i);

      // Piso 3D em perspectiva com degraus e linhas convergentes
      this.drawFloor3D(g, theme, biomeId, f0, f1, i);

      // Lateral Esquerda: parede 3D fechada OU corredor lateral recuado
      if (slice.leftWall) {
        this.drawSideWall3D(g, theme, biomeId, f0, f1, 'left', i, timeMs);
      } else {
        this.drawSideCorridorOpening3D(g, theme, f0, f1, 'left', i, slice.leftAheadWall);
      }

      // Lateral Direita: parede 3D fechada OU corredor lateral recuado
      if (slice.rightWall) {
        this.drawSideWall3D(g, theme, biomeId, f0, f1, 'right', i, timeMs);
      } else {
        this.drawSideCorridorOpening3D(g, theme, f0, f1, 'right', i, slice.rightAheadWall);
      }

      // Marcadores de encontros, chefe, altares e baús à distância
      if (i > 0) {
        this.drawDistantFeature(g, slice, f1, i);
      }
    }
  }

  private drawCeiling3D(
    g: Phaser.GameObjects.Graphics,
    theme: BiomeTheme,
    f0: FrameRect,
    f1: FrameRect,
    depth: number,
  ): void {
    g.fillStyle(theme.ceilShades[depth] ?? theme.bgHex, 1);
    this.fillQuad(g, f0.l, f0.t, f0.r, f0.t, f1.r, f1.t, f1.l, f1.t);

    // Viga transversal no teto para reforçar a noção de profundidade
    g.lineStyle(3, 0x0b0716, 0.6);
    g.lineBetween(f1.l, f1.t, f1.r, f1.t);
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

    // Lajotas horizontais em perspectiva (2 faixas por bloco de profundidade)
    const midY = (f0.b + f1.b) * 0.5;
    const midL = (f0.l + f1.l) * 0.5;
    const midR = (f0.r + f1.r) * 0.5;
    g.lineStyle(3, 0x130d22, 0.72);
    g.lineBetween(f1.l, f1.b, f1.r, f1.b);
    g.lineStyle(2, 0x1a122e, 0.55);
    g.lineBetween(midL, midY, midR, midY);

    // Linhas convergentes para o ponto de fuga
    g.lineStyle(2, 0x160f28, 0.55);
    for (const frac of [0.25, 0.5, 0.75]) {
      const topX = f1.l + (f1.r - f1.l) * frac;
      const botX = f0.l + (f0.r - f0.l) * frac;
      g.lineBetween(topX, f1.b, botX, f0.b);
    }

    // Friso dourado na passarela elevada da Forja
    if (biomeId === 'forge' && depth <= 1) {
      g.lineStyle(4, 0xf8cd72, 0.85);
      g.lineBetween(f1.l, f1.b, f1.r, f1.b);
    }
  }

  private drawSideWall3D(
    g: Phaser.GameObjects.Graphics,
    theme: BiomeTheme,
    biomeId: BiomeId,
    f0: FrameRect,
    f1: FrameRect,
    side: 'left' | 'right',
    depth: number,
    timeMs: number,
  ): void {
    const isLeft = side === 'left';
    const x0 = isLeft ? f0.l : f0.r;
    const x1 = isLeft ? f1.l : f1.r;

    // Face trapezoidal sólida da parede lateral
    g.fillStyle(theme.wallShades[depth] ?? theme.bgHex, 1);
    if (isLeft) {
      this.fillQuad(g, x0, f0.t, x1, f1.t, x1, f1.b, x0, f0.b);
    } else {
      this.fillQuad(g, x1, f1.t, x0, f0.t, x0, f0.b, x1, f1.b);
    }

    // Rodapé e cornija em perspectiva
    const baseH0 = (f0.b - f0.t) * 0.09;
    const baseH1 = (f1.b - f1.t) * 0.09;
    g.fillStyle(theme.trimShades[depth] ?? 0x3a2c54, 0.45);
    if (isLeft) {
      this.fillQuad(g, x0, f0.b - baseH0, x1, f1.b - baseH1, x1, f1.b, x0, f0.b);
      this.fillQuad(g, x0, f0.t, x1, f1.t, x1, f1.t + baseH1 * 0.7, x0, f0.t + baseH0 * 0.7);
    } else {
      this.fillQuad(g, x1, f1.b - baseH1, x0, f0.b - baseH0, x0, f0.b, x1, f1.b);
      this.fillQuad(g, x1, f1.t, x0, f0.t, x0, f0.t + baseH0 * 0.7, x1, f1.t + baseH1 * 0.7);
    }

    // Linhas horizontais de alvenaria convergindo em perspectiva
    g.lineStyle(2, 0x0f0a1c, 0.48);
    for (const frac of [0.28, 0.52, 0.76]) {
      const y0 = f0.t + (f0.b - f0.t) * frac;
      const y1 = f1.t + (f1.b - f1.t) * frac;
      g.lineBetween(x0, y0, x1, y1);
    }

    // Aresta vertical da parede (quina de profundidade)
    g.lineStyle(3, theme.trimShades[depth] ?? 0x4b3a69, 0.85);
    g.lineBetween(x1, f1.t, x1, f1.b);

    // Detalhes temáticos do bioma nas paredes próximas (depth 0 e 1)
    if (depth > 1) return;

    const midX = (x0 + x1) * 0.5;
    const midY = (f0.t + f0.b + f1.t + f1.b) * 0.25;
    const spanW = Math.abs(x1 - x0);
    const spanH = Math.abs(f1.b - f1.t);

    if (biomeId === 'library') {
      // Estantes de livros embutidas na parede lateral
      const shelfX = Math.min(x0, x1) + spanW * 0.16;
      const shelfW = Math.max(20, spanW * 0.68);
      const shelfTop = f1.t + spanH * 0.1;
      const shelfH = spanH * 0.74;
      g.fillStyle(0x1b1330, 0.92);
      g.fillRect(shelfX, shelfTop, shelfW, shelfH);
      g.lineStyle(2, 0x655091, 0.85);
      g.strokeRect(shelfX, shelfTop, shelfW, shelfH);

      const rows = 4;
      const rowH = shelfH / rows;
      for (let r = 0; r < rows; r++) {
        const ry = shelfTop + r * rowH;
        g.fillStyle(0x4e3d73, 1);
        g.fillRect(shelfX, ry + rowH - 4, shelfW, 4);
        const bookW = Math.max(5, Math.floor((shelfW - 8) / 5));
        for (let b = 0; b < 5; b++) {
          const bx = shelfX + 4 + b * bookW;
          if (bx + bookW - 2 > shelfX + shelfW - 2) break;
          g.fillStyle(BOOK_PALETTE[(r * 3 + b + (isLeft ? 0 : 2)) % BOOK_PALETTE.length], 0.88);
          g.fillRect(bx, ry + rowH - 5 - rowH * 0.65, bookW - 2, rowH * 0.65);
        }
      }
    } else if (biomeId === 'forge') {
      // Tubo de cobre superior + grade de fornalha acesa
      g.fillStyle(0xd98a54, 0.95);
      g.fillRect(Math.min(x0, x1), f1.t + 14, spanW, 10);
      const fw = Math.max(24, spanW * 0.44);
      const fh = Math.max(32, spanH * 0.24);
      const fx = midX - fw / 2;
      const fy = midY + spanH * 0.06;
      g.fillStyle(0x1f142b, 1);
      g.fillRect(fx - 4, fy - 4, fw + 8, fh + 8);
      g.fillStyle(0xff7c57, 0.75 + 0.18 * Math.sin(timeMs * 0.006));
      g.fillRect(fx, fy, fw, fh);
      g.fillStyle(0x1b1228, 1);
      g.fillRect(fx + fw * 0.34, fy, 3, fh);
      g.fillRect(fx + fw * 0.66, fy, 3, fh);
    } else if (biomeId === 'greenhouse') {
      // Vinhas fosforescentes + lanterna dourada
      g.fillStyle(0x2c6e63, 0.9);
      g.fillRect(midX - 6, f1.t, 10, spanH * 0.5);
      g.fillStyle(0x68f2b8, 0.85);
      g.fillRect(midX - 4, f1.t + 16, 8, 10);
      this.drawLantern(g, midX, midY - 10, timeMs);
    } else {
      this.drawLantern(g, midX, midY - 10, timeMs);
    }
  }

  /**
   * Desenha um corredor lateral aberto (curva / bifurcação) em perspectiva 3D real:
   * teto e piso se estendendo para o lado, parede de fundo recuada e pilar de quina.
   */
  private drawSideCorridorOpening3D(
    g: Phaser.GameObjects.Graphics,
    theme: BiomeTheme,
    f0: FrameRect,
    f1: FrameRect,
    side: 'left' | 'right',
    depth: number,
    aheadIsWall: boolean,
  ): void {
    const isLeft = side === 'left';
    const outerX = isLeft ? f0.l : f0.r;
    const innerX = isLeft ? f1.l : f1.r;
    const leftX = Math.min(outerX, innerX);
    const width = Math.abs(innerX - outerX);
    if (width <= 1) return;

    // 1. Fundo recuado do corredor lateral (parede perpendicular se aheadIsWall, ou abismo escuro)
    const backWallColor = aheadIsWall
      ? (theme.wallShades[Math.min(3, depth + 1)] ?? 0x161024)
      : 0x090612;
    g.fillStyle(backWallColor, 1);
    g.fillRect(leftX, f1.t, width, f1.b - f1.t);

    if (aheadIsWall) {
      // Alvenaria horizontal na parede do corredor lateral (plana/perpendicular, sem inclinação!)
      g.lineStyle(2, 0x0c0818, 0.55);
      const h = f1.b - f1.t;
      for (const frac of [0.28, 0.52, 0.76]) {
        g.lineBetween(leftX, f1.t + h * frac, leftX + width, f1.t + h * frac);
      }
    }

    // 2. Teto continuando para o corredor lateral
    g.fillStyle(theme.ceilShades[Math.min(3, depth + 1)] ?? 0x0d0919, 1);
    if (isLeft) {
      this.fillQuad(g, f0.l, f0.t, f1.l, f1.t, f0.l, f1.t, f0.l, f0.t);
    } else {
      this.fillQuad(g, f1.r, f1.t, f0.r, f0.t, f0.r, f1.t, f1.r, f1.t);
    }

    // 3. Piso continuando para o corredor lateral (sinal visual imediato de passagem!)
    g.fillStyle(theme.floorShades[Math.min(3, depth + 1)] ?? 0x261b3b, 1);
    if (isLeft) {
      this.fillQuad(g, f0.l, f1.b, f1.l, f1.b, f0.l, f0.b, f0.l, f1.b);
    } else {
      this.fillQuad(g, f1.r, f1.b, f0.r, f1.b, f0.r, f0.b, f1.r, f1.b);
    }
    // Linha de soleira do corredor lateral
    g.lineStyle(3, theme.accentHex, depth === 0 ? 0.55 : 0.3);
    g.lineBetween(leftX, f1.b, leftX + width, f1.b);

    // 4. Pilar de quina iluminado separando o corredor principal da abertura lateral
    const pillarW = Math.max(8, 16 - depth * 3);
    const pillarX = isLeft ? innerX - pillarW : innerX;
    g.fillStyle(theme.trimShades[depth] ?? 0x4b3a69, 0.95);
    g.fillRect(pillarX, f1.t, pillarW, f1.b - f1.t);
    g.lineStyle(2, 0x0a0714, 0.85);
    g.strokeRect(pillarX, f1.t, pillarW, f1.b - f1.t);
  }

  private drawFrontWall3D(
    g: Phaser.GameObjects.Graphics,
    theme: BiomeTheme,
    biomeId: BiomeId,
    f0: FrameRect,
    depth: number,
    timeMs: number,
  ): void {
    const w = f0.r - f0.l;
    const h = f0.b - f0.t;
    if (w <= 0 || h <= 0) return;

    // Parede frontal sólida fechando o corredor nesta profundidade exata
    g.fillStyle(theme.wallShades[depth] ?? theme.bgHex, 1);
    g.fillRect(f0.l, f0.t, w, h);

    // Cornija superior e rodapé inferior
    const trimH = Math.max(8, h * 0.08);
    g.fillStyle(theme.trimShades[depth] ?? 0x3a2c54, 0.55);
    g.fillRect(f0.l, f0.t, w, trimH);
    g.fillRect(f0.l, f0.b - trimH, w, trimH);

    // Cursos de tijolos pixel-art na parede frontal
    g.lineStyle(2, 0x0e0a1a, 0.55);
    const rows = 5;
    const rowH = h / rows;
    for (let r = 1; r < rows; r++) {
      const y = f0.t + r * rowH;
      g.lineBetween(f0.l, y, f0.r, y);
      const cols = 4;
      const offset = r % 2 === 0 ? 0.5 : 0;
      for (let c = 1; c < cols; c++) {
        const bx = f0.l + ((c + offset) / cols) * w;
        if (bx < f0.r) g.lineBetween(bx, y - rowH, bx, y);
      }
    }

    // Contorno nítido da parede frontal
    g.lineStyle(3, theme.trimShades[depth] ?? 0x4b3a69, 0.9);
    g.strokeRect(f0.l, f0.t, w, h);

    // Detalhe central temático sutil (arco/lanterna) para dar escala
    const cx = f0.l + w * 0.5;
    const cy = f0.t + h * 0.45;
    if (depth <= 2) {
      if (biomeId === 'forge') {
        const fw = w * 0.24;
        const fh = h * 0.34;
        g.fillStyle(0x1f142b, 1);
        g.fillRect(cx - fw / 2 - 6, cy - fh / 2 - 6, fw + 12, fh + 12);
        g.fillStyle(0xff7c57, 0.72 + 0.18 * Math.sin(timeMs * 0.006));
        g.fillRect(cx - fw / 2, cy - fh / 2, fw, fh);
        g.fillStyle(0x1a1126, 1);
        g.fillRect(cx - fw * 0.18, cy - fh / 2, 4, fh);
        g.fillRect(cx + fw * 0.18, cy - fh / 2, 4, fh);
      } else {
        this.drawLantern(g, cx, cy, timeMs);
      }
    }
  }

  private drawDistantFeature(
    g: Phaser.GameObjects.Graphics,
    slice: VisibleSlice,
    f1: FrameRect,
    depth: number,
  ): void {
    if (
      slice.cellType !== 'encounter' &&
      slice.cellType !== 'boss' &&
      slice.cellType !== 'shrine' &&
      slice.cellType !== 'chest'
    ) {
      return;
    }

    const cx = Math.round((f1.l + f1.r) * 0.5);
    const cy = Math.round(f1.b - 6);
    const scale = 1 / (depth + 0.25);

    // Sombra de contato em pixels ancorando o marcador ao piso 3D
    const sw = Math.round(76 * scale);
    const sh = Math.round(12 * scale);
    g.fillStyle(0x0b0716, 0.68);
    g.fillRect(cx - sw / 2, cy - sh / 2, sw, sh);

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
    } else if (slice.cellType === 'chest') {
      const w = Math.round(46 * scale);
      const h = Math.round(30 * scale);
      g.fillStyle(0x78350f, 1);
      g.fillRect(cx - w / 2, cy - h, w, h);
      g.lineStyle(2, 0xfbbf24, 1);
      g.strokeRect(cx - w / 2, cy - h, w, h);
      g.fillStyle(0xfef08a, 1);
      g.fillRect(cx - 4, cy - h * 0.55, 8, 6);
    }
  }

  // ---------------------------------------------------------------------------
  // Camada Ambiental Viva & Helpers
  // ---------------------------------------------------------------------------

  private drawAmbientEffects(
    fg: Phaser.GameObjects.Graphics,
    biomeId: BiomeId,
    offsetX: number,
    offsetY: number,
    timeMs: number,
  ): void {
    const ox = offsetX * 0.6;
    const oy = offsetY * 0.6;

    if (biomeId === 'greenhouse') {
      for (let i = 0; i < 8; i++) {
        const sx = (120 + i * 155 + Math.sin(timeMs * 0.0011 + i * 1.7) * 28) % GAME_WIDTH;
        const sy = 140 + ((i * 83 + timeMs * 0.015) % 420);
        fg.fillStyle(i % 2 === 0 ? 0x68f2b8 : 0x5de2e7, 0.65);
        fg.fillRect(sx + ox * 0.2, sy + oy * 0.2, 5, 5);
      }
    } else if (biomeId === 'portal_gallery') {
      const portals = [
        { x: 0.35, color: 0x68f2b8, phase: 0 },
        { x: 0.5, color: 0xff7c57, phase: 1.8 },
        { x: 0.65, color: 0x5de2e7, phase: 3.4 },
      ];
      for (const p of portals) {
        const alpha = 0.1 + 0.07 * Math.sin(timeMs * 0.004 + p.phase);
        fg.fillStyle(p.color, alpha);
        fg.fillCircle(GAME_WIDTH * p.x + ox, GAME_HEIGHT * 0.42 + oy, 44);
      }
    } else if (biomeId === 'forge') {
      const base = (timeMs * 0.0018) % 1;
      for (let b = 0; b < 5; b++) {
        const bp = (base + b * 0.2) % 1;
        const bx = GAME_WIDTH * 0.5 + (b - 2) * 22 + ox;
        const by = GAME_HEIGHT * 0.34 - bp * 72 + oy;
        fg.fillStyle(0x68f2b8, (1 - bp) * 0.85);
        fg.fillRect(bx - 4, by - 4, 8, 8);
      }
    } else if (biomeId === 'library') {
      const stormFlash = Math.sin(timeMs * 0.0055) > 0.72 ? 0.18 : 0.06;
      fg.fillStyle(0x5de2e7, stormFlash);
      fg.fillCircle(GAME_WIDTH * 0.5 + ox, GAME_HEIGHT * 0.34 + oy, 64);

      for (let i = 0; i < 6; i++) {
        const mx = (170 + i * 190 + Math.cos(timeMs * 0.0013 + i) * 22) % GAME_WIDTH;
        const my = 150 + ((i * 97 + timeMs * 0.012) % 360);
        fg.fillStyle(i % 2 === 0 ? 0x5de2e7 : 0xf8cd72, 0.65);
        fg.fillRect(mx + ox * 0.2, my + oy * 0.2, 5, 5);
      }
    }
  }

  private drawLantern(g: Phaser.GameObjects.Graphics, x: number, y: number, timeMs: number): void {
    const pulse = 0.15 + 0.07 * Math.sin(timeMs * 0.005 + x);
    g.fillStyle(0xf8cd72, pulse);
    g.fillCircle(x, y, 30);
    g.fillStyle(0x221836, 1);
    g.fillRect(x - 9, y - 14, 18, 26);
    g.fillStyle(0xf8cd72, 1);
    g.fillRect(x - 5, y - 9, 10, 14);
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
}
