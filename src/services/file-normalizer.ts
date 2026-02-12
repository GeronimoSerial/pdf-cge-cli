import { existsSync } from 'fs';
import { resolve, normalize, sep } from 'path';

export function normalizeFilename(originalName: string): string {
  // Get extension
  const parts = originalName.split('.');
  const ext = parts.pop()?.toLowerCase() || 'pdf';
  const name = parts.join('.');

  // Apply normalization rules:
  // 1. Remove accents
  // 2. Replace spaces with underscores
  // 3. Remove special characters except - _ .
  // 4. Limit to 96 chars (leaving room for extension)

  const normalized = name
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '') // Remove accents
    .replace(/[^a-zA-Z0-9\s\-_]/g, '') // Keep only alphanumeric, spaces, -, _
    .trim()
    .replace(/\s+/g, '_') // Spaces to underscores
    .replace(/_+/g, '_') // Multiple underscores to single
    .substring(0, 96);

  return `${normalized}.${ext}`;
}

export function normalizePath(inputPath: string): string {
  // Normalize path separators and remove leading/trailing slashes
  let normalized = normalize(inputPath)
    .replace(/^[/\\]+/, '') // Remove leading slashes
    .replace(/[/\\]+$/, '') // Remove trailing slashes
    .replace(/\.{2,}/g, '') // Remove parent directory references for security
    .replace(/[^a-zA-Z0-9_\-\/\\]/g, '_') // Replace special chars with underscore
    .replace(/_+/g, '_'); // Multiple underscores to single

  return normalized;
}

export function buildFilePath(folderPath: string, filename: string): string {
  const normalizedFolder = normalizePath(folderPath);
  const normalizedFilename = normalizeFilename(filename);

  if (
    !normalizedFolder ||
    normalizedFolder === '.' ||
    normalizedFolder === '/'
  ) {
    return normalizedFilename;
  }

  return `${normalizedFolder}/${normalizedFilename}`;
}

export function getPathParts(fullPath: string): {
  folder: string;
  filename: string;
} {
  const normalized = normalize(fullPath);
  const lastSlash = normalized.lastIndexOf(sep);

  if (lastSlash === -1) {
    return { folder: '', filename: normalized };
  }

  return {
    folder: normalized.substring(0, lastSlash),
    filename: normalized.substring(lastSlash + 1),
  };
}

export function validateFolderName(name: string): {
  valid: boolean;
  error?: string;
} {
  if (!name.trim()) {
    return { valid: false, error: 'El nombre no puede estar vacío' };
  }

  if (name.includes('..')) {
    return { valid: false, error: 'El nombre no puede contener ".."' };
  }

  if (/[<>:"|?*]/.test(name)) {
    return { valid: false, error: 'El nombre contiene caracteres inválidos' };
  }

  return { valid: true };
}

export function validatePdf(filePath: string): {
  valid: boolean;
  error?: string;
} {
  const resolvedPath = resolve(filePath);

  if (!existsSync(resolvedPath)) {
    return { valid: false, error: `Archivo no encontrado: ${filePath}` };
  }

  if (!filePath.toLowerCase().endsWith('.pdf')) {
    return { valid: false, error: 'El archivo debe ser un PDF' };
  }

  return { valid: true };
}

export function sanitizeTitleForFilename(title: string): string {
  return title
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-zA-Z0-9\s\-_]/g, '')
    .trim()
    .replace(/\s+/g, '_')
    .substring(0, 80);
}
