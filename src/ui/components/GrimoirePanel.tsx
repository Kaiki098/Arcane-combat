import React, { useEffect, useState } from 'react';
import { SEAL_DEFINITIONS } from '../../config/seals';
import type { SpellRecipe } from '../../types/game';
import { useGameServices } from '../context/GameContext';

type GrimoireFilter = 'all' | 'discovered' | 'available' | 'undiscovered';

function getCategoryLabel(recipe: SpellRecipe): string {
  if (recipe.applies) return 'CONTROLE';
  if (recipe.target === 'all') return 'ÁREA';
  return 'OFENSIVA';
}

function getEffectTag(recipe: SpellRecipe): string {
  if (recipe.guaranteedCrit) return 'Crítico garantido';
  if (recipe.bonusVsSlowed) return 'Área · Bônus vs Gelo';
  if (recipe.applies?.type === 'stun') {
    return recipe.target === 'all' ? 'Área · Atordoar' : 'Atordoar';
  }
  if (recipe.applies?.type === 'slow') {
    return recipe.target === 'all' ? 'Área · Enfraquecer' : 'Enfraquecer';
  }
  return recipe.target === 'all' ? 'Área' : 'Alvo único';
}

export const GrimoirePanel: React.FC = () => {
  const { grimoire, progression, eventBus } = useGameServices();
  const [entries, setEntries] = useState(() => grimoire.listEntries());
  const [filter, setFilter] = useState<GrimoireFilter>('all');

  useEffect(() => {
    setEntries(grimoire.listEntries());
    return eventBus.on('grimoire:changed', () => {
      setEntries(grimoire.listEntries());
    });
  }, [grimoire, eventBus]);

  const unlocked = progression.getUnlockedSeals();
  const discoveredCount = entries.filter((e) => e.discovered).length;

  const filtered = entries.filter((entry) => {
    const allUnlocked = entry.recipe.seals.every((s) => unlocked.has(s));
    if (filter === 'discovered') return entry.discovered;
    if (filter === 'available') return allUnlocked;
    if (filter === 'undiscovered') return !entry.discovered;
    return true;
  });

  const filterBtn = (id: GrimoireFilter, label: string) => (
    <button
      key={id}
      type="button"
      className={`arcane-btn ${filter === id ? 'active' : ''}`}
      onClick={() => setFilter(id)}
    >
      {label}
    </button>
  );

  return (
    <section className="sanctuary-screen grimoire-screen">
      <div className="sanctuary-hero-card">
        <div className="grimoire-header">
          <span className="webcam-title">
            GRIMÓRIO ARCANA ({discoveredCount}/{entries.length})
          </span>
          <div className="grimoire-filters">
            {filterBtn('all', 'Todas')}
            {filterBtn('discovered', 'Descobertas')}
            {filterBtn('available', 'Disponíveis')}
            {filterBtn('undiscovered', 'Desconhecidas')}
          </div>
        </div>

        <div className="grimoire-grid">
          {filtered.map((entry) => {
            const mastery = progression.getMasteryMultiplier(entry.recipe.id);
            const allUnlocked = entry.recipe.seals.every((s) => unlocked.has(s));
            return (
              <article
                key={entry.recipe.id}
                className={`grimoire-card ${entry.discovered ? 'discovered' : 'hidden-recipe'}`}
              >
                <div className="grimoire-card-top">
                  <strong>{entry.discovered ? entry.recipe.name : 'Magia Desconhecida'}</strong>
                  {mastery > 1 && (
                    <span className="grimoire-mastery">×{mastery.toFixed(2)}</span>
                  )}
                </div>

                {entry.discovered && (
                  <div className="grimoire-tags-row">
                    <span className="grimoire-cat-tag">{getCategoryLabel(entry.recipe)}</span>
                    <span className="grimoire-effect-tag">{getEffectTag(entry.recipe)}</span>
                  </div>
                )}

                <div className="grimoire-seals-row">
                  {entry.recipe.seals.map((seal, idx) => {
                    const visible = entry.discovered || idx < entry.revealedSeals.length;
                    const def = SEAL_DEFINITIONS[seal];
                    return (
                      <span
                        key={`${entry.recipe.id}-${idx}`}
                        className="grimoire-seal-chip"
                        style={{
                          borderColor: visible ? def.cssColor : '#475569',
                          opacity: allUnlocked ? 1 : 0.65,
                        }}
                      >
                        {visible ? `${def.glyph} ${def.name}` : '?'}
                      </span>
                    );
                  })}
                </div>
                <p className="grimoire-desc">
                  {entry.discovered
                    ? entry.recipe.description
                    : 'Combine estes selos em combate para descobrir esta receita.'}
                </p>
              </article>
            );
          })}
        </div>
      </div>
    </section>
  );
};
