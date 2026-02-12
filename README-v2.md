# PDF CGE CLI v2.0 - Con Gestión de Directorios

## 🆕 Nuevas Funcionalidades

### 1. Menú Interactivo Principal

Ejecuta `pdf-cge` sin argumentos para ver el menú interactivo.

### 2. Gestión de Directorios Completa

**Estructura de carpetas soportada:**

```
pdf-cge/
├── documento.pdf                           # URL: base.com/documento.pdf
├── temporales-2025/
│   ├── nomina.pdf                          # URL: base.com/temporales-2025/nomina.pdf
│   └── nominas/
│       └── enero.pdf                       # URL: base.com/temporales-2025/nominas/enero.pdf
└── documents.json
```

**Comandos de carpetas:**

```bash
# Desde menú interactivo
pdf-cge
> 📂 Gestionar carpetas

# O directamente
pdf-cge folders
```

### 3. Wizard de Subida Mejorado

**Flujo paso a paso:**

1. Seleccionar archivo PDF (navegador visual)
2. Elegir carpeta destino:
   - Raíz (documentos permanentes)
   - Última carpeta usada (desde preferencias)
   - Explorar y seleccionar
   - Crear nueva carpeta
3. Gemini analiza y sugiere metadata
4. Confirmar o editar información
5. Categorizar (con sugerencia de última categoría usada)
6. Confirmación final visual

### 4. Sincronización Recursiva

```bash
pdf-cge sync
```

Ahora escanea TODAS las subcarpetas:

- Encuentra PDFs en cualquier nivel de profundidad
- Muestra resumen por carpetas
- Detecta documentos huérfanos
- Procesa nuevos documentos con wizard

### 5. Limpieza de Temporales con Checkboxes

```bash
pdf-cge cleanup
```

Interfaz visual para seleccionar documentos a eliminar:

- ✅ Checkbox para seleccionar/deseleccionar
- 👀 Vista previa de documentos
- 🗑️ Confirmación con texto "ELIMINAR [CARPETA]"
- 🧹 Limpieza de carpetas vacías

### 6. Sistema de UNDO

Desde el menú principal:

```
[↩️] Deshacer última acción
```

Funciona para:

- ↩️ Deshacer última subida (elimina el documento)
- ↩️ Deshacer limpieza (restaura entradas en documents.json)

**Nota:** Para recuperar archivos PDF eliminados, usar `git checkout`

### 7. Preferencias Persistentes

El CLI recuerda:

- 📁 Última carpeta usada
- 📂 Carpetas recientes (últimas 5)
- 🏷️ Última categoría usada
- ⭐ Categorías favoritas

## 📁 Estructura del documents.json

```json
{
  "documents": [
    {
      "id": "73",
      "title": "Resolución N° 123",
      "description": "Descripción del documento",
      "category": "normativas",
      "type": "resolución",
      "date": "15/01/2025",
      "downloadUrl": "https://base.com/temporales-2025/nomina.pdf",
      "path": "temporales-2025"
    }
  ]
}
```

**Campo `path`:** Ruta relativa desde la raíz del repositorio (sin archivo). Si está vacío o ausente, el documento está en la raíz.

## 🎮 Uso

### Modo Interactivo (Recomendado para no técnicos)

```bash
pdf-cge
```

Muestra menú con:

- 📄 Subir nuevo documento
- 📂 Gestionar carpetas
- 📋 Ver documentos
- 🔄 Sincronizar
- 🗑️ Limpiar temporales
- ↩️ Deshacer

### Modo Directo (Para automatización)

```bash
# Subir con wizard interactivo
pdf-cge upload

# Subir archivo específico
pdf-cge upload ./doc.pdf --category normativas

# Subir a carpeta específica
pdf-cge upload ./doc.pdf --path temporales-2025/nominas

# Forzar modo wizard
pdf-cge upload --wizard

# Gestionar carpetas
pdf-cge folders

# Sincronizar
pdf-cge sync

# Limpiar temporales
pdf-cge cleanup

# Listar documentos
pdf-cge list
pdf-cge list --category normativas
pdf-cge list --path temporales-2025
```

## 🔧 Flujo de Trabajo Recomendado

### Para Documentos Permanentes:

```bash
pdf-cge
> 📄 Subir nuevo documento
> 📁 Raíz (documento permanente)
```

### Para Documentos Temporales (ej: 2025):

```bash
pdf-cge
> 📄 Subir nuevo documento
> ➕ Crear nueva carpeta: temporales-2025
> 📂 Seleccionar temporales-2025
```

### Limpieza Anual:

```bash
pdf-cge
> 🗑️ Limpiar temporales antiguos
> Seleccionar: temporales-2024
> [✓] Seleccionar documentos a eliminar
> Confirmar: ELIMINAR TEMPORALES-2024
```

## 📋 Comandos Disponibles

| Comando                    | Descripción                       |
| -------------------------- | --------------------------------- |
| `pdf-cge`                  | Menú interactivo principal        |
| `pdf-cge upload [archivo]` | Subir PDF (wizard si sin archivo) |
| `pdf-cge upload --wizard`  | Forzar modo wizard                |
| `pdf-cge folders`          | Gestionar estructura de carpetas  |
| `pdf-cge sync`             | Sincronizar documents.json        |
| `pdf-cge cleanup`          | Limpiar documentos temporales     |
| `pdf-cge list`             | Listar documentos                 |

## 🎨 Atajos de Teclado en UI Interactiva

- **↑/↓** - Navegar opciones
- **Enter** - Seleccionar
- **Espacio** - Marcar checkbox
- **q** - Cancelar/Volver
- **Ctrl+C** - Salir

## ⚙️ Configuración

Archivo `.env`:

```bash
GEMINI_API_KEY=tu_api_key_aqui
PDF_CGE_REPO_PATH=.
PDF_CGE_BASE_URL=https://consejogeneralctes.github.io/pdf-cge
```

Preferencias se guardan en: `~/.config/pdf-cge-cli/config.json`

## 🚀 Instalación

```bash
cd pdf-cge-cli
./install.sh
```

## 🧪 Testing

```bash
npm test
```

---

**Versión:** 2.0.0  
**Fecha:** Febrero 2025
