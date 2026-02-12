import inquirer from 'inquirer';
import chalk from 'chalk';
import { FilesystemService } from '../services/filesystem.js';
import { GitIntegrationService } from '../services/git-integration.js';
import { MetadataService } from '../services/metadata.js';
import {
  loadDocuments,
  saveDocuments,
  generateNextId,
  addOrUpdateDocument,
  removeDocumentByPath,
  getDocumentFilePath,
  buildDownloadUrl,
} from '../utils/documents.js';
import { FolderEntry, FileEntry, FileWithStatus } from '../types/filesystem.js';
import { config } from '../config/index.js';
import { resolve, join } from 'path';
import { filePickerWithSearch } from './components/file-picker.js';

export class FilesystemManager {
  private fsService: FilesystemService;
  private gitService: GitIntegrationService;
  private metadataService: MetadataService;

  constructor() {
    this.fsService = new FilesystemService();
    this.gitService = new GitIntegrationService();
    this.metadataService = new MetadataService();
  }

  async start(): Promise<void> {
    await this.showMainView();
  }

  private async showMainView(): Promise<void> {
    console.clear();
    console.log(chalk.blue('\n📂 Gestor de Repositorio\n'));
    console.log(chalk.gray('═'.repeat(50) + '\n'));

    try {
      const state = await this.fsService.scanRepository();
      const documents = await loadDocuments();

      // Calcular estadísticas
      const allFiles = this.flattenFiles(state.root);
      const registeredCount = allFiles.filter((f) => f.hasMetadata).length;
      const unregisteredCount = allFiles.filter((f) => !f.hasMetadata).length;

      // Mostrar árbol
      console.log(this.renderTree(state.root, documents));

      // Mostrar resumen visual
      console.log(chalk.cyan('\n📊 Resumen del Repositorio\n'));
      console.log(
        '  ' + chalk.gray('┌──────────────────────────────────────────┐'),
      );
      console.log(
        `  ${chalk.gray('│')}  Total archivos:    ${chalk.bold.white(state.totalFiles.toString().padStart(3))}              ${chalk.gray('│')}`,
      );
      console.log(
        `  ${chalk.gray('│')}  ${chalk.green('✓ Con metadata:')}    ${chalk.bold.green(registeredCount.toString().padStart(3))}              ${chalk.gray('│')}`,
      );
      console.log(
        `  ${chalk.gray('│')}  ${chalk.yellow('⚠ Sin metadata:')}    ${chalk.bold.yellow(unregisteredCount.toString().padStart(3))}              ${chalk.gray('│')}`,
      );
      console.log(
        `  ${chalk.gray('│')}  📁 Carpetas:        ${chalk.bold.white(state.totalFolders.toString().padStart(3))}              ${chalk.gray('│')}`,
      );
      console.log(
        '  ' + chalk.gray('└──────────────────────────────────────────┘'),
      );

      // Mostrar tipos de archivos en una línea
      if (state.byExtension.size > 0) {
        const extList = Array.from(state.byExtension.entries())
          .map(([ext, count]) => `${ext || 'sin ext'}:${count}`)
          .join(' | ');
        console.log(chalk.gray('\n  📎 Tipos: ') + chalk.white(extList));
      }

      // Menú de acciones
      console.log(chalk.yellow('\nAcciones disponibles:\n'));

      const { action } = await inquirer.prompt([
        {
          type: 'list',
          name: 'action',
          message: 'Selecciona una acción:',
          choices: [
            { name: '🔍 Explorar carpeta', value: 'explore' },
            { name: '📄 Ver detalles de archivo', value: 'details' },
            { name: '➕ Crear nueva carpeta', value: 'mkdir' },
            { name: '🗑️  Eliminar archivo/carpeta', value: 'delete' },
            { name: '📦 Mover archivo', value: 'move' },
            { name: '🔄 Sincronizar con documents.json', value: 'sync' },
            { name: '⬅️  Volver al menú principal', value: 'back' },
          ],
        },
      ]);

      switch (action) {
        case 'explore':
          await this.exploreFolder();
          break;
        case 'details':
          await this.viewFileDetails();
          break;
        case 'mkdir':
          await this.createFolder();
          break;
        case 'delete':
          await this.deleteItem();
          break;
        case 'move':
          await this.moveItem();
          break;
        case 'sync':
          await this.syncWithJson();
          break;
        case 'back':
          return;
      }

      // Volver a mostrar vista principal
      await this.showMainView();
    } catch (error) {
      console.error(chalk.red(`\n❌ Error: ${error.message}`));
      await inquirer.prompt([
        {
          type: 'input',
          name: 'continue',
          message: chalk.gray('Presiona Enter para continuar...'),
        },
      ]);
    }
  }

  private renderTree(
    folder: FolderEntry,
    documents: any[],
    level: number = 0,
    isLast: boolean = true,
  ): string {
    const indent =
      level === 0 ? '' : '  '.repeat(level - 1) + (isLast ? '└─ ' : '├─ ');
    const folderIcon =
      folder.subfolders.length > 0 || folder.files.length > 0 ? '📁' : '📂';

    let output = `${indent}${folderIcon} ${chalk.bold.cyan(folder.name)}`;

    if (folder.fileCount > 0) {
      const hasMetadataCount = folder.files.filter((f) => f.hasMetadata).length;
      const totalInFolder = folder.files.length;

      if (hasMetadataCount > 0) {
        output += chalk.gray(
          ` (${totalInFolder} archivos, ${chalk.green(hasMetadataCount + ' con metadata')})`,
        );
      } else {
        output += chalk.gray(` (${totalInFolder} archivos)`);
      }
    }
    output += '\n';

    // Archivos en esta carpeta
    const sortedFiles = [...folder.files].sort((a, b) => {
      // Primero los que tienen metadata
      if (a.hasMetadata && !b.hasMetadata) return -1;
      if (!a.hasMetadata && b.hasMetadata) return 1;
      return a.name.localeCompare(b.name);
    });

    sortedFiles.forEach((file, index) => {
      const isLastFile =
        index === sortedFiles.length - 1 && folder.subfolders.length === 0;
      const fileIndent =
        level === 0 ? '  ' : '  '.repeat(level) + (isLastFile ? '└─ ' : '├─ ');
      const icon = this.getFileIcon(file.extension);

      let statusColor;
      if (file.hasMetadata) {
        statusColor = chalk.green('✓');
      } else {
        statusColor = chalk.yellow('⚠');
      }

      const fileName = file.hasMetadata
        ? chalk.white(file.name)
        : chalk.gray(file.name);

      output += `${fileIndent}${icon} ${statusColor} ${fileName}\n`;
    });

    // Subcarpetas
    folder.subfolders.forEach((sub, index) => {
      const isLastSub = index === folder.subfolders.length - 1;
      output += this.renderTree(sub, documents, level + 1, isLastSub);
    });

    return output;
  }

  private getFileIcon(extension: string): string {
    const ext = extension.toLowerCase();
    const icons: { [key: string]: string } = {
      '.pdf': '📄',
      '.doc': '📝',
      '.docx': '📝',
      '.xls': '📊',
      '.xlsx': '📊',
      '.ppt': '📽',
      '.pptx': '📽',
      '.jpg': '🖼',
      '.jpeg': '🖼',
      '.png': '🖼',
      '.gif': '🖼',
      '.zip': '📦',
      '.rar': '📦',
      '.txt': '📃',
      '.csv': '📉',
      '.json': '⚙',
      '.md': '📖',
    };
    return icons[ext] || '📎';
  }

  private flattenFiles(folder: FolderEntry): FileEntry[] {
    const files = [...folder.files];
    for (const sub of folder.subfolders) {
      files.push(...this.flattenFiles(sub));
    }
    return files;
  }

  private async exploreFolder(): Promise<void> {
    const { folderPath } = await inquirer.prompt([
      {
        type: 'input',
        name: 'folderPath',
        message: 'Ruta de la carpeta a explorar (dejar vacío para raíz):',
        default: '',
      },
    ]);

    const targetPath = folderPath.trim() || '/';
    console.log(chalk.cyan(`\n📂 Explorando: ${targetPath}\n`));

    // Aquí se podría implementar una vista detallada de la carpeta
    await inquirer.prompt([
      {
        type: 'input',
        name: 'continue',
        message: chalk.gray('Presiona Enter para volver...'),
      },
    ]);
  }

  private async viewFileDetails(): Promise<void> {
    // Obtener todos los archivos para el picker
    const state = await this.fsService.scanRepository();
    const allFiles = this.flattenFiles(state.root);

    if (allFiles.length === 0) {
      console.log(chalk.yellow('\n⚠️ No hay archivos en el repositorio'));
      await inquirer.prompt([
        {
          type: 'input',
          name: 'continue',
          message: chalk.gray('Presiona Enter para volver...'),
        },
      ]);
      return;
    }

    // Usar el file picker con búsqueda
    const file = await filePickerWithSearch({
      files: allFiles,
      message: 'Selecciona un archivo para ver detalles:',
      showStatus: true,
    });

    if (!file) {
      return; // Usuario canceló
    }

    const documents = await loadDocuments();
    const doc = documents.find((d) => {
      const docPath = d.path ? `${d.path}/${file.name}` : file.name;
      return docPath === file.path;
    });

    console.log(chalk.cyan('\n📄 Detalles del Archivo\n'));
    console.log(`  Nombre: ${chalk.white(file.name)}`);
    console.log(`  Ruta: ${chalk.white(file.path)}`);
    console.log(`  Extensión: ${chalk.white(file.extension)}`);
    console.log(`  Tamaño: ${chalk.white(this.formatBytes(file.size))}`);
    console.log(
      `  Modificado: ${chalk.white(file.modifiedAt.toLocaleDateString('es-AR'))}`,
    );
    console.log(
      `  Estado: ${file.hasMetadata ? chalk.green('✓ Con metadata') : chalk.yellow('⚠ Sin metadata')}`,
    );

    if (doc) {
      console.log(chalk.cyan('\n📋 Metadata en documents.json:'));
      console.log(`  Título: ${chalk.white(doc.title)}`);
      console.log(`  Descripción: ${chalk.white(doc.description)}`);
      console.log(`  Categoría: ${chalk.white(doc.category)}`);
      console.log(`  Tipo: ${chalk.white(doc.type)}`);
    }

    await inquirer.prompt([
      {
        type: 'input',
        name: 'continue',
        message: chalk.gray('\nPresiona Enter para volver...'),
      },
    ]);
  }

  private async createFolder(): Promise<void> {
    const { folderName } = await inquirer.prompt([
      {
        type: 'input',
        name: 'folderName',
        message: 'Nombre de la nueva carpeta:',
        validate: (input) => {
          if (!input.trim()) return 'El nombre no puede estar vacío';
          if (input.includes('..')) return 'Nombre inválido';
          return true;
        },
      },
    ]);

    try {
      await this.fsService.createFolder(folderName.trim());
      console.log(chalk.green(`\n✅ Carpeta creada: ${folderName}`));
    } catch (error: any) {
      console.log(chalk.red(`\n❌ Error: ${error.message}`));
    }

    await inquirer.prompt([
      {
        type: 'input',
        name: 'continue',
        message: chalk.gray('Presiona Enter para continuar...'),
      },
    ]);
  }

  private async deleteItem(): Promise<void> {
    // Obtener todos los archivos
    const state = await this.fsService.scanRepository();
    const allFiles = this.flattenFiles(state.root);

    if (allFiles.length === 0) {
      console.log(chalk.yellow('\n⚠️ No hay archivos en el repositorio'));
      await inquirer.prompt([
        {
          type: 'input',
          name: 'continue',
          message: chalk.gray('Presiona Enter para volver...'),
        },
      ]);
      return;
    }

    // Preguntar si quiere filtrar
    const { filterType } = await inquirer.prompt([
      {
        type: 'list',
        name: 'filterType',
        message: '¿Qué archivos quieres ver?',
        choices: [
          { name: '📋 Todos los archivos', value: 'all' },
          {
            name:
              '⚠️  Solo sin metadata (' +
              allFiles.filter((f) => !f.hasMetadata).length +
              ')',
            value: 'no-metadata',
          },
          {
            name:
              '✓ Solo con metadata (' +
              allFiles.filter((f) => f.hasMetadata).length +
              ')',
            value: 'with-metadata',
          },
          { name: '📄 Solo PDFs', value: 'pdf' },
          { name: '📁 Cancelar', value: 'cancel' },
        ],
      },
    ]);

    if (filterType === 'cancel') return;

    // Aplicar filtro
    let filteredFiles = allFiles;
    switch (filterType) {
      case 'no-metadata':
        filteredFiles = allFiles.filter((f) => !f.hasMetadata);
        break;
      case 'with-metadata':
        filteredFiles = allFiles.filter((f) => f.hasMetadata);
        break;
      case 'pdf':
        filteredFiles = allFiles.filter(
          (f) => f.extension.toLowerCase() === '.pdf',
        );
        break;
    }

    if (filteredFiles.length === 0) {
      console.log(
        chalk.yellow('\n⚠️ No hay archivos que coincidan con el filtro'),
      );
      await inquirer.prompt([
        {
          type: 'input',
          name: 'continue',
          message: chalk.gray('Presiona Enter para volver...'),
        },
      ]);
      return;
    }

    // Usar el file picker
    const file = await filePickerWithSearch({
      files: filteredFiles,
      message: 'Selecciona un archivo para eliminar:',
      showStatus: true,
    });

    if (!file) {
      return; // Usuario canceló
    }

    // Preview antes de eliminar
    console.log(chalk.red('\n⚠️  Vas a eliminar este archivo:\n'));
    console.log(`  📄 ${chalk.white(file.name)}`);
    console.log(`  📂 Ubicación: ${chalk.gray(file.path)}`);
    console.log(`  📊 Tamaño: ${chalk.gray(this.formatBytes(file.size))}`);

    if (file.hasMetadata) {
      console.log(
        chalk.yellow('\n  ⚠️  Este archivo TIENE metadata en documents.json'),
      );
      console.log(chalk.gray('      Se eliminará del filesystem y del JSON'));
    }

    console.log(chalk.red('\n  🚨 Esta acción NO se puede deshacer\n'));

    const { confirm } = await inquirer.prompt([
      {
        type: 'confirm',
        name: 'confirm',
        message: chalk.red('¿Confirmar eliminación?'),
        default: false,
      },
    ]);

    if (!confirm) {
      console.log(chalk.gray('\n❌ Cancelado'));
      return;
    }

    try {
      // Eliminar archivo
      await this.fsService.deleteFile(file.path);

      // Si tiene metadata, preguntar si eliminar del JSON
      if (file.hasMetadata) {
        const { removeFromJson } = await inquirer.prompt([
          {
            type: 'confirm',
            name: 'removeFromJson',
            message: '¿Eliminar también de documents.json?',
            default: true,
          },
        ]);

        if (removeFromJson) {
          const docs = await loadDocuments();
          const filtered = removeDocumentByPath(docs, file.path);
          await saveDocuments(filtered);
          console.log(chalk.green('  ✓ Entrada eliminada de documents.json'));
        }
      }

      // Git: eliminar archivo
      if (await this.gitService.isGitRepo()) {
        await this.gitService.remove([file.path]);
        await this.gitService.commitFilesystemChange('delete', {
          fileName: file.name,
        });
        console.log(chalk.green('  ✓ Cambios commiteados en git'));
      }

      console.log(chalk.green(`\n✅ Archivo eliminado: ${file.name}`));
    } catch (error: any) {
      console.log(chalk.red(`\n❌ Error: ${error.message}`));
    }

    await inquirer.prompt([
      {
        type: 'input',
        name: 'continue',
        message: chalk.gray('Presiona Enter para continuar...'),
      },
    ]);
  }

  private async moveItem(): Promise<void> {
    // Obtener todos los archivos
    const state = await this.fsService.scanRepository();
    const allFiles = this.flattenFiles(state.root);

    if (allFiles.length === 0) {
      console.log(chalk.yellow('\n⚠️ No hay archivos en el repositorio'));
      await inquirer.prompt([
        {
          type: 'input',
          name: 'continue',
          message: chalk.gray('Presiona Enter para volver...'),
        },
      ]);
      return;
    }

    // Seleccionar archivo origen
    console.log(chalk.cyan('\n📦 Paso 1: Seleccionar archivo a mover\n'));
    const sourceFile = await filePickerWithSearch({
      files: allFiles,
      message: 'Archivo a mover:',
      showStatus: true,
    });

    if (!sourceFile) {
      return; // Usuario canceló
    }

    // Mostrar info del archivo seleccionado
    console.log(chalk.green(`\n✓ Archivo seleccionado: ${sourceFile.name}`));
    console.log(chalk.gray(`  Ubicación actual: ${sourceFile.folder}`));

    // Paso 2: Seleccionar carpeta destino
    console.log(chalk.cyan('\n📂 Paso 2: Seleccionar carpeta de destino\n'));

    // Obtener todas las carpetas
    const allFolders = this.getAllFolders(state.root);
    const folderChoices = [
      { name: '📁 Raíz (/)', value: '/' },
      ...allFolders.map((f) => ({
        name: `📁 ${f}`,
        value: f,
      })),
      { name: '➕ Crear nueva carpeta...', value: '__NEW__' },
    ];

    const { destFolder } = await inquirer.prompt([
      {
        type: 'list',
        name: 'destFolder',
        message: 'Carpeta de destino:',
        choices: folderChoices,
      },
    ]);

    let targetFolder = destFolder;

    // Si elige crear nueva carpeta
    if (destFolder === '__NEW__') {
      const { newFolder } = await inquirer.prompt([
        {
          type: 'input',
          name: 'newFolder',
          message: 'Nombre de la nueva carpeta:',
          validate: (input) => {
            if (!input.trim()) return 'El nombre no puede estar vacío';
            if (input.includes('..')) return 'Nombre inválido';
            return true;
          },
        },
      ]);
      targetFolder = newFolder.trim();

      // Crear la carpeta
      try {
        await this.fsService.createFolder(targetFolder);
        console.log(chalk.green(`\n✓ Carpeta creada: ${targetFolder}`));
      } catch (error: any) {
        console.log(chalk.red(`\n❌ Error creando carpeta: ${error.message}`));
        return;
      }
    }

    // Paso 3: Confirmar nombre
    const destPath =
      targetFolder === '/'
        ? sourceFile.name
        : `${targetFolder}/${sourceFile.name}`;

    console.log(chalk.cyan('\n📋 Resumen del movimiento:\n'));
    console.log(`  Desde: ${chalk.gray(sourceFile.path)}`);
    console.log(`  Hasta: ${chalk.white(destPath)}`);

    if (sourceFile.hasMetadata) {
      console.log(chalk.yellow('\n  ⚠️  Se actualizará documents.json'));
    }

    const { confirm } = await inquirer.prompt([
      {
        type: 'confirm',
        name: 'confirm',
        message: '\n¿Confirmar movimiento?',
        default: true,
      },
    ]);

    if (!confirm) {
      console.log(chalk.gray('\n❌ Cancelado'));
      return;
    }

    try {
      await this.fsService.moveFile(sourceFile.path, destPath);

      // Actualizar documents.json si tiene metadata
      if (sourceFile.hasMetadata) {
        const docs = await loadDocuments();
        const updated = docs.map((doc) => {
          const docPath = getDocumentFilePath(doc);
          if (docPath === sourceFile.path) {
            return {
              ...doc,
              downloadUrl: buildDownloadUrl(destPath),
              path: targetFolder === '/' ? undefined : targetFolder,
            };
          }
          return doc;
        });
        await saveDocuments(updated);
        console.log(chalk.green('  ✓ documents.json actualizado'));
      }

      // Git: mover archivo
      if (await this.gitService.isGitRepo()) {
        await this.gitService.move(sourceFile.path, destPath);
        await this.gitService.commitFilesystemChange('move', {
          fileName: sourceFile.name,
          sourcePath: sourceFile.path,
          destPath: destPath,
        });
        console.log(chalk.green('  ✓ Cambios commiteados en git'));
      }

      console.log(chalk.green(`\n✅ Archivo movido exitosamente`));
    } catch (error: any) {
      console.log(chalk.red(`\n❌ Error: ${error.message}`));
    }

    await inquirer.prompt([
      {
        type: 'input',
        name: 'continue',
        message: chalk.gray('Presiona Enter para continuar...'),
      },
    ]);
  }

  private getAllFolders(folder: FolderEntry, prefix: string = ''): string[] {
    const folders: string[] = [];

    for (const sub of folder.subfolders) {
      const fullPath = prefix ? `${prefix}/${sub.name}` : sub.name;
      folders.push(fullPath);
      folders.push(...this.getAllFolders(sub, fullPath));
    }

    return folders;
  }

  private async syncWithJson(): Promise<void> {
    console.log(chalk.blue('\n🔄 Sincronizando con documents.json...\n'));

    const diff = await this.fsService.compareWithJson();

    console.log(chalk.cyan('Diferencias encontradas:'));
    console.log(
      `  En filesystem pero no en JSON: ${chalk.yellow(diff.inFilesystemNotJson.length)}`,
    );
    console.log(
      `  En JSON pero no en filesystem: ${chalk.red(diff.inJsonNotFilesystem.length)}`,
    );

    if (
      diff.inFilesystemNotJson.length === 0 &&
      diff.inJsonNotFilesystem.length === 0
    ) {
      console.log(chalk.green('\n✅ Todo está sincronizado'));
    } else {
      // Aquí se implementaría el wizard de sincronización completo
      console.log(
        chalk.yellow(
          '\n⚠️  Usa el comando "sync" para sincronizar completamente',
        ),
      );
    }

    await inquirer.prompt([
      {
        type: 'input',
        name: 'continue',
        message: chalk.gray('\nPresiona Enter para volver...'),
      },
    ]);
  }

  private formatBytes(bytes: number): string {
    if (bytes === 0) return '0 Bytes';
    const k = 1024;
    const sizes = ['Bytes', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
  }
}
