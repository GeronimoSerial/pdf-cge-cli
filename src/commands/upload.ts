import { Command } from 'commander';
import { resolve, basename } from 'path';
import { copyFile } from 'fs/promises';
import chalk from 'chalk';
import inquirer from 'inquirer';
import { GeminiService } from '../services/gemini.js';
import { GitService } from '../services/git.js';
import { normalizeFilename, validatePdf } from '../services/file-normalizer.js';
import {
  loadDocuments,
  saveDocuments,
  generateNextId,
  buildDownloadUrl,
} from '../utils/documents.js';
import { validateDocument, formatDate } from '../utils/validators.js';
import { Document } from '../types/document.js';
import { config } from '../config/index.js';

interface UploadOptions {
  category?: string;
  date?: string;
  dryRun?: boolean;
  commit?: boolean;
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

export async function uploadCommand(file: string, options: UploadOptions) {
  console.log(chalk.blue('\n📄 PDF CGE Uploader\n'));

  // Step 1: Validate PDF
  const validation = validatePdf(file);
  if (!validation.valid) {
    console.error(chalk.red(`❌ ${validation.error}`));
    process.exit(1);
  }

  const sourcePath = resolve(file);
  const originalName = basename(file);

  console.log(chalk.gray(`Archivo: ${originalName}`));

  // Step 2: Ask for initial title
  const defaultTitle = originalName
    .replace(/\.pdf$/i, '')
    .replace(/_/g, ' ')
    .replace(/-/g, ' ');

  const { userTitle } = await inquirer.prompt([
    {
      type: 'input',
      name: 'userTitle',
      message: 'Título del documento:',
      default: defaultTitle,
    },
  ]);

  if (!userTitle.trim()) {
    console.error(chalk.red('❌ El título es obligatorio'));
    process.exit(1);
  }

  // Step 3: Get suggestions from Gemini
  console.log(chalk.gray('\n🤖 Analizando con Gemini Flash...'));

  const gemini = new GeminiService();
  const suggestion = await gemini.suggestMetadataWithRetry(
    originalName,
    userTitle,
  );

  // Step 4: Show suggestion and allow editing
  console.log(chalk.green('\n✅ Sugerencia generada:'));
  console.log(`  Título: ${chalk.white(suggestion.title)}`);
  console.log(`  Descripción: ${chalk.white(suggestion.description)}`);
  console.log(`  Tipo: ${chalk.white(suggestion.suggestedType)}`);
  console.log(
    `  Confianza: ${chalk.gray((suggestion.confidence * 100).toFixed(0) + '%')}`,
  );

  const { editMetadata } = await inquirer.prompt([
    {
      type: 'confirm',
      name: 'editMetadata',
      message: '¿Deseas editar la metadata?',
      default: false,
    },
  ]);

  let finalTitle = suggestion.title;
  let finalDescription = suggestion.description;
  let finalType = suggestion.suggestedType;

  if (editMetadata) {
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
        message: 'Tipo de documento:',
        choices: VALID_TYPES,
        default: suggestion.suggestedType,
      },
    ]);

    finalTitle = edits.title;
    finalDescription = edits.description;
    finalType = edits.type;
  }

  // Step 5: Ask for category
  let category = options.category;
  if (!category) {
    const { selectedCategory } = await inquirer.prompt([
      {
        type: 'list',
        name: 'selectedCategory',
        message: 'Categoría:',
        choices: VALID_CATEGORIES,
      },
    ]);
    category = selectedCategory;
  }

  // Step 6: Ask for date
  let date = options.date;
  if (!date) {
    const { dateInput } = await inquirer.prompt([
      {
        type: 'input',
        name: 'dateInput',
        message: 'Fecha (DD/MM/YYYY o AAAA):',
        default: new Date().toLocaleDateString('es-AR'),
      },
    ]);
    date = formatDate(dateInput);
  }

  // Step 7: Normalize filename
  const normalizedName = normalizeFilename(originalName);
  console.log(chalk.gray(`\n📝 Nombre de archivo: ${normalizedName}`));

  // Step 8: Dry run check
  if (options.dryRun) {
    console.log(
      chalk.yellow('\n🏃 Modo simulación (dry-run). No se realizaron cambios.'),
    );
    console.log(chalk.gray('\nResumen:'));
    console.log(`  Título: ${finalTitle}`);
    console.log(`  Descripción: ${finalDescription}`);
    console.log(`  Tipo: ${finalType}`);
    console.log(`  Categoría: ${category}`);
    console.log(`  Fecha: ${date}`);
    console.log(`  Archivo: ${normalizedName}`);
    return;
  }

  // Step 9: Load existing documents
  const documents = await loadDocuments();

  // Step 10: Create document object
  const newDoc: Document = {
    id: generateNextId(documents),
    title: finalTitle,
    description: finalDescription,
    category: category as Document['category'],
    type: finalType as Document['type'],
    date: date,
    downloadUrl: buildDownloadUrl(normalizedName),
  };

  // Validate document
  const errors = validateDocument(newDoc);
  if (errors.length > 0) {
    console.error(chalk.red('\n❌ Errores de validación:'));
    errors.forEach((e) => console.error(chalk.red(`  - ${e}`)));

    const { proceed } = await inquirer.prompt([
      {
        type: 'confirm',
        name: 'proceed',
        message: '¿Continuar de todos modos?',
        default: false,
      },
    ]);

    if (!proceed) {
      console.log(chalk.yellow('❌ Cancelado'));
      process.exit(0);
    }
  }

  // Step 11: Copy file to repo
  const destPath = resolve(config.repoPath, normalizedName);
  await copyFile(sourcePath, destPath);
  console.log(chalk.green(`✅ Archivo copiado: ${normalizedName}`));

  // Step 12: Update documents.json
  documents.push(newDoc);
  await saveDocuments(documents);
  console.log(chalk.green('✅ documents.json actualizado'));

  // Step 13: Git operations (if requested)
  if (options.commit) {
    console.log(chalk.gray('\n📝 Creando commit...'));
    const git = new GitService(config.repoPath);

    const isGitRepo = await git.isGitRepo();
    if (!isGitRepo) {
      console.warn(chalk.yellow('⚠️  No es un repositorio git'));
    } else {
      await git.stageCommitAndPush(
        [normalizedName, 'documents.json'],
        `feat: add document "${finalTitle}"`,
      );
    }
  }

  // Final summary
  console.log(chalk.green('\n✨ Documento agregado exitosamente'));
  console.log(chalk.gray('\nResumen:'));
  console.log(`  ID: ${newDoc.id}`);
  console.log(`  Título: ${finalTitle}`);
  console.log(`  URL: ${newDoc.downloadUrl}`);

  if (!options.commit) {
    console.log(chalk.blue('\n💡 Para commitear manualmente:'));
    console.log(`   git add "${normalizedName}" documents.json`);
    console.log(`   git commit -m "feat: add ${finalTitle}"`);
    console.log(`   git push`);
  }
}
