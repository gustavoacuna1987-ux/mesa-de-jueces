"""Servidor local sin caché para probar la Mesa de Jueces.
Uso: python3 pruebas/servidor-local.py   y abrir http://127.0.0.1:8650/web/  (la mesa)
                                          o  http://127.0.0.1:8650/pruebas/  (las pruebas)
"""
import http.server
import os

os.chdir(os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))


class SinCache(http.server.SimpleHTTPRequestHandler):
    def end_headers(self):
        self.send_header('Cache-Control', 'no-store')
        super().end_headers()

    def log_message(self, *a):
        pass


class Servidor(http.server.ThreadingHTTPServer):
    request_queue_size = 64   # la página pide muchos archivos a la vez; con la cola por defecto (5) se cortan conexiones


Servidor(('127.0.0.1', 8650), SinCache).serve_forever()
