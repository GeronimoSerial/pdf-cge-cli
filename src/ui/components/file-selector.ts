import { readdir, stat } from 'fs/promises';
import { resolve, basename, extname } from 'path';
import inquirer from 'inquirer';
import chalk from 'chalk';

export interface FileInfo {
  name: string;
  path: string;
  isDirectory: boolean;
  isPdf: boolean;
}

export async function fileSelector(
  startPath: string = './',
  options: {
    allowDirectories?: boolean;
    filter?: (file: FileInfo) => boolean;
  } = {},
): Promise<string | null> {
  const { allowDirectories = false, filter } = options;

  let currentPath = resolve(startPath);

  while (true) {
    try {
      const entries = await readdir(currentPath, { withFileTypes: true });

      // Construir lista de archivos/carpetas
      let choices: {
        name: string;
        value: FileInfo | string;
        disabled?: boolean;
      }[] = [];

      // Opción para subir nivel
      const parentDir = resolve(currentPath, '..');
      if (parentDir !== currentPath) {
        choices.push({
          name: chalk.gray('📁 .. (subir nivel)'),
          value: 'parent',
        });
      }

      // Carpetas primero
      const dirs = entries
        .filter((e) => e.isDirectory())
        .sort((a, b) => a.name.localeCompare(b.name));

      for (const dir of dirs) {
        choices.push({
          name: chalk.blue(`📁 ${dir.name}/`),
          value: {
            name: dir.name,
            path: resolve(currentPath, dir.name),
            isDirectory: true,
            isPdf: false,
          },
        });
      }

      // Archivos PDF
      const files = entries
        .filter(
          (e) => !e.isDirectory() && e.name.toLowerCase().endsWith('.pdf'),
        )
        .sort((a, b) => a.name.localeCompare(b.name));

      for (const file of files) {
        const fileInfo: FileInfo = {
          name: file.name,
          path: resolve(currentPath, file.name),
          isDirectory: false,
          isPdf: true,
        };

        if (filter && !filter(fileInfo)) continue;

        choices.push({
          name: chalk.white(`📄 ${file.name}`),
          value: fileInfo,
        });
      }

      // Opción para cancelar
      choices.push({
        name: chalk.red('✗ Cancelar'),
        value: 'cancel',
      });

      const { selection } = await inquirer.prompt([
        {
          type: 'list',
          name: 'selection',
          message: `📂 ${chalk.gray(currentPath)}`,
          choices,
          pageSize: 15,
        },
      ]);

      if (selection === 'cancel') {
        return null;
      }

      if (selection === 'parent') {
        currentPath = parentDir;
        continue;
      }

      if (typeof selection === 'object') {
        if (selection.isDirectory) {
          if (allowDirectories) {
            // Preguntar si quiere seleccionar esta carpeta o entrar
            const { action } = await inquirer.prompt([
              {
                type: 'list',
                name: 'action',
                message: `Carpeta: ${chalk.blue(selection.name)}`,
                choices: [
                  { name: '📂 Entrar a esta carpeta', value: 'enter' },
                  { name: '✓ Seleccionar esta carpeta', value: 'select' },
                  { name: '← Volver', value: 'back' },
                ],
              },
            ]);

            if (action === 'enter') {
              currentPath = selection.path;
              continue;
            } else if (action === 'select') {
              return selection.path;
            } else {
              continue;
            }
          } else {
            currentPath = selection.path;
            continue;
          }
        } else {
          return selection.path;
        }
      }
    } catch (error) {
      console.error(chalk.red(`❌ Error leyendo directorio: ${error.message}`));
      return null;
    }
  }
}

// Función auxiliar para validar que es un PDF
export function isPdfFile(filename: string): boolean {
  return extname(filename).toLowerCase() === '.pdf';
}
