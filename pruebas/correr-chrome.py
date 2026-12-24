"""Corre la página de pruebas en Chrome sin ventana y espera el veredicto (lo usa GitHub Actions).

Abre pruebas/ y pregunta a Chrome, cada segundo, el título de la página: cuando termina, la página lo cambia a
"CI:OK …" o "CI:FALLA …". Necesita el servidor local andando: python3 pruebas/servidor-local.py
Uso: python3 pruebas/correr-chrome.py [ruta de Chrome] [--datos carpeta]   (sale con error si algo falla)
     --datos: usa los datos de esa carpeta del proyecto en vez de web/datos (antes de actualizarlos)

En el Mac, con la pantalla apagada, Chrome sin ventana casi no avanza y las pruebas nunca terminan (pasó el
23-12-2026). Por eso, mientras corren, `caffeinate -u` (viene con macOS) avisa que hay actividad: la pantalla se
enciende si estaba apagada y se vuelve a apagar sola después. En GitHub Actions (Linux) no hace falta.
"""
import json
import os
import shutil
import subprocess
import sys
import tempfile
import time
import urllib.request

URL = 'http://127.0.0.1:8650/pruebas/'
PUERTO = 9222
ESPERA_MAX = 300  # segundos


def titulo():
    try:
        with urllib.request.urlopen('http://127.0.0.1:%d/json/list' % PUERTO, timeout=5) as r:
            paginas = json.load(r)
    except OSError:
        return ''
    return next((p.get('title', '') for p in paginas if p.get('type') == 'page' and '/pruebas/' in p.get('url', '')), '')


def main():
    args, url = sys.argv[1:], URL
    if '--datos' in args:
        k = args.index('--datos')
        url += '?datos=../%s/' % args[k + 1].strip('/')
        del args[k:k + 2]
    chrome = (args[0] if args else None) or shutil.which('google-chrome') \
        or '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome'
    # Chrome puede seguir escribiendo en su perfil unos instantes después de cerrarse: no es un error.
    with tempfile.TemporaryDirectory(ignore_cleanup_errors=True) as perfil:
        despierto = subprocess.Popen(['caffeinate', '-u', '-t', str(ESPERA_MAX + 30)]) \
            if sys.platform == 'darwin' and shutil.which('caffeinate') else None
        proc = subprocess.Popen([chrome, '--headless=new', '--no-sandbox', '--disable-gpu', '--no-first-run',
                                 '--disable-background-timer-throttling', '--disable-renderer-backgrounding',
                                 '--disable-backgrounding-occluded-windows',
                                 '--remote-debugging-port=%d' % PUERTO, '--user-data-dir=' + perfil, url],
                                stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
        try:
            t0 = time.time()
            t = ''
            while time.time() - t0 < ESPERA_MAX and not t.startswith('CI:'):
                time.sleep(1)
                t = titulo()
        finally:
            proc.terminate()
            proc.wait(timeout=30)
            if despierto:
                despierto.terminate()
    if not t.startswith('CI:'):
        print('Las pruebas en el navegador no terminaron en %d segundos (último título: %r).' % (ESPERA_MAX, t))
        if t in ('', '127.0.0.1'):
            print('¿Está andando el servidor local? python3 pruebas/servidor-local.py')
        elif sys.platform == 'darwin':
            print('En el Mac, revisa si la pantalla estaba apagada (pmset -g log | grep "Display is turned").')
        return 1
    print('\n'.join(t[3:].split(' · ')))
    print('(%.0f s)' % (time.time() - t0))
    return 0 if t.startswith('CI:OK') else 1


if __name__ == '__main__':
    sys.exit(main())
