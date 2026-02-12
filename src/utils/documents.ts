import { readFile, writeFile } from 'fs/promises';
import { resolve } from 'path';
import chalk from 'chalk';
import { Document, DocumentsJson } from '../types/document.js';
import { config } from '../config/index.js';

const DOCUMENTS_FILENAME = 'documents.json';

export async function loadDocuments(): Promise<Document[]> {
  const filePath = resolve(config.repoPath, DOCUMENTS_FILENAME);

  try {
    const content = await readFile(filePath, 'utf-8');
    const data: DocumentsJson = JSON.parse(content);
    return data.documents || [];
  } catch (error) {
    return [];
  }
}

export async function saveDocuments(docs: Document[]): Promise<void> {
  const filePath = resolve(config.repoPath, DOCUMENTS_FILENAME);
  const data: DocumentsJson = { documents: docs };
  await writeFile(filePath, JSON.stringify(data, null, 2));
}

export function generateNextId(docs: Document[]): string {
  if (docs.length === 0) return '1';

  const numericIds = docs
    .map((d) => parseInt(d.id, 10))
    .filter((id) => !isNaN(id));

  if (numericIds.length === 0) return '1';

  const maxId = Math.max(...numericIds);
  return (maxId + 1).toString();
}

export function buildDownloadUrl(filePath: string): string {
  const encoded = encodeURIComponent(filePath).replace(/%2F/g, '/');
  return `${config.baseUrl}/${encoded}`;
}

export function findDocumentByPath(
  docs: Document[],
  filePath: string,
): Document | undefined {
  const url = buildDownloadUrl(filePath);
  return docs.find((d) => d.downloadUrl === url);
}

export function findDocumentByUrl(
  docs: Document[],
  url: string,
): Document | undefined {
  return docs.find((d) => d.downloadUrl === url);
}

export function removeDocumentById(docs: Document[], id: string): Document[] {
  return docs.filter((d) => d.id !== id);
}

export function removeDocumentByPath(
  docs: Document[],
  filePath: string,
): Document[] {
  const url = buildDownloadUrl(filePath);
  return docs.filter((d) => d.downloadUrl !== url);
}

export function updateDocumentPath(
  docs: Document[],
  oldPath: string,
  newPath: string,
): Document[] {
  const oldUrl = buildDownloadUrl(oldPath);

  return docs.map((doc) => {
    if (doc.downloadUrl === oldUrl) {
      return {
        ...doc,
        downloadUrl: buildDownloadUrl(newPath),
        path: newPath.includes('/')
          ? newPath.substring(0, newPath.lastIndexOf('/'))
          : undefined,
      };
    }
    return doc;
  });
}

export function getDocumentFilePath(doc: Document): string {
  const url = new URL(doc.downloadUrl);
  return decodeURIComponent(url.pathname.replace(/^\//, ''));
}

export function groupDocumentsByPath(
  docs: Document[],
): Map<string, Document[]> {
  const groups = new Map<string, Document[]>();

  for (const doc of docs) {
    const path = doc.path || '/';
    if (!groups.has(path)) {
      groups.set(path, []);
    }
    groups.get(path)!.push(doc);
  }

  return groups;
}

export async function addOrUpdateDocument(doc: Document): Promise<void> {
  const docs = await loadDocuments();
  const existingIndex = docs.findIndex((d) => d.id === doc.id);

  if (existingIndex >= 0) {
    docs[existingIndex] = doc;
  } else {
    docs.push(doc);
  }

  await saveDocuments(docs);
}
