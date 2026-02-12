import inquirer from 'inquirer';
import chalk from 'chalk';
import { FileEntry } from '../../types/filesystem.js';

export interface FilePickerOptions {
  files: FileEntry[];
  message?: string;
  showStatus?: boolean;
  filterExtensions?: string[];
}

export async function filePicker(
  options: FilePickerOptions,
): Promise<FileEntry | null> {
  const {
    files,
    message = 'Selecciona un archivo:',
    showStatus = true,
    filterExtensions,
  } = options;

  if (files.length === 0) {
    console.log(chalk.yellow('No hay archivos disponibles'));
    return null;
  }

  // Filtrar por extensión si se especifica
  let filteredFiles = files;
  if (filterExtensions && filterExtensions.length > 0) {
    filteredFiles = files.filter((f) =>
      filterExtensions.includes(f.extension.toLowerCase()),
    );
  }

  if (filteredFiles.length === 0) {
    console.log(chalk.yellow('No hay archivos que coincidan con el filtro'));
    return null;
  }

  // Ordenar archivos: primero los del root, luego por carpeta
  filteredFiles.sort((a, b) => {
    // Primero los que tienen metadata, luego los que no
    if (a.hasMetadata && !b.hasMetadata) return -1;
    if (!a.hasMetadata && b.hasMetadata) return 1;
    // Luego por path
    return a.path.localeCompare(b.path);
  });

  // Crear opciones para inquirer
  const choices = filteredFiles.map((file) => {
    const icon = getFileIcon(file.extension);
    const statusIcon = showStatus
      ? file.hasMetadata
        ? chalk.green('✓')
        : chalk.yellow('⚠')
      : '';
    const folder = file.folder === '/' ? '' : chalk.gray(` [${file.folder}]`);
    const size = chalk.gray(`(${formatBytes(file.size)})`);

    return {
      name: `${icon} ${statusIcon} ${chalk.white(file.name)} ${folder} ${size}`,
      value: file,
      short: file.name,
    };
  });

  // Agregar opción de cancelar
  choices.push({
    name: chalk.red('✗ Cancelar'),
    value: null,
    short: 'Cancelar',
  });

  const { selected } = await inquirer.prompt([
    {
      type: 'list',
      name: 'selected',
      message,
      choices,
      pageSize: 15,
    },
  ]);

  return selected;
}

export async function filePickerWithSearch(
  options: FilePickerOptions,
): Promise<FileEntry | null> {
  const { files, message = 'Buscar archivo:', showStatus = true } = options;

  if (files.length === 0) {
    console.log(chalk.yellow('No hay archivos disponibles'));
    return null;
  }

  // Primero pedir término de búsqueda
  const { searchTerm } = await inquirer.prompt([
    {
      type: 'input',
      name: 'searchTerm',
      message: chalk.cyan(
        '🔍 Escribe para buscar (deja vacío para ver todos):',
      ),
    },
  ]);

  // Filtrar archivos
  let filteredFiles = files;
  if (searchTerm.trim()) {
    const term = searchTerm.toLowerCase();
    filteredFiles = files.filter(
      (f) =>
        f.name.toLowerCase().includes(term) ||
        f.path.toLowerCase().includes(term),
    );

    if (filteredFiles.length === 0) {
      console.log(
        chalk.yellow(`No se encontraron archivos para "${searchTerm}"`),
      );
      return null;
    }

    console.log(
      chalk.green(`\n✓ ${filteredFiles.length} archivos encontrados\n`),
    );
  }

  // Ahora mostrar picker con los resultados
  return filePicker({
    ...options,
    files: filteredFiles,
    message: searchTerm.trim()
      ? `Selecciona de ${filteredFiles.length} resultados:`
      : message,
    showStatus,
  });
}

function getFileIcon(extension: string): string {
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

function formatBytes(bytes: number): string {
  if (bytes === 0) return '0 B';
  const k = 1024;
  const sizes = ['B', 'KB', 'MB', 'GB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return parseFloat((bytes / Math.pow(k, i)).toFixed(1)) + ' ' + sizes[i];
}
