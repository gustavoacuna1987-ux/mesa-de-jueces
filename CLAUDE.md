# Playmat: instrucciones para Claude

Playmat (antes «Mesa de Jueces»; el repositorio y la dirección siguen como `mesa-de-jueces`) es una mesa de Magic: The Gathering que valida jugadas contra el reglamento. El dueño no programa: Claude construye,
prueba y mantiene; el dueño decide. Explica en lenguaje simple y en español de Chile.

## Reglas
- Repositorio público: nada de claves, tokens ni datos personales. Las listas de mazos del dueño se importan en el
  navegador; no se suben al repositorio.
- Commits con el correo privado de GitHub (noreply) ya configurado en el repo.
- Todo en el navegador: sin servidores ni analítica. Nada en segundo plano a escondidas: los rulings se cargan
  solo cuando se piden.
- El motor (`web/js/motor-*.js`, `efectos.js`, `simulador-pila.js`) viene de la v5 (`referencia/`). No cambiar
  reglas sin avisar; primero fijar el comportamiento con una prueba. El ejemplo de Ulalek (5 Wastes: quedan {C}{C}
  tras lanzar Fleshraker) debe dar 45 con el orden por defecto, 35 órdenes y 135 como mejor; con 4 de maná, 84 y 570
  (corregido el 05-12-2026: antes suponía pagar los tres Ulalek sin cobrar el maná).
- Las cartas citan la regla (CR) cuando algo no se puede.
- Todo coste se calcula, se revisa y se cobra en `web/js/costes.js`, en ningún otro archivo. Una clase de coste nueva es una
  entrada en `CLASES_COSTE`. Las etapas que siguen están en PLAN.md, «Ordenar el motor».
- El texto de las cartas se lee solo en `web/js/ficha.js` (una prueba lo vigila). Para enseñarle algo nuevo a Playmat se
  agrega una entrada junto a la función que lo hace: un dato, `definirCampo`; un efecto permanente, `registrarLinea`; una
  frase especial, `registrarFrase`; una instrucción común, una fila en `ORACIONES` y su acción en `VERBOS` (`gramatica.js`).
  El mapa, los objetivos y la resolución usan el mismo plan (`leerEfecto`). Lo que no se entiende se avisa, nunca se adivina.
- Vidas, campo, mano, cementerio, exilio y contadores cambian solo en `web/js/pizarra.js` (una prueba lo vigila): `cambiarVida`,
  `hacerDano`, `moverCarta`, `moverPermanente`, `entrar`, `cambiarContadores`. Lo que modifica un suceso se agrega con
  `registrarReemplazo`; lo que pasa en el mismo instante, `registrarConsecuencia`; lo que va a la pila, `registrarDisparo`.
  Después de anotar el hecho en el registro hay que llamar a `disparar(ev)`.
- Al reordenar el motor, comparar el viejo con el nuevo carta por carta antes de publicar (`mazos/comparar.js`, jugadas, y `mazos/comparar2.js`, efectos al resolverse, y `mazos/comparar3.js`, jugadas enteras y combate; locales, contra la copia `mazos/base`).

- Cada carta que se enseñe o corrija lleva su prueba en `pruebas/cartas.js`: qué se juega y cómo queda la mesa, según la carta y el
  reglamento, nunca copiando lo que responde el motor. Ahí no se dice cuáles son del mazo del dueño; `python3 mazos/faltan.py`
  (local) revisa que no falte ninguna.

## Combos
- `web/js/combos.js` tiene la lista (`COMBOS`), la mesa aparte y el detector de vueltas; `web/js/vista-combos.js`, la pantalla.
  Mientras `S.combo` existe no se guarda la mesa: la partida de la persona queda intacta.
- Un combo nuevo es una entrada en `COMBOS` (cartas, maná, idea, pasos que se juegan de verdad con `JUGAR`) y su fila en
  `SUMA_VUELTA` (pruebas), con lo que suma cada vuelta calculado a mano. Solo entran a la lista los que Playmat hace enteros.
- Copias de permanentes y de hechizos, «al empezar el próximo paso final», emparejar y «endereza hasta N»: `web/js/copiar.js`.
- «Activate only…» que el motor no sabe revisar siempre avisa (`avisoRestriccion`, dinamicas.js): si no, algo de una vez por turno
  parecería un combo sin fin.
- Cada carta de un combo es `[nombre, zona, une, contadores, mareo]`; `vida` son las vidas con que partes; `noUsa` es lo que Playmat no
  hace de una carta y ese combo no ocupa (se dice en «Ten en cuenta»). Los disparos por ganar o perder vidas
  se juntan en `S.vidas` y `soltarVidas()` los pone en la pila cuando la jugada ya se anotó (los llama `revisarMuertes`).
- Los textos son propios: Commander Spellbook se enlaza, sus datos no se copian al repositorio.
- Si el coste pide elegir cartas («Tap an untapped creature you control»), el paso las nombra: `j.activa('Earthcraft', 'Untap', null, 'Squirrel')`.
  En el motor, esas partes del coste están en `COSTE_SE_ELIGE` (`costes.js`): de ahí las leen la pantalla, el cementerio y los combos.
- Cementerio: `j.lanzaDelCementerio('Gravecrawler')` y `j.activaDelCementerio('Reassembling Skeleton')`. Persistir, inmortal y volver
  están en `web/js/cementerio.js`; «cuando deja el campo» es el evento `'sale'` de la pizarra.
- Biblioteca: un combo con `biblioteca: {}` da 90 cartas a cada jugador (`BIBLIOTECA_DE_BANCO`: conocidas, sin repetir, no son el mazo de
  nadie); `{ gy: 6 }` pone además seis en tu cementerio. Lo que gasta la vuelta va en `GASTO_VUELTA` (pruebas).
- Un combo que gana sin dar vueltas no lleva `vuelta`: lleva `final` ('ganas', 'sinBiblioteca' o 'uno') y su fila en `FINAL_DE_UNA`.
- Moler, ganar la partida, nombrar una carta y elegir color: `web/js/biblioteca.js`. Tormenta, escape y «si se pagó el kicker»:
  `web/js/tormenta.js`. Un momento nuevo («cuando robas», «cuando se endereza») es una entrada en `CUANDO` (`biblioteca.js`).
- Tus mazos y dónde se corta: `web/js/combos-mazo.js`. En un combo nuevo, lo que no es pieza fija va en `ayuda` (otra carta parecida
  sirve). Los cortes no se escriben: se calculan jugando los pasos, así que un paso no debe contar posiciones de la pila (usar el `id`).
  `soloExilio` son las piezas que, destruidas, vuelven por el propio combo.
- Una línea que solo vale con la carta a la vista (mejoras a otras, «can't block») se registra con `activa: true` en
  `registrarLinea`: así no se aplica la del reverso ni la de un nivel que la carta todavía no tiene.

## Datos al día
- Cartas, legalidad, aclaraciones y reglamento se actualizan solo con `python3 herramientas/actualizar-datos.py` (nunca a mano): baja,
  escribe el informe en `mazos/cambios-datos.md` y prueba sin tocar la app. Contarle al dueño qué cambia (baneos y su mazo primero) y
  recién ahí `--aplicar`. Usarla cuando sale una colección, hay un anuncio de baneos o el dueño lo pide; no se programa sola.
- El reglamento corre los números entre versiones. Si la herramienta frena por una regla citada, corregir el código y volver con
  `--citas-revisadas`. Citar siempre la regla que dice lo que se afirma, no una cercana.
- Un texto corregido puede dejar de entenderse: comparar los motores (`mazos/comparar*.js`) con los datos viejos y los nuevos.

## Publicación
- Todo lo que entra a `main` sale en minutos a https://gustavoacuna1987-ux.github.io/mesa-de-jueces/
  (`.github/workflows/publicar.yml`: pruebas en Chrome y luego GitHub Pages).
- Si cambian archivos de la app, subir `VERSION` en `web/sw.js` (si no, el iPhone puede seguir con la copia vieja).
- Si se agrega un archivo a `web/js/` o `web/css/`, sumarlo a `ARCHIVOS` en `web/sw.js` y a las pruebas.

## Entorno
- Servidor local sin caché: `python3 pruebas/servidor-local.py` (puerto 8650). Mesa en `/web/`, pruebas en `/pruebas/`.
- Pruebas completas como en GitHub: con el servidor andando, `python3 pruebas/correr-chrome.py`.
- GitHub CLI en `~/.local/bin/gh`.

## Plan
`PLAN.md`: etapas 0 (base), 1 (mesa nueva), 2 (partidas de prueba, `web/js/partida.js`) y 3 (estadísticas,
`web/js/estadisticas.js`) hechas; siguen contra otro mazo y práctica de reglas, cuando el dueño lo pida.
Nombre elegido por el dueño el 04-12-2026: Playmat (con rediseño de tapete). Renombrar el repositorio cambia la dirección web: solo si el dueño lo pide.
La lista real del dueño se guarda solo en `mazos/` (ignorada por git) para probar en local.
