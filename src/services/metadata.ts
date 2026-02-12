import { FileEntry } from '../types/filesystem.js';
import { Document } from '../types/document.js';
import { buildDownloadUrl } from '../utils/documents.js';
import { GeminiService } from './gemini.js';

export interface ExtractedMetadata {
  title: string;
  description: string;
  type: string;
  category?: string;
  date?: string;
  confidence: number;
}

export class MetadataService {
  private gemini: GeminiService;

  constructor() {
    this.gemini = new GeminiService();
  }

  /**
   * Extraer metadata básica del nombre de archivo (Opción B)
   */
  extractFromFilename(filename: string): ExtractedMetadata {
    // Quitar extensión
    const nameWithoutExt = filename.replace(/\.[^/.]+$/, '');

    // Reemplazar guiones y guiones bajos con espacios
    const normalized = nameWithoutExt
      .replace(/[_-]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();

    // Capitalizar primera letra de cada palabra
    const title = normalized
      .split(' ')
      .map((word) => word.charAt(0).toUpperCase() + word.slice(1).toLowerCase())
      .join(' ');

    // Detectar tipo desde palabras clave en el nombre
    const lower = filename.toLowerCase();
    let type = 'documento';

    if (lower.includes('ley')) type = 'ley';
    else if (lower.includes('resolucion') || lower.includes('resolución'))
      type = 'resolución';
    else if (lower.includes('decreto')) type = 'decreto';
    else if (lower.includes('circular')) type = 'circular';
    else if (lower.includes('formulario')) type = 'formulario';
    else if (lower.includes('instructivo')) type = 'instructivo';
    else if (lower.includes('reglamento')) type = 'reglamento';
    else if (lower.includes('manual')) type = 'manual';

    return {
      title,
      description: `Documento: ${title}`,
      type,
      confidence: 0.3,
    };
  }

  /**
   * Generar metadata mínima para un archivo (Opción B)
   */
  generateMinimalMetadata(file: FileEntry, id: string): Document {
    const extracted = this.extractFromFilename(file.name);
    const folderCategory = this.suggestCategoryFromPath(file.folder);

    return {
      id,
      title: extracted.title,
      description: extracted.description,
      category: folderCategory || 'normativas',
      type: extracted.type as any,
      date: new Date().toLocaleDateString('es-AR'),
      downloadUrl: buildDownloadUrl(file.path),
      path: file.folder === '/' ? undefined : file.folder,
    };
  }

  /**
   * Enriquecer metadata con Gemini
   */
  async enrichWithGemini(
    file: FileEntry,
    currentMetadata?: Document,
  ): Promise<Document> {
    const suggestion = await this.gemini.suggestMetadata(
      file.name,
      currentMetadata?.title || file.name,
    );

    return {
      id: currentMetadata?.id || '',
      title: suggestion.title,
      description: suggestion.description,
      category:
        currentMetadata?.category ||
        this.suggestCategoryFromPath(file.folder) ||
        'normativas',
      type: suggestion.suggestedType as any,
      date: currentMetadata?.date || new Date().toLocaleDateString('es-AR'),
      downloadUrl: buildDownloadUrl(file.path),
      path: file.folder === '/' ? undefined : file.folder,
    };
  }

  /**
   * Sugerir categoría desde la ruta de la carpeta
   */
  suggestCategoryFromPath(
    folderPath: string,
  ):
    | 'normativas'
    | 'formularios'
    | 'guias'
    | 'licencias'
    | 'circulares'
    | undefined {
    if (!folderPath || folderPath === '/') return undefined;

    const lower = folderPath.toLowerCase();

    if (lower.includes('normativa')) return 'normativas';
    if (lower.includes('formulario')) return 'formularios';
    if (lower.includes('guia') || lower.includes('guía')) return 'guias';
    if (lower.includes('licencia')) return 'licencias';
    if (lower.includes('circular')) return 'circulares';

    return undefined;
  }

  /**
   * Detectar si es un archivo temporal
   */
  isTemporary(file: FileEntry): boolean {
    return (
      file.folder.toLowerCase().includes('temporal') ||
      file.name.toLowerCase().includes('temporal')
    );
  }

  /**
   * Extraer año desde nombre de archivo o carpeta
   */
  extractYear(file: FileEntry): string | undefined {
    // Buscar año en nombre de archivo (4 dígitos)
    const yearMatch = file.name.match(/\b(20\d{2})\b/);
    if (yearMatch) return yearMatch[1];

    // Buscar en ruta de carpeta
    const folderYearMatch = file.folder.match(/\b(20\d{2})\b/);
    if (folderYearMatch) return folderYearMatch[1];

    return undefined;
  }
}
