import { GoogleGenerativeAI } from '@google/generative-ai';
import { config, validateConfig } from '../config/index.js';

export interface MetadataSuggestion {
  title: string;
  description: string;
  suggestedType: string;
  confidence: number;
}

export class GeminiService {
  private client: GoogleGenerativeAI;

  constructor() {
    validateConfig();
    this.client = new GoogleGenerativeAI(config.geminiApiKey);
  }

  async suggestMetadata(
    filename: string,
    userTitle: string,
  ): Promise<MetadataSuggestion> {
    const model = this.client.getGenerativeModel({ model: 'gemini-1.5-flash' });

    const prompt = `
Eres un asistente del Consejo General de Educación de Corrientes, Argentina.
Basándote en el nombre del archivo y el título inicial proporcionado, mejora el título y genera una descripción breve.

Nombre del archivo: "${filename}"
Título inicial: "${userTitle}"

Responde SOLO con este JSON válido (sin markdown, sin backticks):
{
  "title": "Título formal y completo del documento educativo",
  "description": "Descripción de máximo 2 oraciones sobre el contenido del documento",
  "suggestedType": "Sugerencia de tipo: ley, resolución, decreto, circular, disposición, reglamento, constitución, instructivo, formulario, manual",
  "confidence": 0.95
}

El título debe ser profesional y formal, apropiado para un documento oficial de educación.
La descripción debe ser informativa pero concisa.
`;

    try {
      const result = await model.generateContent(prompt);
      const response = await result.response.text();

      // Clean up JSON response
      let cleanJson = response
        .replace(/```json\s?/g, '')
        .replace(/```\s?/g, '')
        .trim();

      const parsed = JSON.parse(cleanJson);

      return {
        title: parsed.title || userTitle,
        description: parsed.description || `Documento: ${userTitle}`,
        suggestedType: parsed.suggestedType || 'resolución',
        confidence: parsed.confidence || 0.5,
      };
    } catch (error) {
      console.warn(
        '⚠️  No se pudo obtener sugerencia de Gemini:',
        error.message,
      );

      // Fallback
      return {
        title: userTitle,
        description: `Documento oficial: ${userTitle}`,
        suggestedType: 'resolución',
        confidence: 0,
      };
    }
  }

  async suggestMetadataWithRetry(
    filename: string,
    userTitle: string,
    maxRetries = 3,
  ): Promise<MetadataSuggestion> {
    for (let i = 0; i < maxRetries; i++) {
      try {
        return await this.suggestMetadata(filename, userTitle);
      } catch (error) {
        if (i === maxRetries - 1) {
          console.warn(
            '⚠️  Usando valores por defecto después de',
            maxRetries,
            'intentos',
          );
          return {
            title: userTitle,
            description: `Documento oficial: ${userTitle}`,
            suggestedType: 'resolución',
            confidence: 0,
          };
        }
        // Exponential backoff
        await new Promise((r) => setTimeout(r, Math.pow(2, i) * 1000));
      }
    }

    throw new Error('Max retries reached');
  }
}
