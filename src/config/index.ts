import dotenv from 'dotenv';
import { existsSync, statSync } from 'fs';
import { resolve, join } from 'path';

// Try to load .env from current directory or parent
const envPaths = ['.env', '../.env', '../../.env'];
for (const envPath of envPaths) {
  const fullPath = resolve(process.cwd(), envPath);
  if (existsSync(fullPath)) {
    dotenv.config({ path: fullPath });
    break;
  }
}

// Auto-detect repository path
function detectRepoPath(): string {
  // If PDF_CGE_REPO_PATH is set, use it
  if (process.env.PDF_CGE_REPO_PATH) {
    return process.env.PDF_CGE_REPO_PATH;
  }

  // Check if documents.json exists in current directory
  if (existsSync(resolve(process.cwd(), 'documents.json'))) {
    return process.cwd();
  }

  // Check common locations
  const possiblePaths = [
    './',
    '../',
    '../../',
    '/home/gero/Documentos/Github/Pagina-CGE',
    process.cwd(),
  ];

  for (const p of possiblePaths) {
    const resolved = resolve(p);
    const docPath = join(resolved, 'documents.json');
    if (existsSync(docPath)) {
      const stats = statSync(docPath);
      if (stats.isFile()) {
        return resolved;
      }
    }
  }

  // Default to current directory
  return process.cwd();
}

export const config = {
  geminiApiKey: process.env.GEMINI_API_KEY || '',
  repoPath: detectRepoPath(),
  baseUrl:
    process.env.PDF_CGE_BASE_URL ||
    'https://consejogeneralctes.github.io/pdf-cge',
};

// Validate required config
export function validateConfig(): void {
  if (!config.geminiApiKey) {
    console.error('❌ Error: GEMINI_API_KEY no configurada');
    console.error('   Crea un archivo .env con: GEMINI_API_KEY=tu_api_key');
    process.exit(1);
  }
}

// Show current configuration
export function showConfig(): void {
  console.log('\n⚙️  Configuración actual:');
  console.log(`   Ruta del repositorio: ${config.repoPath}`);
  console.log(`   URL base: ${config.baseUrl}`);
  console.log(
    `   API Key Gemini: ${config.geminiApiKey ? '✓ Configurada' : '✗ No configurada'}`,
  );
}
