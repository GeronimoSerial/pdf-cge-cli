export interface FileEntry {
  id: string;
  name: string;
  path: string;
  fullPath: string;
  extension: string;
  size: number;
  modifiedAt: Date;
  folder: string;
  hasMetadata: boolean;
  isExternal?: boolean;
}

export interface FolderEntry {
  name: string;
  path: string;
  fullPath: string;
  files: FileEntry[];
  subfolders: FolderEntry[];
  fileCount: number;
  isGitIgnored?: boolean;
}

export interface FileSystemState {
  root: FolderEntry;
  totalFiles: number;
  totalFolders: number;
  byExtension: Map<string, number>;
}

export interface SyncDiff {
  inFilesystemNotJson: FileEntry[];
  inJsonNotFilesystem: Array<{
    id: string;
    title: string;
    downloadUrl: string;
  }>;
  modified: Array<{
    file: FileEntry;
    document: any;
    differences: string[];
  }>;
}

export type FileStatus =
  | 'registered'
  | 'no-metadata'
  | 'not-registered'
  | 'orphan'
  | 'external';

export interface FileWithStatus extends FileEntry {
  status: FileStatus;
  document?: any;
}
