import { resolve, relative, join } from 'path';
import { readdir, stat } from 'fs/promises';
import chalk from 'chalk';
import inquirer from 'inquirer';
import { existsSync } from 'fs';
import { GeminiService } from '../services/gemini.js';
import {
  loadDocuments,
  saveDocuments,
  generateNextId,
  buildDownloadUrl,
} from '../utils/documents.js';
import { validateDocument } from '../utils/validators.js';
import { Document } from '../types/document.js';
import { config } from '../config/index.js';

interface SyncOptions {
  dryRun?: boolean;
}

const VALID_CATEGORIES = [
  'normativas',
  'formularios',
  'guias',
  'licencias',
  'circulares',
];
const VALID_TYPES = [
  'ley',
  'resolución',
  'decreto',
  'circular',
  'disposición',
  'reglamento',
  'constitución',
  'instructivo',
  'formulario',
  'manual',
  'licencia especial',
];

interface FileEntry {
  path: string;
  relativePath: string;
}

async function scanDirectory(
  dirPath: string,
  rootPath: string,
): Promise<FileEntry[]> {
  const files: FileEntry[] = [];

  try {
    const entries = await readdir(dirPath, { withFileTypes: true });

    for (const entry of entries) {
      const fullPath = join(dirPath, entry.name);

      if (entry.isDirectory()) {
        // Recursivamente escanear subdirectorios
        const subFiles = await scanDirectory(fullPath, rootPath);
        files.push(...subFiles);
      } else if (entry.isFile() && entry.name.toLowerCase().endsWith('.pdf')) {
        const relativePath = relative(rootPath, fullPath);
        files.push({
          path: fullPath,
          relativePath: relativePath.replace(/\\/g, '/'), // Normalizar separadores
        });
      }
    }
  } catch (error) {
    console.warn(chalk.yellow(`⚠️  No se pudo leer: ${dirPath}`));
  }

  return files;
}

export async function syncCommand(options: SyncOptions) {
  console.log(chalk.blue('\n🔄 Sincronizando documents.json...\n'));

  // Step 1: Scan all PDF files recursively
  console.log(chalk.gray('Escaneando directorios...\n'));
  const allFiles = await scanDirectory(config.repoPath, config.repoPath);

  // Step 2: Load existing documents
  const documents = await loadDocuments();

  console.log(chalk.gray(`📊 PDFs encontrados: ${allFiles.length}`));
  console.log(chalk.gray(`📄 Documentos en JSON: ${documents.length}\n`));

  // Step 3: Find new files (PDFs without document entry)
  const existingUrls = new Set(documents.map((d) => d.downloadUrl));
  const newFiles: FileEntry[] = [];

  for (const file of allFiles) {
    const url = buildDownloadUrl(file.relativePath);
    if (!existingUrls.has(url)) {
      newFiles.push(file);
    }
  }

  // Step 4: Find orphan entries (documents without PDF file)
  const currentFilePaths = new Set(allFiles.map((f) => f.relativePath));
  const orphanDocs: Document[] = [];

  for (const doc of documents) {
    // Extraer el path del archivo desde la URL
    const url = new URL(doc.downloadUrl);
    const filePathFromUrl = decodeURIComponent(url.pathname.replace(/^\//, ''));

    if (!currentFilePaths.has(filePathFromUrl)) {
      orphanDocs.push(doc);
    }
  }

  // Mostrar resumen por carpetas
  const folderSummary = new Map<string, number>();
  allFiles.forEach((file) => {
    const folder = file.relativePath.includes('/')
      ? file.relativePath.split('/')[0]
      : '(raíz)';
    folderSummary.set(folder, (folderSummary.get(folder) || 0) + 1);
  });

  console.log(chalk.cyan('📁 Resumen por carpetas:'));
  folderSummary.forEach((count, folder) => {
    console.log(`   ${chalk.blue(folder)}: ${chalk.white(count)} PDFs`);
  });
  console.log();

  console.log(chalk.green(`✨ Nuevos PDFs: ${newFiles.length}`));
  console.log(chalk.yellow(`⚠️  Entradas huérfanas: ${orphanDocs.length}`));

  // Step 5: Dry run check
  if (options.dryRun) {
    console.log(
      chalk.yellow('\n🏃 Modo simulación (dry-run). No se realizaron cambios.'),
    );

    if (newFiles.length > 0) {
      console.log(chalk.gray('\nNuevos archivos a procesar:'));
      newFiles.forEach((f) => console.log(`  - ${f.relativePath}`));
    }

    if (orphanDocs.length > 0) {
      console.log(chalk.gray('\nEntradas huérfanas:'));
      orphanDocs.forEach((d) => console.log(`  - ID ${d.id}: ${d.title}`));
    }

    return;
  }

  // Step 6: Process new files
  const gemini = new GeminiService();
  let processedCount = 0;

  for (const file of newFiles) {
    console.log(chalk.blue(`\n📄 Procesando: ${file.relativePath}`));

    try {
      // Get title from filename
      const fileName = file.relativePath.split('/').pop() || '';
      const defaultTitle = fileName
        .replace(/\.pdf$/i, '')
        .replace(/_/g, ' ')
        .replace(/-/g, ' ');

      // Get metadata from Gemini
      const suggestion = await gemini.suggestMetadataWithRetry(
        fileName,
        defaultTitle,
      );

      console.log(chalk.gray(`  Título: ${suggestion.title}`));
      console.log(chalk.gray(`  Tipo: ${suggestion.suggestedType}`));

      // Ask for confirmation/editing
      const { action } = await inquirer.prompt([
        {
          type: 'list',
          name: 'action',
          message: '¿Qué deseas hacer?',
          choices: [
            { name: '✅ Usar sugerencia', value: 'accept' },
            { name: '✏️  Editar metadata', value: 'edit' },
            { name: '⏭️  Saltar', value: 'skip' },
          ],
        },
      ]);

      if (action === 'skip') {
        console.log(chalk.gray('  ⏭️  Saltado'));
        continue;
      }

      let finalTitle = suggestion.title;
      let finalDescription = suggestion.description;
      let finalType = suggestion.suggestedType;

      if (action === 'edit') {
        const edits = await inquirer.prompt([
          {
            type: 'input',
            name: 'title',
            message: 'Título:',
            default: suggestion.title,
          },
          {
            type: 'input',
            name: 'description',
            message: 'Descripción:',
            default: suggestion.description,
          },
          {
            type: 'list',
            name: 'type',
            message: 'Tipo:',
            choices: VALID_TYPES,
            default: suggestion.suggestedType,
          },
        ]);

        finalTitle = edits.title;
        finalDescription = edits.description;
        finalType = edits.type;
      }

      // Ask for category
      const { category } = await inquirer.prompt([
        {
          type: 'list',
          name: 'category',
          message: 'Categoría:',
          choices: VALID_CATEGORIES,
        },
      ]);

      // Ask for date
      const { date } = await inquirer.prompt([
        {
          type: 'input',
          name: 'date',
          message: 'Fecha (DD/MM/YYYY o AAAA):',
          default: new Date().toLocaleDateString('es-AR'),
        },
      ]);

      // Get folder path (parent directory)
      const folderPath = file.relativePath.includes('/')
        ? file.relativePath.substring(0, file.relativePath.lastIndexOf('/'))
        : undefined;

      // Create document
      const newDoc: Document = {
        id: generateNextId(documents),
        title: finalTitle,
        description: finalDescription,
        category: category as Document['category'],
        type: finalType as Document['type'],
        date: date,
        downloadUrl: buildDownloadUrl(file.relativePath),
        path: folderPath,
      };

      // Validate
      const errors = validateDocument(newDoc);
      if (errors.length > 0) {
        console.warn(chalk.yellow('  ⚠️  Errores de validación:'));
        errors.forEach((e) => console.warn(chalk.yellow(`    - ${e}`)));
      }

      documents.push(newDoc);
      processedCount++;
      console.log(chalk.green(`  ✅ Agregado: ID ${newDoc.id}`));
    } catch (error) {
      console.error(chalk.red(`  ❌ Error: ${error.message}`));
    }
  }

  // Step 7: Handle orphan entries
  if (orphanDocs.length > 0) {
    console.log(
      chalk.yellow(
        `\n⚠️  Se encontraron ${orphanDocs.length} entradas huérfanas`,
      ),
    );

    const { action } = await inquirer.prompt([
      {
        type: 'list',
        name: 'action',
        message: '¿Qué deseas hacer?',
        choices: [
          { name: '🗑️  Eliminar todas', value: 'remove' },
          { name: '👀 Revisar una por una', value: 'review' },
          { name: '⏭️  Mantener todas', value: 'keep' },
        ],
      },
    ]);

    if (action === 'remove') {
      for (const doc of orphanDocs) {
        const index = documents.findIndex((d) => d.id === doc.id);
        if (index > -1) {
          documents.splice(index, 1);
        }
      }
      console.log(chalk.green(`🗑️  ${orphanDocs.length} entradas eliminadas`));
    } else if (action === 'review') {
      for (const doc of orphanDocs) {
        console.log(chalk.gray(`\n  ID: ${doc.id}`));
        console.log(`  Título: ${doc.title}`);
        console.log(`  URL: ${doc.downloadUrl}`);

        const { keep } = await inquirer.prompt([
          {
            type: 'confirm',
            name: 'keep',
            message: '¿Mantener esta entrada?',
            default: false,
          },
        ]);

        if (!keep) {
          const index = documents.findIndex((d) => d.id === doc.id);
          if (index > -1) {
            documents.splice(index, 1);
            console.log(chalk.gray('  🗑️  Eliminada'));
          }
        }
      }
    }
  }

  // Step 8: Save documents
  await saveDocuments(documents);
  console.log(chalk.green('\n💾 documents.json actualizado'));

  // Summary
  console.log(chalk.gray('\nResumen:'));
  console.log(`  Nuevos documentos: ${processedCount}`);
  console.log(`  Total documentos: ${documents.length}`);

  if (processedCount > 0) {
    console.log(chalk.blue('\n💡 Recuerda hacer commit de los cambios:'));
    console.log('   git add documents.json');
    console.log('   git commit -m "sync: update documents.json"');
  }
}
