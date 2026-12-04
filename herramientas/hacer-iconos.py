"""Dibuja los íconos de la app (una pila de tres cartas en dorado sobre pizarra).
Uso: python3 herramientas/hacer-iconos.py   (escribe web/iconos/*.png y icono.svg)"""
import os
from PIL import Image, ImageDraw

AQUI = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'web', 'iconos')
FONDO, ORO, ORO2, PIZ = (15, 18, 22), (214, 176, 70), (236, 208, 122), (38, 44, 55)
# Cartas en una grilla de 100×100: (x, y, color de borde, relleno)
CARTAS = [(20, 14, PIZ, ORO), (29, 23, PIZ, ORO), (38, 32, ORO2, ORO)]
W, H, R = 40, 56, 5


def png(lado, margen=0.0, redondo=False):
    k = 4; L = lado * k
    im = Image.new('RGB', (L, L), FONDO)
    d = ImageDraw.Draw(im)
    esc = L * (1 - 2 * margen) / 100; off = L * margen
    for i, (x, y, borde, rel) in enumerate(CARTAS):
        caja = [off + x * esc, off + y * esc, off + (x + W) * esc, off + (y + H) * esc]
        relleno = rel if i == 2 else PIZ
        d.rounded_rectangle(caja, radius=R * esc, fill=relleno, outline=ORO, width=max(1, int(3 * esc)))
    # marca de "regla" en la carta de arriba: tres líneas oscuras
    x, y = CARTAS[2][0], CARTAS[2][1]
    for j in range(3):
        yy = y + 30 + j * 7
        d.rounded_rectangle([off + (x + 8) * esc, off + yy * esc, off + (x + W - 8 - (10 if j == 2 else 0)) * esc,
                             off + (yy + 3) * esc], radius=1.5 * esc, fill=FONDO)
    return im.resize((lado, lado), Image.LANCZOS)


png(180, 0.06).save(os.path.join(AQUI, 'apple-touch-icon.png'))
png(192, 0.06).save(os.path.join(AQUI, 'icono-192.png'))
png(512, 0.06).save(os.path.join(AQUI, 'icono-512.png'))
png(512, 0.16).save(os.path.join(AQUI, 'icono-mascara-512.png'))  # deja aire para el recorte de Android

svg = ['<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">',
       '<rect width="100" height="100" rx="20" fill="#0f1216"/>']
for i, (x, y, _, _) in enumerate(CARTAS):
    svg.append(f'<rect x="{x}" y="{y}" width="{W}" height="{H}" rx="{R}" fill="{"#d6b046" if i == 2 else "#262c37"}" stroke="#d6b046" stroke-width="3"/>')
x, y = CARTAS[2][0], CARTAS[2][1]
for j in range(3):
    svg.append(f'<rect x="{x + 8}" y="{y + 30 + j * 7}" width="{W - 16 - (10 if j == 2 else 0)}" height="3" rx="1.5" fill="#0f1216"/>')
svg.append('</svg>')
open(os.path.join(AQUI, 'icono.svg'), 'w').write('\n'.join(svg) + '\n')
print('listo')
