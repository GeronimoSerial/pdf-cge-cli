import chalk from 'chalk';
import Table from 'cli-table3';
import { loadDocuments } from '../utils/documents.js';
import { config } from '../config/index.js';

interface ListOptions {
  category?: string;
  path?: string;
}

export async function listCommand(options: ListOptions) {
  console.log(chalk.blue('\n📋 Listado de Documentos\n'));

  // Load documents
  const documents = await loadDocuments();

  // Filter by category if specified
  let filtered = documents;
  if (options.category) {
    filtered = documents.filter((d) => d.category === options.category);
    console.log(chalk.gray(`Filtrado por categoría: ${options.category}\n`));
  }

  // Filter by path if specified
  if (options.path) {
    const normalizedPath = options.path === '/' ? undefined : options.path;
    filtered = filtered.filter((d) => {
      if (normalizedPath) {
        return d.path === normalizedPath;
      }
      return !d.path || d.path === '/';
    });
    console.log(chalk.gray(`Filtrado por carpeta: ${options.path}\n`));
  }

  if (filtered.length === 0) {
    console.log(chalk.yellow('No se encontraron documentos'));

    if (documents.length === 0) {
      console.log(chalk.gray('\n💡 El repositorio está vacío.'));
      console.log(
        chalk.gray('   Usa "Subir nuevo documento" para agregar PDFs.\n'),
      );
    } else if (options.category || options.path) {
      console.log(
        chalk.gray(
          `\n📊 Total en el repositorio: ${documents.length} documentos`,
        ),
      );
      console.log(chalk.gray('   Prueba sin filtros para ver todos.\n'));
    }

    return;
  }

  // Create table
  const table = new Table({
    head: [
      chalk.bold.white('ID'),
      chalk.bold.white('Título'),
      chalk.bold.white('Tipo'),
      chalk.bold.white('Categoría'),
      chalk.bold.white('Ubicación'),
    ],
    colWidths: [6, 40, 12, 12, 20],
    wordWrap: true,
  });

  // Add rows
  filtered.forEach((doc) => {
    const location = doc.path || '(raíz)';
    table.push([
      doc.id,
      doc.title.substring(0, 37) + (doc.title.length > 37 ? '...' : ''),
      doc.type,
      doc.category,
      location.length > 17 ? location.substring(0, 17) + '...' : location,
    ]);
  });

  console.log(table.toString());

  // Summary
  console.log(chalk.gray(`\nTotal: ${filtered.length} documentos`));

  if (options.category || options.path) {
    console.log(chalk.gray(`(de ${documents.length} totales)`));
  }

  console.log(chalk.gray(`\n📁 Ruta del repositorio: ${config.repoPath}\n`));
}
