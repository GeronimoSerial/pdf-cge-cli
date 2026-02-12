import { readdir, rm } from 'fs/promises';
import { resolve } from 'path';
import inquirer from 'inquirer';
import chalk from 'chalk';
import { loadDocuments, saveDocuments } from '../../utils/documents.js';
import { config } from '../../config/index.js';
import { preferences } from '../../config/preferences.js';

interface CleanupItem {
  id: string;
  title: string;
  filePath: string;
  date: string;
  category: string;
  selected: boolean;
}

export async function cleanupWizard() {
  console.log(chalk.blue('\n🗑️  Limpiar Documentos Temporales\n'));

  // Cargar documentos
  const documents = await loadDocuments();

  // Buscar carpetas temporales
  const tempFolders = new Set<string>();
  documents.forEach((doc) => {
    if (doc.path && doc.path.includes('temporal')) {
      const baseFolder = doc.path.split('/')[0];
      tempFolders.add(baseFolder);
    }
  });

  if (tempFolders.size === 0) {
    console.log(chalk.yellow('⚠️  No se encontraron carpetas temporales'));
    console.log(
      chalk.gray(
        '   Los documentos temporales deben estar en carpetas que contengan "temporal" en su nombre\n',
      ),
    );
    return;
  }

  // Seleccionar carpeta temporal
  const folderChoices = Array.from(tempFolders).map((folder) => {
    const docsInFolder = documents.filter((d) => d.path?.startsWith(folder));
    return {
      name: `${chalk.cyan(folder)} ${chalk.gray(`(${docsInFolder.length} documentos)`)}`,
      value: folder,
      short: folder,
    };
  });

  folderChoices.push({
    name: chalk.red('✗ Cancelar'),
    value: '__CANCEL__',
    short: 'Cancelar',
  });

  const { selectedFolder } = await inquirer.prompt([
    {
      type: 'list',
      name: 'selectedFolder',
      message: 'Selecciona la carpeta temporal a limpiar:',
      choices: folderChoices,
    },
  ]);

  if (selectedFolder === '__CANCEL__') {
    console.log(chalk.yellow('\n❌ Cancelado'));
    return;
  }

  // Filtrar documentos de esa carpeta
  const folderDocs = documents.filter((d) =>
    d.path?.startsWith(selectedFolder),
  );

  if (folderDocs.length === 0) {
    console.log(chalk.yellow('\n⚠️  No hay documentos en esta carpeta'));
    return;
  }

  console.log(chalk.cyan(`\n📁 Carpeta: ${selectedFolder}`));
  console.log(chalk.gray(`   ${folderDocs.length} documentos encontrados\n`));

  // Preparar items para selección
  const items: CleanupItem[] = folderDocs.map((doc) => ({
    id: doc.id,
    title: doc.title,
    filePath: doc.path || '',
    date: doc.date,
    category: doc.category,
    selected: false,
  }));

  // Mostrar selector con checkboxes
  console.log(chalk.yellow('Selecciona los documentos a eliminar:\n'));
  console.log(chalk.gray('(Espacio para seleccionar, Enter para confirmar)\n'));

  const choices = items.map((item) => ({
    name: `${chalk.white(item.title.substring(0, 50))}${item.title.length > 50 ? '...' : ''} ${chalk.gray(`[${item.category}]`)}`,
    value: item.id,
    checked: false,
  }));

  const { selectedIds } = await inquirer.prompt([
    {
      type: 'checkbox',
      name: 'selectedIds',
      message: 'Documentos a eliminar:',
      choices,
      pageSize: 15,
    },
  ]);

  if (selectedIds.length === 0) {
    console.log(chalk.yellow('\n⚠️  No seleccionaste ningún documento'));
    return;
  }

  // Mostrar confirmación
  const selectedItems = items.filter((i) => selectedIds.includes(i.id));

  console.log(
    chalk.red(`\n⚠️  Vas a eliminar ${selectedItems.length} documento(s):\n`),
  );

  selectedItems.forEach((item) => {
    console.log(`  🗑️  ${chalk.white(item.title)}`);
    console.log(`     ${chalk.gray(`Archivo: ${item.filePath}`)}`);
    console.log(
      `     ${chalk.gray(`Fecha: ${item.date} | Categoría: ${item.category}`)}\n`,
    );
  });

  // Confirmación final
  const { confirmText } = await inquirer.prompt([
    {
      type: 'input',
      name: 'confirmText',
      message: chalk.red(
        `Escribe "ELIMINAR ${selectedFolder.toUpperCase()}" para confirmar:`,
      ),
      validate: (input) => {
        if (input === `ELIMINAR ${selectedFolder.toUpperCase()}`) return true;
        return 'Texto de confirmación incorrecto';
      },
    },
  ]);

  if (!confirmText) {
    console.log(chalk.yellow('\n❌ Cancelado'));
    return;
  }

  // Ejecutar eliminación
  console.log(chalk.gray('\n⏳ Eliminando documentos...\n'));

  let deletedCount = 0;
  let errorCount = 0;

  for (const item of selectedItems) {
    try {
      // Eliminar archivo físico
      const filePath = resolve(config.repoPath, item.filePath);
      await rm(filePath, { force: true });

      // Eliminar de documents.json
      const docIndex = documents.findIndex((d) => d.id === item.id);
      if (docIndex > -1) {
        documents.splice(docIndex, 1);
      }

      deletedCount++;
      console.log(chalk.green(`  ✓ Eliminado: ${item.title.substring(0, 50)}`));
    } catch (error) {
      errorCount++;
      console.log(chalk.red(`  ✗ Error: ${item.title.substring(0, 50)}`));
    }
  }

  // Guardar documents.json
  await saveDocuments(documents);

  // Guardar acción para UNDO
  preferences.saveLastAction('delete', {
    folder: selectedFolder,
    deletedDocs: selectedItems,
    timestamp: Date.now(),
  });

  console.log(chalk.green(`\n✅ Limpieza completada:`));
  console.log(`   ${chalk.green(`${deletedCount} eliminados`)}`);
  if (errorCount > 0) {
    console.log(`   ${chalk.red(`${errorCount} errores`)}`);
  }
  console.log(
    chalk.gray(`   Quedan ${documents.length} documentos en total\n`),
  );

  // Preguntar si limpiar carpetas vacías
  const { cleanEmpty } = await inquirer.prompt([
    {
      type: 'confirm',
      name: 'cleanEmpty',
      message: '¿Deseas eliminar carpetas vacías?',
      default: false,
    },
  ]);

  if (cleanEmpty) {
    console.log(chalk.gray('\n⏳ Verificando carpetas vacías...\n'));
    // Aquí implementaría la lógica para eliminar carpetas vacías
    console.log(chalk.yellow('   (Funcionalidad en desarrollo)\n'));
  }
}
