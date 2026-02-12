import { createInterface } from 'readline';
import chalk from 'chalk';
import { stdin, stdout } from 'process';

/**
 * Editor de texto interactivo estilo línea de comandos con navegación
 * Permite editar texto posicionando el cursor en cualquier caracter
 */
export async function interactiveEditor(
  initialText: string,
  label: string,
): Promise<string> {
  return new Promise((resolve) => {
    let text = initialText;
    let cursorPos = text.length; // Cursor al final inicialmente
    let isDone = false;

    // Guardar estado original de la terminal
    const originalRawMode = stdin.isRaw;

    // Configurar stdin para leer teclas individuales
    stdin.setRawMode(true);
    stdin.resume();
    stdin.setEncoding('utf8');

    // Renderizar la línea actual
    const render = () => {
      // Limpiar línea y volver al inicio
      stdout.write('\r\x1b[K');

      // Mostrar label
      stdout.write(`${chalk.cyan(label)}: `);

      // Mostrar texto con cursor
      for (let i = 0; i <= text.length; i++) {
        if (i === cursorPos) {
          // Posición del cursor - mostrar caracter invertido o cursor
          if (i < text.length) {
            stdout.write(chalk.inverse(text[i]));
          } else {
            stdout.write(chalk.inverse(' '));
          }
        } else if (i < text.length) {
          stdout.write(text[i]);
        }
      }

      // Instrucciones
      stdout.write(
        chalk.gray('  [←→ mover | Enter guardar | Ctrl+C cancelar]'),
      );
    };

    // Manejar input de teclas
    const onKeyPress = (str: string, key: any) => {
      if (isDone) return;

      // Ctrl+C o Escape - cancelar
      if ((key.ctrl && key.name === 'c') || key.name === 'escape') {
        isDone = true;
        stdin.setRawMode(false);
        stdin.pause();
        stdin.removeListener('keypress', onKeyPress);
        stdout.write('\n');
        resolve(initialText); // Retornar texto original si cancela
        return;
      }

      // Enter - guardar
      if (key.name === 'return' || key.name === 'enter') {
        isDone = true;
        stdin.setRawMode(false);
        stdin.pause();
        stdin.removeListener('keypress', onKeyPress);
        stdout.write('\n');
        resolve(text);
        return;
      }

      // Flecha izquierda
      if (key.name === 'left') {
        if (cursorPos > 0) {
          cursorPos--;
        }
        render();
        return;
      }

      // Flecha derecha
      if (key.name === 'right') {
        if (cursorPos < text.length) {
          cursorPos++;
        }
        render();
        return;
      }

      // Home - ir al inicio
      if (key.name === 'home') {
        cursorPos = 0;
        render();
        return;
      }

      // End - ir al final
      if (key.name === 'end') {
        cursorPos = text.length;
        render();
        return;
      }

      // Backspace - borrar caracter antes del cursor
      if (key.name === 'backspace') {
        if (cursorPos > 0) {
          text = text.slice(0, cursorPos - 1) + text.slice(cursorPos);
          cursorPos--;
        }
        render();
        return;
      }

      // Delete - borrar caracter en el cursor
      if (key.name === 'delete') {
        if (cursorPos < text.length) {
          text = text.slice(0, cursorPos) + text.slice(cursorPos + 1);
        }
        render();
        return;
      }

      // Caracteres imprimibles
      if (str && str.length === 1 && str.charCodeAt(0) >= 32) {
        text = text.slice(0, cursorPos) + str + text.slice(cursorPos);
        cursorPos++;
        render();
        return;
      }
    };

    // Iniciar
    stdin.on('keypress', onKeyPress);
    render();
  });
}

/**
 * Editor multi-línea para descripciones
 */
export async function interactiveMultilineEditor(
  initialText: string,
  label: string,
): Promise<string> {
  // Para el modo multi-línea, usar un enfoque más simple
  // que abra nano/vim o use readline básico

  const { createInterface } = await import('readline');

  console.log(chalk.cyan(`\n${label}:`));
  console.log(
    chalk.gray('Edita el texto. Presiona Ctrl+D en línea vacía para terminar.'),
  );
  console.log(chalk.gray('O presiona Enter dos veces para terminar.\n'));

  const rl = createInterface({
    input: stdin,
    output: stdout,
  });

  let lines: string[] = initialText.split('\n');
  let currentLine = 0;

  console.log(chalk.yellow('Texto actual (edita línea por línea):'));
  console.log(chalk.gray('----------------------------------------'));

  for (let i = 0; i < lines.length; i++) {
    console.log(`${chalk.gray(`${i + 1}:`)} ${lines[i]}`);
  }

  console.log(chalk.gray('----------------------------------------'));
  console.log(chalk.gray('Ingresa nuevas líneas (vacío para terminar):\n'));

  return new Promise((resolve) => {
    const newLines: string[] = [];
    let emptyCount = 0;

    rl.on('line', (line) => {
      if (line === '') {
        emptyCount++;
        if (emptyCount >= 2 || newLines.length === 0) {
          rl.close();
          resolve(newLines.length > 0 ? newLines.join('\n') : initialText);
        }
      } else {
        emptyCount = 0;
        newLines.push(line);
      }
    });

    rl.on('close', () => {
      resolve(newLines.length > 0 ? newLines.join('\n') : initialText);
    });
  });
}
