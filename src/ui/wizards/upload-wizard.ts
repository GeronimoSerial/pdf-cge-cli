import { fileSelector } from '../components/file-selector.js';
import { folderTreeSelector } from '../components/folder-tree.js';
import { GeminiService } from '../../services/gemini.js';
import { preferences } from '../../config/preferences.js';
import {
  loadDocuments,
  saveDocuments,
  generateNextId,
  buildDownloadUrl,
} from '../../utils/documents.js';
import { normalizeFilename } from '../../services/file-normalizer.js';
import { validateDocument, formatDate } from '../../utils/validators.js';
import { config } from '../../config/index.js';
import inquirer from 'inquirer';
import chalk from 'chalk';
import { copyFile, mkdir } from 'fs/promises';
import { resolve, dirname, join } from 'path';
import { existsSync } from 'fs';
import { Document } from '../../types/document.js';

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

export async function uploadWizard() {
  console.log(chalk.blue('\n📄 Asistente de Subida de Documentos\n'));
  console.log(chalk.gray('Te guiaré paso a paso para subir un nuevo PDF\n'));

  const wizardState: {
    filePath?: string;
    targetPath?: string;
    metadata?: {
      title: string;
      description: string;
      type: string;
    };
    category?: string;
    date?: string;
  } = {};

  try {
    // PASO 1: Seleccionar archivo
    console.log(chalk.yellow('Paso 1 de 5: Seleccionar archivo PDF\n'));

    const selectedFile = await fileSelector('./', {
      filter: (file) => file.isPdf,
    });

    if (!selectedFile) {
      console.log(chalk.yellow('\n❌ Cancelado por el usuario'));
      return;
    }

    wizardState.filePath = selectedFile;
    const fileName = selectedFile.split('/').pop() || '';

    console.log(chalk.green(`✓ Archivo seleccionado: ${fileName}\n`));

    // PASO 2: Seleccionar ubicación
    console.log(chalk.yellow('Paso 2 de 5: ¿Dónde guardar el documento?\n'));

    // Mostrar última ubicación usada
    const lastPath = preferences.getLastPath();
    if (lastPath !== '/') {
      console.log(chalk.gray(`💡 Última carpeta usada: ${lastPath}`));
    }

    const documents = await loadDocuments();

    const { action } = await inquirer.prompt([
      {
        type: 'list',
        name: 'action',
        message: 'Elige una opción:',
        choices: [
          { name: '📁 Raíz (documento permanente)', value: 'root' },
          ...(lastPath !== '/'
            ? [{ name: `📁 ${lastPath} (última usada)`, value: 'last' }]
            : []),
          { name: '📂 Seleccionar otra carpeta...', value: 'select' },
          { name: '➕ Crear nueva carpeta...', value: 'create' },
        ],
      },
    ]);

    let targetPath = '/';

    if (action === 'last') {
      targetPath = lastPath;
    } else if (action === 'select') {
      const selected = await folderTreeSelector(config.repoPath, documents, {
        allowSelectRoot: true,
        title: '📂 Seleccionar Carpeta de Destino',
      });
      if (selected === null) {
        console.log(chalk.yellow('\n❌ Cancelado'));
        return;
      }
      targetPath = selected;
    } else if (action === 'create') {
      const { folderName } = await inquirer.prompt([
        {
          type: 'input',
          name: 'folderName',
          message:
            'Nombre de la nueva carpeta (puedes usar subcarpetas ej: temporales-2025/nominas):',
          validate: (input) => {
            if (!input.trim()) return 'El nombre no puede estar vacío';
            if (input.includes('..')) return 'Nombre inválido';
            return true;
          },
        },
      ]);

      targetPath = folderName.trim();

      // Crear la carpeta
      const fullPath = resolve(config.repoPath, targetPath);
      if (!existsSync(fullPath)) {
        await mkdir(fullPath, { recursive: true });
        console.log(chalk.green(`✓ Carpeta creada: ${targetPath}`));
      }
    }

    wizardState.targetPath = targetPath;
    preferences.setLastPath(targetPath);

    const displayPath = targetPath === '/' ? 'raíz' : targetPath;
    console.log(chalk.green(`✓ Ubicación: ${displayPath}\n`));

    // PASO 3: Analizar con Gemini
    console.log(
      chalk.yellow('Paso 3 de 5: Analizando documento con Gemini...\n'),
    );

    const gemini = new GeminiService();
    const defaultTitle = fileName.replace(/\.pdf$/i, '').replace(/[_-]/g, ' ');

    const suggestion = await gemini.suggestMetadataWithRetry(
      fileName,
      defaultTitle,
    );

    console.log(chalk.cyan('🤖 Gemini sugiere:'));
    console.log(`  📌 Título: ${chalk.white(suggestion.title)}`);
    console.log(`  📝 Descripción: ${chalk.white(suggestion.description)}`);
    console.log(`  🏷️  Tipo: ${chalk.white(suggestion.suggestedType)}`);
    console.log(
      `  📊 Confianza: ${chalk.gray(Math.round(suggestion.confidence * 100) + '%')}\n`,
    );

    // Preguntar qué hacer con la sugerencia
    const { suggestionAction } = await inquirer.prompt([
      {
        type: 'list',
        name: 'suggestionAction',
        message: '¿Qué deseas hacer con esta sugerencia?',
        choices: [
          {
            name: '✓ Usar tal cual (presiona Enter para aceptar)',
            value: 'accept',
          },
          {
            name: '✏️  Revisar y ajustar (edita lo que necesites)',
            value: 'edit',
          },
          { name: '🔄 Pedir nueva sugerencia', value: 'retry' },
          { name: '✗ Usar título básico', value: 'basic' },
        ],
      },
    ]);

    let finalTitle = suggestion.title;
    let finalDescription = suggestion.description;
    let finalType = suggestion.suggestedType;

    if (suggestionAction === 'retry') {
      // Pedir nueva sugerencia
      console.log(chalk.gray('\n🔄 Solicitando nueva sugerencia...'));
      const newSuggestion = await gemini.suggestMetadataWithRetry(
        fileName,
        defaultTitle + ' (reintento)',
      );
      finalTitle = newSuggestion.title;
      finalDescription = newSuggestion.description;
      finalType = newSuggestion.suggestedType;

      console.log(chalk.cyan('\n🤖 Nueva sugerencia:'));
      console.log(`  📌 Título: ${chalk.white(finalTitle)}`);
      console.log(`  📝 Descripción: ${chalk.white(finalDescription)}`);
      console.log(`  🏷️  Tipo: ${chalk.white(finalType)}\n`);

      // Preguntar de nuevo
      const { acceptNew } = await inquirer.prompt([
        {
          type: 'confirm',
          name: 'acceptNew',
          message: '¿Usar esta nueva sugerencia?',
          default: true,
        },
      ]);

      if (!acceptNew) {
        // Si no acepta, ir a editar manualmente
        suggestionAction === 'edit';
      }
    }

    if (suggestionAction === 'basic') {
      // Usar solo el nombre del archivo
      finalTitle = defaultTitle;
      finalDescription = `Documento: ${defaultTitle}`;
      finalType = 'resolución';
    }

    if (suggestionAction === 'edit') {
      console.log(chalk.cyan('\n✏️  Modo edición:'));
      console.log(
        chalk.gray('   Presiona Enter para mantener el valor actual\n'),
      );

      const edits = await inquirer.prompt([
        {
          type: 'input',
          name: 'title',
          message: `Título ${chalk.gray('(Enter = ' + suggestion.title + ')')}:`,
          default: suggestion.title,
          validate: (input) =>
            input.trim().length >= 3 || 'Mínimo 3 caracteres',
        },
        {
          type: 'input',
          name: 'description',
          message: `Descripción ${chalk.gray('(Enter = ' + suggestion.description.substring(0, 50) + '...)')}:`,
          default: suggestion.description,
          validate: (input) =>
            input.trim().length >= 10 || 'Mínimo 10 caracteres',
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

      // Mostrar resumen de cambios
      const titleChanged = finalTitle !== suggestion.title;
      const descChanged = finalDescription !== suggestion.description;
      const typeChanged = finalType !== suggestion.suggestedType;

      if (titleChanged || descChanged || typeChanged) {
        console.log(chalk.yellow('\n📝 Cambios realizados:'));
        if (titleChanged) {
          console.log(`  Título: ${chalk.gray(suggestion.title)}`);
          console.log(`      → ${chalk.white(finalTitle)}`);
        }
        if (descChanged) {
          console.log(
            `  Descripción: ${chalk.gray(suggestion.description.substring(0, 40))}...`,
          );
          console.log(
            `      → ${chalk.white(finalDescription.substring(0, 40))}...`,
          );
        }
        if (typeChanged) {
          console.log(
            `  Tipo: ${chalk.gray(suggestion.suggestedType)} → ${chalk.white(finalType)}`,
          );
        }
      } else {
        console.log(chalk.gray('\n✓ No se realizaron cambios'));
      }
    }

    wizardState.metadata = {
      title: finalTitle,
      description: finalDescription,
      type: finalType,
    };

    console.log(chalk.green(`✓ Metadata confirmada\n`));

    // PASO 4: Categorizar
    console.log(chalk.yellow('Paso 4 de 5: Categorizar documento\n'));

    const lastCategory = preferences.getLastCategory();
    console.log(chalk.gray(`💡 Última categoría usada: ${lastCategory}`));

    const { category } = await inquirer.prompt([
      {
        type: 'list',
        name: 'category',
        message: 'Categoría:',
        choices: VALID_CATEGORIES,
        default: lastCategory,
      },
    ]);

    wizardState.category = category;
    preferences.setLastCategory(category);

    // Fecha
    const defaultDate = new Date().toLocaleDateString('es-AR');
    const { dateInput } = await inquirer.prompt([
      {
        type: 'input',
        name: 'dateInput',
        message: 'Fecha (DD/MM/AAAA o AAAA):',
        default: defaultDate,
        validate: (input) => {
          const formatted = formatDate(input);
          return formatted !== input || 'Formato inválido';
        },
      },
    ]);

    wizardState.date = formatDate(dateInput);

    console.log(
      chalk.green(`✓ Categoría: ${category} | Fecha: ${wizardState.date}\n`),
    );

    // PASO 5: Confirmación final
    console.log(chalk.yellow('Paso 5 de 5: Confirmar subida\n'));

    const normalizedName = normalizeFilename(fileName);
    const finalPath =
      targetPath === '/' ? normalizedName : `${targetPath}/${normalizedName}`;

    console.log(chalk.cyan('📋 Resumen:'));
    console.log(`  📄 Archivo: ${chalk.white(fileName)}`);
    console.log(`  📂 Ubicación: ${chalk.white(finalPath)}`);
    console.log(`  📌 Título: ${chalk.white(finalTitle)}`);
    console.log(
      `  📝 Descripción: ${chalk.white(finalDescription.substring(0, 60))}${finalDescription.length > 60 ? '...' : ''}`,
    );
    console.log(`  🏷️  Tipo: ${chalk.white(finalType)}`);
    console.log(`  📂 Categoría: ${chalk.white(category)}`);
    console.log(`  📅 Fecha: ${chalk.white(wizardState.date)}\n`);

    const { confirm } = await inquirer.prompt([
      {
        type: 'list',
        name: 'confirm',
        message: '¿Confirmar subida?',
        choices: [
          { name: '✓ Sí, subir documento', value: 'yes' },
          { name: '← Volver atrás', value: 'back' },
          { name: '✗ Cancelar', value: 'cancel' },
        ],
      },
    ]);

    if (confirm === 'cancel') {
      console.log(chalk.yellow('\n❌ Cancelado'));
      return;
    }

    if (confirm === 'back') {
      // Volver al paso 4
      console.log(chalk.yellow('\n↩️  Volviendo a categorización...\n'));
      // Aquí podríamos implementar navegación real, por simplicidad reiniciamos
      console.log(chalk.gray('Por favor, vuelve a ejecutar el wizard'));
      return;
    }

    // Ejecutar subida
    console.log(chalk.gray('\n⏳ Subiendo documento...\n'));

    // Copiar archivo
    const sourcePath = resolve(wizardState.filePath!);
    const destDir =
      targetPath === '/'
        ? config.repoPath
        : resolve(config.repoPath, targetPath);
    const destPath = join(destDir, normalizedName);

    // Crear directorio si no existe
    if (targetPath !== '/' && !existsSync(destDir)) {
      await mkdir(destDir, { recursive: true });
    }

    await copyFile(sourcePath, destPath);

    // Crear entrada en documents.json
    const newDoc: Document = {
      id: generateNextId(documents),
      title: finalTitle,
      description: finalDescription,
      category: category as Document['category'],
      type: finalType as Document['type'],
      date: wizardState.date,
      downloadUrl: buildDownloadUrl(finalPath),
      path: targetPath === '/' ? undefined : targetPath,
    };

    documents.push(newDoc);
    await saveDocuments(documents);

    // Guardar acción para UNDO
    preferences.saveLastAction('upload', {
      documentId: newDoc.id,
      filePath: finalPath,
      backup: JSON.stringify(documents.filter((d) => d.id !== newDoc.id)),
    });

    console.log(chalk.green('\n✅ ¡Documento subido exitosamente!'));
    console.log(chalk.gray(`\n📊 Estadísticas:`));
    console.log(`   ID: ${newDoc.id}`);
    console.log(`   URL: ${newDoc.downloadUrl}`);
    console.log(`   Total documentos: ${documents.length}\n`);

    // Preguntar si quiere hacer commit
    const { doCommit } = await inquirer.prompt([
      {
        type: 'confirm',
        name: 'doCommit',
        message: '¿Deseas preparar commit de los cambios?',
        default: false,
      },
    ]);

    if (doCommit) {
      console.log(chalk.blue('\n💡 Comandos para commit:'));
      console.log(chalk.white(`   git add "${finalPath}" documents.json`));
      console.log(chalk.white(`   git commit -m "feat: add ${finalTitle}"`));
      console.log(chalk.white(`   git push\n`));
    }
  } catch (error) {
    console.error(chalk.red(`\n❌ Error: ${error.message}`));
    console.error(chalk.gray('\nDetalles técnicos:'));
    console.error(error);
  }
}
