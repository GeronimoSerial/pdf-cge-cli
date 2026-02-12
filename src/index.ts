#!/usr/bin/env node

import { Command } from 'commander';
import { showMainMenu } from './ui/main-menu.js';
import { FilesystemManager } from './ui/filesystem-manager.js';
import { validateConfig } from './config/index.js';

const program = new Command();

program
  .name('pdf-cge')
  .description(
    'CLI para gestionar PDFs en consejogeneralctes/pdf-cge - Filesystem First',
  )
  .version('2.0.0');

// Comando interactivo (por defecto)
program
  .command('interactive', { isDefault: true })
  .description('Iniciar modo interactivo (menú principal)')
  .action(async () => {
    try {
      validateConfig();
      await showMainMenu();
    } catch (error: any) {
      console.error('Error:', error.message);
      process.exit(1);
    }
  });

// Comando browse (gestor de filesystem)
program
  .command('browse')
  .description('Abrir gestor de filesystem')
  .action(async () => {
    try {
      validateConfig();
      const fsManager = new FilesystemManager();
      await fsManager.start();
    } catch (error: any) {
      console.error('Error:', error.message);
      process.exit(1);
    }
  });

// Comandos legacy (mantener compatibilidad básica)
program
  .command('list')
  .description('Listar documentos registrados')
  .option('-c, --category <cat>', 'Filtrar por categoría')
  .action(async (options) => {
    try {
      validateConfig();
      const { listCommand } = await import('./commands/list.js');
      await listCommand(options);
    } catch (error: any) {
      console.error('Error:', error.message);
      process.exit(1);
    }
  });

program
  .command('sync')
  .description('Sincronizar documents.json con filesystem')
  .option('--dry-run', 'Simular sin hacer cambios')
  .action(async (options) => {
    try {
      validateConfig();
      const { syncCommand } = await import('./commands/sync.js');
      await syncCommand(options);
    } catch (error: any) {
      console.error('Error:', error.message);
      process.exit(1);
    }
  });

// Parsear argumentos
const args = process.argv;

// Si no hay argumentos o solo el nombre del script, iniciar modo interactivo
if (args.length <= 2) {
  try {
    validateConfig();
    showMainMenu();
  } catch (error: any) {
    console.error('Error:', error.message);
    process.exit(1);
  }
} else {
  program.parse(args);
}
