"""Dibuja los íconos de Playmat: un tapete verde con costura de bronce y una carta dorada encima.
Uso: python3 herramientas/hacer-iconos.py   (escribe web/iconos/*.png y icono.svg)"""
import os
from PIL import Image, ImageDraw

AQUI = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', 'web', 'iconos')
FONDO, PANO, ORO, COSTURA = (11, 20, 18), (22, 58, 48), (214, 176, 70), (150, 128, 64)
# grilla de 100×100
MAT = (12, 24, 88, 76, 10)          # x1, y1, x2, y2, radio
COS = (18, 30, 82, 70)              # costura interior
CARTA = (39, 29, 61, 60, 3.5)       # carta (se dibuja girada 8° a la izquierda)
GIRO = -8


def png(lado, margen=0.0):
    k = 4; L = lado * k
    im = Image.new('RGBA', (L, L), FONDO + (255,))
    d = ImageDraw.Draw(im)
    esc = L * (1 - 2 * margen) / 100; off = L * margen
    P = lambda v: off + v * esc
    x1, y1, x2, y2, r = MAT
    d.rounded_rectangle([P(x1), P(y1), P(x2), P(y2)], radius=r * esc, fill=PANO, outline=ORO, width=max(1, int(2.6 * esc)))
    # costura punteada (solo los tramos rectos)
    x1, y1, x2, y2 = COS
    paso, w = 3.2, max(1, int(1.1 * esc))
    x = x1 + 5
    while x + paso <= x2 - 5:
        d.line([P(x), P(y1), P(x + paso), P(y1)], fill=COSTURA, width=w)
        d.line([P(x), P(y2), P(x + paso), P(y2)], fill=COSTURA, width=w)
        x += 2 * paso
    y = y1 + 5
    while y + paso <= y2 - 5:
        d.line([P(x1), P(y), P(x1), P(y + paso)], fill=COSTURA, width=w)
        d.line([P(x2), P(y), P(x2), P(y + paso)], fill=COSTURA, width=w)
        y += 2 * paso
    # carta girada, con sombra, en una capa aparte
    cx1, cy1, cx2, cy2, cr = CARTA
    capa = Image.new('RGBA', (L, L), (0, 0, 0, 0))
    dc = ImageDraw.Draw(capa)
    dc.rounded_rectangle([P(cx1 + 1.2), P(cy1 + 1.8), P(cx2 + 1.2), P(cy2 + 1.8)], radius=cr * esc, fill=(0, 0, 0, 110))
    dc.rounded_rectangle([P(cx1), P(cy1), P(cx2), P(cy2)], radius=cr * esc, fill=ORO + (255,))
    for j, ancho in enumerate((14, 14, 9)):
        yy = cy1 + 18 + j * 4.2
        dc.rounded_rectangle([P(cx1 + 4), P(yy), P(cx1 + 4 + ancho), P(yy + 1.8)], radius=0.9 * esc, fill=(60, 48, 16, 255))
    centro = (P((cx1 + cx2) / 2), P((cy1 + cy2) / 2))
    capa = capa.rotate(-GIRO, resample=Image.BICUBIC, center=centro)
    im.alpha_composite(capa)
    return im.convert('RGB').resize((lado, lado), Image.LANCZOS)


png(180, 0.04).save(os.path.join(AQUI, 'apple-touch-icon.png'))
png(192, 0.04).save(os.path.join(AQUI, 'icono-192.png'))
png(512, 0.04).save(os.path.join(AQUI, 'icono-512.png'))
png(512, 0.14).save(os.path.join(AQUI, 'icono-mascara-512.png'))  # deja aire para el recorte de Android

svg = f'''<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100">
<rect width="100" height="100" rx="22" fill="#0b1412"/>
<rect x="12" y="24" width="76" height="52" rx="10" fill="#163a30" stroke="#d6b046" stroke-width="2.6"/>
<rect x="18" y="30" width="64" height="40" rx="6" fill="none" stroke="#968040" stroke-width="1.1" stroke-dasharray="3.2 3.2"/>
<g transform="rotate({GIRO} 50 44.5)">
<rect x="40.2" y="30.8" width="22" height="31" rx="3.5" fill="#000" opacity=".43"/>
<rect x="39" y="29" width="22" height="31" rx="3.5" fill="#d6b046"/>
<rect x="43" y="47" width="14" height="1.8" rx=".9" fill="#3c3010"/>
<rect x="43" y="51.2" width="14" height="1.8" rx=".9" fill="#3c3010"/>
<rect x="43" y="55.4" width="9" height="1.8" rx=".9" fill="#3c3010"/>
</g>
</svg>
'''
open(os.path.join(AQUI, 'icono.svg'), 'w').write(svg)
print('listo')
