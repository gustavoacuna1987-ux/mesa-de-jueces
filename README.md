# Playmat

Tu mesa de Magic: The Gathering en el navegador para probar mazos (antes «Mesa de Jueces»). Valida cada jugada contra el reglamento completo
(Comprehensive Rules), con la pila a la vista, los disparos que se ponen solos y un análisis de
«¿en qué orden conviene resolver?».

**Abrir:** https://gustavoacuna1987-ux.github.io/mesa-de-jueces/

- Cartas con imagen en la mesa; tocar una carta muestra lo que se puede hacer *ahora* y, si no se puede, la regla que lo impide.
- Una sola mesa: el análisis de la pila se abre sobre la pila de la partida.
- Mazos importados desde ManaBox (texto o CSV), Moxfield, MTG Arena o texto plano.
- Partidas de prueba: barajar, robar 7, mulligan de Londres, robo automático en cada turno, mirar y buscar en la biblioteca, y maná que sale de girar tus tierras y se paga solo al lanzar.
- Combos: famosos paso a paso o armados por ti, en una mesa aparte; avisa cuando una vuelta se puede repetir y cuánto suma.
- Estadísticas del mazo: tierras en la mano inicial, mulligan, maná por turno, colores y cuándo puedes lanzar tus cartas clave.
- Guarda la mesa y los mazos en el navegador; deshacer y rehacer.
- Funciona en computador, iPhone y iPad, y se instala como app (las imágenes de cartas necesitan internet).

## Cómo está armada

| Carpeta | Qué hay |
|---|---|
| `web/` | La app publicada: `index.html`, `css/`, `js/` (motores e interfaz), `datos/` (cartas, reglas y rulings comprimidos), `sw.js` (uso sin internet). |
| `pruebas/` | Pruebas del motor, la lectura de mazos y la página completa. `servidor-local.py` + `correr-chrome.py`. |
| `referencia/` | La versión 5 original (un solo HTML): referencia de cómo debe comportarse el motor. |
| `herramientas/` | `actualizar-datos.py` baja cartas, legalidad y reglamento vigentes, cuenta qué cambió y corre las pruebas; `hacer-iconos.py` dibuja los íconos. |

Probar en local:

```bash
python3 pruebas/servidor-local.py
```

Luego abrir http://127.0.0.1:8650/web/ (la mesa) o http://127.0.0.1:8650/pruebas/ (las pruebas).

## Créditos

Datos de cartas y rulings: [Scryfall](https://scryfall.com). Reglas: Comprehensive Rules de Wizards of the Coast.
Playmat es contenido de fans no oficial; no está aprobado ni respaldado por Wizards of the Coast.
Magic: The Gathering y sus cartas son propiedad de Wizards of the Coast.
