import { readdir, stat } from 'fs/promises';
import { resolve, join, relative } from 'path';
import chalk from 'chalk';
import inquirer from 'inquirer';

export interface FolderNode {
  name: string;
  path: string;
  documentCount: number;
  subfolders: FolderNode[];
  isExpanded?: boolean;
}

export async function scanFolderStructure(
  rootPath: string,
  documents: Array<{ path?: string }>,
): Promise<FolderNode> {
  const countDocsInPath = (folderPath: string): number => {
    const relativePath =
      folderPath === rootPath ? '' : relative(rootPath, folderPath);

    return documents.filter((doc) => {
      if (!doc.path || doc.path === '/') return relativePath === '';
      if (relativePath === '') return !doc.path || doc.path === '/';
      return doc.path.startsWith(relativePath);
    }).length;
  };

  const buildTree = async (dirPath: string): Promise<FolderNode> => {
    const name =
      dirPath === rootPath ? '(raíz)' : dirPath.split('/').pop() || '';

    try {
      const entries = await readdir(dirPath, { withFileTypes: true });
      const subdirs = entries.filter((e) => e.isDirectory());

      const subfolders: FolderNode[] = [];
      for (const subdir of subdirs) {
        const subPath = join(dirPath, subdir.name);
        subfolders.push(await buildTree(subPath));
      }

      return {
        name,
        path: dirPath,
        documentCount: countDocsInPath(dirPath),
        subfolders,
        isExpanded: false,
      };
    } catch {
      return {
        name,
        path: dirPath,
        documentCount: countDocsInPath(dirPath),
        subfolders: [],
        isExpanded: false,
      };
    }
  };

  return buildTree(rootPath);
}

export function renderFolderTree(
  node: FolderNode,
  level: number = 0,
  isLast: boolean = true,
  prefix: string = '',
): string {
  const indent = level === 0 ? '' : prefix + (isLast ? '└── ' : '├── ');
  const folderIcon = node.subfolders.length > 0 ? '📁' : '📂';
  const count =
    node.documentCount > 0
      ? chalk.gray(`(${node.documentCount} docs)`)
      : chalk.gray('(vacía)');

  let output = `${indent}${folderIcon} ${chalk.cyan(node.name)} ${count}\n`;

  const newPrefix = level === 0 ? '' : prefix + (isLast ? '    ' : '│   ');

  node.subfolders.forEach((subfolder, index) => {
    const isLastChild = index === node.subfolders.length - 1;
    output += renderFolderTree(subfolder, level + 1, isLastChild, newPrefix);
  });

  return output;
}

export async function folderTreeSelector(
  rootPath: string,
  documents: Array<{ path?: string }>,
  options: {
    showCounts?: boolean;
    allowSelectRoot?: boolean;
    title?: string;
  } = {},
): Promise<string | null> {
  const {
    showCounts = true,
    allowSelectRoot = true,
    title = '📂 Seleccionar Carpeta',
  } = options;

  const tree = await scanFolderStructure(rootPath, documents);

  console.log(chalk.blue(`\n${title}\n${'═'.repeat(40)}\n`));
  console.log(renderFolderTree(tree));

  // Construir opciones planas para selección
  const buildFlatChoices = (
    node: FolderNode,
    level: number = 0,
  ): { name: string; value: string; short?: string }[] => {
    const indent = '  '.repeat(level);
    const count = showCounts ? ` (${node.documentCount} docs)` : '';

    const choices: { name: string; value: string; short?: string }[] = [];

    if (level === 0 && allowSelectRoot) {
      choices.push({
        name: `${indent}📁 (raíz)${count}`,
        value: '/',
        short: 'Raíz',
      });
    }

    node.subfolders.forEach((subfolder) => {
      const folderName = `${indent}📁 ${subfolder.name}${count}`;
      const relativePath = relative(rootPath, subfolder.path);
      choices.push({
        name: folderName,
        value: relativePath || '/',
        short: subfolder.name,
      });

      // Recursivamente agregar subcarpetas
      choices.push(...buildFlatChoices(subfolder, level + 1));
    });

    return choices;
  };

  const choices = buildFlatChoices(tree);

  choices.push(
    {
      name: '➕ Crear nueva carpeta...',
      value: '__CREATE__',
      short: 'Nueva carpeta',
    },
    { name: chalk.red('✗ Cancelar'), value: '__CANCEL__', short: 'Cancelar' },
  );

  const { selection } = await inquirer.prompt([
    {
      type: 'list',
      name: 'selection',
      message: 'Selecciona una carpeta:',
      choices,
      pageSize: 20,
    },
  ]);

  if (selection === '__CANCEL__') return null;
  if (selection === '__CREATE__') {
    const { newFolder } = await inquirer.prompt([
      {
        type: 'input',
        name: 'newFolder',
        message: 'Nombre de la nueva carpeta:',
        validate: (input) =>
          input.trim().length > 0 || 'El nombre no puede estar vacío',
      },
    ]);
    return newFolder.trim();
  }

  return selection;
}
