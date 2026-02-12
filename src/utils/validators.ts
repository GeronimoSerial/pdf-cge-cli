import { Document } from '../types/document.js';

const VALID_CATEGORIES = [
  'normativas',
  'formularios',
  'guias',
  'licencias',
  'circulares',
];
const VALID_TYPES = [
  'ley',
  'resolución',
  'decreto',
  'circular',
  'disposición',
  'reglamento',
  'constitución',
  'instructivo',
  'formulario',
  'manual',
  'licencia especial',
];

export function validateDocument(doc: Partial<Document>): string[] {
  const errors: string[] = [];

  if (!doc.title || doc.title.length < 3) {
    errors.push('Título inválido (mínimo 3 caracteres)');
  }

  if (!doc.description || doc.description.length < 10) {
    errors.push('Descripción inválida (mínimo 10 caracteres)');
  }

  if (doc.category && !VALID_CATEGORIES.includes(doc.category)) {
    errors.push(`Categoría inválida: ${doc.category}`);
  }

  if (doc.type && !VALID_TYPES.includes(doc.type)) {
    errors.push(`Tipo inválido: ${doc.type}`);
  }

  // Date format validation (optional, allows various formats)
  if (doc.date && !isValidDate(doc.date)) {
    errors.push('Formato de fecha inválido (use DD/MM/YYYY)');
  }

  return errors;
}

function isValidDate(dateStr: string): boolean {
  // Accept DD/MM/YYYY or YYYY
  const ddmmyyyy = /^\d{2}\/\d{2}\/\d{4}$/;
  const yyyy = /^\d{4}$/;

  if (ddmmyyyy.test(dateStr)) {
    const [day, month, year] = dateStr.split('/').map(Number);
    const date = new Date(year, month - 1, day);
    return date.getDate() === day && date.getMonth() === month - 1;
  }

  if (yyyy.test(dateStr)) {
    const year = parseInt(dateStr, 10);
    return year >= 1900 && year <= 2100;
  }

  return false;
}

export function formatDate(dateStr: string): string {
  // If already in DD/MM/YYYY, return as-is
  if (/^\d{2}\/\d{2}\/\d{4}$/.test(dateStr)) {
    return dateStr;
  }

  // If just year, return as-is
  if (/^\d{4}$/.test(dateStr)) {
    return dateStr;
  }

  // Try to parse and format
  const date = new Date(dateStr);
  if (!isNaN(date.getTime())) {
    const day = String(date.getDate()).padStart(2, '0');
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const year = date.getFullYear();
    return `${day}/${month}/${year}`;
  }

  return dateStr;
}
