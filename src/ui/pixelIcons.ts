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

/**
 * Ilustração pixel-art para o estado de Derrota: cristal arcano partido com aura carmesim.
 * Proporção 190x160 (grid 38x32) combinando com o estilo do Baú de Vitória do Figma.
 */
export function renderDefeatIllustration(): string {
  return `
    <svg class="rs-hero-svg" viewBox="0 0 38 32" width="190" height="160" shape-rendering="crispEdges" aria-hidden="true">
      <!-- Partículas carmesim -->
      <rect x="6" y="7" width="1" height="3" fill="#FF9466"/>
      <rect x="5" y="8" width="3" height="1" fill="#FF9466"/>
      <rect x="31" y="6" width="1" height="3" fill="#FF9466"/>
      <rect x="30" y="7" width="3" height="1" fill="#FF9466"/>
      <rect x="33" y="18" width="2" height="2" fill="#E04F5F"/>
      <rect x="4" y="20" width="2" height="2" fill="#69517D"/>

      <!-- Sombra de base -->
      <rect x="9" y="27" width="20" height="3" fill="#07050E"/>
      <rect x="11" y="26" width="16" height="2" fill="#161222"/>

      <!-- Fragmento esquerdo do orbe/cristal -->
      <rect x="11" y="9" width="7" height="15" fill="#100D1C"/>
      <rect x="10" y="11" width="9" height="11" fill="#100D1C"/>
      <rect x="12" y="10" width="5" height="13" fill="#463655"/>
      <rect x="11" y="12" width="6" height="9" fill="#69517D"/>
      <rect x="12" y="12" width="3" height="5" fill="#FF9466"/>
      <rect x="12" y="12" width="2" height="2" fill="#F8CD72"/>

      <!-- Fenda brilhante central -->
      <rect x="17" y="11" width="2" height="3" fill="#100D1C"/>
      <rect x="18" y="14" width="2" height="4" fill="#100D1C"/>
      <rect x="17" y="18" width="2" height="4" fill="#100D1C"/>
      <rect x="18" y="12" width="1" height="2" fill="#FF9466"/>
      <rect x="19" y="15" width="1" height="3" fill="#F8CD72"/>
      <rect x="18" y="19" width="1" height="2" fill="#E04F5F"/>

      <!-- Fragmento direito deslocado -->
      <rect x="20" y="8" width="7" height="15" fill="#100D1C"/>
      <rect x="19" y="10" width="9" height="11" fill="#100D1C"/>
      <rect x="21" y="9" width="5" height="13" fill="#2B2143"/>
      <rect x="21" y="11" width="6" height="9" fill="#E04F5F"/>
      <rect x="22" y="11" width="3" height="6" fill="#FF9466"/>
      <rect x="24" y="11" width="2" height="2" fill="#FFF1D0"/>

      <!-- Cacos flutuando -->
      <rect x="16" y="4" width="4" height="4" fill="#100D1C"/>
      <rect x="17" y="5" width="2" height="2" fill="#E04F5F"/>
      <rect x="27" y="14" width="4" height="4" fill="#100D1C"/>
      <rect x="28" y="15" width="2" height="2" fill="#F8CD72"/>
      <rect x="8" y="23" width="4" height="3" fill="#100D1C"/>
      <rect x="9" y="24" width="2" height="1" fill="#FF9466"/>

      <!-- Aro dourado quebrado da base -->
      <rect x="12" y="23" width="14" height="4" fill="#100D1C"/>
      <rect x="13" y="24" width="5" height="2" fill="#F8CD72"/>
      <rect x="20" y="24" width="5" height="2" fill="#FF9466"/>
      <rect x="18" y="24" width="2" height="2" fill="#100D1C"/>
    </svg>
  `;
}

/**
 * Ilustração pixel-art para o estado de Encerramento Manual: portal de retorno / grimório selado.
 * Proporção 190x160 (grid 38x32) combinando com o estilo do Baú de Vitória do Figma.
 */
export function renderAbandonedIllustration(): string {
  return `
    <svg class="rs-hero-svg" viewBox="0 0 38 32" width="190" height="160" shape-rendering="crispEdges" aria-hidden="true">
      <!-- Estrelas arcanas -->
      <rect x="6" y="6" width="1" height="3" fill="#F8CD72"/>
      <rect x="5" y="7" width="3" height="1" fill="#F8CD72"/>
      <rect x="31" y="7" width="1" height="3" fill="#88DCF2"/>
      <rect x="30" y="8" width="3" height="1" fill="#88DCF2"/>
      <rect x="18" y="2" width="1" height="3" fill="#F8CD72"/>
      <rect x="17" y="3" width="3" height="1" fill="#F8CD72"/>

      <!-- Arco externo do portal rúnico -->
      <rect x="10" y="7" width="18" height="22" fill="#100D1C"/>
      <rect x="9" y="9" width="20" height="20" fill="#100D1C"/>
      <rect x="11" y="8" width="16" height="20" fill="#463655"/>
      <rect x="10" y="10" width="18" height="18" fill="#69517D"/>

      <!-- Detalhes dourados do portal -->
      <rect x="12" y="8" width="14" height="2" fill="#F8CD72"/>
      <rect x="10" y="10" width="2" height="16" fill="#F8CD72"/>
      <rect x="26" y="10" width="2" height="16" fill="#F8CD72"/>
      <rect x="12" y="9" width="2" height="1" fill="#FFF1D0"/>
      <rect x="24" y="9" width="2" height="1" fill="#FFF1D0"/>

      <!-- Vórtice interno ciano/violeta -->
      <rect x="13" y="11" width="12" height="15" fill="#100D1C"/>
      <rect x="14" y="12" width="10" height="13" fill="#2B2143"/>
      <rect x="15" y="13" width="8" height="11" fill="#88DCF2"/>
      <rect x="16" y="15" width="6" height="7" fill="#86E0AC"/>
      <rect x="18" y="17" width="2" height="3" fill="#FFF1D0"/>

      <!-- Runas no vórtice -->
      <rect x="15" y="14" width="2" height="1" fill="#FFF1D0"/>
      <rect x="21" y="21" width="2" height="1" fill="#FFF1D0"/>

      <!-- Base de pedra -->
      <rect x="7" y="26" width="24" height="4" fill="#100D1C"/>
      <rect x="8" y="27" width="22" height="2" fill="#463655"/>
      <rect x="9" y="27" width="20" height="1" fill="#F8CD72"/>
    </svg>
  `;
}
