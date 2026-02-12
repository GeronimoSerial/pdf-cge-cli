import Conf from 'conf';
import { homedir } from 'os';
import { join } from 'path';

interface UserPreferences {
  lastUsedPath: string;
  lastUsedCategory: string;
  favoriteCategories: string[];
  recentPaths: string[];
  defaultView: 'tree' | 'list';
  lastAction?: {
    type: 'upload' | 'delete' | 'move';
    timestamp: number;
    data: any;
  };
}

const defaultPreferences: UserPreferences = {
  lastUsedPath: '/',
  lastUsedCategory: 'normativas',
  favoriteCategories: ['normativas', 'formularios'],
  recentPaths: [],
  defaultView: 'tree',
};

class PreferencesManager {
  private conf: Conf<UserPreferences>;

  constructor() {
    this.conf = new Conf({
      projectName: 'pdf-cge-cli',
      defaults: defaultPreferences,
      configFileMode: 0o600,
    });
  }

  getLastPath(): string {
    return this.conf.get('lastUsedPath') || '/';
  }

  setLastPath(path: string): void {
    this.conf.set('lastUsedPath', path);
    this.addRecentPath(path);
  }

  getLastCategory(): string {
    return this.conf.get('lastUsedCategory') || 'normativas';
  }

  setLastCategory(category: string): void {
    this.conf.set('lastUsedCategory', category);
    this.addFavoriteCategory(category);
  }

  getRecentPaths(): string[] {
    return this.conf.get('recentPaths') || [];
  }

  addRecentPath(path: string): void {
    if (path === '/' || !path) return;

    const current = this.getRecentPaths();
    const filtered = current.filter((p) => p !== path);
    const updated = [path, ...filtered].slice(0, 5);
    this.conf.set('recentPaths', updated);
  }

  getFavoriteCategories(): string[] {
    return this.conf.get('favoriteCategories') || [];
  }

  addFavoriteCategory(category: string): void {
    const current = this.getFavoriteCategories();
    if (!current.includes(category)) {
      this.conf.set('favoriteCategories', [category, ...current].slice(0, 5));
    }
  }

  getDefaultView(): 'tree' | 'list' {
    return this.conf.get('defaultView') || 'tree';
  }

  setDefaultView(view: 'tree' | 'list'): void {
    this.conf.set('defaultView', view);
  }

  // Sistema de UNDO
  saveLastAction(type: 'upload' | 'delete' | 'move', data: any): void {
    this.conf.set('lastAction', {
      type,
      timestamp: Date.now(),
      data,
    });
  }

  getLastAction(): { type: string; timestamp: number; data: any } | null {
    return this.conf.get('lastAction') || null;
  }

  clearLastAction(): void {
    this.conf.delete('lastAction');
  }

  // Mostrar preferencias actuales
  showPreferences(): void {
    console.log('\n📊 Preferencias actuales:');
    console.log(`  Última carpeta: ${this.getLastPath()}`);
    console.log(`  Última categoría: ${this.getLastCategory()}`);
    console.log(
      `  Carpetas recientes: ${this.getRecentPaths().join(', ') || 'Ninguna'}`,
    );
    console.log(
      `  Categorías favoritas: ${this.getFavoriteCategories().join(', ')}`,
    );
  }
}

export const preferences = new PreferencesManager();
