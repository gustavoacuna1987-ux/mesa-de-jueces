"""Pone al día las cartas, la legalidad, las aclaraciones (rulings) y el reglamento de Playmat.

  python3 herramientas/actualizar-datos.py              baja todo, cuenta qué cambió y corre las pruebas. No toca la app.
  python3 herramientas/actualizar-datos.py --aplicar    pasa a la app (web/datos) lo ya bajado y revisado, y sube la versión.

Otras opciones:
  --sin-pruebas        solo el informe
  --citas-revisadas    las reglas citadas que se movieron ya se corrigieron en el código
  --sin-bajar          repite el informe con lo que ya está en mazos/datos-nuevos

Fuentes: Scryfall (un archivo con todas las cartas y otro con las aclaraciones) y la página de reglas de Wizards.
Lo nuevo queda en mazos/datos-nuevos/ y el informe en mazos/cambios-datos.md (locales: el informe habla del mazo del dueño).
Las pruebas necesitan el servidor local andando: python3 pruebas/servidor-local.py
"""
import collections
import datetime
import glob
import gzip
import json
import os
import re
import subprocess
import sys
import tempfile
import urllib.parse

RAIZ = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
DATOS = os.path.join(RAIZ, 'web', 'datos')
NUEVOS = os.path.join(RAIZ, 'mazos', 'datos-nuevos')
INFORME = os.path.join(RAIZ, 'mazos', 'cambios-datos.md')
MAZO = os.path.join(RAIZ, 'mazos', 'nombres.json')   # si está, el informe dice qué cambió en el mazo
ARCHIVOS = ('cartas', 'reglas', 'rulings')

LISTA = 'https://api.scryfall.com/bulk-data'
PAGINA_REGLAS = 'https://magic.wizards.com/en/rules'
PERMITIDOS = ('api.scryfall.com', 'data.scryfall.io', 'magic.wizards.com', 'media.wizards.com')
AGENTE = 'Playmat-datos/1.0'

FORMATOS = {'standard': 'Estándar', 'pioneer': 'Pioneer', 'modern': 'Modern', 'legacy': 'Legacy', 'vintage': 'Vintage',
            'commander': 'Commander', 'pauper': 'Pauper', 'brawl': 'Brawl'}
CAPITULOS = {'1': 'Conceptos de juego', '2': 'Partes de una carta', '3': 'Tipos de carta', '4': 'Zonas', '5': 'Estructura del turno',
             '6': 'Hechizos, habilidades y efectos', '7': 'Reglas adicionales', '8': 'Multijugador', '9': 'Variantes casuales'}
MESES = ('enero febrero marzo abril mayo junio julio agosto septiembre octubre noviembre diciembre').split()
MONTHS = ('January February March April May June July August September October November December').split()
# Lo que se compara de cada carta. La imagen (i) y la rareza (r) cambian con cada reimpresión: no se cuentan como cambio.
CAMPOS = {'n': 'nombre', 'mc': 'coste', 'cmc': 'valor de maná', 'tl': 'tipo', 'ot': 'texto', 'p': 'fuerza', 't': 'resistencia', 'l': 'lealtad',
          'df': 'defensa', 'c': 'color', 'ci': 'identidad de color', 'pm': 'maná que produce', 'kw': 'palabras clave', 'ly': 'diseño', 'f': 'caras'}


class Freno(Exception):
    """Algo no calza: no se sigue."""


def fecha_es(d):
    return '%d de %s de %d' % (d.day, MESES[d.month - 1], d.year)


# ---------- bajar ----------

def bajar(*pares):
    """Baja a la vez cada (dirección, archivo). Con curl: usa los certificados del sistema, que el Python del Mac no trae."""
    procesos = []
    for url, ruta in pares:
        if urllib.parse.urlparse(url).hostname not in PERMITIDOS or not url.startswith('https://'):
            raise Freno('La fuente apunta a una dirección que no conozco: %s' % url)
        procesos.append((url, subprocess.Popen(['curl', '--silent', '--show-error', '--fail', '--location', '--proto', '=https', '--retry', '2',
                                                '--max-time', '240', '--user-agent', AGENTE, '--header', 'Accept: */*', '--output', ruta, url])))
    malas = [url for url, p in procesos if p.wait()]   # curl también falla si la descarga llega cortada
    if malas:
        raise Freno('No se pudo bajar %s' % ', '.join(malas))


def lineas_json(ruta):
    """Un archivo de Scryfall: una ficha por línea, comprimido."""
    with gzip.open(ruta, 'rt', encoding='utf-8') as f:
        for l in f:
            l = l.strip().rstrip(',')
            if l.startswith('{'):
                yield json.loads(l)


# ---------- convertir al formato de Playmat ----------

def limpia(d):
    return {k: v for k, v in d.items() if v not in (None, '', [])}


def cara(x):
    return limpia({'n': x.get('name'), 'mc': x.get('mana_cost'), 'tl': x.get('type_line'), 'ot': x.get('oracle_text'), 'p': x.get('power'),
                   't': x.get('toughness'), 'l': x.get('loyalty'), 'df': x.get('defense')})


def es_recuerdo(x):
    """Ilustraciones, portadas y cartas de colección que no se juegan."""
    return x.get('set_type') == 'memorabilia' or x['layout'] in ('art_series', 'front_card')


def carta(x):
    return limpia({
        'i': x['id'], 'o': x['oracle_id'], 'n': x['name'], 'mc': x.get('mana_cost'), 'cmc': x.get('cmc'), 'r': x['rarity'][0],
        'tl': x.get('type_line'), 'ot': x.get('oracle_text'), 'p': x.get('power'), 't': x.get('toughness'), 'l': x.get('loyalty'),
        'df': x.get('defense'), 'c': ''.join(x.get('colors') or []), 'ci': ''.join(x.get('color_identity') or []),
        'pm': ''.join(x.get('produced_mana') or []), 'kw': x.get('keywords'), 'ly': None if x['layout'] == 'normal' else x['layout'],
        'lg': [f for f in FORMATOS if x['legalities'].get(f) == 'legal'], 'f': [cara(f) for f in x.get('card_faces') or []]})


def leer_reglas(t):
    """El .txt oficial: índice, reglas numeradas, glosario y créditos."""
    t = t.replace('\r\n', '\n').replace('\ufeff', '')
    m = re.search(r'effective as of (\w+) (\d+), (\d{4})', t)
    if not m or m[1] not in MONTHS or '\nCredits' not in t:
        raise Freno('El reglamento cambió de formato: no encuentro la fecha o el índice')
    vigencia = datetime.date(int(m[3]), MONTHS.index(m[1]) + 1, int(m[2]))
    cuerpo = t[t.index('\nCredits') + 8:]
    fin = [x.start() for x in re.finditer(r'\nGlossary\s*\n', cuerpo)]
    if not fin:
        raise Freno('El reglamento cambió de formato: no encuentro el glosario')
    cuerpo, glos = cuerpo[:fin[-1]], cuerpo[fin[-1]:]
    glos = glos[:glos.rindex('\nCredits')].split('Glossary', 1)[1]
    secciones, reglas = {}, []
    for l in (x.strip() for x in cuerpo.split('\n')):
        if not l or re.match(r'\d\. ', l):
            continue
        s, r = re.match(r'(\d{3})\. (.+)$', l), re.match(r'(\d{3}\.\d+[a-z]?)\.? (.+)$', l)
        if s:
            secciones[s[1]] = s[2]
        elif r:
            reglas.append({'n': r[1], 't': r[2], 's': r[1][:3], 'ch': CAPITULOS[r[1][0]]})
        elif reglas:   # ejemplos y listas: siguen a la regla de arriba
            reglas[-1]['t'] += ' ' + l
    glosario = []
    for b in re.split(r'\n\s*\n', glos.strip()):
        ls = [x.strip() for x in b.split('\n') if x.strip()]
        if len(ls) > 1:
            glosario.append({'w': ls[0], 'd': ' '.join(ls[1:])})
    return {'version': fecha_es(vigencia), 'sections': secciones, 'rules': reglas, 'glossary': glosario}


def leer(carpeta, nombre):
    with gzip.open(os.path.join(carpeta, nombre + '.json.gz'), 'rt', encoding='utf-8') as f:
        return json.load(f)


def guardar(carpeta, nombre, datos):
    os.makedirs(carpeta, exist_ok=True)
    texto = json.dumps(datos, ensure_ascii=False, separators=(',', ':')).encode('utf-8')
    with open(os.path.join(carpeta, nombre + '.json.gz'), 'wb') as f:
        f.write(gzip.compress(texto, 9, mtime=0))   # sin hora: los mismos datos dan el mismo archivo


def traer():
    with tempfile.TemporaryDirectory() as tmp:
        en = lambda n: os.path.join(tmp, n)
        bajar((LISTA, en('lista.json')), (PAGINA_REGLAS, en('pagina.html')))
        with open(en('lista.json'), encoding='utf-8') as f:
            lista = {x['type']: x for x in json.load(f)['data']}
        with open(en('pagina.html'), encoding='utf-8', errors='replace') as f:
            txt = re.search(r'https://media\.wizards\.com/\d+/downloads/MagicCompRules[^"<>]*?\.txt', f.read().replace('\\u002F', '/'))
        if not txt or 'oracle_cards' not in lista or 'rulings' not in lista:
            raise Freno('No encuentro las direcciones de las cartas o del reglamento: las páginas cambiaron')
        print('Bajando cartas, aclaraciones y reglamento…', flush=True)
        fc, fr, ft = en('cartas.gz'), en('rulings.gz'), en('reglas.txt')
        bajar((lista['oracle_cards']['jsonl_download_uri'], fc), (lista['rulings']['jsonl_download_uri'], fr), (txt[0].replace(' ', '%20'), ft))
        crudas = [x for x in lineas_json(fc) if not es_recuerdo(x)]
        aclaraciones = collections.defaultdict(list)
        for x in lineas_json(fr):
            aclaraciones[x['oracle_id']].append([x['published_at'], x['comment']])
        with open(ft, encoding='utf-8-sig') as f:
            reglas = leer_reglas(f.read())
    reglas['cartasAl'] = fecha_es(datetime.date.fromisoformat(lista['oracle_cards']['updated_at'][:10]))
    cartas = sorted((carta(x) for x in crudas), key=lambda c: c['o'])
    ids = {c['o'] for c in cartas}
    guardar(NUEVOS, 'cartas', cartas)
    guardar(NUEVOS, 'reglas', reglas)
    guardar(NUEVOS, 'rulings', {o: aclaraciones[o] for o in sorted(aclaraciones) if o in ids})
    # el estado exacto (prohibida, restringida) solo hace falta para el informe
    guardar(NUEVOS, 'estados', {x['oracle_id']: {f: e for f, e in x['legalities'].items() if f in FORMATOS and e in ('banned', 'restricted')} for x in crudas})


# ---------- comparar ----------

def citas():
    """Reglas que Playmat cita por su número → archivos donde aparecen."""
    out = collections.defaultdict(set)
    for ruta in glob.glob(os.path.join(RAIZ, 'web', 'js', '*.js')) + [os.path.join(RAIZ, 'web', 'index.html')]:
        with open(ruta, encoding='utf-8') as f:
            for m in re.finditer(r'(?<![\d.])([1-9]\d{2}\.\d+[a-z]?)(?!\d)', f.read()):
                out[m[1]].add(os.path.basename(ruta))
    return out


def corto(v, n=220):
    v = json.dumps(v, ensure_ascii=False) if isinstance(v, (list, dict)) else str(v if v is not None else '—')
    return v.replace('\n', ' / ')[:n] + ('…' if len(v) > n else '')


def lo_distinto(a, b, n=110):
    """El trozo donde empiezan a diferir dos textos."""
    a, b = (a or '—').replace('\n', ' / '), (b or '—').replace('\n', ' / ')
    i = next((k for k, (x, y) in enumerate(zip(a, b)) if x != y), min(len(a), len(b)))
    i = max(0, i - 40)
    return '«%s%s» → «%s%s»' % ('…' if i else '', a[i:i + n], '…' if i else '', b[i:i + n])


def cambios(a, b):
    return [k for k in CAMPOS if (sorted(a.get(k) or []) != sorted(b.get(k) or []) if k == 'kw' else a.get(k) != b.get(k))]


def comparar(citas_revisadas):
    """Devuelve (líneas del informe, frenos, ¿hay algo nuevo?)."""
    va, vb = leer(DATOS, 'cartas'), leer(NUEVOS, 'cartas')
    ra, rb = leer(DATOS, 'reglas'), leer(NUEVOS, 'reglas')
    ua, ub = leer(DATOS, 'rulings'), leer(NUEVOS, 'rulings')
    estados = leer(NUEVOS, 'estados')
    A, B = {c['o']: c for c in va}, {c['o']: c for c in vb}
    frenos, L = [], []
    jugable = lambda c: 'commander' in (c.get('lg') or []) or 'vintage' in (c.get('lg') or [])

    # ¿llegó completo?
    if len(vb) < len(va) * .97:
        frenos.append('Llegaron %d cartas y había %d: la fuente viene incompleta' % (len(vb), len(va)))
    if len(rb['rules']) < len(ra['rules']) * .97 or len(rb['glossary']) < len(ra['glossary']) * .95 or len(rb['sections']) < 140:
        frenos.append('El reglamento viene incompleto (%d reglas, había %d)' % (len(rb['rules']), len(ra['rules'])))
    if sum(map(len, ub.values())) < sum(map(len, ua.values())) * .97:
        frenos.append('Las aclaraciones vienen incompletas')

    nuevas = [c for o, c in B.items() if o not in A]
    idas = [c for o, c in A.items() if o not in B]
    perdidas = [c['n'] for c in idas if jugable(c)]
    if perdidas:
        frenos.append('Desaparecieron %d cartas que eran legales: %s' % (len(perdidas), ', '.join(perdidas[:15])))
    tocadas = [(A[o], B[o], cambios(A[o], B[o])) for o in B if o in A]
    tocadas = [x for x in tocadas if x[2]]
    aclaradas = [o for o in ub if sorted(ub[o]) != sorted(ua.get(o, []))]

    L += ['# Qué cambia con los datos nuevos', '',
          '- Cartas al %s; antes: %s.' % (rb['cartasAl'], ra.get('cartasAl', 'las de la versión v5')),
          '- Reglamento vigente al %s; antes: %s.' % (rb['version'], ra['version']),
          '- %d cartas nuevas (%d legales en Commander), %d que ya no están, %d con algún dato corregido, %d con aclaraciones nuevas.' % (
              len(nuevas), sum('commander' in (c.get('lg') or []) for c in nuevas), len(idas), len(tocadas), len(aclaradas)), '']

    L += ['## Baneos', '']
    hubo = False
    for f, nombre in FORMATOS.items():
        prohibidas = [B[o]['n'] for o in B if o in A and f in (A[o].get('lg') or []) and f not in (B[o].get('lg') or []) and estados.get(o, {}).get(f)]
        vuelven = [B[o]['n'] for o in B if o in A and f not in (A[o].get('lg') or []) and f in (B[o].get('lg') or []) and jugable(A[o])]
        salen = sum(o in A and f in (A[o].get('lg') or []) and f not in (B[o].get('lg') or []) and not estados.get(o, {}).get(f) for o in B)
        if prohibidas:
            L.append('- **%s**, ahora prohibidas o restringidas: %s' % (nombre, ', '.join(prohibidas)))
        if vuelven:
            L.append('- %s, ahora legales: %s' % (nombre, ', '.join(vuelven) if len(vuelven) <= 25 else '%d cartas (%s…)' % (len(vuelven), ', '.join(vuelven[:8]))))
        if salen:
            L.append('- %s, salen por rotación: %d cartas' % (nombre, salen))
        hubo = hubo or prohibidas or vuelven or salen
    if not hubo:
        L.append('- Ninguno.')

    if os.path.exists(MAZO):
        with open(MAZO, encoding='utf-8') as f:
            nombres = json.load(f)
        porA, porB = {c['n']: c for c in va if c.get('lg')}, {c['n']: c for c in vb if c.get('lg')}
        L += ['', '## Tu mazo (%d cartas)' % len(nombres), '']
        n0 = len(L)
        for n in nombres:
            a, b = porA.get(n), porB.get(n)
            if not b:
                L.append('- **%s**: no está en los datos nuevos, o no es legal en ningún formato' % n)
                continue
            if 'commander' not in b['lg']:
                L.append('- **%s**: no es legal en Commander' % n)
            for k in (cambios(a, b) if a else []):
                L.append('- %s, %s: %s' % (n, CAMPOS[k], lo_distinto(corto(a.get(k), 9999), corto(b.get(k), 9999))))
            if b['o'] in aclaradas:
                L.append('- %s: aclaraciones nuevas (%d)' % (n, len([x for x in ub[b['o']] if x not in ua.get(b['o'], [])])))
        if len(L) == n0:
            L.append('- Sin cambios.')

    N0, N1 = {x['n']: x['t'] for x in ra['rules']}, {x['n']: x['t'] for x in rb['rules']}
    donde = collections.defaultdict(list)
    for n, t in N1.items():
        donde[t].append(n)
    movidas, faltan, distintas = [], [], []
    for n, archivos in sorted(citas().items()):
        a, b, en = N0.get(n), N1.get(n), ', '.join(sorted(archivos))
        if b is None:
            faltan.append('- **%s no existe** (%s)%s' % (n, en, ': ahora es la %s' % ', '.join(donde[a]) if a in donde else ''))
        elif a and a != b and a in donde:
            movidas.append('- **%s** (%s) ahora habla de otra cosa; lo que decía pasó a la %s. Decía: %s' % (n, en, ', '.join(donde[a]), corto(a, 110)))
        elif a and a != b:
            distintas.append('- %s: %s' % (n, lo_distinto(a, b)))
    if faltan:
        frenos.append('Playmat cita %d regla(s) que no existen' % len(faltan))
    if movidas and not citas_revisadas:
        frenos.append('%d regla(s) citadas cambiaron de número: corregir el código y volver con --citas-revisadas' % len(movidas))
    L += ['', '## Reglamento', '', '- %d reglas nuevas, %d que ya no están con ese número y %d con otro texto.' % (
        len(set(N1) - set(N0)), len(set(N0) - set(N1)), sum(n in N0 and N0[n] != t for n, t in N1.items()))]
    L += ['', '### Reglas que Playmat cita', ''] + (faltan + movidas + distintas or ['- Todas siguen iguales.'])

    vistas = {k for c in va for k in c.get('kw') or []}
    kw = collections.Counter(k for c in vb if jugable(c) for k in c.get('kw') or [] if k not in vistas)
    L += ['', '## Mecánicas nuevas', ''] + (['- %s: %d cartas' % x for x in kw.most_common() if x[1] > 2] or ['- Ninguna.'])
    if any(v < 3 for v in kw.values()):
        L.append('- Y %d nombres que solo aparecen en una o dos cartas.' % sum(v < 3 for v in kw.values()))

    serias = [x for x in tocadas if jugable(x[1]) and set(x[2]) - {'kw', 'pm'}]
    L += ['', '## Cartas legales con datos corregidos (%d)' % len(serias), '']
    for a, b, ks in sorted(serias, key=lambda x: x[1]['n']):
        for k in ks:
            if k in ('f',):
                L.append('- %s, %s: %s' % (b['n'], CAMPOS[k], lo_distinto(corto(a.get(k), 9999), corto(b.get(k), 9999))))
            elif k not in ('kw', 'pm'):
                L.append('- %s, %s: %s' % (b['n'], CAMPOS[k], lo_distinto(str(a.get(k) or ''), str(b.get(k) or ''))))
    algo = bool(nuevas or idas or tocadas or aclaradas or ra['version'] != rb['version'] or ra['rules'] != rb['rules'] or any(A[o].get('lg') != B[o].get('lg') for o in B if o in A))
    return L, frenos, algo


# ---------- aplicar ----------

def subir_version():
    ruta = os.path.join(RAIZ, 'web', 'sw.js')
    with open(ruta, encoding='utf-8') as f:
        s = f.read()
    m = re.search(r"VERSION = 'mdj-(\d+)'", s)
    publicada = re.search(r"VERSION = 'mdj-(\d+)'", subprocess.run(['git', 'show', 'HEAD:web/sw.js'], cwd=RAIZ, capture_output=True, text=True).stdout)
    if publicada and m[1] != publicada[1]:
        return 'mdj-' + m[1]   # ya se subió en este cambio
    nueva = 'mdj-%d' % (int(m[1]) + 1)
    with open(ruta, 'w', encoding='utf-8') as f:
        f.write(s.replace(m[0], "VERSION = '%s'" % nueva))
    return nueva


def pruebas():
    return subprocess.run([sys.executable, os.path.join(RAIZ, 'pruebas', 'correr-chrome.py'), '--datos', os.path.relpath(NUEVOS, RAIZ)]).returncode == 0


def main():
    op = set(sys.argv[1:])
    raras = op - {'--aplicar', '--sin-pruebas', '--citas-revisadas', '--sin-bajar'}
    if raras:
        sys.exit('No conozco %s\n\n%s' % (', '.join(raras), __doc__))
    if not op & {'--aplicar', '--sin-bajar'}:
        traer()
    if not all(os.path.exists(os.path.join(NUEVOS, n + '.json.gz')) for n in ARCHIVOS):
        sys.exit('No hay datos bajados: corre primero la herramienta sin --aplicar')
    L, frenos, algo = comparar('--citas-revisadas' in op)
    if '--aplicar' not in op or not os.path.exists(INFORME):
        with open(INFORME, 'w', encoding='utf-8') as f:
            f.write('\n'.join(L) + '\n')
    print('\n'.join(L[2:5]) if algo else 'Los datos ya estaban al día.')
    print('Informe completo: %s' % os.path.relpath(INFORME, RAIZ))
    for x in frenos:
        print('FRENO: ' + x)
    if '--sin-pruebas' not in op or '--aplicar' in op:   # aplicar siempre prueba
        if not pruebas():
            frenos.append('pruebas')
            print('FRENO: hay pruebas que fallan con los datos nuevos')
    if frenos:
        return 1
    if '--aplicar' in op and algo:
        for n in ARCHIVOS:
            with open(os.path.join(NUEVOS, n + '.json.gz'), 'rb') as a, open(os.path.join(DATOS, n + '.json.gz'), 'wb') as b:
                b.write(a.read())
        print('Datos puestos en la app (%s). Falta revisar y publicar.' % subir_version())
    return 0


if __name__ == '__main__':
    try:
        sys.exit(main())
    except Freno as e:
        sys.exit('FRENO: %s. No se cambió nada.' % e)
