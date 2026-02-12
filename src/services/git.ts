import { simpleGit, SimpleGit } from 'simple-git';
import chalk from 'chalk';
import inquirer from 'inquirer';

export class GitService {
  private git: SimpleGit;

  constructor(repoPath: string = '.') {
    this.git = simpleGit(repoPath);
  }

  async hasUncommittedChanges(): Promise<boolean> {
    const status = await this.git.status();
    return status.files.length > 0;
  }

  async getCurrentBranch(): Promise<string> {
    const branches = await this.git.branch();
    return branches.current;
  }

  async stageFiles(files: string[]): Promise<void> {
    await this.git.add(files);
    console.log(chalk.gray(`📦 Archivos agregados: ${files.join(', ')}`));
  }

  async createCommit(message: string): Promise<void> {
    await this.git.commit(message);
    console.log(chalk.green(`✅ Commit creado: ${message}`));
  }

  async push(): Promise<void> {
    await this.git.push();
    console.log(chalk.green('🚀 Push completado'));
  }

  async stageCommitAndPush(files: string[], message: string): Promise<void> {
    // Check for uncommitted changes
    const hasChanges = await this.hasUncommittedChanges();

    if (hasChanges) {
      const { proceed } = await inquirer.prompt([
        {
          type: 'confirm',
          name: 'proceed',
          message: '⚠️  Hay cambios sin commitear. ¿Continuar de todos modos?',
          default: false,
        },
      ]);

      if (!proceed) {
        console.log(chalk.yellow('❌ Operación cancelada'));
        process.exit(0);
      }
    }

    // Stage files
    await this.stageFiles(files);

    // Create commit
    await this.createCommit(message);

    // Ask for push confirmation
    const { shouldPush } = await inquirer.prompt([
      {
        type: 'confirm',
        name: 'shouldPush',
        message: '¿Deseas hacer push al repositorio remoto?',
        default: false,
      },
    ]);

    if (shouldPush) {
      const branch = await this.getCurrentBranch();
      await this.push();
      console.log(chalk.green(`✅ Push completado a la rama: ${branch}`));
    } else {
      console.log(
        chalk.blue('💡 Push pendiente. Ejecuta manualmente: git push'),
      );
    }
  }

  async isGitRepo(): Promise<boolean> {
    try {
      await this.git.status();
      return true;
    } catch {
      return false;
    }
  }
}
