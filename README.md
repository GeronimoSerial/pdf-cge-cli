# PDF CGE CLI

CLI para gestionar documentos PDF en el repositorio `consejogeneralctes/pdf-cge`. Automatiza el proceso de subir PDFs, generar metadata con Google Gemini Flash y mantener sincronizado el archivo `documents.json`.

## Características

- ✨ **Metadata automática**: Usa Google Gemini Flash para sugerir títulos y descripciones
- 📝 **Interactivo**: Permite editar la metadata antes de confirmar
- 🔄 **Sincronización**: Detecta PDFs nuevos y entradas huérfanas en documents.json
- 📋 **Listado**: Muestra todos los documentos con filtros por categoría
- 🔀 **Git integrado**: Prepara commits automáticamente con confirmación de push
- 🏃 **Dry-run**: Simula operaciones sin hacer cambios

## Instalación

```bash
# Clonar o entrar al repositorio pdf-cge
cd pdf-cge

# Copiar el CLI al repositorio
cp -r /ruta/al/pdf-cge-cli .
cd pdf-cge-cli

# Instalar dependencias
npm install

# Compilar TypeScript
npm run build

# Opcional: Instalar globalmente
npm link
```

## Configuración

1. Crea un archivo `.env` basado en el ejemplo:

```bash
cp .env.example .env
```

2. Edita `.env` y agrega tu API key de Google Gemini:

```bash
GEMINI_API_KEY=tu_api_key_aqui
```

> **Obtener API Key**: Visita https://aistudio.google.com/app/apikey

## Uso

### Subir un nuevo PDF

```bash
# Básico
pdf-cge upload ./documento.pdf

# Con categoría específica
pdf-cge upload ./documento.pdf --category normativas

# Con fecha específica
pdf-cge upload ./documento.pdf --date "15/03/2024"

# Con commit automático (pregunta antes de push)
pdf-cge upload ./documento.pdf --commit

# Simular sin hacer cambios
pdf-cge upload ./documento.pdf --dry-run
```

**Flujo interactivo:**

1. Ingresa el título inicial
2. Gemini sugiere mejoras
3. Opción de editar la metadata
4. Selecciona categoría
5. Ingresa fecha
6. Confirma para guardar

### Sincronizar documents.json

```bash
# Detecta PDFs sin entrada y entradas huérfanas
pdf-cge sync

# Simular sin cambios
pdf-cge sync --dry-run
```

**Acciones disponibles:**

- Procesar nuevos PDFs con metadata automática
- Eliminar o revisar entradas huérfanas
- Editar metadata antes de confirmar

### Listar documentos

```bash
# Todos los documentos
pdf-cge list

# Filtrar por categoría
pdf-cge list --category normativas
pdf-cge list --category formularios
pdf-cge list --category guias
pdf-cge list --category licencias
pdf-cge list --category circulares
```

## Estructura de Documentos

El archivo `documents.json` sigue esta estructura:

```json
{
  "documents": [
    {
      "id": "1",
      "title": "Título del documento",
      "description": "Descripción breve",
      "category": "normativas",
      "type": "resolución",
      "date": "15/03/2024",
      "downloadUrl": "https://consejogeneralctes.github.io/pdf-cge/documento.pdf"
    }
  ]
}
```

### Categorías

- `normativas` - Leyes, resoluciones, decretos, etc.
- `formularios` - Formularios oficiales
- `guias` - Guías e instructivos
- `licencias` - Documentos relacionados con licencias
- `circulares` - Circulares oficiales

### Tipos

- `ley`
- `resolución`
- `decreto`
- `circular`
- `disposición`
- `reglamento`
- `constitución`
- `instructivo`
- `formulario`
- `manual`
- `licencia especial`

## Desarrollo

```bash
# Modo desarrollo (con tsx)
npm run dev -- upload ./test.pdf

# Compilar
npm run build

# Ejecutar compilado
npm start -- upload ./test.pdf

# Lint
npm run lint
```

## Solución de Problemas

### Error: GEMINI_API_KEY no configurada

Asegúrate de crear el archivo `.env` con tu API key:

```bash
echo "GEMINI_API_KEY=tu_api_key" > .env
```

### Error: No es un repositorio git

El comando `--commit` requiere que el directorio sea un repositorio git. Inicializa uno:

```bash
git init
git remote add origin https://github.com/consejogeneralctes/pdf-cge.git
```

### Error: Archivo no encontrado

Asegúrate de que la ruta al PDF sea correcta:

```bash
pdf-cge upload ./ruta/correcta/al/archivo.pdf
```

## Licencia

MIT
