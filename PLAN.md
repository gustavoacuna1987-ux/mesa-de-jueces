# Mesa de Jueces: plan para pulirla y agrandarla

Escrito el 04-12-2026. La versión de partida es `referencia/mesa-de-jueces-v5.html` (copia del archivo que estaba en Descargas). Las decisiones se tomaron el mismo día (ver «Decisiones tomadas»); las etapas 0 y 1 ya están hechas.

## Qué es hoy

Un solo archivo HTML de 13 MB que funciona sin internet (las imágenes de cartas sí necesitan conexión). Trae dentro:

- El reglamento completo (Comprehensive Rules del 07-08-2026, 3.161 reglas).
- 35.931 cartas y 78.556 rulings oficiales.
- Un **motor de reglas** que valida cada acción (timing, prioridad, pila, ataques y bloqueos, objetivos, acciones basadas en estado) y cita la regla exacta.
- Un **motor de disparos** que lee el texto de cada permanente y pone en la pila lo que corresponde.
- Un **contador de efectos simples** (daño a cada oponente, vidas, fichas) para llevar la cuenta de combos largos.
- Seis pestañas: Escenario, Simulador de pila, Mazos, Cartas, Reglas y Cómo se usa.

Probado con el ejemplo de Ulalek + 2× Echoes of Eternity → Glaring Fleshraker: arma la pila de 7 disparos, calcula 84 de daño a cada oponente y prueba los 35 órdenes distintos. **El motor está bien y se conserva.** Lo que falla es cómo se usa.

## Problemas de UX encontrados

1. **Las cartas no se ven en la mesa.** El campo, la mano y la pila son listas de texto; la imagen solo aparece al abrir el detalle de una carta.
2. **Hay dos mesas distintas.** «Escenario» y «Simulador de pila» tienen cada una su propio tablero; lo que armas en una no pasa a la otra.
3. **Registrar una jugada es llenar un formulario**: elegir quién, elegir tipo de acción en un desplegable, escribir el nombre en inglés y pulsar «Validar». En una mesa real uno toca la carta y la juega.
4. **Las fases ocupan media pantalla**: doce filas en la columna izquierda para algo que cabe en una barra.
5. **No guarda nada.** Al recargar se pierden el mazo y la mesa.
6. **En pantallas chicas no sirve**: son tres columnas fijas (270 + centro + 360 px) que se apilan en una sola columna larguísima bajo 1.200 px.
7. **Letra muy chica y gris** (10 a 12 px en muchos rótulos) y mucho texto de ayuda en bloques largos.
8. **Ruido arriba**: el contador de cartas, rulings y reglas ocupa la cabecera de todas las pestañas.

## Hacia dónde crece (lo que eligió el dueño)

Las cuatro direcciones, en computador **y** en iPhone/iPad:

- **A. Partidas de prueba** con tu mazo: barajar, robar 7, mulligan y jugar turnos en una mesa visual.
- **B. Tu mazo contra otro mazo**, en la misma pantalla.
- **C. Estadísticas del mazo**: probabilidades de robo y de maná, simulando miles de manos.
- **D. Práctica de reglas**: preguntas tipo juez sobre tus cartas.

## Cómo queda armada

**Una sola mesa.** Todo gira en torno a una mesa visual con las cartas a la vista: mano abajo, campo en el centro, rival arriba, la pila como columna de cartas a un costado, y biblioteca, cementerio, exilio y zona de mando como montones que se abren al tocarlos. El simulador de pila deja de ser otra pestaña: es un panel de análisis («¿en qué orden conviene?») que se abre sobre la pila de la mesa.

Pestañas nuevas: **Mesa** · **Mazos** · **Estadísticas** · **Práctica** · **Consulta** (cartas y reglas juntas).

**Jugar tocando cartas.** Tocar una carta muestra lo que se puede hacer con ella *ahora* (jugar, lanzar, activar, atacar), según el motor. Lo que no se puede aparece apagado con la razón y la regla. En computador además se arrastra entre zonas. Deshacer siempre disponible.

**Turno en una barra** arriba, con la fase actual marcada; los pasos sin decisiones (enderezar, robar) avanzan solos.

**Teléfono.** En el iPhone la mesa se ve en vertical: rival arriba compacto, tu campo al medio, la mano como abanico deslizable abajo, la pila como cajón que sube. Botones de al menos 44 px.

**Guarda lo tuyo** en el navegador: mazos, la última partida y la práctica. Más un botón de copiar/pegar respaldo, porque lo guardado en el navegador del computador no aparece solo en el iPhone.

**Datos más livianos.** Se separan del HTML en archivos aparte que cargan por partes: primero lo necesario para jugar, los rulings recién cuando se consultan. Así el iPhone no tiene que descomprimir 35 MB al abrir.

## Por etapas (cada una se puede usar al terminarla)

| Etapa | Qué se entrega | Tamaño |
|---|---|---|
| 0. Base | Separar el archivo en partes (datos, motores, interfaz). Pruebas del motor con el ejemplo de Ulalek (debe seguir dando 84). Guardado. Dónde se publica. | Mediano |
| 1. Mesa nueva | La mesa visual con imágenes, una sola mesa, tocar para jugar, barra de turno, panel de análisis de la pila, versión de teléfono. Arregla los 8 problemas de UX. | Grande |
| 2. Partidas de prueba (A) | Cargar mazo, barajar, mulligan de Londres, robar, maná que sale de girar tierras, turnos completos, deshacer. Commander: comandante en la zona de mando y su impuesto. | Grande |
| 3. Estadísticas (C) | Probabilidad de tener cada carta clave en el turno X, maná a tiempo, cuántas manos se quedan con mulligan, todo con miles de manos simuladas. | Mediano |
| 4. Contra otro mazo (B) | Dos mazos en la mesa; tú manejas ambos lados y la mano del rival se puede tapar. | Mediano |
| 5. Práctica de reglas (D) | Preguntas armadas desde situaciones que el motor puede verificar («¿puedes lanzar esto ahora?», «¿qué se resuelve primero?») más preguntas escritas sobre las cartas de tu mazo, con la regla como respuesta. | Mediano |

## Límites honestos

- **Sin rival automático.** En «contra otro mazo» el dueño mueve los dos lados. Un rival que juegue solo es otro proyecto, mucho más grande.
- **El «goldfish» (en qué turno matas sin interacción)** necesita que la máquina decida jugadas. Se deja para después de la etapa 3; primero van las probabilidades, que son exactas.
- **El motor no ejecuta el texto completo de cada carta**: valida timing, pila y palabras clave, y aplica efectos simples. Lo que no entiende, lo deja para que el dueño lo resuelva a mano (y lo dice).
- **Imágenes**: vienen de Scryfall y necesitan internet. Sin conexión se ve la carta en texto.

## Decisiones tomadas (04-12-2026)

- **Dónde vive:** GitHub Pages, repositorio público aparte (`mesa-de-jueces`).
- **Primero:** etapas 0 (base) y 1 (mesa nueva). Las demás esperan.
- **Mazos:** se importan desde ManaBox (texto o CSV exportado), además de MTGA/Moxfield/texto plano.
- Nombre: se mantiene «Mesa de Jueces» mientras el dueño no diga otra cosa.

## Avance

- **Etapa 0 (hecha, 04-12-2026):** datos separados en `web/datos/` (cartas y reglas al abrir, rulings cuando se piden), motores en `web/js/`, guardado de mesa y mazos en el navegador, 20 pruebas (`pruebas/`) que corren en Chrome en cada publicación. Publicada en GitHub Pages.
- **Etapa 1 (hecha, 04-12-2026):** mesa visual con imágenes, una sola mesa, tocar para jugar (con la regla cuando no se puede), barra de turno, panel de análisis sobre la pila con «aplicar el mejor orden», deshacer/rehacer, versión de teléfono (pila y bitácora en un cajón), importación desde ManaBox, instalable y sin internet.
- **Tablero (04-12-2026):** en Mac el campo se cortaba (la mano ocupaba su tamaño completo y el campo era lo único que se encogía). Ahora la mesa prueba varios acomodos (3, 2 o 1 fila; bajar de línea o superponer) y se queda con el que deja ver más de cada carta; la mano del rival va en su encabezado y la tuya asoma desde abajo. Prueba: con 20 permanentes ninguna carta queda cortada.
- **Etapa 3 (hecha, 04-12-2026):** pestaña Estadísticas (`web/js/estadisticas.js` el motor, `web/js/vista-estadisticas.js` la pantalla). Detalle abajo.
- **Etapa 2 (hecha, 04-12-2026):** partidas de prueba con biblioteca, mulligan, robo automático, mirar/buscar y maná real. Detalle abajo. Probada con el mazo Eldrazi del dueño (las 100 cartas se reconocen).

## Etapa 2: partidas de prueba (detalle, hecha)

Con el mazo Eldrazi del dueño (100 cartas, Ulalek; importado de ManaBox) como caso real.

1. **Empezar:** «Jugar una partida» desde Mazos, la mesa vacía o Partida. Se elige tu mazo, el del rival (o ninguno: el rival solo tiene vidas) y quién empieza. El comandante va a la zona de mando (CR 903.6), se baraja (103.3) y cada uno roba 7 (103.5).
2. **Mulligan de Londres** (103.5): barajar la mano de vuelta y robar 7; al quedarse, se eligen las cartas que van al fondo. En multijugador y Brawl el primero es gratis (103.5c).
3. **Biblioteca de verdad:** un montón en la mesa con el número de cartas. Robo automático en el paso de robar (504.1); quien empieza en 1 contra 1 no roba en su primer turno (103.8a), en Commander sí (103.8c). Robar de una biblioteca vacía avisa que se pierde (121.4, 704.5b). Los efectos «roba N» roban de verdad.
4. **Tocar la biblioteca:** robar, mirar las de arriba y mandarlas arriba, al fondo, al cementerio o a la mano (adivinar 701.22a, vigilar 701.25a), buscar una carta y barajar (701.23a, 701.24a). Cartas de la mano o del campo pueden ir arriba o al fondo.
5. **Maná de verdad:** girar tierras y artefactos agrega maná a la reserva, eligiendo el color cuando la carta da a elegir (Command Tower usa la identidad del comandante). Al lanzar o activar, el coste se paga de la reserva (601.2h), con el impuesto de comandante. La reserva se vacía al cambiar de paso (106.4).
6. **Turnos:** contador de «tu turno N.º»; si el rival no tiene mazo, un botón salta su turno completo. Aviso de descartar hasta 7 en la limpieza (514.1).
7. **Pruebas** de cada punto, y que el ejemplo de Ulalek siga dando 45 / 35 órdenes / 135 con 2 de maná (antes 84 / 570, corregido el 05-12-2026).

Queda para después: tapar la mano del rival y jugar sus turnos con cartas (etapa 4), y que la máquina decida jugadas.
- **Por probar con el dueño:** su lista real exportada de ManaBox, y una pasada en el iPhone.

## Etapa 3: estadísticas (detalle, hecha el 04-12-2026)

Una pestaña nueva, **Estadísticas**, que responde preguntas de construcción con tu mazo. Se calcula solo al
apretar «Calcular» (se ve el avance); nada corre a escondidas.

1. **Mano inicial (exacto):** cuántas tierras traen las 7 cartas (de 0 a 7), con la probabilidad de cada caso
   calculada con la fórmula hipergeométrica, sin simular. En Commander se baraja sin el comandante (99 cartas).
2. **Mulligan (simulado):** con tu regla («me quedo con entre 2 y 5 tierras», ajustable), qué porcentaje de
   las partidas se queda con 7, con 6 y con 5 o menos. Mulligan de Londres; el primero gratis en Commander.
3. **Maná por turno (simulado, 10.000 partidas):** con cuánto maná empiezas cada turno del 1 al 10, contando
   tierras (las que entran giradas cuentan desde el turno siguiente) y aceleradores (Sol Ring, Signets,
   Talismanes, criaturas de maná) que se lanzan apenas se puede. Tabla «llegar a N maná en el turno T».
4. **Colores:** cuántas fuentes de cada color (incluido el incoloro {C}, clave en Eldrazi) tiene el mazo y la
   probabilidad de tener al menos una en el turno 2, 3 y 4.
5. **Cartas clave:** eliges cartas del mazo y ves la probabilidad de haberla visto (exacto) y de haberla podido
   lanzar (simulado) en cada turno. El comandante aparece solo: está siempre disponible en la zona de mando.

**Supuestos (se muestran en la pantalla):** partida en solitario sin interacción («goldfish»); juegas una tierra
por turno si tienes; los aceleradores se lanzan primero; el color no se revisa al lanzar (sí en «Colores»);
en Commander todos roban en el turno 1, en 1 contra 1 quien empieza no roba.

**Pruebas:** la distribución exacta suma 1 y coincide con la fórmula; un mazo de puras tierras tiene exactamente
T maná en el turno T; Sol Ring sube el promedio; la simulación con semilla fija da siempre lo mismo.

## Nombre y diseño (04-12-2026)

- **Nombre: Playmat** (lo eligió el dueño entre Tapete, Prioridad, En Respuesta y Mesa de Pruebas, y propuso Playmat).
- **Diseño de tapete:** paño verde petróleo con costura de bronce, el dorado como acento, logo e ícono nuevos
  (`herramientas/hacer-iconos.py`), menú con íconos y, en el teléfono, la barra de pestañas abajo como en las apps
  («Partida» queda en «Más» de la mesa).
- **Pendiente de consultar:** renombrar el repositorio cambiaría la dirección web (`…/mesa-de-jueces/`). Los datos
  guardados en el navegador siguen con las claves `mdj.*` para no perder mazos.

## Pulir el motor por familias, no carta por carta (aprobado el 05-12-2026; pasos 1, 2 y 3 hechos)

El dueño vio que Titans' Vanguard no hacía nada al lanzarla ni al atacar, y pidió dejar de arreglar interacciones
sueltas y pulir el motor entendiendo cómo funciona Magic. Se midió qué entiende Playmat del mazo de Ulalek:

| Tipo de habilidad | Las entiende | No hace nada |
|---|---|---|
| Disparadas («cuando…») | 25 | 20 |
| Activadas («coste: efecto») | 61 | 11 |
| Texto de instantáneos y conjuros | 1 | 7 |
| Estáticas (37 efectos, además de palabras clave como Devoid o Annihilator) | solo rebajas de coste, maná y disparos extra | casi todas |

Lo peor no es lo que falta: es que **falla en silencio**. El disparo de Titans' Vanguard al atacar sí va a la pila,
pero se resuelve sin hacer nada y sin avisar. Errores encontrados al medir:
- Titans' Vanguard: no lee «cuando la lanzas **y** cuando ataca», ni «pon un contador +1/+1 en cada criatura incolora».
- Garruk's Uprising con Forsaken Monument: Ulalek es 4/7, pero Playmat solo mira el 2/5 impreso y no robaría.
- Pathrazer of Ulamog: «can't be blocked except by three or more» se lee como «no puede ser bloqueada».
- Twins of Discord («whenever you attack»), Matter Reshaper al morir y Forsaken Monument (maná extra) no hacen nada.
- No se calcula el daño de combate, ni Annihilator, ni la arrolladora (trample).

### Cómo se haría (cada paso se puede usar al terminarlo)
1. [x] **Nunca en silencio, y un mapa de lo que entiende.** Toda habilidad que Playmat no sabe hacer avisa al resolverse
   («hazlo a mano») y ofrece el ajuste a mano. En Mazos, «Qué entiende Playmat de este mazo»: cada carta con ✓,
   parcial o a mano. El mismo mapa es una prueba automática: si un cambio rompe algo, baja la cuenta.
   Hecho (`web/js/cobertura.js`): al resolverse avisa lo que no sabe hacer (CR 608.2) y al entrar lo que no aplica
   solo. Línea base del mazo de Ulalek: 144 de 231 habilidades solas, 8 a medias, 79 a mano.
2. [x] **Características vivas (capas, CR 613).** Una sola función calcula cómo está cada permanente ahora: poder y
   resistencia (impreso + contadores + «+2/+2» de otras cartas), habilidades que le dan (arrolladora de Garruk's
   Uprising, maná de Path of Annihilation), tipos y colores (Imprisoned in the Moon, el tipo elegido de Roaming
   Throne). Todo lo demás (poder 4 o más, volar, incolora) lee de ahí.
   Detalle (aprobado el 05-12-2026 al pedir «sigue»):
   - Capas que se calculan (CR 613.1): 4 tipos (Imprisoned in the Moon, el tipo elegido de Roaming Throne), 5 colores
     (Imprisoned: incolora), 6 habilidades («Creatures you control have trample», «Eldrazi you control have "{T}: Add
     one mana of any color."», lo que da un aura o un equipo, Annihilator X de Ulamog, the Defiler; perder todas las
     habilidades), 7 poder y resistencia (impreso, «+2/+2» de otras cartas, auras y equipos, contadores +1/+1 y −1/−1).
     Una carta que perdió sus habilidades deja de dar sus efectos (Imprisoned sobre Forsaken Monument).
   - Auras y equipos se unen a un permanente: el aura pregunta a qué al resolverse (en la mesa real se elige al
     lanzarla, CR 303.4a; los objetivos al lanzar llegan en el paso 3); «Equipar {N}» usa la pila, solo a velocidad de
     conjuro y a una criatura tuya (CR 702.6a). Si lo encantado se va, el aura va al cementerio (704.5m) y el equipo
     queda suelto (704.5n). También «Unir a…» a mano.
   - Lo usan: disparos («criatura con poder 4 o más», «incolora»), condiciones «si controlas…», disparos extra (Echoes,
     Roaming Throne), atacar y bloquear (prisa, defensor, vigilancia, volar, alcance, amenaza), las habilidades de
     maná que dan otras cartas, las acciones basadas en estado (resistencia 0, CR 704.5f) y el mapa.
   - En la mesa se ve el poder y la resistencia de ahora cuando no es el impreso, y en la hoja de la carta, de dónde
     sale cada cambio. Se arregla también «solo la pueden bloquear tres o más» (Pathrazer of Ulamog).
   Hecho (`web/js/caracteristicas.js`, 05-12-2026): Ulalek con Forsaken Monument es 4/7 y Garruk's Uprising roba;
   Imprisoned in the Moon vuelve tierra incolora a una criatura y le quita sus efectos; Eldrazi Conscription y
   Lightning Greaves se unen y dan lo suyo; Equipar usa la pila. Al probar se vio que Imprisoned no puede encantar
   a Forsaken Monument (es artefacto, no criatura): el motor lo rechaza. Mazo de Ulalek: 156 de 231 habilidades
   solas (antes 144), 8 a medias, 67 a mano. Arrolladora y aniquilador ya se calculan, pero hacen algo recién con
   el combate (paso 4).
3. [x] **Lector por gramática.** En vez de una regla por carta:
   - *Momentos* (cuándo se dispara): al lanzar (la carta u otra), al entrar, al atacar (ella o «cuando atacas»), al
     morir o salir, al empezar un paso, al ponerle contadores, al girar para maná; habilidades con dos momentos («y»);
     condiciones «si…» (ya hecho).
   - *Verbos* (qué hace), cada uno programado y probado una vez: robar, ganar o perder vidas, daño, fichas, poner
     contadores (a un objetivo o «a cada…»), exiliar, destruir, devolver, sacrificar (objetivo o «cada…»), buscar,
     mirar las de arriba, moler o exiliar de arriba, ganar el control, contrarrestar, girar y enderezar.
   - *Objetivos*: si el efecto dice «target», Playmat pide elegirlo entre los legales (como el Amplifier) (CR 601.2c).
   Detalle (aprobado el 05-12-2026 al pedir «sigue»). Lo que quedaba a mano en el mazo de Ulalek, por familia:
   - *Con objetivo* (la familia más grande, 16 habilidades): exiliar (Devourer of Destiny, Ugin, Eye of the Storms,
     Ulamog, the Ceaseless Hunger, World Breaker), destruir (Tectonic Edge, Ugin, the Ineffable), devolver a la mano
     (Ugin's Binding, Ingenuity Engine), devolver del cementerio al campo o a la mano (Artisan of Kozilek, Spawnbed
     Protector), contrarrestar salvo que pague (Hope-Ender Coatl), «+3/−3 hasta el fin del turno» y «exiliar y
     devolver girada» (Eldrazi Confluence).
     Cómo: cuando algo con «target» llega a la pila, Playmat abre «Elige el objetivo» con los legales (tipo, color,
     quién lo controla, cementerio o pila; manto y antimaleficio lo impiden, CR 115.4, 702.11b, 702.18b). «Hasta
     uno» permite ninguno. Si no hay ninguno legal, el disparo sale de la pila (CR 603.3d). Al resolverse se revisa
     que siga siendo legal; si no, no hace nada (CR 608.2b).
   - *A cada uno*: «pon un contador +1/+1 en cada criatura incolora que controlas» (Titans' Vanguard), «cada jugador
     sacrifica los permanentes con color» (All Is Dust), «devuelve cada permanente que no es tierra que no controlas»
     (Ugin's Binding desde el cementerio).
   - *Momentos*: «cuando la lanzas **y** cuando ataca» (Titans' Vanguard), «cuando atacas» (Twins of Discord),
     «cuando le ponen contadores +1/+1» (Basking Broodscale), «cuando giras un permanente para {C}» (Forsaken
     Monument agrega {C} más; es habilidad de maná, no usa la pila, CR 605.1b).
   - *Sueltos*: «Untap this artifact» y «no se endereza en tu paso de enderezar» (Basalt Monolith), buscar una tierra
     básica de dos o tres tipos (Landscapes), «Timeless Lotus enters tapped» (con su nombre).
   - Queda para después (se avisa «a mano»): kicker al lanzar (Wastescape Battlemage, Sowing Mycospawn), mirar las de
     arriba (Ancient Stirrings, Herald's Horn, Matter Reshaper), ganar el control (Hideous Taskmaster, Emrakul) y
     exiliar la biblioteca del rival (los Ulamog: Playmat no lleva la biblioteca del rival).
   Hecho (`web/js/gramatica.js`, 05-12-2026): objetivos con su hoja «Elige el objetivo», los verbos de arriba, «a
   cada uno», los momentos nuevos y los sueltos. También se arregló que «cuando esta criatura muere» no se disparaba
   nunca (Matter Reshaper, Solemn Simulacrum: ahora miran hacia atrás, CR 603.10a) y que las búsquedas con «o»
   (Bloodstained Mire, Landscapes) no encontraban nada (publicado aparte el mismo día). Los modos de Eldrazi
   Confluence siguen a mano: falta elegir modos al lanzar un hechizo. Mazo de Ulalek: 176 de 231 solas (antes 156).
4. [x] **Combate completo.** Daño de combate (sin bloquear al jugador, bloqueadas a sus bloqueadores, arrolladora,
   toque mortal, muertes por estado CR 704.5g), daño de comandante, Annihilator, «ataca cada combate si puede» y
   «solo la pueden bloquear tres o más».
   Detalle (aprobado el 05-12-2026 al pedir «sigue»):
   - Arreglo previo: al pasar de paso se borraban los atacantes, así que al llegar a bloqueadores ya no había nadie
     atacando. Las criaturas quedan en combate hasta que termina el combate (CR 506.4).
   - Atacar: en mesa de 3 o 4, cada atacante elige a qué oponente ataca (CR 506.2). «Ataca cada combate si puede»
     (Ulamog's Crusher) es error si no se declara pudiendo (CR 508.1d).
   - Aniquilador (Pathrazer, Artisan, Nulldrifter, Crusher, Conscription, Ulamog, the Defiler): al atacar se dispara
     una vez por cada instancia (CR 702.86a-b); al resolverse el defensor elige qué sacrificar (Playmat pregunta).
   - Twins of Discord: al atacar eliges par o impar; las criaturas con ese valor de maná no pueden bloquear este turno.
   - Daño de combate, al empezar el paso de daño, como acción del turno (CR 510.1): las no bloqueadas al jugador;
     las bloqueadas reparten entre sus bloqueadoras (letal a cada una antes de seguir, CR 510.1c); con arrolladora
     el resto va al jugador (702.19b); toque mortal hace letal 1 punto (702.2c); vínculo vital da vidas (702.15b);
     «daña primero» y «doble daño» hacen un paso de daño extra antes (510.4). Luego mueren las que tienen daño letal o
     de toque mortal (704.5g-h), salvo las indestructibles. El daño marcado se borra en la limpieza (514.2).
   - Daño de comandante: si el atacante es un comandante, se suma al contador de 21 (CR 903.10a).
   - En la mesa: cada criatura muestra el daño marcado; la bitácora detalla el reparto, y Deshacer lo revierte.
   - Queda para después: «bloodthirst» de Twins, daño a planeswalkers atacados, protección (solo avisa).
   Hecho (`web/js/combate.js`, 05-12-2026): todo lo de arriba. Con «daña primero» los dos pasos de daño quedan en la
   misma entrada de la bitácora (primero y segundo). En mesa de 3 o 4 la hoja de la criatura pregunta «¿A quién
   ataca?». La arrolladora, el toque mortal, el vínculo vital, «daña primero», «doble daño», indestructible y el
   aniquilador pasan a «lo hace solo» en el mapa. Mazo de Ulalek: 192 de 231 solas (antes 176).
5. [x] **Modos y kicker al lanzar** (aprobado el 05-12-2026 al pedir «sigue»).
   - *Modos de un hechizo* (Eldrazi Confluence: «Choose three. You may choose the same mode more than once.»):
     se eligen al lanzar, antes que los objetivos (CR 601.2b). Al poner el hechizo en la pila se abre «Elige los
     modos» con las viñetas; se puede repetir un modo solo si la carta lo dice (700.2d). Después se piden los
     objetivos de cada modo elegido, uno por uno, y al resolverse se hace cada modo en el orden impreso (700.2a).
     Sirve para cualquier «Choose one / two / three / one or more / one or both».
   - *Kicker* (Wastescape Battlemage: «Kicker {G} and/or {1}{U}»; Sowing Mycospawn: «Kicker {1}{C}»): la hoja de la
     carta en la mano ofrece «Lanzar con kicker …» (y «con los dos» cuando dice «and/or»). Se suma el coste del kicker
     al pago (702.33a, 601.2f). Los disparos «When you cast this spell, if it was kicked [with its {G} kicker], …»
     solo se disparan si se pagó ese kicker (es una condición «si» intermedia, 603.4); si no, ni van a la pila.
   - El mapa cuenta el kicker y esos disparos como «lo hace solo». Multikicker (Everflowing Chalice) queda a mano.
   Hecho (`web/js/lanzar.js`, 05-12-2026): la hoja «Elige los modos» se abre sola al lanzar y sigue con los objetivos;
   «Lanzar con kicker …» en la hoja de la carta (avisa si el maná no alcanza). Los modos de una carta ahora cuentan
   como una sola habilidad en el mapa (antes, la línea «Choose three» y cada viñeta por separado), así que el total
   bajó a 228. Mazo de Ulalek: 197 de 228 solas (antes 192 de 231).
6. [x] **Mirar las de arriba y tomar una** (aprobado el 05-12-2026 al pedir «sigue»). Con partida en curso Playmat
   conoce tu biblioteca, así que puede mostrarte las cartas y preguntarte:
   - *Ancient Stirrings*: mira las 5 de arriba; puedes tomar una incolora (las tierras también son incoloras) y
     las demás van al fondo (CR 401.4).
   - *Herald's Horn*: en tu mantenimiento mira la de arriba; si es una criatura del tipo elegido, puedes ponerla
     en tu mano; si no, queda arriba.
   - *Matter Reshaper* (al morir): revela la de arriba; si es un permanente de valor 3 o menos puedes ponerla en el
     campo, y si no la pones (o no puede ir), va a tu mano.
   Se abre una hoja con las cartas vistas y solo las que cumplen se pueden tomar. Sin partida en curso, avisa que
   se hace a mano. Queda para después: Devourer of Destiny (mano inicial), el +1 de Ugin, Sire of Stagnation
   (biblioteca del rival).
   Hecho (`web/js/mirar.js`, 06-12-2026): las tres cartas, con la hoja «las N de arriba». Mazo de Ulalek: 200 de 228
   solas (antes 197; medido con el comandante cargado, que es lo que hace contar Command Tower y parecidas).
7. [x] **Ganar el control** (aprobado el 06-12-2026 al pedir «sigue»).
   - *Hideous Taskmaster* (al lanzarlo): eliges hasta una criatura del rival; pasa a tu lado de la mesa hasta el fin
     del turno, se endereza y gana arrolladora, prisa y aniquilador 1 (CR 613.1b, capa 2 y capa 6). En la limpieza
     vuelve a quien la controlaba (514.2). En mesa de 3 o 4 Playmat solo lleva el campo del Oponente 1: las de los
     otros se hacen a mano. Sirve también para «gain control of target … (until end of turn)».
   - Si una criatura prestada muere o vuelve a la mano, va al cementerio o la mano de su **dueño**, no del que la
     controla (CR 400.3, 108.3).
   - *Emrakul, the Promised End* (al lanzarla): controlas al rival durante su próximo turno (CR 722): Playmat lo
     anuncia al empezar ese turno y lo marca en la barra del turno; tú decides por él. Al terminar ese turno, el
     rival juega un turno extra (500.7): Playmat no le pasa el turno a nadie más.
   - *Hecho el 06-12-2026* (`web/js/control.js`). La criatura prestada lleva la etiqueta «prestada» y su hoja dice
     de quién es; la barra del turno dice «lo controlas tú» durante el turno de Emrakul. Mapa del mazo: 200 → 202
     de 228. De paso: el título de objetivos «hasta uno» ahora dice «Elige hasta 1: …».
8. [x] **Multikicker** (aprobado el 06-12-2026 al pedir «sigue»). En tu mazo solo lo tiene *Everflowing Chalice*.
   - Al lanzarla, la hoja ofrece «Pagar {2} una vez / dos veces / …» además de lanzarla sin pagar: se elige al
     lanzar y es un coste adicional (CR 702.33c, 601.2b); el coste total es su coste + {2} por cada vez.
   - Entra con un contador de carga por cada vez que pagaste (efecto de reemplazo, CR 614.1c, 122.6). Sin pagar
     ninguna vez entra con 0 y Playmat avisa que así no da maná.
   - «{T}: Add {C} for each charge counter»: al girarla agrega un {C} por cada contador de carga (CR 106.4).
   - En general: «for each time it was kicked» usa las veces pagadas (CR 702.33d). El mapa del mazo cuenta las tres
     habilidades de la Chalice como «lo hace solo».
   - *Hecho el 06-12-2026* (`web/js/lanzar.js`). La hoja de la carta marca en dorado lo más que alcanza tu maná.
     Mapa del mazo: 202 → 205 de 228.
9. [x] **Devourer of Destiny desde la mano inicial** (aprobado el 06-12-2026 al pedir «sigue»). Su disparo al
   lanzarla (exiliar un permanente con color) ya lo hace Playmat; falta la habilidad de la mano inicial.
   - En la hoja «Mano inicial», si la tienes, aparece «Revelar Devourer of Destiny» (marcado o no). Al quedarte con
     la mano se revela (CR 103.6, 103.6b): sigue en tu mano (701.20b).
   - Al empezar tu primer mantenimiento va a la pila un disparo: miras las 4 de arriba, puedes dejar una arriba y
     el resto se exilia (406.3). Se elige en la misma hoja de «mirar las de arriba» del paso 6.
   - El mapa del mazo cuenta esa habilidad como «lo hace solo».
   - *Hecho el 06-12-2026* (`web/js/mirar.js`). La casilla «Revelar» viene marcada; si la mandas al fondo con el
     mulligan, no se ofrece. Mapa del mazo: 205 → 206 de 228.
10. [x] **+1 de Ugin, the Ineffable y Cascada** (aprobado el 06-12-2026: «sigue, y considera la Cascada»).
   - *Ugin, the Ineffable* +1: exilias la de arriba de tu biblioteca boca abajo y la miras (406.3: solo tú la ves);
     se crea una ficha Espíritu 2/2 incolora. Cuando esa ficha deja el campo (muere, se exilia, vuelve a la mano…),
     la carta exiliada va a tu mano. En el exilio se marca «boca abajo · vuelve con la ficha».
   - *Cascada* (Ingenuity Engine): al lanzarla se dispara (702.85a) y va encima. Al resolverse, con partida en
     curso, exilia desde arriba hasta la primera carta que no es tierra con valor de maná menor que el del hechizo
     (7). Cuenta el valor de maná, no lo que pagaste: la rebaja de Ugin, the Ineffable no la cambia (202.3).
     La hoja ofrece «Lanzar X gratis» o «No lanzarla»; las demás exiliadas (y esa, si no la lanzas) van al fondo en
     orden al azar.
   - La carta se lanza durante la resolución: no importan los tiempos (una criatura también, 608.2g) y su X vale 0
     (107.3b). Como se lanza, dispara lo de «cuando lanzas»: Ulalek si es Eldrazi (y su copia de «todos tus
     hechizos» también copia la Engine que sigue en la pila: entra como ficha, 707.10, 111.13) y Ugin, Eye of the
     Storms si es incolora. Las copias no se lanzan: no hacen Cascada.
   - Si Ulalek copia la Cascada mientras está en la pila, la copia usa el valor de maná del hechizo original.
   - Sin partida en curso, avisa que se hace en la mesa.
   - El mapa del mazo cuenta Cascada y el +1 de Ugin como «lo hace solo».
   - *Hecho el 06-12-2026* (`web/js/cascada.js`). De paso: una ficha pedida (Espíritu 2/2 incoloro) ya no se
     confunde con otra ficha de la base con el mismo nombre (Espíritu 1/1 blanco), y al lanzar algo durante una
     resolución ya no dice «conservas la prioridad». Mapa del mazo: 206 → 208 de 228.
11. [x] **Ciclo** (aprobado el 23-12-2026 al decir «sí»). En tu mazo: Ash Barrens (ciclo de tierra básica {1}),
   Tranquil Landscape (ciclo {G}{W}{U}) y Twisted Landscape (ciclo {B}{R}{G}).
   - En la hoja de la carta en tu mano aparece «Ciclo …» además de «Jugar la tierra». Se puede en cualquier momento
     en que tengas prioridad (es una habilidad activada, CR 702.29a); en Enderezar y Limpieza no.
   - El coste es el maná y descartar la carta: se cobra de la reserva y la carta va al cementerio al activarlo,
     no al resolverse (602.2b). La habilidad va a la pila y se puede responder.
   - Al resolverse: ciclo → robas una carta; ciclo de tierra básica → buscas una tierra básica, la revelas, va a tu
     mano y se baraja (702.29e), con la misma hoja de «buscar» que ya existe.
   - El mapa del mazo cuenta Ciclo y sus variantes como «lo hace solo».
   - *Hecho el 23-12-2026* (`web/js/lanzar.js`). Mapa del mazo: 208 → 211 de 228.
12. [x] **Paquete de cuatro** (aprobado el 23-12-2026: «primero arregla las pruebas en el Mac y luego con el paquete de las 4»).
   - Timeless Lotus «entra girada» y Pathrazer of Ulamog «solo la bloquean tres o más criaturas»: la mesa ya lo
     hace (CR 614.1c, 509.1b); falta que el mapa del mazo lo cuente.
   - Tendo Ice Bridge: entra con un contador de carga (614.1c). Su habilidad de maná quita ese contador como coste:
     sin contador, el juez dice que no se puede (602.2b) y el maná no se agrega.
   - Nulldrifter: en la hoja de la carta en tu mano, «Lanzar por evocar {2}{U}». Es un coste alternativo (118.9):
     igual robas dos (es «cuando la lanzas») y al entrar se dispara su sacrificio (702.74a). No se combina con
     lanzarla gratis (118.9a). Una copia del hechizo (Ulalek) también queda evocada, igual que copia el kicker
     (707.10): su ficha también se sacrifica.
   - *Hecho el 23-12-2026* (`web/js/lanzar.js`). Si solo alcanza para evocar, se destaca esa opción. Mapa del mazo: 211 → 215 de 228.
13. [x] **Los dos Ulamog** (aprobado el 23-12-2026: «sí, sigue con los dos Ulamog»).
   - El rival exilia de su biblioteca: la mitad de arriba redondeada hacia arriba (Ulamog, the Defiler, al lanzarlo,
     CR 107.1a) o las 20 de arriba (Ulamog, the Ceaseless Hunger, al atacar, 701.13a). Playmat no lleva la
     biblioteca de los rivales: se abre una hoja donde anotas cuántas cartas tiene (calcula cuántas exilia y cuántas
     le quedan; si queda en 0, avisa que pierde al robar, 704.5b) y, si quieres, la de mayor valor de maná, que queda
     en su exilio. Si el que exilia eres tú (lo lanzó un rival), se exilian de verdad de tu biblioteca.
   - Ulamog, the Defiler entra con tantos contadores +1/+1 como el mayor valor de maná entre las cartas del exilio
     (de todos; las boca abajo no cuentan, 406.3a). Su aniquilador X ya se calculaba con esos contadores: ahora el
     mapa del mazo lo cuenta.
   - Custodia (Ward) sigue a medias: es otro paso (también la tienen Roaming Throne y Sire of Seven Deaths).
   - *Hecho el 23-12-2026* (`web/js/cascada.js`). De paso: los disparos reconocen el nombre corto de una carta
     («Whenever Ulamog attacks», CR 201.5c); antes el de Ulamog, the Ceaseless Hunger no se disparaba. Mapa: 215 → 219 de 228.
14. [x] **Custodia (Ward)** (aprobado el 23-12-2026: «sí, sigue con Ward»). En tu mazo: Ulamog, the Defiler
   (sacrificar dos permanentes), Roaming Throne ({2}) y Sire of Seven Deaths (pagar 7 vidas).
   - Cuando un hechizo o habilidad de un oponente elige como objetivo un permanente con custodia, se dispara la
     custodia encima en la pila (CR 702.21a). Sirve en los dos sentidos: también si tú apuntas a algo de un rival.
   - Al resolverse, una hoja pregunta si quien controla eso pagó. Si no pagó, se contrarresta (701.6a/b). Si pagó,
     Playmat cobra lo que pueda: el maná de su reserva, las vidas, o abre la hoja para elegir los permanentes a
     sacrificar. Si no tiene permanentes suficientes, no puede pagar y se contrarresta (118.3).
   - Solo cuenta cuando el objetivo se elige con la hoja de objetivos de Playmat (o al activar una habilidad con
     objetivo); si el objetivo se escribe a mano, sigue siendo un aviso.
   - *Hecho el 23-12-2026* (archivo nuevo `web/js/custodia.js`). Mapa del mazo: 219 → 222 de 228.
15. [x] **Desde el cementerio: World Breaker y Ugin's Binding** (aprobado el 23-12-2026: «sí, sigue»).
   - Funcionan solo desde el cementerio porque se sacan de ahí (CR 113.6m).
   - World Breaker: en tu cementerio, la carta tiene «Activar: {2}{C}, sacrificar una tierra». Eliges qué tierra
     sacrificas; se cobra el maná de la reserva y la habilidad va a la pila (se puede responder). Al resolverse, si
     sigue en el cementerio, vuelve a tu mano. En el campo ya no ofrece esa habilidad.
   - Ugin's Binding: cuando lanzas un hechizo incoloro de valor de maná 7 o más (también tu comandante), se dispara
     desde tu cementerio. Al resolverse decides si la exilias; si lo haces, se dispara «cuando lo haces» (603.12)
     y devuelve a la mano de su dueño cada permanente que no sea tierra y que no controles. Cada copia en el
     cementerio se dispara por separado.
   - *Hecho el 23-12-2026* (archivo nuevo `web/js/cementerio.js`). Mapa del mazo: 222 → 224 de 228.
16. [x] **Las cuatro últimas** (aprobado el 23-12-2026: «sí, sigue»).
   - Cascading Cataracts: «{5}, {T}: agrega cinco manás en cualquier combinación de colores». Al activarla se abre
     una hoja con los cinco colores (− y +); se agrega cuando suman cinco. El incoloro no es un color (CR 106.1a).
   - Twins of Discord: tus otras criaturas incoloras tienen sed de sangre 2. Playmat anota el daño que recibe cada
     jugador en el turno (combate, efectos, tierras que hacen daño). Si un rival recibió daño, la criatura entra con
     dos contadores +1/+1 por cada copia de Twins (CR 702.54a y c). Si no hay daño anotado, lo dice, por si el daño
     se anotó a mano. Sirve también para cartas con «Bloodthirst N» impreso.
   - Emrakul, the Promised End: la protección se lee completa («protection from instants», de colores, de tipos o
     de todo). No puede ser objetivo de hechizos ni habilidades con esa cualidad (no aparece en la lista), no puede
     ser bloqueada por criaturas con esa cualidad y se previene el daño de combate de esas fuentes (CR 702.16).
   - Aetheric Amplifier: Playmat lleva los contadores de los jugadores (veneno, energía, experiencia). Se ven junto al
     nombre del jugador y se cambian tocando el nombre. El segundo modo los dobla (CR 701.10e). Con 10 de veneno, ese
     jugador pierde (CR 704.5c).
   - *Hecho el 23-12-2026*. De paso se corrigió que el texto de ayuda de la protección («can't be blocked… by anything
     black») hacía que la criatura pareciera imbloqueable. Mapa del mazo: 224 → 228 de 228.
   - *Revisión del 23-12-2026, tras jugar*: Conduit of Ruin copiado por Ulalek funcionaba según las reglas (la última
     búsqueda baraja y se pierde la carta que dejó la primera, CR 701.24a), pero no lo avisaba. Ahora la hoja de la
     segunda búsqueda lo dice y ofrece «No buscar» para conservarla. Ugin's Labyrinth sin carta de 7+ también estaba
     bien; su opción de maná ahora dice que sin carta exiliada da {C}.
   - *Revisión del 24-12-2026, tras jugar*: las tierras de dolor y los Talismanes cobraban el daño con los dos colores,
     pero la hoja solo lo decía en el primero. Ahora cada opción de color dice lo que cuesta («Recibes 1 de daño: 40 → 39»),
     y también la vida de Corrupted Crossroads, el {1} de Opal Palace y el contador de Tendo Ice Bridge.
   - *Segunda revisión del 24-12-2026*: Plains, Island, Swamp, Mountain y Forest no ofrecían maná, solo «Girar» (su
     texto va entre paréntesis y Playmat lo saltaba). Ahora lo dan por su tipo (CR 305.6), igual que las duales tipo
     Bayou, y «Girar» avisa que no agrega maná. El mapa de cobertura no lo veía: solo mide habilidades escritas.
   - *Auditoría del 24-12-2026*: se jugaron las cartas del mazo con ~95 jugadas de prueba y se comparó con su texto y las
     reglas. Corregido, cada cosa con su prueba:
     - Pagar: sacrificar como coste (tierras buscadoras, Hedrons, World Map, Tectonic Edge, Spawn y Scion; Ingenuity Engine
       pregunta cuál); híbridos (Ulalek con CCCC y un color); la rebaja también baja kicker y multikicker; no se paga vida
       que no se tiene. Con Ulalek en la mesa, lo genérico se paga dejando {C}{C} para su disparo.
     - Maná: mareo de invocación en habilidades de maná; Exotic Orchard avisa los colores que ninguna tierra rival da;
       Path of Ancestry adivina 1 y Opal Palace pone contadores al comandante.
     - Efectos: Kozilek's Unsealing solo con 4, 5 o 6; Tomb of the Spirit Dragon cuenta criaturas incoloras; las fichas entran
       con la sed de sangre de Twins; regla de leyendas (se elige con cuál quedarse); no se equipa a una criatura con manto.
     - Avisos: «requiere objetivos» solo si los pide el hechizo; Sire of Stagnation; Labyrinth sin carta exiliada; Tectonic Edge.
     - Lección: el mapa de cobertura dice si se entiende el texto, no si el resultado es correcto. Eso solo se ve jugando.
     - Límite: Playmat no lleva las tierras de los oponentes 2 y 3 ni las bibliotecas rivales; ahí avisa en vez de decidir.

Orden sugerido: 1 → 2 → 3 (por familias de verbos, midiendo el mapa en cada una) → 4. La lista real del mazo no se
sube al repo: el mapa lee el mazo cargado en el navegador; las pruebas usan cartas sueltas.

## Contadores, lealtad y Ugin, Eye of the Storms (aprobado y hecho el 05-12-2026)

El dueño propuso la jugada Aetheric Amplifier + Ugin, Eye of the Storms: doblar los 7 contadores de lealtad de Ugin a
14 y activar −11 en el mismo turno. Es legal (CR 701.10e, 606.3, 606.6), pero hoy Playmat no lleva contadores:
dejaría usar −11 con 7 de lealtad, no dobla nada y no lee los modos («•») de Aetheric Amplifier.

- [x] **Contadores en los permanentes.** Los planeswalkers entran con su lealtad impresa (CR 306.5b) y se ve en la carta;
   +N/−N se pagan con contadores (606.4); −N exige tenerlos (606.6); con 0 va al cementerio (704.5i). Ajuste a mano
   en la hoja de la carta (daño, efectos que Playmat no lee). También +1/+1 y otros, por si los doblan.
- [x] **Habilidades con modos** («Choose one —» y viñetas): cada modo es una opción en la hoja.
- [x] **Doblar contadores** (701.10e): Aetheric Amplifier elige un permanente objetivo y al resolverse le pone tantos
   contadores de cada tipo como ya tiene. El segundo modo (contadores del jugador) se avisa y se anota a mano.
- [x] **El 0 de Ugin** agrega {C}{C}{C} usando la pila (es de lealtad, no de maná: CR 605.1a) y avisa que gasta la
   habilidad de lealtad del turno: ya no se puede usar −11.
- [x] **El −11 de Ugin** (aprobado y hecho el 05-12-2026). Al resolverse:
  - Queda una decisión pendiente «buscar y exiliar»: la lista de tus cartas incoloras que no son tierra, para marcar
    las que quieras (botones «Todas» y «Ninguna»). Se exilian y se baraja igual aunque no elijas ninguna (701.23b).
  - Quedan en el exilio marcadas «gratis este turno». Se ven en el botón Exilio, en una acción «Lanzar gratis» y en la
    hoja del exilio, cada una con su botón.
  - Lanzar gratis: no se paga el coste de maná (118.9) y una X vale 0 (107.3b), pero se respeta el momento: criaturas
    y conjuros en tu fase principal con la pila vacía (117.1a). Así que con disparos de «al lanzar» en la pila
    (Ulalek, Ugin, los Eldrazi) hay que resolverlos antes de lanzar la siguiente. Los disparos ocurren igual (603.2).
  - En la limpieza (514.2) termina el permiso: las que no lanzaste quedan en el exilio.
  - Si no hay partida en curso (sin biblioteca), avisa que se haga a mano.

## Corrección: Garruk's Uprising y «con poder 4 o más» (informada por el dueño el 05-12-2026)

Con Ulalek (2/5) y Solemn Simulacrum (2/2), Garruk's Uprising robaba al entrar: Playmat no leía «if you control a
creature with power 4 or greater» (CR 603.4). Tampoco disparaba «Whenever a creature you control with power 4 or
greater enters».

- [x] Las condiciones «si controlas un/una … (con poder N o más)» se revisan al dispararse y al resolverse; si no se
  cumplen, la bitácora dice «No se dispara» y por qué.
- [x] Los disparos «cuando entra una criatura … con poder N o más» miran el poder de la que entra (con sus contadores).

## Corrección del ejemplo de Ulalek (aprobada el 05-12-2026)

El dueño notó que el ejemplo no calzaba con la jugada real: con 5 Wastes, Fleshraker cuesta 3 y quedan {C}{C}, que
alcanzan para pagar **un** disparo de Ulalek. Playmat pagaba los tres sin cobrar el maná (84 a 570 de daño).

- [x] La mesa cobra el {C}{C} de la reserva al resolverse cada Ulalek (CR 603.5); sin maná, avisa (CR 605.3a) y se
  resuelve sin pagar. Las copias de Ulalek que salen en la cadena se pagan mientras alcance.
- [x] «Analizar el orden» usa el maná que te queda en la reserva (se puede cambiar) y la pestaña «Maná extra» muestra
  0, 2, 4, 6 y 8. Pagar siempre que alcance llega al máximo: se comprobó con un modelo aparte que prueba todos los
  órdenes y todas las decisiones de pago.
- Números del ejemplo: sin maná 30; con 2 de maná, 45 (Ulalek abajo) a 135 (Ulalek arriba, copia los 4 disparos de
  Echoes que esperan); con 4, 84 a 570; con 6, 198 a 2.340.

## Cartas con decisiones (aprobado el 04-12-2026, en curso)

El dueño notó al jugar que faltan interacciones: Ugin's Labyrinth no preguntó si exiliar una carta ni dio
{C}{C} después, y Ugin, the Ineffable no rebajó en {2} los hechizos incoloros. Revisando su mazo, son tres familias:

1. **Elecciones al entrar** (9 cartas: Ugin's Labyrinth, Herald's Horn, Urza's Incubator, Roaming Throne,
   Secluded Courtyard, Unclaimed Territory, Solemn Simulacrum, los dos Temples). Al entrar, una hoja pregunta
   (exiliar o no, qué tipo de criatura, adivinar 1…). La elección queda marcada en la carta en la mesa.
2. **Costes rebajados** (7: Ugin, the Ineffable, Herald's Horn, Urza's Incubator, Conduit of Ruin, It That
   Heralds the End, Emrakul, Mutated Cultist). Al lanzar, el coste ya viene rebajado y se dice por qué (CR 601.2f).
3. **Maná con condición** (7: Ugin's Labyrinth con carta exiliada, Eldrazi Temple, Shrine of the Forsaken Gods,
   Corrupted Crossroads, Unclaimed Territory, Secluded Courtyard, Inventors' Fair). La opción de maná aparece
   solo cuando se cumple, y al pagar se avisa si ese maná no sirve para ese hechizo.

Orden: primero Ugin's Labyrinth y Ugin, the Ineffable (los dos casos del dueño), con pruebas; luego el resto.

- [x] **Ugin's Labyrinth** (04-12-2026): al resolverse el disparo se abre «¿qué exilias?» con las incoloras de valor 7+
  de la mano y «No exiliar nada»; la carta queda marcada en la mesa («exilió Ulamog»), da {C}{C} al girarla y su
  otra habilidad la devuelve a la mano (CR 603.5, 607.2a). Vale para cualquier impronta «exile … from your hand».
- [x] **Ugin, the Ineffable** (04-12-2026): «Lanzar» muestra el coste rebajado; al pagar se descuenta {2} menos
  de la reserva y se explica (CR 601.2f). Lee cualquier «X spells you cast cost {N} less to cast».
- [x] **Elecciones al entrar** (04-12-2026):
  - Herald's Horn, Urza's Incubator, Roaming Throne, Secluded Courtyard y Unclaimed Territory piden un tipo de
    criatura al entrar (sugiere los más comunes del mazo; la lista oficial sale de CR 205.3m) y lo muestran en la carta.
  - Los Temples entran girados («This land enters tapped», CR 614.1c) y piden adivinar 1 al resolverse.
  - Solemn Simulacrum (y cualquier «search your library for a … card, put it …») abre la búsqueda con solo las
    cartas que sirven, «No encontré nada» y, si es un «puedes», «No buscar».
  - Corrección: Roaming Throne duplicaba los disparos de cualquier permanente tuyo; ahora solo los de otras
    criaturas del tipo elegido (CR 603.2d).
- [x] **Costes rebajados** (04-12-2026): Herald's Horn (−{1}, tus criaturas del tipo elegido), Urza's Incubator
  (−{2}, las de todos), It That Heralds the End (−{1}, incoloros de valor 7+), Conduit of Ruin (−{2}, primera
  criatura del turno), Emrakul, the Promised End (−{1} por tipo de carta en el cementerio) y Mutated Cultist
  (el próximo hechizo del turno cuesta {1} menos por contador quitado; se pregunta cuántos).
  - Nuevo: los disparos «When you cast this spell» (Kozilek, Ulamog, Conduit, Cultist, Emrakul…) se ponen en la
    pila al lanzar; antes no se disparaban. Echoes of Eternity los duplica; Roaming Throne no (un hechizo no es
    una criatura que controles).
- [x] **Maná con condición** (05-12-2026): el maná de Eldrazi Temple, Shrine of the Forsaken Gods, Corrupted
  Crossroads, Secluded Courtyard y Unclaimed Territory va aparte en la reserva, con una etiqueta que dice para qué
  sirve («solo Eldrazi incoloros»). Al pagar se usa primero si el hechizo cumple; si no cumple, se avisa (CR 106.6).
  «Lanzar» dice qué maná usará. Se vacía al cambiar de paso; tocando la etiqueta se quita a mano.
  - Shrine solo da {C}{C} con 7 tierras e Inventors' Fair solo busca con 3 artefactos (CR 602.5b); el disparo de
    Inventors' Fair revisa los 3 artefactos al dispararse y al resolverse (CR 603.4).
  - Corrupted Crossroads descuenta la vida que pide su coste. Código en `web/js/dinamicas.js`.

## Ordenar el motor para que sea fácil de cambiar (aprobado el 24-12-2026, en curso)

El dueño pidió que el motor sea eficiente, falle lo menos posible y que un cambio futuro (un baneo, una mecánica o un
efecto nuevo) no sea difícil de hacer. Se comparó con Magic Arena: su motor solo sabe las reglas generales, propone lo
que va a pasar en una «pizarra», las reglas de cada carta la corrigen y recién entonces se ejecuta. El texto de las
cartas lo lee un solo traductor. Playmat creció al revés: cada arreglo quedó donde apareció el error (el texto se
interpreta en 20 de 23 archivos, la vida se descuenta en cuatro).

**Principios**
1. Cada cosa se decide en un solo lugar. Lo que se muestra, lo que se revisa y lo que se cobra salen del mismo cálculo.
2. Agregar algo es sumar una entrada a una tabla, no tocar el resto.
3. Lo que Playmat no sabe hacer, lo dice. Nunca en silencio.
4. Se ordena por etapas, sin rehacer desde cero. En cada una se compara el motor viejo con el nuevo, carta por carta:
   toda diferencia es una corrección buscada o es un error.
5. Mientras dure, no se agregan funciones nuevas.

**Etapas** (cada una se publica y se puede usar)
1. [x] **Costes** (`web/js/costes.js`): un solo cálculo del coste total (carta, kicker, evocar, impuesto, rebajas) y una tabla
   con cada clase de coste: cómo se lee, qué falta para pagarla y cómo se paga.
   Hecho el 24-12-2026. Comparado con el motor anterior en unas 6.100 jugadas con el mazo del dueño (ninguna cambia lo que
   pasa en la mesa, salvo una tierra puesta como comandante, que no es legal) y unas 41.700 con las demás cartas. Corregido
   de paso: World Breaker avisaba que no alcanzaba con maná de Eldrazi Temple; el impuesto de comandante subía aunque no se
   lanzara; la custodia se podía pagar con vida que no se tiene; exiliarse, volver a la mano, {Q}, energía, «sacrifica otra» y el
   maná pirexiano no se cobraban. Lo que aún no se sabe cobrar (descartar, girar otras cartas…) se avisa y baja el mapa.
   Si el maná anotado no alcanza se avisa, no se prohíbe: la reserva la escribe la persona.
2. [x] **Ficha de cada carta** (`web/js/ficha.js`): el texto se lee una vez y todo el motor usa esa ficha, en vez de volver a leerlo.
   - **La ficha** (`fichaDe(card)`): párrafos, disparos, habilidades activadas, palabras clave, costes de kicker, evocar, ciclo…
     Cada dato se calcula la primera vez que se pide y queda guardado.
   - **Líneas** (`registrarLinea`): los efectos permanentes («entra girada», «cuesta {1} menos»). Una entrada por tipo de línea.
   - **Efectos** (`leerEfecto`): un efecto se convierte una sola vez en una lista de pasos en el orden escrito. Esa misma
     lista la usan el mapa, los objetivos y la resolución. Antes eran dos listas: 43 efectos de la base se hacían a medias
     sin avisar («adivina 1, luego roba»), y 40 habilidades que copian figuraban como hechas y no hacían nada. Ninguna es del
     mazo del dueño.
   - Una prueba revisa que ningún otro archivo lea el texto de las cartas por su cuenta.
   - Hecho el 24-12-2026. Comparado con el motor anterior: con el mazo del dueño, 6.120 jugadas y 172 efectos resueltos sin
     cambios (solo un aviso más en World Breaker si ya no está en el cementerio); con las demás cartas, unas 42.000 jugadas y
     55.600 efectos. Donde cambia es sobre todo porque ahora avisa lo que antes hacía a medias o dejaba en silencio. El mapa
     de las demás cartas baja por eso (de unas 29.100 a 24.300 habilidades «hechas»): el número anterior era optimista.
   - Corregido de paso: una rebaja de coste valía aunque la carta hubiera perdido sus habilidades; «solo como conjuro» se
     juzgaba por carta y no por habilidad; un efecto sobre otro jugador se te podía aplicar a ti; una condición que no sabe
     revisar se daba por cumplida; doble cascada contaba como una; los hechizos de dos mitades hacían las dos.
3. [x] **Pizarra** (`web/js/pizarra.js`): daño, vida, cambios de zona, contadores y entradas al campo pasan por un mismo camino, donde los efectos
   de reemplazo y los disparos los pueden modificar.
   - **Un suceso** (`suceso(tipo, datos)`) se propone, se corrige y recién entonces ocurre: 1) los reemplazos que apliquen, una
     sola vez cada uno (CR 614.5, 616.1f); 2) el hecho; 3) sus consecuencias inmediatas (vínculo vital, daño de comandante);
     4) cuando ya quedó anotado, sus disparos (`disparar`). Tipos: daño, vida, zona, entra, contadores y destruir.
   - **Tres tablas**: `registrarReemplazo`, `registrarConsecuencia` y `registrarDisparo`. Una mecánica nueva es una entrada.
   - Solo `pizarra.js` cambia vidas, campo, mano, cementerio y exilio; una prueba lo vigila. Los ajustes a mano tienen sus
     propias funciones ahí mismo (`corregirVida`, `sacarDeLaMesa`…), sin reemplazos ni disparos.
   - Errores que nacían de tenerlo repetido: la copia de un conjuro quedaba en el cementerio; lo robado que se iba por lealtad 0
     o como aura iba a la zona equivocada; parpadear algo robado borraba otra carta del exilio; un efecto que dejaba a alguien
     en 0 no avisaba; entrar con contadores no disparaba «cuando le ponen contadores» (CR 122.6).
   - Hecho el 24-12-2026. Comparado con el motor anterior: con el mazo del dueño, unas 7.000 jugadas y resoluciones; con las
     demás cartas, unas 323.000 (lanzar y resolver, combate, dejar el campo, entrar desde la mano o la biblioteca). Toda
     diferencia es una corrección. Además de las de arriba: vínculo vital vale para cualquier daño y no solo el de combate
     (CR 120.3f); un aura que se va también dispara; «cuando muere otra criatura» ya no salta por la propia carta, por una
     tierra, por una criatura distinta de la encantada o de otro tipo («otro Zombie»); al entrar sin lanzarse se anota lo mismo que al lanzarse.
4. [x] **Una prueba por carta**: una jugada con su resultado esperado, además del mapa de cobertura.
   - `pruebas/cartas.js`: cada entrada dice las cartas, qué se juega y cómo debe quedar la mesa. Lo esperado se escribe leyendo la
     carta y el reglamento, nunca copiando lo que responde el motor. Un error que aparezca se corrige y su prueba queda.
   - Va por familias completas (todas las tierras de dolor, todos los talismanes…): la lista del mazo del dueño no se sube. En su
     Mac, `mazos/faltan.py` revisa que cada carta del mazo tenga la suya.
   - Hecho el 24-12-2026: las 100 cartas del mazo tienen prueba, más las familias completas y el coste exacto de cada hechizo.
     Errores que encontró, ya corregidos: una criatura con resistencia 0 o menos solo daba aviso y ahora muere al terminar de
     resolver (`revisarMuertes`, combate.js); los dos Ulamog no exiliaban de verdad la biblioteca del rival cuando juega con
     mazo; Mutated Cultist preguntaba cuántos contadores quitó, pero los dejaba puestos.
   - Las de resistencia impresa 0 solo se avisan: puede faltar anotar los contadores con los que entran.
5. [x] **Datos al día**: una herramienta que baje cartas, legalidad y reglas vigentes, muestre qué cambió y corra las pruebas.
   Antes los datos salían de la versión v5 (junio–agosto de 2026) y no se podían actualizar.
   - `herramientas/actualizar-datos.py` baja cartas, legalidad y aclaraciones de Scryfall y el reglamento de Wizards, y los deja en
     `mazos/datos-nuevos/` (local). No toca la app: primero cuenta qué cambió.
   - El informe dice: cartas nuevas, baneos y desbaneos por formato, textos y costes corregidos, mecánicas nuevas, qué cambió en
     las cartas del mazo (solo en el Mac) y qué pasó con cada regla que Playmat cita por su número.
   - Frenos: si una fuente llega cortada o cambió de formato, si desaparece una carta legal, o si una regla citada se movió de
     número, no se puede aplicar hasta revisarlo.
   - Las pruebas corren con los datos nuevos antes de ponerlos (`correr-chrome.py --datos`). `--aplicar` los pasa a la app y sube
     la versión. Nada corre solo ni a escondidas: se usa cuando el dueño lo pide o cuando sale una colección o un baneo.
   - Una prueba nueva vigila que toda regla citada exista y que cada palabra clave cite la suya.
   - Hecho el 24-12-2026 (mdj-41): cartas al 24-12-2026 (837 nuevas) y reglamento del 6-11-2026. Se leyeron las 253 citas una por
     una y se corrigieron las que hablaban de otra cosa (custodia, vigilancia, segundo dividido, manto, vínculo vital, vida inicial,
     controlar a otro jugador, enderezar, restricción de ataque, objetivos). También una nota que enseñaba una regla antigua: el
     atacante ya no ordena a los bloqueadores (510.1c).
   - Mismo motor con datos viejos y nuevos: sin diferencias en el mazo; en el resto solo cambia la redacción de los avisos, dos
     tipos de criatura y una carta que ahora sí se entiende.

**Qué habría que tocar ante cada cambio, al terminar**

| Cambio | Dónde |
|---|---|
| Baneo, carta nueva o texto corregido | Solo los datos (etapa 5). La legalidad ya se lee de ahí |
| Una clase de coste nueva | Una entrada en la tabla de `costes.js` |
| Un efecto nuevo | Una entrada en el lector de texto (etapa 2) y su acción en la pizarra (etapa 3) |
| Un formato nuevo | Una entrada en `FORMATS` |

## Laboratorio de combos (aprobado el 25-12-2026; etapa 1 hecha, mdj-42; etapa 2a hecha, mdj-43; etapa 2b hecha, mdj-44; etapa 2c hecha, mdj-45; etapa 2d hecha, mdj-46; etapa 2e hecha, mdj-47; etapa 3 hecha, mdj-48)

El dueño quiere un simulador de combos: famosos, propios y de sus mazos, para ver la interacción y los efectos.

**Qué se midió antes de proponerlo**
- Con los 500 combos más usados de Commander Spellbook: Playmat entiende enteras todas las cartas de 12, y a otros 44 les falta
  una sola habilidad. De los famosos (Kiki-Jiki, Thassa's Oracle, Exquisite Blood…) casi todos piden enseñarle algo.
- Jugados de verdad en el motor: Basalt Monolith + Forsaken Monument y Basking Broodscale + Cathars' Crusade dan vueltas y
  suman lo que deben.
- Un prototipo del detector reconoció esos dos bucles y su ganancia por vuelta, y no marcó Basalt Monolith solo.
- Dos errores del motor que pasaban en silencio (el mapa decía «hecho»), corregidos en la etapa 1:
  1. las fichas con color se crean incoloras (`tokenCard`, efectos.js): corta Herd Baloth + Ivy Lane Denizen;
  2. la habilidad entre comillas que un aura o equipo da a su criatura no se aplica (`caracteristicas`): corta Splinter Twin.

**Cómo sería**
- Una mesa aparte: probar un combo no toca la partida abierta.
- Lista de combos famosos por familia. Cada uno dice si Playmat lo juega entero o qué parte hay que hacer a mano.
- «Arma el tuyo»: eliges cartas, dónde parte cada una (mano, campo, cementerio) y el maná.
- Paso a paso: qué se dispara, cómo queda la pila, qué cambió y qué regla lo permite. Se avanza de a un paso o de a una vuelta.
- Detector: si la mesa vuelve a la misma forma con algo más, dice cuánto gana cada vuelta y permite repetirla N veces.
  Si no puede asegurarlo, lo dice.

**Etapas** (cada una se publica y se puede usar)
1. [x] **Base** (25-12-2026): corregir los dos errores (con su prueba), la mesa aparte, «arma el tuyo», paso a paso, detector y los combos que ya
   funcionan enteros.
   - Siete combos en la lista, jugados tres vueltas cada uno; lo que suma cada vuelta se calculó a mano desde las cartas.
   - El detector compara fotos de la mesa: si todo lo fijo está igual y hay algo de más, lo que se hizo entre medio se puede
     repetir. Un coste sin pagar o un cambio a mano deja la vuelta «en duda».
   - Motor viejo contra nuevo, unas 7.250 cartas: con un mazo real no cambia nada. En el resto, avisos nuevos donde antes una
     habilidad dada por otra carta se perdía en silencio, y disparos que ahora sí ocurren (los Sliver que se dan «al entrar»).
2. [ ] **Famosos por familia**, enseñando la mecánica y no la carta:
   a. ganar y perder vida (Exquisite Blood + Sanguine Bond o Vito; Heliod + Walking Ballista) — [x] hecha, 25-12-2026 (mdj-43), siete combos:
      - momento nuevo: «cuando ganas / pierdes vidas» y «cuando un oponente pierde vidas». Cada fuente cuenta por separado (CR 119.9);
        el disparo sale cuando la jugada ya terminó de anotarse. A un oponente que ya quedó en 0 no se le dispara nada: salió.
      - «esa cantidad»: al dispararse se escribe el número real en el texto del disparo.
      - objetivos nuevos: «any target», «target player», «target opponent» (daño, ganar y perder vidas).
      - «hasta el fin del turno»: dar palabras clave y +N/+N a un objetivo, a sí mismo o a las tuyas (una lista cerrada de palabras).
      - la devoción de los dioses de Theros: con poca, no son criaturas (CR 700.5).
      - el detector distingue «a cada oponente» de «al oponente que elijas» al calcular cuántas vueltas faltan para ganar.
      - errores antiguos corregidos de paso: lo de «hasta el fin del turno» no se acababa en una mesa sin partida; «cada otra criatura»
        incluía a la propia carta; «artefactos y criaturas» no contaba bien cada clase; una condición que Playmat no entiende
        («modificada») se daba por falsa en vez de avisar.
      - motor viejo contra nuevo: con un mazo real, 0 diferencias en 7.372 jugadas; en otras 8.400 cartas, cada tipo de diferencia
        tiene su explicación. Cartas entendidas completas: 5.012 → unas 6.500.
      - queda pendiente «hechizo o permanente» como un solo objetivo (Venser, Unsubstantiate): antes no hacía nada y callaba; ahora avisa.
   b. enderezar, copiar y parpadear (Kiki-Jiki, Splinter Twin, Dualcaster + Twinflame, Deadeye Navigator + Peregrine Drake) —
      [x] hecha, 25-12-2026 (mdj-44), nueve combos. Lo que se enseñó:
      - copiar un permanente: la ficha tiene lo impreso en el original y las excepciones que diga la carta («con prisa», «no es
        legendaria», «además es un artefacto»; CR 707.2, 707.9a). Una excepción que Playmat no conoce: avisa y no copia.
      - «al empezar el próximo paso final»: sacrificar, exiliar, devolver a la mano o devolver al campo. Es un disparo que se crea
        ahora y sale después, una sola vez (CR 603.7). Si la ficha ya no está, no pasa nada.
      - parpadear en todas sus formas: a otra, a sí misma, bajo tu control, dos a la vez (salen juntas y vuelven juntas).
      - enderezar: otra, todas, «hasta N tierras» (si hay más giradas, eliges cuáles), «gira o endereza».
      - copiar un hechizo elegido: la copia conserva modos y objetivos, y se puede cambiar el objetivo (CR 707.10c).
      - disparos con modos («elige uno —»): se eligen al ponerlos en la pila, antes que los objetivos (CR 700.2b).
      - emparejar (Deadeye Navigator, CR 702.95) y el coste por objetivo adicional (Twinflame).
      - el detector: lo que dura hasta el fin del turno y la lealtad usada se miran por permanente, no por su número interno.
      - *Hecho el 25-12-2026* (`web/js/copiar.js`): nueve combos nuevos (23 en total) y 288 cartas más que se entienden completas.
        De paso: una habilidad con un límite que Playmat no revisa («Activate only once each turn», «only if…») ahora avisa, y
        el mapa ya no la cuenta como completa.
      - Queda pendiente: las Clases (Artificer Class, Caretaker's Talent…) no llevan su nivel (CR 716), así que sus habilidades de
        nivel 2 y 3 se disparan desde el principio; y los hechizos «puedes elegir los dos modos si controlas un comandante».
      - Quedaron fuera Emiel the Blessed e Intruder Alarm: tienen una parte que Playmat no hace.
   c. maná sin límite (Basalt Monolith + Rings of Brighthearth o Power Artifact; Isochron Scepter + Dramatic Reversal) —
      [x] hecha, 25-12-2026 (mdj-45), nueve combos (32 en total). Lo que se enseñó (cada punto es una familia de cartas):
      1. habilidades activadas que cuestan menos (Power Artifact, Training Grounds, Zirda, Fluctuator), con su piso de «al menos un
         maná» (CR 118.7a, 601.2f), y «cuesta {1} menos por cada…». La hoja de la carta muestra «Cuesta X en vez de Y»;
      2. «cuando actives una habilidad…», y copiar esa habilidad (Rings of Brighthearth, Illusionist's Bracers; CR 707.10);
      3. grabar una carta y lanzar una copia de ella sin pagar (Isochron Scepter; CR 607.2a, 707.12). La carta sigue en el exilio;
      4. maná que se cuenta: por cada Elfo, según el poder, por cada color (Priest of Titania, Viridian Joiner, Bloom Tender);
      5. girar o enderezar «la criatura encantada» (Freed from the Real) y habilidades que un aura le da a una tierra (Squirrel Nest);
      6. costes nuevos: poner un contador en sí misma (Devoted Druid) y girar otras cosas tuyas, eligiendo cuáles (Earthcraft,
         Heritage Druid; también desde el cementerio, Purple Pentapus);
         y lo que cambia cuántos contadores se ponen (Vizier of Remedies, Hardened Scales, Branching Evolution; CR 614.1a, 616.1).
      - El detector: «+N/+N hasta el fin del turno» cuenta como ganancia (Umbral Mantle).
      - Motor viejo contra nuevo: con un mazo real, 7.372 jugadas y ningún cambio de resultado (solo la redacción de un aviso). En el
        resto, 740.000 jugadas de unas 17.800 cartas; cada tipo de diferencia tiene su explicación.
      - Cartas entendidas completas: 186 más, y 65 que el mapa daba por completas y no lo estaban (7.059 → 7.180): lo que un aura da
        junto a algo que Playmat no aplica («fuerza y resistencia base 0/2», «y no puede ser bloqueada»), lo que da «mientras…» (antes
        se daba siempre) y las habilidades de un solo uso (Exhaust, Power-up), que ahora avisan.
      - De paso: «protección contra negro y contra rojo» daba solo la primera; «Elves» no se reconocía como Elfo al pagar un coste.
      - Fuera: Dockside Extortionist (está prohibida en Commander), fases de combate extra, lanzar desde el exilio (Food Chain) y el
        maná en cualquier combinación de colores (Selvala).
   d. cementerio (persistir, Gravecrawler + Phyrexian Altar + Blood Artist, Mikaeus + Triskelion) — [x] hecha el 25-12-2026 (mdj-46),
      aprobada ese día («sí, sigue con los de cementerio»). Lo que se enseñó, por familias:
      1. persistir e inmortal, impresos o dados por otra carta (CR 702.79a, 702.93a): se mira qué contadores tenía justo antes de
         irse, vuelve bajo el control de su dueño y es un objeto nuevo. Una ficha no vuelve;
      2. un +1/+1 y un -1/-1 en el mismo permanente se anulan (CR 122.3, 704.5q);
      3. «… que controlas obtienen +1/+1 y tienen…» (68 cartas): hoy Playmat no aplica nada de esa frase;
      4. lanzar desde el cementerio «mientras controles un…» (Gravecrawler, CR 601.3) y volver solo del cementerio al campo
         (Reassembling Skeleton, CR 113.6m);
      5. «cuando deja el campo» (CR 603.6c), también si se exilia o vuelve a la mano (Reveillark);
      6. «no se pueden poner contadores» (Melira, Solemnity; CR 614.17);
      7. «hace daño igual a su fuerza» (Murderous Redcap), con la fuerza que tenía si ya se fue (CR 608.2h);
      8. «no puede bloquear» (103 cartas) e intimidar (CR 509.1b, 702.13b).
      Combos (8, la lista queda en 40): Gravecrawler + Phyrexian Altar + Blood Artist; Gravecrawler + Warren Soultrader + Blood Artist; Mikaeus +
      Triskelion; Mikaeus + Kitchen Finks + Ashnod's Altar; Kitchen Finks + Vizier of Remedies + Viscera Seer; Murderous Redcap +
      Melira + Goblin Bombardment; Reassembling Skeleton + Ashnod's Altar + Pitiless Plunderer; Karmic Guide + Reveillark +
      Goblin Bombardment.
      Fuera de esta etapa: Worldgorger Dragon + Animate Dead y Nim Deathmantle (cada una pide una mecánica casi propia).
      Resultados: 501 pruebas en verde; el mazo juega igual que en mdj-45 (0 diferencias en 7.372 jugadas); 357.128 jugadas con
      35.479 cartas revisadas por tipo de cambio; cartas completas en el mapa: de 7.180 a 7.258. El mapa dejó de contar como hechas
      frases que Playmat no aplicaba («attacking creatures you control…», «during your turn…», «as long as… creatures you control…»).
      Corregido de paso: las mejoras del reverso de una carta de dos caras, las de un nivel que todavía no tiene (Joraga Treespeaker,
      las Class) y las de una Spacecraft sin contadores ya no se aplican de entrada (campo `aparte` de `ficha.js`).
      Detector: con persistir o inmortal, volver con otro contador no es una vuelta (`fotoDeCombo`, `x.vuelve`).
      Queda pendiente: los **disparos** del reverso de una carta de dos caras se registran junto con los del frente (ya pasaba antes).
   e. biblioteca y ganar de una (Thassa's Oracle + Demonic Consultation, Underworld Breach + Brain Freeze, Painter + Grindstone)
      — [x] hecha el 25-12-2026 (mdj-47), aprobada ese día («sí, sigue con los de biblioteca»). Lo que se enseñó, por familias:
      1. moler (CR 701.17a): «mills N», «that many», «half their library», y los reemplazos («mill twice that many»). Es un
         suceso de la pizarra. Lo usan 643 párrafos de cartas;
      2. ganar la partida (CR 104.2b) y robar sin biblioteca (CR 704.5b, 614.11: Laboratory Maniac y Jace lo reemplazan);
      3. tres momentos nuevos: «cuando robas», «cuando hace daño (de combate) a un jugador» y «cuando una carta va a un
         cementerio»; además «cuando se endereza»;
      4. nombrar una carta y exiliar desde arriba (Demonic Consultation, Tainted Pact), y mirar tantas como tu devoción;
      5. tormenta (CR 702.40a): copia el hechizo por cada otro lanzado antes ese turno;
      6. escape (CR 702.138a), impreso o dado por Underworld Breach: se eligen las cartas que se exilian;
      7. «descarta tu mano» como coste (Lion's Eye Diamond);
      8. un color para todas las cartas (Painter's Servant, CR 105.3).
      La mesa de combos: cada jugador tiene biblioteca, también los oponentes 2 y 3. Dos finales nuevos: «ganaste» por una carta, y
      «sin biblioteca» (pierde cuando le toque robar). Un combo «de una» no da vueltas: se cuenta paso a paso y termina.
      Combos (10, la lista queda en 50): Oracle + Demonic Consultation; Oracle + Tainted Pact; Jace, Wielder of Mysteries + Demonic
      Consultation; Niv-Mizzet, the Firemind + Curiosity; Basalt Monolith + Mesmeric Orb; Presence of Gond + Midnight Guard + Altar
      of the Brood; Painter's Servant + Grindstone; Bruvac + Maddening Cacophony; Mindcrank + Bloodchief Ascension; Underworld
      Breach + Brain Freeze + Lion's Eye Diamond.
      El detector mira también las bibliotecas y las cartas del cementerio que no son del combo: dice qué se gasta y para cuántas
      vueltas alcanza.
      Resultados: 534 pruebas en verde; el mazo juega igual que en mdj-46 (0 diferencias en 7.372 jugadas, salvo el texto «Ganas 3
      vidas»); 357.128 jugadas con 35.479 cartas revisadas por tipo de cambio; cartas completas en el mapa: de 7.258 a 7.807.
      Errores que venían de antes, corregidos: «cuando entra o ataca» (unas 190 cartas) y «esta u otra … que controlas entra» (175) no
      se disparaban al entrar; «cuando una tierra va a un cementerio» (Centaur Vinecrasher) se disparaba con cualquier carta.
      Queda pendiente: «cuando se gira», «cuando un jugador muele», moler X y el escape que pide otra cosa (Nethergoyf).
      Fuera de esta etapa: Helm of Obedience + Rest in Peace (cambia a dónde van todas las cartas), Doomsday y Hermit Druid
      (dependen de cómo armaste el mazo).
3. **Tus mazos**: qué combos de la lista ya tienes, a cuáles les falta una carta, y en qué momento un rival podría cortarlos.
   — [x] hecha el 25-12-2026 (mdj-48), aprobada ese día («sí, sigue con la etapa 3, la de mis mazos»). `web/js/combos-mazo.js`:
   1. Cada combo separa sus piezas de lo que solo ayuda (`ayuda`): «otro Zombie», «una tierra básica», «hasta un ataque sirve».
      Si no, a un mazo con otro Zombie le diría que le falta Carrion Feeder.
   2. Pestaña Combos, «Tus mazos»: los completos y los que están a una sola carta. Una carta que no es legal en el formato o no es
      de los colores del comandante no se propone: se cuenta aparte.
   3. «Dónde se corta»: no se escribe a mano. Playmat juega el combo y, en cada momento en que hay algo en la pila, prueba sacar
      cada pieza, contrarrestar y vaciar el cementerio; sigue los pasos y mira si la vuelta todavía sale.
   Límite: prueba la vuelta tal como está escrita; con más cartas en la mesa podría haber otra salida, y se dice.
   Todo se calcula en el navegador: las listas de mazos no salen de ahí.
   Resultados: 598 pruebas en verde (los cortes de 10 combos, resueltos a mano momento por momento); el motor no cambió: 0 diferencias
   con mdj-47 en 357.128 jugadas. Los pasos de Ulalek ya no cuentan posiciones de la pila: siguen bien si alguien responde.

**Límites**
- Playmat no inventa combos: muestra los de la lista y prueba los que la persona arma.
- La lista se escribe a mano y en palabras propias. Commander Spellbook no dice bajo qué licencia se pueden copiar sus datos: no se
  suben al repositorio, solo se enlaza a su página. La muestra usada para medir queda en `mazos/` (local).

## Arreglo: el ataque marcado que se perdía y los dos Twins of Discord (25-12-2026, mdj-49)
Lo encontró el dueño jugando: atacó con dos Twins of Discord y no se disparó nada. Eran dos fallas:
1. Con atacantes marcados, el botón principal (y la barra espaciadora) seguía siendo «pasar a Bloqueadores»: el combate avanzaba sin
   declarar el ataque. Ahora lo principal es «Declarar N atacantes», y no atacar es una elección aparte. Lo mismo con los bloqueos.
2. La elección de par o impar era una sola por turno: la segunda borraba la primera. Ahora se suman, y con las dos ya no pregunta más.
3. (mdj-50, con su sí) Tocar «Daño» en la barra de fases cambiaba de paso sin hacer el daño de combate. Ahora lo hace igual que
   «Nadie responde»; con algo en la pila avisa y espera.
