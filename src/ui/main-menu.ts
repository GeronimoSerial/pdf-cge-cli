import inquirer from 'inquirer';
import chalk from 'chalk';
import { uploadWizard } from './wizards/upload-wizard.js';
import { cleanupWizard } from './wizards/cleanup-wizard.js';
import { FilesystemManager } from './filesystem-manager.js';
import { preferences } from '../config/preferences.js';
import { syncCommand } from '../commands/sync.js';
import { listCommand } from '../commands/list.js';

export async function showMainMenu() {
  let exit = false;

  while (!exit) {
    console.clear();

    // Header
    console.log(
      chalk.blue('\n╔════════════════════════════════════════════════╗'),
    );
    console.log(chalk.blue('║       📁 PDF CGE Manager v2.0.0              ║'));
    console.log(
      chalk.blue('╚════════════════════════════════════════════════╝\n'),
    );

    // Verificar si hay acción para deshacer
    const lastAction = preferences.getLastAction();
    const hasUndo = lastAction !== null;

    const choices = [
      { name: '📂  Gestor de Repositorio (Filesystem)', value: 'browse' },
      { name: '📄  Subir nuevo documento', value: 'upload' },
      { name: '📋  Ver documentos registrados', value: 'list' },
      { name: '🔄  Sincronizar (FS ↔ JSON)', value: 'sync' },
      { name: '🗑️   Limpiar temporales', value: 'cleanup' },
      ...(hasUndo
        ? [{ name: '↩️   Deshacer última acción', value: 'undo' }]
        : []),
      { name: '⚙️   Ver preferencias', value: 'prefs' },
      { name: '❓  Ayuda', value: 'help' },
      { name: '👋  Salir', value: 'exit' },
    ];

    const { selection } = await inquirer.prompt([
      {
        type: 'list',
        name: 'selection',
        message: '¿Qué deseas hacer?',
        choices,
        pageSize: 12,
      },
    ]);

    console.log();

    try {
      switch (selection) {
        case 'browse':
          const fsManager = new FilesystemManager();
          await fsManager.start();
          break;

        case 'upload':
          await uploadWizard();
          break;

        case 'list':
          await listCommand({});
          await pause();
          break;

        case 'sync':
          await syncCommand({});
          await pause();
          break;

        case 'cleanup':
          await cleanupWizard();
          await pause();
          break;

        case 'undo':
          console.log(
            chalk.yellow('\n⚠️  Funcionalidad de UNDO en desarrollo'),
          );
          await pause();
          break;

        case 'prefs':
          preferences.showPreferences();
          await pause();
          break;

        case 'help':
          showHelp();
          await pause();
          break;

        case 'exit':
          exit = true;
          console.log(chalk.green('\n👋 ¡Hasta luego!\n'));
          break;
      }
    } catch (error: any) {
      console.error(chalk.red(`\n❌ Error: ${error.message}\n`));
      await pause();
    }
  }
}

async function pause() {
  await inquirer.prompt([
    {
      type: 'input',
      name: 'continue',
      message: chalk.gray('\nPresiona Enter para volver al menú...'),
    },
  ]);
}

function showHelp() {
  console.log(chalk.blue('\n📖 Ayuda - PDF CGE Manager v2.0\n'));
  console.log(chalk.gray('═'.repeat(50) + '\n'));

  console.log(chalk.yellow('📂 Gestor de Repositorio:'));
  console.log('   Vista del filesystem real del repositorio git');
  console.log('   Gestionar archivos físicos directamente\n');

  console.log(chalk.yellow('📄 Subir documento:'));
  console.log('   Copia archivo al filesystem del repo');
  console.log('   Opcional: agregar metadata en documents.json\n');

  console.log(chalk.yellow('🔄 Sincronizar:'));
  console.log('   Detecta diferencias entre filesystem y documents.json');
  console.log('   Permite agregar archivos sin metadata uno por uno\n');

  console.log(chalk.yellow('🗑️  Limpiar temporales:'));
  console.log('   Eliminar archivos de carpetas temporales');
  console.log('   Selección con checkboxes\n');

  console.log(chalk.yellow('💡 Nueva Arquitectura (v2.0):'));
  console.log('   • Filesystem = Fuente de verdad');
  console.log('   • documents.json = Reflejo/cache');
  console.log('   • Git integration automática');
  console.log('   • Gestión de TODOS los tipos de archivo\n');
}
