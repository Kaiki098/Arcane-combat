import React, { useEffect } from 'react';
import { SEAL_DEFINITIONS } from '../../config/seals';
import type { RunSummarySnapshot, SpellDamageStat } from '../../types/game';

interface RunSummaryModalProps {
  summary: RunSummarySnapshot | null;
  shortcutsEnabled?: boolean;
  onRestart: () => void;
  onOpenGrimoire: () => void;
  onBackToSanctuary: () => void;
}

const BASE = import.meta.env.BASE_URL ?? '/';

function formatDuration(ms: number): string {
  const totalSec = Math.max(0, Math.floor(ms / 1000));
  const min = Math.floor(totalSec / 60);
  const sec = totalSec % 60;
  return `${String(min).padStart(2, '0')}:${String(sec).padStart(2, '0')}`;
}

function formatRitmo(ms: number): string {
  if (ms <= 0) return '—';
  return `${(ms / 1000).toFixed(1)}s`;
}

const OUTCOME_META = {
  victory: {
    title: 'TORRE CONQUISTADA!',
    subtitle: 'Você superou todos os guardiões e saiu vitorioso com os segredos do Grimório.',
    badge: 'VITÓRIA',
    className: 'outcome-victory',
  },
  defeat: {
    title: 'DERROTA NA MASMORRA',
    subtitle: 'Suas forças se esgotaram diante dos perigos da Torre do Desatino.',
    badge: 'DERROTA',
    className: 'outcome-defeat',
  },
  abandoned: {
    title: 'EXPEDIÇÃO ABANDONADA',
    subtitle: 'Você recuou para o Santuário preservando o conhecimento já conquistado.',
    badge: 'RETIRADA',
    className: 'outcome-abandoned',
  },
} as const;

const SealGlyphs: React.FC<{ seals: SpellDamageStat['seals'] }> = ({ seals }) => (
  <span className="summary-seal-glyphs">
    {seals.map((el, idx) => {
      const def = SEAL_DEFINITIONS[el];
      return (
        <span key={`${el}-${idx}`} style={{ color: def.cssColor }} title={def.name}>
          {def.glyph}
        </span>
      );
    })}
  </span>
);

export const RunSummaryModal: React.FC<RunSummaryModalProps> = ({
  summary,
  shortcutsEnabled = true,
  onRestart,
  onOpenGrimoire,
  onBackToSanctuary,
}) => {
  useEffect(() => {
    if (!summary || !shortcutsEnabled) return;

    const onKeyDown = (e: KeyboardEvent) => {
      const key = e.key.toLowerCase();
      if (key === 'r') {
        e.preventDefault();
        onRestart();
      } else if (key === 'g') {
        e.preventDefault();
        onOpenGrimoire();
      } else if (e.key === 'Escape') {
        e.preventDefault();
        onBackToSanctuary();
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [summary, shortcutsEnabled, onRestart, onOpenGrimoire, onBackToSanctuary]);

  if (!summary) return null;

  const meta = OUTCOME_META[summary.outcome];

  return (
    <div className="run-summary-overlay" role="dialog" aria-label="Resumo da Expedição">
      <div className={`pause-menu-card run-summary-card ${meta.className}`}>
        <div className="grimoire-header">
          <div className="run-summary-title-group">
            <span className="sanctuary-badge">{meta.badge}</span>
            <span className="webcam-title">{meta.title}</span>
          </div>
          <span className="sanctuary-level-pill">
            {summary.biomeName} · Andar {summary.floor}/{summary.totalFloors} · Sala{' '}
            {summary.roomNumber}/{summary.totalRoomsInFloor}
          </span>
        </div>

        <div className="run-summary-hero">
          {summary.outcome === 'victory' ? (
            <img
              src={`${BASE}sprites/ui/victory-chest.png`}
              alt="Baú da Vitória"
              className="run-summary-chest"
            />
          ) : (
            <div className="run-summary-emblem" aria-hidden="true">
              {summary.outcome === 'defeat' ? '💀' : '🕯️'}
            </div>
          )}
          <div className="run-summary-hero-copy">
            <p className="pause-menu-sub">{meta.subtitle}</p>
            <div className="run-summary-hero-tags">
              <span className="grimoire-seal-chip">
                Tempo ativo: <strong>{formatDuration(summary.durationMs)}</strong>
              </span>
              <span className="grimoire-seal-chip">
                XP ganho: <strong>+{summary.xpEarned}</strong>
              </span>
              <span className="grimoire-seal-chip">
                Receitas novas: <strong>{summary.recipesDiscovered}</strong>
              </span>
            </div>
          </div>
        </div>

        <div className="progression-stats-grid">
          <div className="prog-stat-card">
            <small>Pontuação</small>
            <strong>{summary.score}</strong>
          </div>
          <div className="prog-stat-card">
            <small>Inimigos</small>
            <strong>{summary.enemiesDefeated}</strong>
          </div>
          <div className="prog-stat-card">
            <small>Magias Lançadas</small>
            <strong>{summary.totalCasts}</strong>
          </div>
          <div className="prog-stat-card">
            <small>Dano Total</small>
            <strong>{summary.totalDamageDealt}</strong>
          </div>
          <div className="prog-stat-card">
            <small>Média / Magia</small>
            <strong>{summary.averageDamagePerCast}</strong>
          </div>
          <div className="prog-stat-card">
            <small>Maior Golpe</small>
            <strong>{summary.highestHit}</strong>
          </div>
          <div className="prog-stat-card">
            <small>Dano Recebido</small>
            <strong>{summary.totalDamageTaken}</strong>
          </div>
          <div className="prog-stat-card">
            <small>Conj. Rápidas</small>
            <strong>
              {summary.fastCasts} ({summary.fastCastPercent}%)
            </strong>
          </div>
          <div className="prog-stat-card">
            <small>Ritmo Médio</small>
            <strong>{formatRitmo(summary.averageCastDurationMs)}</strong>
          </div>
        </div>

        <div className="run-summary-two-col">
          <section className="run-summary-panel-box">
            <h3 className="hud-title">Magia em Destaque</h3>
            {summary.featuredSpell ? (
              <div className="run-summary-featured">
                <div className="run-summary-featured-head">
                  <strong>{summary.featuredSpell.name}</strong>
                  <SealGlyphs seals={summary.featuredSpell.seals} />
                </div>
                <p className="grimoire-desc">
                  {summary.featuredSpell.casts} lançamentos · {summary.featuredSpell.totalDamage}{' '}
                  de dano ({summary.featuredSpell.damageSharePercent}% do total)
                </p>
              </div>
            ) : (
              <p className="grimoire-desc">Nenhuma magia foi lançada nesta expedição.</p>
            )}
          </section>

          <section className="run-summary-panel-box">
            <h3 className="hud-title">Ranking de Dano por Magia</h3>
            {summary.spellBreakdown.length > 0 ? (
              <div className="spell-breakdown-list">
                {summary.spellBreakdown.map((stat) => {
                  const barColor = SEAL_DEFINITIONS[stat.element].cssColor;
                  const widthPct = Math.max(4, Math.round(stat.relativeToLeader * 100));
                  return (
                    <div key={stat.recipeId} className="spell-breakdown-row">
                      <div className="spell-breakdown-meta">
                        <span>
                          <SealGlyphs seals={stat.seals} /> {stat.name} ({stat.casts}×)
                        </span>
                        <strong>
                          {stat.totalDamage} ({stat.damageSharePercent}%)
                        </strong>
                      </div>
                      <div className="spell-breakdown-bar-track">
                        <div
                          className="spell-breakdown-bar-fill"
                          style={{ width: `${widthPct}%`, backgroundColor: barColor }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <p className="grimoire-desc">Sem registros de dano elemental nesta partida.</p>
            )}
          </section>
        </div>

        <div className="start-actions-row">
          <button type="button" className="sanctuary-cta" onClick={onRestart}>
            [R] NOVA EXPEDIÇÃO
          </button>
          <button type="button" className="arcane-btn" onClick={onOpenGrimoire}>
            [G] Consultar Grimório
          </button>
          <button type="button" className="arcane-btn" onClick={onBackToSanctuary}>
            [ESC] Voltar ao Santuário
          </button>
        </div>
      </div>
    </div>
  );
};
