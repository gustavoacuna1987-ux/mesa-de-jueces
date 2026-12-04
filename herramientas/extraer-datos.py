"""Saca los datos embebidos de la versión de referencia (un solo HTML) a archivos aparte.

Los datos van dentro del HTML como gzip en base64 (const DATA_RULES / DATA_CARDS / DATA_RULINGS).
Este script los guarda tal cual, ya comprimidos, en web/datos/*.json.gz: la página los descomprime
en el navegador con DecompressionStream, igual que antes.
Uso: python3 herramientas/extraer-datos.py [ruta del HTML de referencia]
"""
import base64
import os
import re
import sys

RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
ORIGEN = sys.argv[1] if len(sys.argv) > 1 else os.path.join(RAIZ, 'referencia', 'mesa-de-jueces-v5.html')
DESTINO = {'RULES': 'reglas', 'CARDS': 'cartas', 'RULINGS': 'rulings'}

with open(ORIGEN, encoding='utf-8') as f:
    html = f.read()
for clave, nombre in DESTINO.items():
    m = re.search(r'const DATA_%s="([^"]+)"' % clave, html)
    if not m:
        sys.exit('No encontré DATA_%s en %s' % (clave, ORIGEN))
    datos = base64.b64decode(m.group(1))
    ruta = os.path.join(RAIZ, 'web', 'datos', nombre + '.json.gz')
    with open(ruta, 'wb') as f:
        f.write(datos)
    print('%-8s %6.1f MB  →  %s' % (nombre, len(datos) / 1e6, os.path.relpath(ruta, RAIZ)))
