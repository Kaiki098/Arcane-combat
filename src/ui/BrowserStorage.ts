import type { IKeyValueStorage } from '../types/storage';

/**
 * Adaptador de localStorage com fallback em memória, caso o armazenamento
 * do navegador esteja indisponível (modo privado, cota excedida etc.).
 */
export class BrowserStorage implements IKeyValueStorage {
  private readonly memory = new Map<string, string>();

  public getItem(key: string): string | null {
    try {
      return window.localStorage.getItem(key);
    } catch {
      return this.memory.get(key) ?? null;
    }
  }

  public setItem(key: string, value: string): void {
    try {
      window.localStorage.setItem(key, value);
    } catch {
      this.memory.set(key, value);
    }
  }
}
