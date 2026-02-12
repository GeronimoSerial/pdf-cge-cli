#!/bin/bash

set -e

echo "🚀 Instalador de PDF CGE CLI"
echo "=============================="

# Verificar Node.js
if ! command -v node &> /dev/null; then
    echo "❌ Error: Node.js no está instalado"
    echo "   Instálalo desde: https://nodejs.org/"
    exit 1
fi

NODE_VERSION=$(node --version | cut -d'v' -f2 | cut -d'.' -f1)
if [ "$NODE_VERSION" -lt 18 ]; then
    echo "❌ Error: Se requiere Node.js 18 o superior"
    echo "   Versión actual: $(node --version)"
    exit 1
fi

echo "✅ Node.js detectado: $(node --version)"

# Instalar dependencias
echo ""
echo "📦 Instalando dependencias..."
npm install

# Compilar
echo ""
echo "🔨 Compilando TypeScript..."
npm run build

# Configurar .env
if [ ! -f .env ]; then
    echo ""
    echo "⚙️  Configurando archivo .env..."
    cp .env.example .env
    echo "✅ Archivo .env creado"
    echo "   Edita el archivo y agrega tu GEMINI_API_KEY"
else
    echo "✅ Archivo .env ya existe"
fi

# Hacer ejecutable
echo ""
echo "🔧 Configurando permisos..."
chmod +x dist/index.js

# Opcional: Instalar globalmente
echo ""
read -p "¿Deseas instalar el CLI globalmente? (y/N): " INSTALL_GLOBAL
if [[ $INSTALL_GLOBAL =~ ^[Yy]$ ]]; then
    echo "📌 Instalando globalmente..."
    npm link
    echo "✅ Instalado globalmente como 'pdf-cge'"
else
    echo "✅ Instalación local completada"
    echo "   Usa: npm start -- [comando]"
fi

echo ""
echo "=============================="
echo "✅ Instalación completada!"
echo ""
echo "Próximos pasos:"
echo "  1. Edita .env y agrega tu GEMINI_API_KEY"
echo "  2. Ejecuta: pdf-cge --help"
echo ""
echo "Comandos disponibles:"
echo "  pdf-cge upload <archivo.pdf>"
echo "  pdf-cge sync"
echo "  pdf-cge list"
