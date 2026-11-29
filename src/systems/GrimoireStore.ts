import { RECIPES } from '../config/recipes';
import type { SpellElement, SpellRecipe } from '../types/game';
import type { IKeyValueStorage } from '../types/storage';

export const GRIMOIRE_STORAGE_KEY = 'arcane-combat:grimoire:v1';

interface GrimoireData {
  version: 1;
  discovered: string[];
  hints: Record<string, number>;
}

export interface GrimoireEntry {
  recipe: SpellRecipe;
  discovered: boolean;
  sealCount: number;
  /** Selos já revelados por dicas (apenas para receitas ainda não descobertas) */
  revealedSeals: SpellElement[];
}

/**
 * Registro persistente das receitas descobertas e das dicas reveladas.
 * Usa uma porta de armazenamento, mantendo a lógica pura e testável.
 */
export class GrimoireStore {
  private discovered = new Set<string>();
  private hints = new Map<string, number>();

  constructor(
    private readonly storage: IKeyValueStorage,
    private readonly recipes: readonly SpellRecipe[] = RECIPES,
  ) {
    this.load();
  }

  public isDiscovered(recipeId: string): boolean {
    return this.discovered.has(recipeId);
  }

  /** Registra a descoberta. Retorna true apenas na primeira vez. */
  public discover(recipeId: string): boolean {
    if (!this.recipes.some((recipe) => recipe.id === recipeId)) return false;
    if (this.discovered.has(recipeId)) return false;
    this.discovered.add(recipeId);
    this.save();
    return true;
  }

  public getHintLevel(recipeId: string): number {
    return this.hints.get(recipeId) ?? 0;
  }

  /** Revela mais um selo da receita (nunca o último). Retorna true se avançou. */
  public revealHint(recipeId: string): boolean {
    const recipe = this.recipes.find((candidate) => candidate.id === recipeId);
    if (!recipe || this.discovered.has(recipeId)) return false;

    const maxLevel = recipe.seals.length - 1;
    const current = this.getHintLevel(recipeId);
    if (current >= maxLevel) return false;

    this.hints.set(recipeId, current + 1);
    this.save();
    return true;
  }

  public getDiscoveredCount(): number {
    return this.discovered.size;
  }

  public getTotalCount(): number {
    return this.recipes.length;
  }

  public listEntries(): GrimoireEntry[] {
    return this.recipes.map((recipe) => {
      const discovered = this.discovered.has(recipe.id);
      const level = discovered ? 0 : this.getHintLevel(recipe.id);
      return {
        recipe,
        discovered,
        sealCount: recipe.seals.length,
        revealedSeals: recipe.seals.slice(0, level),
      };
    });
  }

  public reset(): void {
    this.discovered.clear();
    this.hints.clear();
    this.save();
  }

  private load(): void {
    try {
      const raw = this.storage.getItem(GRIMOIRE_STORAGE_KEY);
      if (!raw) return;

      const data = JSON.parse(raw) as Partial<GrimoireData>;
      if (data.version !== 1) return;

      const knownIds = new Set(this.recipes.map((recipe) => recipe.id));
      if (Array.isArray(data.discovered)) {
        for (const id of data.discovered) {
          if (typeof id === 'string' && knownIds.has(id)) this.discovered.add(id);
        }
      }
      if (data.hints && typeof data.hints === 'object') {
        for (const [id, level] of Object.entries(data.hints)) {
          if (knownIds.has(id) && typeof level === 'number' && level > 0) {
            this.hints.set(id, Math.floor(level));
          }
        }
      }
    } catch {
      // Dados corrompidos: começa com o grimório vazio
      this.discovered.clear();
      this.hints.clear();
    }
  }

  private save(): void {
    const data: GrimoireData = {
      version: 1,
      discovered: Array.from(this.discovered),
      hints: Object.fromEntries(this.hints),
    };
    try {
      this.storage.setItem(GRIMOIRE_STORAGE_KEY, JSON.stringify(data));
    } catch {
      // Armazenamento indisponível: mantém apenas em memória
    }
  }
}
