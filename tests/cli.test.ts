import { describe, it, expect } from 'vitest';
import {
  normalizeFilename,
  validatePdf,
} from '../src/services/file-normalizer';
import { generateNextId } from '../src/utils/documents';

describe('File Normalizer', () => {
  describe('normalizeFilename', () => {
    it('reemplaza espacios con guiones bajos', () => {
      expect(normalizeFilename('mi archivo.pdf')).toBe('mi_archivo.pdf');
    });

    it('elimina acentos', () => {
      expect(normalizeFilename('resolución.pdf')).toBe('resolucion.pdf');
      expect(normalizeFilename('constitución.pdf')).toBe('constitucion.pdf');
    });

    it('elimina caracteres especiales', () => {
      expect(normalizeFilename('file@#$%.pdf')).toBe('file.pdf');
    });

    it('limita a 100 caracteres', () => {
      const longName = 'a'.repeat(150) + '.pdf';
      expect(normalizeFilename(longName).length).toBeLessThanOrEqual(100);
    });

    it('mantiene caracteres válidos', () => {
      expect(normalizeFilename('Resolucion_123-2024.pdf')).toBe(
        'Resolucion_123-2024.pdf',
      );
    });
  });

  describe('validatePdf', () => {
    it('rechaza archivos inexistentes', () => {
      const result = validatePdf('/non/existent/file.pdf');
      expect(result.valid).toBe(false);
      expect(result.error).toContain('no encontrado');
    });

    it('rechaza archivos que no son PDF', () => {
      // Crear archivo temporal para que pase la validación de existencia
      const fs = require('fs');
      const tmpFile = '/tmp/test-document.txt';
      fs.writeFileSync(tmpFile, 'test');

      const result = validatePdf(tmpFile);
      expect(result.valid).toBe(false);
      expect(result.error).toContain('PDF');

      fs.unlinkSync(tmpFile);
    });
  });
});

describe('Documents Utils', () => {
  describe('generateNextId', () => {
    it('retorna 1 para array vacío', () => {
      expect(generateNextId([])).toBe('1');
    });

    it('retorna siguiente ID consecutivo', () => {
      const docs = [
        {
          id: '1',
          title: 'Test 1',
          description: '',
          category: 'normativas' as const,
          type: 'ley' as const,
          date: '01/01/2024',
          downloadUrl: '',
        },
        {
          id: '5',
          title: 'Test 5',
          description: '',
          category: 'normativas' as const,
          type: 'ley' as const,
          date: '01/01/2024',
          downloadUrl: '',
        },
      ];
      expect(generateNextId(docs)).toBe('6');
    });

    it('maneja IDs no numéricos', () => {
      const docs = [
        {
          id: 'abc',
          title: 'Test',
          description: '',
          category: 'normativas' as const,
          type: 'ley' as const,
          date: '01/01/2024',
          downloadUrl: '',
        },
      ];
      expect(generateNextId(docs)).toBe('1');
    });
  });
});
