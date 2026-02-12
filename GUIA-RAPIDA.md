# PDF CGE CLI - Guía Rápida

## Instalación

```bash
cd pdf-cge-cli
./install.sh
```

## Configuración

Editar `.env`:

```bash
GEMINI_API_KEY=tu_api_key_aqui
```

## Comandos

### Subir PDF

```bash
# Básico
pdf-cge upload ./documento.pdf

# Con commit automático
pdf-cge upload ./documento.pdf --commit

# Simular (sin hacer cambios)
pdf-cge upload ./documento.pdf --dry-run
```

### Sincronizar

```bash
# Detectar PDFs nuevos y huérfanos
pdf-cge sync

# Simular
pdf-cge sync --dry-run
```

### Listar

```bash
# Todos
pdf-cge list

# Por categoría
pdf-cge list --category normativas
pdf-cge list --category formularios
pdf-cge list --category guias
pdf-cge list --category licencias
pdf-cge list --category circulares
```

## Flujo de Trabajo

1. **Preparar**: Tener el PDF listo en tu computadora
2. **Subir**: `pdf-cge upload ./archivo.pdf`
3. **Revisar**: Ver la sugerencia de Gemini
4. **Editar**: Modificar si es necesario
5. **Categorizar**: Seleccionar categoría y fecha
6. **Confirmar**: Guardar los cambios
7. **Commitear**: Usar `--commit` o manualmente

## Solución de Problemas

| Error                           | Solución                             |
| ------------------------------- | ------------------------------------ |
| `GEMINI_API_KEY no configurada` | Crear archivo `.env` con la API key  |
| `Archivo no encontrado`         | Verificar ruta del PDF               |
| `No es un repositorio git`      | Ejecutar `git init` en el directorio |

## API Key de Gemini

1. Visitar: https://aistudio.google.com/app/apikey
2. Crear nueva API key
3. Copiar y pegar en `.env`
