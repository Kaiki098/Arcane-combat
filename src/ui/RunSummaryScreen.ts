import { SEAL_DEFINITIONS } from '../config/seals';
import type { EventBus } from '../systems/EventBus';
import {
  formatCastRhythmSeconds,
  formatExpeditionDuration,
  formatIntegerPtBr,
  formatSharePercent,
} from '../systems/RunStatsTracker';
import type {
  FinishedRunOutcome,
  RunSummarySnapshot,
  SpellDamageStat,
  SpellElement,
} from '../types/game';
import { renderAbandonedIllustration, renderDefeatIllustration } from './pixelIcons';

interface OutcomeCopy {
  badgeLabel: string;
  eyebrow: string;
  title: string;
  bodyLines: [string, string];
  caption: string;
  ctaPrompt: string;
}

const ELEMENT_COLOR_CLASS: Record<SpellElement, string> = {
  fire: 'rs-el-fire',
  ice: 'rs-el-ice',
  lightning: 'rs-el-lightning',
};

function buildOutcomeCopy(summary: RunSummarySnapshot): OutcomeCopy {
  const floorLabel = `ANDAR ${summary.floor} DE ${summary.totalFloors} · ${summary.biomeName.toUpperCase()}`;

  switch (summary.outcome) {
    case 'victory':
      return {
        badgeLabel: 'VITÓRIA',
        eyebrow: 'VITÓRIA / TORRE DO DESATINO',
        title: 'Masmorra concluída!',
        bodyLines: [
          'Os monstros precisam de uma pausa. Você merece comemorar!',
          'Que tal mais uma incursão?',
        ],
        caption: 'MAGIA BEM CONJURADA. AVENTURA BEM ENCERRADA.',
        ctaPrompt: 'Pronto para outra rodada? Reinicie a masmorra ou retorne ao menu.',
      };
    case 'defeat':
      return {
        badgeLabel: 'DERROTA',
        eyebrow: `DERROTA / ${floorLabel}`,
        title: 'Você tombou na masmorra!',
        bodyLines: [
          'Os guardiões levaram a melhor desta vez, mas cada batalha afia seus selos.',
          'Recupere o fôlego e tente uma nova incursão!',
        ],
        caption: 'CADA QUEDA FORTALECE O CONJURADOR.',
        ctaPrompt: 'Pronto para a revanche? Reinicie a masmorra ou retorne ao menu.',
      };
    case 'abandoned':
      return {
        badgeLabel: 'ENCERRADA',
        eyebrow: `EXPEDIÇÃO ENCERRADA / ${floorLabel}`,
        title: 'Expedição encerrada!',
        bodyLines: [
          'Você decidiu recuar da Torre do Desatino. Seu progresso e descobertas foram salvos.',
          'Quando estiver pronto, uma nova incursão aguarda!',
        ],
        caption: 'PAUSA ESTRATÉGICA. O GRIMÓRIO GUARDA SUAS DESCOBERTAS.',
        ctaPrompt: 'Quer voltar à masmorra agora ou retornar ao menu do santuário?',
      };
  }
}

function formatSealCombination(seals: readonly SpellElement[]): string {
  return seals.map((s) => SEAL_DEFINITIONS[s].name.toUpperCase()).join(' + ');
}

function renderHeroVisual(outcome: FinishedRunOutcome): string {
  if (outcome === 'victory') {
    const chestSrc = `${import.meta.env.BASE_URL}sprites/ui/victory-chest.png`;
    return `<img class="rs-hero-img" src="${chestSrc}" alt="Baú de vitória da masmorra" width="190" height="161" />`;
  }
  if (outcome === 'defeat') {
    return renderDefeatIllustration();
  }
  return renderAbandonedIllustration();
}

function renderSpellRows(breakdown: readonly SpellDamageStat[]): string {
  if (breakdown.length === 0) {
    return `
      <div class="rs-spell-empty">
        Nenhuma magia conjurada nesta expedição.
      </div>
    `;
  }

  return breakdown
    .map((stat, index) => {
      const rank = String(index + 1).padStart(2, '0');
      const isLeader = index === 0;
      const barWidthPct = stat.totalDamage > 0 ? Math.max(4, Math.round(stat.relativeToLeader * 100)) : 0;
      const colorClass = isLeader ? 'rs-val-gold' : ELEMENT_COLOR_CLASS[stat.element];
      const barClass = isLeader ? 'rs-bar-gold' : `rs-bar-${stat.element}`;

      return `
        <div class="rs-spell-row ${isLeader ? 'is-leader' : ''}">
          <span class="rs-spell-rank ${isLeader ? 'rs-val-gold' : ''}">${rank}</span>
          <div class="rs-spell-main">
            <span class="rs-spell-name">${stat.name}</span>
            <div class="rs-spell-track">
              <div class="rs-spell-fill ${barClass}" style="width: ${barWidthPct}%"></div>
            </div>
          </div>
          <span class="rs-spell-casts">${formatIntegerPtBr(stat.casts)}</span>
          <span class="rs-spell-dmg ${colorClass}">${formatIntegerPtBr(stat.totalDamage)}</span>
          <span class="rs-spell-share">${formatSharePercent(stat.damageSharePercent)}</span>
        </div>
      `;
    })
    .join('');
}

/**
 * Tela fullscreen "Resultado da Expedição" fiel ao design do Figma (#17:2).
 * Exibe estatísticas completas de vitória, derrota ou encerramento manual,
 * com atalhos R (reiniciar), ESC (voltar ao menu) e G (consultar grimório).
 */
export class RunSummaryScreen {
  private readonly root: HTMLElement;
  private readonly statusBadgeEl: HTMLElement;
  private readonly heroEyebrowEl: HTMLElement;
  private readonly heroTitleEl: HTMLElement;
  private readonly heroDescEl: HTMLElement;
  private readonly heroCaptionEl: HTMLElement;
  private readonly heroVisualEl: HTMLElement;

  private readonly scoreEl: HTMLElement;
  private readonly durationEl: HTMLElement;
  private readonly enemiesEl: HTMLElement;
  private readonly castsEl: HTMLElement;

  private readonly damageDealtEl: HTMLElement;
  private readonly damageAvgEl: HTMLElement;
  private readonly damageTakenEl: HTMLElement;
  private readonly highestHitEl: HTMLElement;
  private readonly fastRateEl: HTMLElement;
  private readonly fastCountEl: HTMLElement;

  private readonly spellCountEl: HTMLElement;
  private readonly spellListEl: HTMLElement;

  private readonly featuredNameEl: HTMLElement;
  private readonly featuredCastsEl: HTMLElement;
  private readonly featuredDamageEl: HTMLElement;
  private readonly featuredShareEl: HTMLElement;
  private readonly featuredSealsEl: HTMLElement;

  private readonly rewardXpEl: HTMLElement;
  private readonly rewardRecipesEl: HTMLElement;
  private readonly rewardRecipesSubEl: HTMLElement;
  private readonly castRhythmEl: HTMLElement;

  private readonly restartBtn: HTMLButtonElement;
  private readonly menuBtn: HTMLButtonElement;
  private readonly ctaPromptEl: HTMLElement;
  private readonly grimoireBtn: HTMLButtonElement;
  private readonly footerRestartBtn: HTMLButtonElement;
  private readonly footerMenuBtn: HTMLButtonElement;

  private readonly unsubscribers: Array<() => void> = [];
  private visible = false;
  private onOpenGrimoire: (() => void) | null = null;

  constructor(private readonly eventBus: EventBus) {
    this.root = document.getElementById('run-summary-screen') as HTMLElement;
    this.statusBadgeEl = document.getElementById('rs-status-badge') as HTMLElement;
    this.heroEyebrowEl = document.getElementById('rs-hero-eyebrow') as HTMLElement;
    this.heroTitleEl = document.getElementById('rs-hero-title') as HTMLElement;
    this.heroDescEl = document.getElementById('rs-hero-desc') as HTMLElement;
    this.heroCaptionEl = document.getElementById('rs-hero-caption') as HTMLElement;
    this.heroVisualEl = document.getElementById('rs-hero-visual') as HTMLElement;

    this.scoreEl = document.getElementById('rs-kpi-score') as HTMLElement;
    this.durationEl = document.getElementById('rs-kpi-duration') as HTMLElement;
    this.enemiesEl = document.getElementById('rs-kpi-enemies') as HTMLElement;
    this.castsEl = document.getElementById('rs-kpi-casts') as HTMLElement;

    this.damageDealtEl = document.getElementById('rs-kpi-dmg-dealt') as HTMLElement;
    this.damageAvgEl = document.getElementById('rs-kpi-dmg-avg') as HTMLElement;
    this.damageTakenEl = document.getElementById('rs-kpi-dmg-taken') as HTMLElement;
    this.highestHitEl = document.getElementById('rs-kpi-highest-hit') as HTMLElement;
    this.fastRateEl = document.getElementById('rs-kpi-fast-rate') as HTMLElement;
    this.fastCountEl = document.getElementById('rs-kpi-fast-count') as HTMLElement;

    this.spellCountEl = document.getElementById('rs-spell-count') as HTMLElement;
    this.spellListEl = document.getElementById('rs-spell-list') as HTMLElement;

    this.featuredNameEl = document.getElementById('rs-featured-name') as HTMLElement;
    this.featuredCastsEl = document.getElementById('rs-featured-casts') as HTMLElement;
    this.featuredDamageEl = document.getElementById('rs-featured-damage') as HTMLElement;
    this.featuredShareEl = document.getElementById('rs-featured-share') as HTMLElement;
    this.featuredSealsEl = document.getElementById('rs-featured-seals') as HTMLElement;

    this.rewardXpEl = document.getElementById('rs-reward-xp') as HTMLElement;
    this.rewardRecipesEl = document.getElementById('rs-reward-recipes') as HTMLElement;
    this.rewardRecipesSubEl = document.getElementById('rs-reward-recipes-sub') as HTMLElement;
    this.castRhythmEl = document.getElementById('rs-cast-rhythm') as HTMLElement;

    this.restartBtn = document.getElementById('rs-restart-btn') as HTMLButtonElement;
    this.menuBtn = document.getElementById('rs-menu-btn') as HTMLButtonElement;
    this.ctaPromptEl = document.getElementById('rs-cta-prompt') as HTMLElement;
    this.grimoireBtn = document.getElementById('rs-grimoire-btn') as HTMLButtonElement;
    this.footerRestartBtn = document.getElementById('rs-footer-restart') as HTMLButtonElement;
    this.footerMenuBtn = document.getElementById('rs-footer-menu') as HTMLButtonElement;

    this.restartBtn.addEventListener('click', this.handleRestart);
    this.footerRestartBtn.addEventListener('click', this.handleRestart);
    this.menuBtn.addEventListener('click', this.handleReturnToMenu);
    this.footerMenuBtn.addEventListener('click', this.handleReturnToMenu);
    this.grimoireBtn.addEventListener('click', this.handleOpenGrimoire);
    window.addEventListener('keydown', this.handleKeyDown);

    this.unsubscribers.push(
      this.eventBus.on('game:over', (summary) => this.show(summary)),
      this.eventBus.on('game:start', () => this.hide()),
      this.eventBus.on('game:restart', () => this.hide()),
      this.eventBus.on('game:exit', () => this.hide()),
    );
  }

  public setOnOpenGrimoire(cb: () => void): void {
    this.onOpenGrimoire = cb;
  }

  public isVisible(): boolean {
    return this.visible;
  }

  public show(summary: RunSummarySnapshot): void {
    this.visible = true;
    document.body.classList.remove('in-combat', 'in-sanctuary');
    document.body.classList.add('in-run-summary');

    this.root.classList.remove('outcome-victory', 'outcome-defeat', 'outcome-abandoned');
    this.root.classList.add(`outcome-${summary.outcome}`);
    this.render(summary);

    this.root.classList.remove('hidden');
    this.root.scrollTop = 0;
  }

  public hide(): void {
    if (!this.visible && this.root.classList.contains('hidden')) return;
    this.visible = false;
    document.body.classList.remove('in-run-summary');
    this.root.classList.add('hidden');
  }

  private render(summary: RunSummarySnapshot): void {
    const copy = buildOutcomeCopy(summary);

    this.statusBadgeEl.textContent = copy.badgeLabel;
    this.heroEyebrowEl.textContent = copy.eyebrow;
    this.heroTitleEl.textContent = copy.title;
    this.heroDescEl.innerHTML = `${copy.bodyLines[0]}<br />${copy.bodyLines[1]}`;
    this.heroCaptionEl.textContent = copy.caption;
    this.heroVisualEl.innerHTML = renderHeroVisual(summary.outcome);

    this.scoreEl.textContent = formatIntegerPtBr(summary.score);
    this.durationEl.textContent = formatExpeditionDuration(summary.durationMs);
    this.enemiesEl.textContent = formatIntegerPtBr(summary.enemiesDefeated);
    this.castsEl.textContent = formatIntegerPtBr(summary.totalCasts);

    this.damageDealtEl.textContent = formatIntegerPtBr(summary.totalDamageDealt);
    this.damageAvgEl.textContent =
      summary.totalCasts > 0
        ? `${formatIntegerPtBr(summary.averageDamagePerCast)} por magia (média)`
        : 'Nenhuma magia lançada';
    this.damageTakenEl.textContent = formatIntegerPtBr(summary.totalDamageTaken);
    this.highestHitEl.textContent = formatIntegerPtBr(summary.highestHit);
    this.fastRateEl.textContent = `${summary.fastCastPercent}%`;
    this.fastCountEl.textContent = `${formatIntegerPtBr(summary.fastCasts)} de ${formatIntegerPtBr(summary.totalCasts)} lançamentos`;

    const uniqueSpells = summary.spellBreakdown.length;
    this.spellCountEl.textContent =
      uniqueSpells === 1 ? '1 magia utilizada' : `${uniqueSpells} magias utilizadas`;
    this.spellListEl.innerHTML = renderSpellRows(summary.spellBreakdown);

    if (summary.featuredSpell) {
      const top = summary.featuredSpell;
      this.featuredNameEl.textContent = top.name;
      this.featuredCastsEl.textContent =
        top.casts === 1
          ? '1 conjuração nesta partida'
          : `${formatIntegerPtBr(top.casts)} conjurações nesta partida`;
      this.featuredDamageEl.textContent = formatIntegerPtBr(top.totalDamage);
      this.featuredShareEl.textContent = `${formatSharePercent(top.damageSharePercent)} de todo o dano causado`;
      this.featuredSealsEl.textContent = formatSealCombination(top.seals);
      this.featuredSealsEl.className = `rs-featured-seals ${ELEMENT_COLOR_CLASS[top.element]}`;
    } else {
      this.featuredNameEl.textContent = 'Nenhuma magia';
      this.featuredCastsEl.textContent = '0 conjurações nesta partida';
      this.featuredDamageEl.textContent = '—';
      this.featuredShareEl.textContent = 'Lance selos na próxima incursão';
      this.featuredSealsEl.textContent = 'SEM REGISTRO';
      this.featuredSealsEl.className = 'rs-featured-seals rs-muted';
    }

    this.rewardXpEl.textContent = `+${formatIntegerPtBr(summary.xpEarned)} XP`;
    const recipes = summary.recipesDiscovered;
    if (recipes > 0) {
      this.rewardRecipesEl.textContent =
        recipes === 1 ? '+1 receita' : `+${formatIntegerPtBr(recipes)} receitas`;
      this.rewardRecipesSubEl.textContent = 'Novas descobertas no grimório';
    } else {
      this.rewardRecipesEl.textContent = '0 receitas';
      this.rewardRecipesSubEl.textContent = 'Nenhuma nova descoberta nesta partida';
    }

    this.castRhythmEl.textContent = formatCastRhythmSeconds(summary.averageCastDurationMs);
    this.ctaPromptEl.textContent = copy.ctaPrompt;
  }

  private readonly handleRestart = (): void => {
    if (!this.visible) return;
    this.hide();
    this.eventBus.emit('game:restart', undefined);
  };

  private readonly handleReturnToMenu = (): void => {
    if (!this.visible) return;
    this.hide();
    this.eventBus.emit('game:exit', undefined);
  };

  private readonly handleOpenGrimoire = (): void => {
    if (!this.visible) return;
    this.onOpenGrimoire?.();
  };

  private readonly handleKeyDown = (event: KeyboardEvent): void => {
    if (!this.visible || event.repeat || event.defaultPrevented) return;

    // Quando o Grimório está aberto por cima da tela de resultado, deixa o Grimório tratar as teclas
    const grimoireEl = document.getElementById('grimoire-panel');
    if (grimoireEl && !grimoireEl.classList.contains('hidden')) {
      return;
    }

    if (event.key === 'r' || event.key === 'R') {
      event.preventDefault();
      this.handleRestart();
    } else if (event.key === 'Escape') {
      event.preventDefault();
      this.handleReturnToMenu();
    }
  };

  public dispose(): void {
    this.restartBtn.removeEventListener('click', this.handleRestart);
    this.footerRestartBtn.removeEventListener('click', this.handleRestart);
    this.menuBtn.removeEventListener('click', this.handleReturnToMenu);
    this.footerMenuBtn.removeEventListener('click', this.handleReturnToMenu);
    this.grimoireBtn.removeEventListener('click', this.handleOpenGrimoire);
    window.removeEventListener('keydown', this.handleKeyDown);
    for (const unsub of this.unsubscribers) {
      unsub();
    }
    this.unsubscribers.length = 0;
  }
}
