import { simpleGit, SimpleGit } from 'simple-git';
import { existsSync } from 'fs';
import { config } from '../config/index.js';

export interface GitAction {
  type: 'add' | 'rm' | 'mv' | 'commit';
  files: string[];
  message?: string;
  oldPath?: string;
  newPath?: string;
}

export interface GitStatus {
  staged: string[];
  unstaged: string[];
  untracked: string[];
  modified: string[];
  deleted: string[];
  renamed: Array<{ from: string; to: string }>;
}

export class GitIntegrationService {
  private git: SimpleGit | null = null;
  private repoPath: string;

  constructor() {
    this.repoPath = config.repoPath;
  }

  /**
   * Inicializar git lazy (solo cuando se necesita)
   */
  private getGit(): SimpleGit {
    if (!this.git) {
      if (!existsSync(this.repoPath)) {
        throw new Error(`El directorio no existe: ${this.repoPath}`);
      }
      this.git = simpleGit(this.repoPath);
    }
    return this.git;
  }

  /**
   * Verificar si es un repositorio git válido
   */
  async isGitRepo(): Promise<boolean> {
    try {
      if (!existsSync(this.repoPath)) {
        return false;
      }
      // Verificar si existe .git
      const gitDir = `${this.repoPath}/.git`;
      if (!existsSync(gitDir)) {
        return false;
      }
      await this.getGit().status();
      return true;
    } catch {
      return false;
    }
  }

  /**
   * Verificar si podemos usar git
   */
  async canUseGit(): Promise<boolean> {
    return existsSync(this.repoPath) && (await this.isGitRepo());
  }

  /**
   * Obtener estado del repositorio
   */
  async getStatus(): Promise<GitStatus> {
    const status = await this.getGit().status();

    return {
      staged: status.staged,
      unstaged: status.modified.filter((f) => !status.staged.includes(f)),
      untracked: status.not_added,
      modified: status.modified,
      deleted: status.deleted,
      renamed: status.renamed.map((r) => ({ from: r.from, to: r.to })),
    };
  }

  /**
   * Agregar archivos al staging area
   */
  async stage(files: string[]): Promise<void> {
    if (files.length === 0) return;
    if (!(await this.canUseGit())) {
      console.warn('⚠️  No se puede usar git en este directorio');
      return;
    }
    await this.getGit().add(files);
  }

  /**
   * Quitar archivos del staging area
   */
  async unstage(files: string[]): Promise<void> {
    if (files.length === 0) return;
    if (!(await this.canUseGit())) return;
    await this.getGit().reset(['HEAD', '--', ...files]);
  }

  /**
   * Eliminar archivos (git rm)
   */
  async remove(files: string[]): Promise<void> {
    if (files.length === 0) return;
    if (!(await this.canUseGit())) {
      console.warn('⚠️  Archivos eliminados del filesystem pero no del git');
      return;
    }
    await this.getGit().rm(files);
  }

  /**
   * Mover archivo (git mv)
   */
  async move(oldPath: string, newPath: string): Promise<void> {
    if (!(await this.canUseGit())) {
      console.warn('⚠️  Archivos movidos en filesystem pero no en git');
      return;
    }
    await this.getGit().mv(oldPath, newPath);
  }

  /**
   * Crear commit
   */
  async commit(message: string, files?: string[]): Promise<void> {
    if (!(await this.canUseGit())) {
      console.warn('⚠️  No se puede crear commit (no es repo git)');
      return;
    }
    if (files && files.length > 0) {
      await this.stage(files);
    }
    await this.getGit().commit(message);
  }

  /**
   * Push al remoto
   */
  async push(): Promise<void> {
    if (!(await this.canUseGit())) return;
    await this.getGit().push();
  }

  /**
   * Commit específico para cambios de filesystem
   */
  async commitFilesystemChange(
    action: 'upload' | 'delete' | 'move' | 'sync',
    details: {
      fileName?: string;
      count?: number;
      sourcePath?: string;
      destPath?: string;
    },
  ): Promise<void> {
    if (!(await this.canUseGit())) return;

    let message = '';

    switch (action) {
      case 'upload':
        if (details.count && details.count > 1) {
          message = `feat: add ${details.count} new files`;
        } else {
          message = `feat: add ${details.fileName || 'file'}`;
        }
        break;

      case 'delete':
        if (details.count && details.count > 1) {
          message = `chore: remove ${details.count} files`;
        } else {
          message = `chore: remove ${details.fileName || 'file'}`;
        }
        break;

      case 'move':
        message = `refactor: move ${details.fileName || 'file'} to ${details.destPath || 'new location'}`;
        break;

      case 'sync':
        message = `chore: sync documents.json with filesystem (${details.count || 'multiple'} changes)`;
        break;
    }

    await this.commit(message);
  }

  /**
   * Verificar si hay cambios sin commitear
   */
  async hasUncommittedChanges(): Promise<boolean> {
    if (!(await this.canUseGit())) return false;
    const status = await this.getGit().status();
    return status.files.length > 0;
  }

  /**
   * Obtener rama actual
   */
  async getCurrentBranch(): Promise<string> {
    if (!(await this.canUseGit())) return 'main';
    const branches = await this.getGit().branch();
    return branches.current;
  }

  /**
   * Ejecutar operación completa: stage + commit
   */
  async stageAndCommit(files: string[], message: string): Promise<void> {
    await this.stage(files);
    await this.commit(message);
  }

  /**
   * Revertir cambios en archivos específicos
   */
  async checkoutFiles(files: string[]): Promise<void> {
    if (files.length === 0) return;
    if (!(await this.canUseGit())) return;
    await this.getGit().checkout(['--', ...files]);
  }

  /**
   * Mostrar diff de archivos staged
   */
  async getStagedDiff(): Promise<string> {
    if (!(await this.canUseGit())) return '';
    return await this.getGit().diff(['--cached']);
  }
}
