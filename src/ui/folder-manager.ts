import { readdir, mkdir, rmdir } from 'fs/promises';
import { resolve, join, relative } from 'path';
import inquirer from 'inquirer';
import chalk from 'chalk';
import { existsSync } from 'fs';
import {
  loadDocuments,
  saveDocuments,
  buildDownloadUrl,
} from '../utils/documents.js';
import { config } from '../config/index.js';
import { preferences } from '../config/preferences.js';
import { normalizePath } from '../services/file-normalizer.js';
import { Document } from '../types/document.js';

interface FolderInfo {
  name: string;
  path: string;
  documentCount: number;
  subfolders: FolderInfo[];
}

async function scanFolder(
  dirPath: string,
  rootPath: string,
  documents: Document[],
): Promise<FolderInfo> {
  const relativePath = relative(rootPath, dirPath) || '.';
  const name = relativePath === '.' ? '(raíz)' : dirPath.split('/').pop() || '';

  // Contar documentos en esta carpeta (no en subcarpetas)
  const docCount = documents.filter((d) => {
    if (relativePath === '.') return !d.path || d.path === '/';
    return d.path === relativePath;
  }).length;

  // Escanear subcarpetas
  const subfolders: FolderInfo[] = [];

  try {
    const entries = await readdir(dirPath, { withFileTypes: true });
    for (const entry of entries) {
      if (entry.isDirectory()) {
        const subPath = join(dirPath, entry.name);
        subfolders.push(await scanFolder(subPath, rootPath, documents));
      }
    }
  } catch {
    // Ignorar errores de lectura
  }

  return {
    name,
    path: relativePath === '.' ? '/' : relativePath,
    documentCount: docCount,
    subfolders,
  };
}

function renderTree(
  node: FolderInfo,
  level: number = 0,
  isLast: boolean = true,
): string {
  const indent = '  '.repeat(level);
  const branch = level === 0 ? '' : isLast ? '└── ' : '├── ';
  const folderIcon = node.subfolders.length > 0 ? '📁' : '📂';
  const count =
    node.documentCount > 0
      ? chalk.gray(`(${node.documentCount} docs)`)
      : chalk.gray('(vacía)');

  let output = `${indent}${branch}${folderIcon} ${chalk.cyan(node.name)} ${count}\n`;

  node.subfolders.forEach((sub, i) => {
    const isLastSub = i === node.subfolders.length - 1;
    output += renderTree(sub, level + 1, isLastSub);
  });

  return output;
}

export async function folderManager() {
  let currentPath = '/';

  while (true) {
    console.clear();
    console.log(chalk.blue('\n📂 Gestor de Carpetas\n'));
    console.log(chalk.gray('═'.repeat(50) + '\n'));

    const documents = await loadDocuments();
    const rootFolder = await scanFolder(
      config.repoPath,
      config.repoPath,
      documents,
    );

    // Mostrar árbol
    console.log(renderTree(rootFolder));

    // Menú de acciones
    console.log(chalk.yellow('\nAcciones disponibles:\n'));

    const { action } = await inquirer.prompt([
      {
        type: 'list',
        name: 'action',
        message: '¿Qué deseas hacer?',
        choices: [
          { name: '➕ Crear nueva carpeta', value: 'create' },
          { name: '📂 Explorar carpeta', value: 'explore' },
          { name: '✏️  Renombrar carpeta', value: 'rename' },
          { name: '🗑️  Eliminar carpeta vacía', value: 'delete' },
          { name: '📦 Mover documentos entre carpetas', value: 'move' },
          { name: '👁️  Ver documentos de una carpeta', value: 'view' },
          { name: '⬅️  Volver al menú principal', value: 'back' },
        ],
      },
    ]);

    if (action === 'back') {
      return;
    }

    switch (action) {
      case 'create':
        await createFolder(documents);
        break;
      case 'explore':
        await exploreFolder(documents);
        break;
      case 'rename':
        await renameFolder(documents);
        break;
      case 'delete':
        await deleteEmptyFolder(documents);
        break;
      case 'move':
        await moveDocumentsBetweenFolders(documents);
        break;
      case 'view':
        await viewFolderDocuments(documents);
        break;
    }
  }
}

async function createFolder(documents: Document[]) {
  console.log(chalk.yellow('\n➕ Crear Nueva Carpeta\n'));

  const { folderName } = await inquirer.prompt([
    {
      type: 'input',
      name: 'folderName',
      message:
        'Nombre de la carpeta (puedes usar subcarpetas ej: temporales-2025/nominas):',
      validate: (input) => {
        if (!input.trim()) return 'El nombre no puede estar vacío';
        if (input.includes('..')) return 'Nombre inválido';
        return true;
      },
    },
  ]);

  const normalizedPath = normalizePath(folderName);
  const fullPath = resolve(config.repoPath, normalizedPath);

  if (existsSync(fullPath)) {
    console.log(chalk.yellow(`\n⚠️  La carpeta ya existe: ${normalizedPath}`));
    await inquirer.prompt([
      {
        type: 'input',
        name: 'continue',
        message: 'Presiona Enter para continuar',
      },
    ]);
    return;
  }

  try {
    await mkdir(fullPath, { recursive: true });
    console.log(chalk.green(`\n✅ Carpeta creada: ${normalizedPath}`));
    preferences.addRecentPath(normalizedPath);
  } catch (error) {
    console.log(chalk.red(`\n❌ Error creando carpeta: ${error.message}`));
  }

  await inquirer.prompt([
    {
      type: 'input',
      name: 'continue',
      message: 'Presiona Enter para continuar',
    },
  ]);
}

async function exploreFolder(documents: Document[]) {
  const { folderPath } = await inquirer.prompt([
    {
      type: 'input',
      name: 'folderPath',
      message: 'Ruta de la carpeta a explorar:',
      default: '/',
    },
  ]);

  const normalizedPath = folderPath === '/' ? '' : normalizePath(folderPath);
  const fullPath = resolve(config.repoPath, normalizedPath);

  if (!existsSync(fullPath)) {
    console.log(chalk.red(`\n❌ La carpeta no existe: ${folderPath}`));
    await inquirer.prompt([
      {
        type: 'input',
        name: 'continue',
        message: 'Presiona Enter para continuar',
      },
    ]);
    return;
  }

  // Listar contenido
  const entries = await readdir(fullPath, { withFileTypes: true });

  console.log(chalk.cyan(`\n📂 Contenido de: ${folderPath || '(raíz)'}\n`));

  if (entries.length === 0) {
    console.log(chalk.gray('  (carpeta vacía)'));
  } else {
    for (const entry of entries) {
      if (entry.isDirectory()) {
        console.log(`  📁 ${chalk.blue(entry.name)}/`);
      } else if (entry.name.toLowerCase().endsWith('.pdf')) {
        console.log(`  📄 ${chalk.white(entry.name)}`);
      }
    }
  }

  // Mostrar documentos registrados
  const folderDocs = documents.filter((d) => {
    if (normalizedPath === '') return !d.path || d.path === '/';
    return d.path === normalizedPath;
  });

  if (folderDocs.length > 0) {
    console.log(
      chalk.yellow(`\n📄 Documentos registrados (${folderDocs.length}):\n`),
    );
    folderDocs.forEach((doc) => {
      console.log(
        `  • ${chalk.white(doc.title)} ${chalk.gray(`[${doc.category}]`)}`,
      );
    });
  }

  await inquirer.prompt([
    {
      type: 'input',
      name: 'continue',
      message: '\nPresiona Enter para continuar',
    },
  ]);
}

async function renameFolder(documents: Document[]) {
  console.log(chalk.yellow('\n✏️  Renombrar Carpeta\n'));
  console.log(
    chalk.gray(
      '(Esta función renombra la carpeta en disco y actualiza todas las rutas en documents.json)\n',
    ),
  );

  const { oldPath } = await inquirer.prompt([
    {
      type: 'input',
      name: 'oldPath',
      message: 'Carpeta actual (ruta relativa):',
      validate: (input) => (input.trim() ? true : 'Ingresa una ruta'),
    },
  ]);

  const { newName } = await inquirer.prompt([
    {
      type: 'input',
      name: 'newName',
      message: 'Nuevo nombre:',
      validate: (input) => (input.trim() ? true : 'Ingresa un nombre'),
    },
  ]);

  console.log(chalk.yellow('\n⚠️  Funcionalidad en desarrollo'));
  await inquirer.prompt([
    {
      type: 'input',
      name: 'continue',
      message: 'Presiona Enter para continuar',
    },
  ]);
}

async function deleteEmptyFolder(documents: Document[]) {
  console.log(chalk.yellow('\n🗑️  Eliminar Carpeta Vacía\n'));

  const { folderPath } = await inquirer.prompt([
    {
      type: 'input',
      name: 'folderPath',
      message: 'Ruta de la carpeta a eliminar:',
      validate: (input) => (input.trim() ? true : 'Ingresa una ruta'),
    },
  ]);

  const normalizedPath = normalizePath(folderPath);
  const fullPath = resolve(config.repoPath, normalizedPath);

  if (!existsSync(fullPath)) {
    console.log(chalk.red(`\n❌ La carpeta no existe`));
    await inquirer.prompt([
      {
        type: 'input',
        name: 'continue',
        message: 'Presiona Enter para continuar',
      },
    ]);
    return;
  }

  // Verificar si está vacía
  const entries = await readdir(fullPath);
  if (entries.length > 0) {
    console.log(
      chalk.red(`\n❌ La carpeta no está vacía (${entries.length} elementos)`),
    );
    await inquirer.prompt([
      {
        type: 'input',
        name: 'continue',
        message: 'Presiona Enter para continuar',
      },
    ]);
    return;
  }

  const { confirm } = await inquirer.prompt([
    {
      type: 'confirm',
      name: 'confirm',
      message: `¿Eliminar la carpeta "${normalizedPath}"?`,
      default: false,
    },
  ]);

  if (confirm) {
    try {
      await rmdir(fullPath);
      console.log(chalk.green(`\n✅ Carpeta eliminada: ${normalizedPath}`));
    } catch (error) {
      console.log(chalk.red(`\n❌ Error: ${error.message}`));
    }
  }

  await inquirer.prompt([
    {
      type: 'input',
      name: 'continue',
      message: 'Presiona Enter para continuar',
    },
  ]);
}

async function moveDocumentsBetweenFolders(documents: Document[]) {
  console.log(chalk.yellow('\n📦 Mover Documentos\n'));

  // Seleccionar documentos a mover
  const docChoices = documents.map((doc) => ({
    name: `${doc.title.substring(0, 50)}${doc.title.length > 50 ? '...' : ''} ${chalk.gray(`[${doc.path || 'raíz'}]`)}`,
    value: doc.id,
    checked: false,
  }));

  const { selectedIds } = await inquirer.prompt([
    {
      type: 'checkbox',
      name: 'selectedIds',
      message: 'Selecciona documentos a mover:',
      choices: docChoices,
      pageSize: 15,
    },
  ]);

  if (selectedIds.length === 0) {
    console.log(chalk.yellow('\n⚠️  No seleccionaste ningún documento'));
    await inquirer.prompt([
      {
        type: 'input',
        name: 'continue',
        message: 'Presiona Enter para continuar',
      },
    ]);
    return;
  }

  // Seleccionar destino
  const { targetPath } = await inquirer.prompt([
    {
      type: 'input',
      name: 'targetPath',
      message: 'Carpeta destino (/ para raíz, o ruta como temporales-2025):',
      default: '/',
    },
  ]);

  const normalizedTarget =
    targetPath === '/' ? undefined : normalizePath(targetPath);

  // Verificar que existe el destino
  if (normalizedTarget) {
    const fullTargetPath = resolve(config.repoPath, normalizedTarget);
    if (!existsSync(fullTargetPath)) {
      const { createFolder } = await inquirer.prompt([
        {
          type: 'confirm',
          name: 'createFolder',
          message: `La carpeta "${normalizedTarget}" no existe. ¿Crearla?`,
          default: true,
        },
      ]);

      if (createFolder) {
        await mkdir(fullTargetPath, { recursive: true });
        console.log(chalk.green(`✓ Carpeta creada: ${normalizedTarget}`));
      } else {
        return;
      }
    }
  }

  // Mover documentos
  console.log(chalk.gray('\n⏳ Moviendo documentos...\n'));

  for (const id of selectedIds) {
    const doc = documents.find((d) => d.id === id);
    if (doc) {
      // Actualizar path
      const oldPath = doc.path;
      doc.path = normalizedTarget;

      // Actualizar URL
      const filename = doc.downloadUrl.split('/').pop() || '';
      const newPath = normalizedTarget
        ? `${normalizedTarget}/${filename}`
        : filename;
      doc.downloadUrl = buildDownloadUrl(newPath);

      console.log(
        chalk.green(
          `  ✓ ${doc.title.substring(0, 40)}... ${chalk.gray(`${oldPath || 'raíz'} → ${normalizedTarget || 'raíz'}`)}`,
        ),
      );
    }
  }

  await saveDocuments(documents);
  console.log(chalk.green(`\n✅ ${selectedIds.length} documento(s) movido(s)`));

  await inquirer.prompt([
    {
      type: 'input',
      name: 'continue',
      message: 'Presiona Enter para continuar',
    },
  ]);
}

async function viewFolderDocuments(documents: Document[]) {
  const { folderPath } = await inquirer.prompt([
    {
      type: 'input',
      name: 'folderPath',
      message: 'Ver documentos de la carpeta:',
      default: '/',
    },
  ]);

  const normalizedPath =
    folderPath === '/' ? undefined : normalizePath(folderPath);

  const folderDocs = documents.filter((d) => {
    if (!normalizedPath) return !d.path || d.path === '/';
    return d.path === normalizedPath;
  });

  console.log(chalk.cyan(`\n📄 Documentos en ${folderPath}:\n`));

  if (folderDocs.length === 0) {
    console.log(chalk.gray('  No hay documentos en esta carpeta'));
  } else {
    folderDocs.forEach((doc, i) => {
      console.log(
        `${(i + 1).toString().padStart(2)}. ${chalk.white(doc.title)}`,
      );
      console.log(
        `    ${chalk.gray(`Tipo: ${doc.type} | Fecha: ${doc.date}`)}`,
      );
      console.log();
    });
    console.log(chalk.gray(`Total: ${folderDocs.length} documentos`));
  }

  await inquirer.prompt([
    {
      type: 'input',
      name: 'continue',
      message: '\nPresiona Enter para continuar',
    },
  ]);
}
