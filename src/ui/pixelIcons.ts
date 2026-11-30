import type { SpellElement } from '../types/game';
import type { RewardAccent } from '../systems/ProgressionSystem';

const ACCENT_HEX: Record<RewardAccent, string> = {
  fire: '#FF9466',
  ice: '#88DCF2',
  lightning: '#C3A0FF',
  green: '#86E0AC',
  gold: '#F8CD72',
};

export function getAccentHex(accent: RewardAccent): string {
  return ACCENT_HEX[accent];
}

export function renderOctagonFrame(
  innerSvg: string,
  color: string,
  size = 52,
  highlightOuter = false,
): string {
  const outerStroke = highlightOuter ? '#463655' : color;
  const innerStroke = color;
  return `
    <svg class="pixel-badge-svg" viewBox="0 0 64 64" width="${size}" height="${size}" fill="none" aria-hidden="true">
      ${
        highlightOuter
          ? `<path d="M20 4h24v6h6v6h6v24h-6v6h-6v6H20v-6h-6v-6H8V16h6v-6h6V4z" stroke="${outerStroke}" stroke-width="2" />`
          : ''
      }
      <path d="M22 10h20v6h6v6h6v20h-6v6h-6v6H22v-6h-6v-6h-6V22h6v-6h6v-6z" stroke="${innerStroke}" stroke-width="2" />
      <g transform="translate(20 20)">${innerSvg}</g>
    </svg>
  `;
}

export function renderElementInnerSvg(element: SpellElement): string {
  switch (element) {
    case 'fire':
      return `<path d="M11 2h2v4h2v2h2v3h2v6h-2v3h-3v2h-4v-2H7v-3H5v-5h2V9h2v2h2V2zm0 11v4h3v-4h-3z" stroke="#FF9466" stroke-width="2" />`;
    case 'ice':
      return `<path d="M11 2h2v20h-2V2zM2 11h20v2H2v-2zM6 6h3v3H6V6zm9 9h3v3h-3v-3zm0-9h3v3h-3V6zM6 15h3v3H6v-3z" stroke="#88DCF2" stroke-width="1.8" />`;
    case 'lightning':
      return `<path d="M13 2h-5v8h4v2H8v10h4v-7h4v-7h-3V2z" stroke="#C3A0FF" stroke-width="2" />`;
  }
}

export function renderElementBadge(
  element: SpellElement,
  size = 48,
  highlightOuter = false,
): string {
  return renderOctagonFrame(renderElementInnerSvg(element), ACCENT_HEX[element], size, highlightOuter);
}

export function renderMysteryBadge(size = 48, highlightOuter = false): string {
  const inner = `<path d="M8 6h8v4h-2v3h-3v3h-2v-4h3V8H8V6zm3 13h2v2h-2v-2z" fill="#69517D" />`;
  return renderOctagonFrame(inner, '#69517D', size, highlightOuter);
}

export function renderProtectionBadge(size = 64): string {
  const inner = `<path d="M6 7h2v5h1V4h2v8h1V3h2v9h1V5h2v9h1v5h-2v2H8v-2H6V7z" stroke="#86E0AC" stroke-width="2" />`;
  return renderOctagonFrame(inner, '#86E0AC', size, true);
}

export function renderKnowledgeBadge(size = 64): string {
  const inner = `<path d="M4 5h16v14H4V5zm3 4h10M7 13h6" stroke="#F8CD72" stroke-width="2" />`;
  return renderOctagonFrame(inner, '#F8CD72', size, true);
}

export function renderHandIcon(kind: 'one_finger' | 'open_palm' | 'closed_fist', color = '#F8CD72', size = 28): string {
  switch (kind) {
    case 'one_finger':
      return `<svg viewBox="0 0 24 24" width="${size}" height="${size}" fill="none" aria-hidden="true"><path d="M10 3h3v9h3v2h2v5h-2v2H8v-2H6v-6h2v-2h2V3z" stroke="${color}" stroke-width="2"/></svg>`;
    case 'open_palm':
      return `<svg viewBox="0 0 24 24" width="${size}" height="${size}" fill="none" aria-hidden="true"><path d="M6 7h2v5h1V4h2v8h1V3h2v9h1V5h2v9h1v5h-2v2H8v-2H6V7z" stroke="${color}" stroke-width="2"/></svg>`;
    case 'closed_fist':
      return `<svg viewBox="0 0 24 24" width="${size}" height="${size}" fill="none" aria-hidden="true"><path d="M6 10h12v8H6v-8zm2-2h8v2H8V8zm2 4h4" stroke="${color}" stroke-width="2"/></svg>`;
  }
}
