import {
  readdir,
  stat,
  copyFile,
  rename,
  mkdir,
  rmdir,
  unlink,
} from 'fs/promises';
import { resolve, join, relative, extname, basename, dirname } from 'path';
import { existsSync } from 'fs';
import { createHash } from 'crypto';
import { config } from '../config/index.js';
import {
  FileEntry,
  FolderEntry,
  FileSystemState,
  SyncDiff,
} from '../types/filesystem.js';
import { loadDocuments } from '../utils/documents.js';

function generateFileId(filePath: string): string {
  return createHash('md5').update(filePath).digest('hex').substring(0, 8);
}

export class FilesystemService {
  private repoPath: string;

  constructor() {
    this.repoPath = config.repoPath;
  }

  /**
   * Escanear el repositorio completo recursivamente
   */
  async scanRepository(): Promise<FileSystemState> {
    const root = await this.scanFolder(this.repoPath, '');

    // Contar totales
    const countFiles = (folder: FolderEntry): number => {
      let count = folder.files.length;
      for (const sub of folder.subfolders) {
        count += countFiles(sub);
      }
      return count;
    };

    const countFolders = (folder: FolderEntry): number => {
      let count = folder.subfolders.length;
      for (const sub of folder.subfolders) {
        count += countFolders(sub);
      }
      return count;
    };

    const countByExtension = (
      folder: FolderEntry,
      map: Map<string, number>,
    ): void => {
      for (const file of folder.files) {
        const ext = file.extension.toLowerCase();
        map.set(ext, (map.get(ext) || 0) + 1);
      }
      for (const sub of folder.subfolders) {
        countByExtension(sub, map);
      }
    };

    const byExtension = new Map<string, number>();
    countByExtension(root, byExtension);

    return {
      root,
      totalFiles: countFiles(root),
      totalFolders: countFolders(root),
      byExtension,
    };
  }

  /**
   * Escanear una carpeta específica
   */
  private async scanFolder(
    fullPath: string,
    relativePath: string,
  ): Promise<FolderEntry> {
    const name = relativePath === '' ? '(raíz)' : basename(relativePath);
    const folder: FolderEntry = {
      name,
      path: relativePath || '/',
      fullPath,
      files: [],
      subfolders: [],
      fileCount: 0,
    };

    try {
      const entries = await readdir(fullPath, { withFileTypes: true });

      // Cargar documents.json para verificar metadata
      const documents = await loadDocuments();
      const docPaths = new Set(
        documents
          .map((d) => {
            try {
              // Extraer path relativo de la URL
              const url = new URL(d.downloadUrl);
              const path = decodeURIComponent(url.pathname.replace(/^\//, ''));
              // Quitar el prefijo pdf-cge/ si existe (para que coincida con el filesystem)
              return path.replace(/^pdf-cge\//, '');
            } catch {
              // URL inválida, ignorar
              return null;
            }
          })
          .filter((path): path is string => path !== null),
      );

      for (const entry of entries) {
        const entryFullPath = join(fullPath, entry.name);
        const entryRelPath = relativePath
          ? `${relativePath}/${entry.name}`
          : entry.name;

        if (entry.isDirectory()) {
          // Ignorar .git y node_modules
          if (entry.name === '.git' || entry.name === 'node_modules') {
            continue;
          }

          const subfolder = await this.scanFolder(entryFullPath, entryRelPath);
          folder.subfolders.push(subfolder);
        } else if (entry.isFile()) {
          const file = await this.createFileEntry(
            entry.name,
            entryRelPath,
            entryFullPath,
            docPaths,
          );
          folder.files.push(file);
        }
      }

      // Calcular fileCount recursivo
      folder.fileCount = folder.files.length;
      for (const sub of folder.subfolders) {
        folder.fileCount += sub.fileCount;
      }
    } catch (error: any) {
      console.warn(`No se pudo leer carpeta: ${fullPath}`);
      console.warn(`  Error: ${error.message}`);
    }

    return folder;
  }

  /**
   * Crear entrada de archivo
   */
  private async createFileEntry(
    name: string,
    relativePath: string,
    fullPath: string,
    docPaths: Set<string>,
  ): Promise<FileEntry> {
    const stats = await stat(fullPath);

    return {
      id: generateFileId(relativePath),
      name,
      path: relativePath,
      fullPath,
      extension: extname(name).toLowerCase(),
      size: stats.size,
      modifiedAt: stats.mtime,
      folder: dirname(relativePath) || '/',
      hasMetadata: docPaths.has(relativePath),
    };
  }

  /**
   * Obtener un archivo específico por path
   */
  async getFile(relativePath: string): Promise<FileEntry | null> {
    const fullPath = resolve(this.repoPath, relativePath);

    if (!existsSync(fullPath)) {
      return null;
    }

    const documents = await loadDocuments();
    const docPaths = new Set(
      documents.map((d) => {
        const url = new URL(d.downloadUrl);
        return decodeURIComponent(url.pathname.replace(/^\//, ''));
      }),
    );

    const stats = await stat(fullPath);
    if (!stats.isFile()) {
      return null;
    }

    return this.createFileEntry(
      basename(relativePath),
      relativePath,
      fullPath,
      docPaths,
    );
  }

  /**
   * Copiar archivo al repositorio
   */
  async copyFile(
    sourcePath: string,
    destRelativePath: string,
  ): Promise<FileEntry> {
    const destFullPath = resolve(this.repoPath, destRelativePath);
    const destDir = dirname(destFullPath);

    // Crear directorio si no existe
    if (!existsSync(destDir)) {
      await mkdir(destDir, { recursive: true });
    }

    await copyFile(sourcePath, destFullPath);

    return this.getFile(destRelativePath) as Promise<FileEntry>;
  }

  /**
   * Mover archivo dentro del repositorio
   */
  async moveFile(
    sourceRelPath: string,
    destRelPath: string,
  ): Promise<FileEntry> {
    const sourceFullPath = resolve(this.repoPath, sourceRelPath);
    const destFullPath = resolve(this.repoPath, destRelPath);
    const destDir = dirname(destFullPath);

    if (!existsSync(sourceFullPath)) {
      throw new Error(`Archivo origen no existe: ${sourceRelPath}`);
    }

    // Crear directorio destino si no existe
    if (!existsSync(destDir)) {
      await mkdir(destDir, { recursive: true });
    }

    await rename(sourceFullPath, destFullPath);

    return this.getFile(destRelPath) as Promise<FileEntry>;
  }

  /**
   * Eliminar archivo
   */
  async deleteFile(relativePath: string): Promise<void> {
    const fullPath = resolve(this.repoPath, relativePath);

    if (!existsSync(fullPath)) {
      throw new Error(`Archivo no existe: ${relativePath}`);
    }

    await unlink(fullPath);
  }

  /**
   * Renombrar archivo
   */
  async renameFile(relativePath: string, newName: string): Promise<FileEntry> {
    const dir = dirname(relativePath);
    const newPath = dir === '.' ? newName : `${dir}/${newName}`;

    return this.moveFile(relativePath, newPath);
  }

  /**
   * Crear carpeta
   */
  async createFolder(relativePath: string): Promise<void> {
    const fullPath = resolve(this.repoPath, relativePath);
    await mkdir(fullPath, { recursive: true });
  }

  /**
   * Eliminar carpeta
   */
  async deleteFolder(
    relativePath: string,
    recursive: boolean = false,
  ): Promise<void> {
    const fullPath = resolve(this.repoPath, relativePath);

    if (!existsSync(fullPath)) {
      throw new Error(`Carpeta no existe: ${relativePath}`);
    }

    await rmdir(fullPath, { recursive });
  }

  /**
   * Comparar filesystem con documents.json
   */
  async compareWithJson(): Promise<SyncDiff> {
    const documents = await loadDocuments();
    const state = await this.scanRepository();

    const allFiles = this.flattenFiles(state.root);
    const docMap = new Map(
      documents
        .map((d) => {
          try {
            const url = new URL(d.downloadUrl);
            const path = decodeURIComponent(url.pathname.replace(/^\//, ''));
            // Quitar el prefijo pdf-cge/ si existe
            return [path.replace(/^pdf-cge\//, ''), d];
          } catch {
            return null;
          }
        })
        .filter((entry): entry is [string, any] => entry !== null),
    );

    const inFilesystemNotJson: FileEntry[] = [];
    const inJsonNotFilesystem: Array<{
      id: string;
      title: string;
      downloadUrl: string;
    }> = [];
    const modified: Array<{
      file: FileEntry;
      document: any;
      differences: string[];
    }> = [];

    // Archivos en FS pero no en JSON
    for (const file of allFiles) {
      if (!docMap.has(file.path)) {
        inFilesystemNotJson.push(file);
      }
    }

    // Documentos en JSON pero no en FS (o externos)
    for (const doc of documents) {
      let path: string;
      try {
        const url = new URL(doc.downloadUrl);
        path = decodeURIComponent(url.pathname.replace(/^\//, ''));
        path = path.replace(/^pdf-cge\//, '');

        // Verificar si es URL externa
        const isExternal =
          !url.hostname.includes('github.io') &&
          !url.hostname.includes('localhost');

        if (!isExternal && !allFiles.find((f) => f.path === path)) {
          inJsonNotFilesystem.push({
            id: doc.id,
            title: doc.title,
            downloadUrl: doc.downloadUrl,
          });
        }
      } catch {
        // URL inválida, ignorar
      }
    }

    return {
      inFilesystemNotJson,
      inJsonNotFilesystem,
      modified,
    };
  }

  /**
   * Aplanar lista de archivos desde el árbol
   */
  private flattenFiles(folder: FolderEntry): FileEntry[] {
    const files = [...folder.files];
    for (const sub of folder.subfolders) {
      files.push(...this.flattenFiles(sub));
    }
    return files;
  }

  /**
   * Buscar archivos por extensión
   */
  async findByExtension(ext: string): Promise<FileEntry[]> {
    const state = await this.scanRepository();
    const allFiles = this.flattenFiles(state.root);
    return allFiles.filter(
      (f) => f.extension.toLowerCase() === ext.toLowerCase(),
    );
  }
}
