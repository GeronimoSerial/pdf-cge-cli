import { copyFile, writeFile, mkdir } from 'fs/promises';
import { resolve, dirname } from 'path';
import { existsSync } from 'fs';
import inquirer from 'inquirer';
import chalk from 'chalk';
import { preferences } from '../config/preferences.js';
import { loadDocuments, saveDocuments } from '../utils/documents.js';
import { config } from '../config/index.js';

export async function undoLastAction() {
  console.log(chalk.blue('\n↩️  Deshacer Última Acción\n'));

  const lastAction = preferences.getLastAction();

  if (!lastAction) {
    console.log(chalk.yellow('⚠️  No hay acciones para deshacer'));
    return;
  }

  const timeAgo = Math.round((Date.now() - lastAction.timestamp) / 60000);
  const timeText =
    timeAgo < 60
      ? `hace ${timeAgo} minutos`
      : `hace ${Math.round(timeAgo / 60)} horas`;

  console.log(chalk.cyan('Última acción:'));
  console.log(`  Tipo: ${lastAction.type}`);
  console.log(`  Hora: ${timeText}\n`);

  if (lastAction.type === 'upload') {
    await undoUpload(lastAction.data);
  } else if (lastAction.type === 'delete') {
    await undoDelete(lastAction.data);
  } else {
    console.log(chalk.yellow('⚠️  Tipo de acción no soportada para deshacer'));
  }

  // Limpiar acción después de deshacer
  preferences.clearLastAction();
}

async function undoUpload(data: any) {
  console.log(chalk.yellow('Se eliminará el documento subido:\n'));
  console.log(`  Archivo: ${chalk.white(data.filePath)}`);
  console.log(`  ID: ${chalk.white(data.documentId)}\n`);

  const { confirm } = await inquirer.prompt([
    {
      type: 'confirm',
      name: 'confirm',
      message: '¿Confirmar eliminación?',
      default: false,
    },
  ]);

  if (!confirm) {
    console.log(chalk.yellow('\n❌ Cancelado'));
    return;
  }

  try {
    // Eliminar archivo
    const filePath = resolve(config.repoPath, data.filePath);
    if (existsSync(filePath)) {
      await import('fs/promises').then((fs) => fs.rm(filePath));
    }

    // Restaurar documents.json
    const documents = await loadDocuments();
    const filtered = documents.filter((d) => d.id !== data.documentId);
    await saveDocuments(filtered);

    console.log(chalk.green('\n✅ Documento eliminado'));
    console.log(chalk.gray('   documents.json restaurado\n'));
  } catch (error) {
    console.error(chalk.red(`\n❌ Error: ${error.message}`));
  }
}

async function undoDelete(data: any) {
  console.log(chalk.yellow('Se restaurarán los documentos eliminados:\n'));
  console.log(`  Carpeta: ${chalk.white(data.folder)}`);
  console.log(`  Documentos: ${chalk.white(data.deletedDocs?.length || 0)}\n`);

  if (!data.deletedDocs || data.deletedDocs.length === 0) {
    console.log(
      chalk.red('❌ No hay información de documentos para restaurar'),
    );
    return;
  }

  // Mostrar lista
  data.deletedDocs.forEach((doc: any, i: number) => {
    console.log(`  ${i + 1}. ${doc.title}`);
  });

  console.log();

  const { confirm } = await inquirer.prompt([
    {
      type: 'confirm',
      name: 'confirm',
      message: '¿Restaurar estos documentos?',
      default: false,
    },
  ]);

  if (!confirm) {
    console.log(chalk.yellow('\n❌ Cancelado'));
    return;
  }

  console.log(chalk.gray('\n⏳ Restaurando documentos...\n'));

  // Nota: Para una restauración completa necesitaríamos:
  // 1. Backup de los archivos PDF antes de borrarlos
  // 2. O re-descargarlos desde algún lugar

  // Por ahora solo restauramos las entradas en documents.json
  // (los archivos físicos no pueden recuperarse sin backup)

  console.log(chalk.yellow('⚠️  Advertencia:'));
  console.log('   Solo se pueden restaurar las entradas en documents.json');
  console.log(
    '   Los archivos PDF deben recuperarse manualmente del historial de git\n',
  );

  const { confirm2 } = await inquirer.prompt([
    {
      type: 'confirm',
      name: 'confirm2',
      message: '¿Continuar de todos modos?',
      default: false,
    },
  ]);

  if (confirm2) {
    const documents = await loadDocuments();

    // Restaurar documentos
    for (const doc of data.deletedDocs) {
      documents.push(doc);
    }

    await saveDocuments(documents);

    console.log(
      chalk.green(
        `\n✅ ${data.deletedDocs.length} documento(s) restaurado(s) en documents.json`,
      ),
    );
    console.log(
      chalk.gray('   Recuerda recuperar los archivos PDF manualmente\n'),
    );
  }
}
