export interface Document {
  id: string;
  title: string;
  description: string;
  category: 'normativas' | 'formularios' | 'guias' | 'licencias' | 'circulares';
  type:
    | 'ley'
    | 'resolución'
    | 'decreto'
    | 'circular'
    | 'disposición'
    | 'reglamento'
    | 'constitución'
    | 'instructivo'
    | 'formulario'
    | 'manual'
    | 'licencia especial';
  date: string;
  downloadUrl: string;
  path?: string; // Ruta relativa del archivo, ej: "temporales-2025/nominas"
}

export interface DocumentsJson {
  documents: Document[];
}
