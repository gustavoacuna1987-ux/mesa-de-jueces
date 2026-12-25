/* =========================================================================
   LA PIZARRA (etapa 3 de «Ordenar el motor», PLAN.md)
   Todo lo que cambia la mesa se propone como un suceso, se corrige y recién
   entonces ocurre:
     1. REEMPLAZOS: lo que lo cambia o lo evita («entra girada», protección…).
        Cada uno se aplica una sola vez al mismo suceso (CR 614.5, 616.1f).
     2. El hecho (HECHOS): el único lugar que cambia vidas, zonas y contadores.
     3. CONSECUENCIAS: lo que pasa en ese mismo instante (vínculo vital…).
     4. DISPAROS: lo que va a la pila, cuando el hecho ya quedó anotado.
   Una mecánica nueva es una entrada en una de esas tablas, junto a la función
   que la hace. Ningún otro archivo cambia vidas, campo, mano, cementerio ni
   exilio: una prueba lo revisa.
   ========================================================================= */

/**
 * Tipos de suceso y sus datos:
 *   dano        { fuente (permanente o null), por (quién controla la fuente), a (permanente) | jugador, n, combate }
 *   vida        { p, d (con signo), motivo: 'dano' | 'efecto' | 'pago', por }  → previo
 *   zona        { p (el dueño), nombre, de, a, perm (si sale del campo), era (sus características justo antes), desaparece (ficha o copia) }
 *   entra       { q, p, puestos (contadores con los que entra) }
 *   contadores  { q, contador, d (con signo), alEntrar }  → antes, ahora
 *   destruir    { q }: solo se pregunta si algo lo evita; quien lo pide lo mueve
 *   endereza    { q }: solo si estaba girado
 *   robar       { p }: una carta  → nombre, o vacia si no quedaba ninguna
 *   moler       { p, n, por }  → cartas (sus nombres)
 * Lo que otras cartas ven pasar (vidas, daño, robos, cartas al cementerio…) espera en S.espera y se dispara con soltarDisparos().
 * Al volver, ev.nulo dice si no ocurrió; ev.antes y ev.despues son los hallazgos de los pasos 1 y 3.
 */
const REEMPLAZOS = [], CONSECUENCIAS = [], DISPAROS = [];
/**
 * { tipo, si(ev, src), cambia(ev, src) → hallazgos, linea }. Para evitar el suceso: ev.nulo = true.
 * linea: id de registrarLinea (ficha.js); se aplica una vez por cada permanente que la tenga (src).
 */
const registrarReemplazo = r => { REEMPLAZOS.push(r); };
/** { tipo, hacer(ev) → hallazgos o nada } */
const registrarConsecuencia = c => { CONSECUENCIAS.push(c); };
/** { tipo, hacer(ev, causa) }: pone disparos en la pila. */
const registrarDisparo = d => { DISPAROS.push(d); };

/** Lo que de verdad cambia la mesa. */
const HECHOS = {
  dano: ev => {
    if (ev.a) {
      if (tipoVivo(ev.a, 'planeswalker') && lealtadDe(ev.a) != null) {   // CR 120.3c
        const c = cambiarContadores(ev.a, LEALTAD, -ev.n);
        ev.despues.push(...conMensaje(c, F('ok', `${ev.a.name} pierde ${c.previo - c.ahora} de lealtad (${c.previo} → ${c.ahora})`, '120.3c')));
        if (!tipoVivo(ev.a, 'creature')) return;
      }
      ev.a.dano = (ev.a.dano || 0) + ev.n;
      if (ev.fuente && tieneClave(ev.fuente, 'deathtouch')) ev.a.danoMortal = true;
    } else ev.despues.push(...hallazgosDe(cambiarVida(ev.jugador, -ev.n, { motivo: 'dano', por: ev.por })));
  },
  vida: ev => { ev.previo = S.life[ev.p]; S.life[ev.p] += ev.d; },
  zona: ev => {
    if (ev.perm) S.bf[ev.perm.ctrl] = S.bf[ev.perm.ctrl].filter(x => x !== ev.perm);
    else if (ev.i != null) S[ev.de][ev.p].splice(ev.i, 1);
    if (ev.desaparece || ev.a === 'pila') return;
    if (ev.a === 'arriba') S.lib[ev.p].unshift(ev.nombre);
    else if (ev.a === 'fondo') S.lib[ev.p].push(ev.nombre);
    else zonaDe(ev.a, ev.p).push(ev.nombre);
  },
  entra: () => {},   // ya está puesto: se mira como sería en el campo (CR 614.12)
  contadores: ev => {
    ev.previo = ev.contador === LEALTAD ? lealtadDe(ev.q) || 0 : contadoresDe(ev.q)[ev.contador] || 0;
    ev.ahora = fijarContador(ev.q, ev.contador, ev.previo + ev.d);
  },
  destruir: () => {},
  endereza: ev => { ev.q.tapped = false; },
  robar: ev => { const x = moverCarta(ev.p, 'lib', 0, 'hand'); if (x) ev.nombre = x.nombre; else ev.vacia = true; },
  moler: ev => { ev.cartas = moverDeArriba(ev.p, ev.n, 'gy', ev.lote); },   // si hay menos, todas (CR 701.17b)
};
/** La zona de un jugador. Los oponentes 2 y 3 solo tienen las que hicieron falta (la mesa no dibuja su lado). */
const zonaDe = (z, p) => S[z][p] || (S[z][p] = []);

/** Propone un suceso y lo lleva hasta el final. Devuelve el suceso como quedó. */
function suceso(tipo, datos) {
  const ev = { tipo, antes: [], despues: [], nulo: false, ...datos }, usados = new Set();
  const siguiente = () => {
    for (const r of REEMPLAZOS) {
      if (r.tipo !== tipo) continue;
      const fuentes = r.linea ? [...S.bf.you, ...S.bf.opp].filter(q => lineaViva(q, r.linea)) : [null];
      for (const src of fuentes) {
        const clave = `${REEMPLAZOS.indexOf(r)}|${src ? src.id : ''}`;
        if (!usados.has(clave) && (!r.si || r.si(ev, src))) { usados.add(clave); return [r, src]; }
      }
    }
    return null;
  };
  for (let x; !ev.nulo && (x = siguiente());) ev.antes.push(...(x[0].cambia(ev, x[1]) || []));
  if (ev.nulo) return ev;
  HECHOS[tipo](ev);
  for (const c of CONSECUENCIAS) if (c.tipo === tipo) ev.despues.push(...(c.hacer(ev) || []));
  return ev;
}
const hallazgosDe = ev => [...ev.antes, ...ev.despues];
/** Los hallazgos con el mensaje del hecho en su lugar: después de lo que lo cambió y antes de sus consecuencias. */
const conMensaje = (ev, ...msg) => (ev.nulo ? ev.antes : [...ev.antes, ...msg, ...ev.despues]);
/** Pone en la pila lo que el suceso dispara. Se llama cuando el hecho ya quedó anotado en el registro. */
function disparar(ev, causa = null) {
  if (ev.nulo) return;
  for (const d of DISPAROS) if (d.tipo === ev.tipo) d.hacer(ev, causa);
}

/* ---------- las formas de pedirlo ---------- */
/** Daño a un permanente (a) o a un jugador (CR 120.3). */
const hacerDano = datos => suceso('dano', { fuente: null, combate: false, por: datos.fuente ? datos.fuente.ctrl : null, ...datos });
/** Ganar (d > 0) o perder vida. por: quién controla lo que lo causó. */
const cambiarVida = (p, d, { motivo = 'efecto', por = null } = {}) => suceso('vida', { p, d, motivo, por });
/** Los que quedaron con 0 vidas o menos (CR 704.5a). */
const sinVidas = ps => ps.filter(p => S.life[p] <= 0).map(avisoSinVidas);
/**
 * Mueve una carta entre zonas de su dueño (CR 400.3). de: 'hand' | 'gy' | 'ex' | 'lib' | 'pila'; a: esas, 'arriba' o 'fondo'.
 * cual: posición o nombre (en el exilio, la última con ese nombre). Devuelve el suceso, o null si no estaba.
 */
function moverCarta(p, de, cual, a, lote = null) {
  if (de === 'pila') return suceso('zona', { p, nombre: cual, de, a, i: null, lote });
  const l = zonaDe(de, p), son = l.map((n, i) => (norm(n) === norm(cual) ? i : -1)).filter(i => i >= 0);
  const i = typeof cual === 'number' ? cual : son.length ? son[de === 'ex' ? son.length - 1 : 0] : -1;
  return l[i] == null ? null : suceso('zona', { p, nombre: l[i], de, a, i, lote });
}
/** Las n de arriba de la biblioteca, una por una y en orden. Devuelve sus nombres. */
function moverDeArriba(p, n, a, lote = null) {
  const out = [];
  while (out.length < n && zonaDe('lib', p).length) out.push(moverCarta(p, 'lib', 0, a, lote).nombre);
  return out;
}
/** Un permanente entra al campo de p. extra: sick, token, name, card, girada, pateado… Después de anotarlo: disparar(ev). */
function entrar(p, nombre, { girada = false, ...extra } = {}) {
  const card = 'card' in extra ? extra.card : cardByName(nombre);
  const q = { id: uid++, name: card ? card.n : nombre, card, ctrl: p, tapped: girada, sick: false, ...extra };
  S.bf[p].push(q);
  if (q.token) S.tally.tokens++;
  return suceso('entra', { q, p, puestos: [] });
}
/** Pone (d > 0) o quita contadores de un permanente. */
const cambiarContadores = (q, contador, d, datos = {}) => suceso('contadores', { q, contador, d, alEntrar: false, ...datos });   // datos.aMano: un ajuste de la mesa, sin reemplazos
/** Los contadores con los que entra: no se le ponen después, pero cuentan como puestos (CR 122.6). */
function entraConContadores(entra, contador, n) {
  const ev = suceso('contadores', { q: entra.q, contador, d: n, alEntrar: true });
  if (!ev.nulo && ev.ahora > ev.previo) entra.puestos.push(contador);
  return ev;
}
/** Endereza un permanente girado (CR 701.26b). */
const enderezarPerm = q => (q.tapped ? suceso('endereza', { q }) : null);
/** p muele n cartas (CR 701.17a). El lote junta las que se mueven a la vez. */
const molerCartas = (p, n, por = null) => suceso('moler', { p, n, por, lote: uid++ });
/** ¿Se destruye? ev.nulo si algo lo evita (indestructible); entonces ev.antes dice por qué. */
const seDestruye = (q, datos = {}) => suceso('destruir', { q, ...datos });

/* ---------- lo que vale para todas las cartas ---------- */
registrarReemplazo({ tipo: 'dano', si: ev => ev.a && ev.fuente && protegidaDe(ev.a, ev.fuente), cambia: ev => {   // caracteristicas.js
  ev.nulo = true;
  return [F('ok', `Se previene el daño de ${ev.fuente.name} a ${ev.a.name}: tiene protección contra ${calidadES(protegidaDe(ev.a, ev.fuente))}`, '702.16e')];
} });
registrarReemplazo({ tipo: 'destruir', si: ev => tieneClave(ev.q, 'indestructible'), cambia: ev => {
  ev.nulo = true;
  return [ev.porDano ? F('note', `${ev.q.name} tiene daño letal pero es indestructible: no muere`, '702.12b') : F('ok', `${ev.q.name} es indestructible: no se destruye`, '702.12b')];
} });
/** Daño de comandante: solo el de combate (CR 903.10a). Deja en ev.comandante cuánto lleva. */
registrarConsecuencia({ tipo: 'dano', hacer: ev => {
  const q = ev.fuente, cmd = q && ev.combate && ev.jugador && fmt().cmd && S.commander[q.ctrl];
  if (!cmd || norm(cmd) !== norm(q.name)) return;
  if (q.ctrl === 'you') ev.comandante = S.cmdDmg[ev.jugador] = (S.cmdDmg[ev.jugador] || 0) + ev.n;
  if (ev.jugador === 'you') ev.comandante = S.cmdTaken.you = (S.cmdTaken.you || 0) + ev.n;
} });
registrarConsecuencia({ tipo: 'dano', hacer: ev => { if (ev.jugador) anotarDano(ev.jugador, ev.n); } });   // sed de sangre (CR 702.54a)
registrarConsecuencia({ tipo: 'dano', hacer: ev => {
  if (!ev.fuente || !tieneClave(ev.fuente, 'lifelink')) return;
  const p = ev.fuente.ctrl, v = cambiarVida(p, ev.n, { por: p });
  return conMensaje(v, F('ok', `Vínculo vital: ${pname(p)} gana ${v.d} → ${S.life[p]}`, '702.15b'));
} });
/** Lo que le quitaste a cada rival en esta secuencia (lo usa el análisis de la pila). */
registrarConsecuencia({ tipo: 'vida', hacer: ev => { if (ev.d < 0 && ev.por && ev.por !== ev.p) S.tally.dmg[ev.p] = (S.tally.dmg[ev.p] || 0) - ev.d; } });
/**
 * Lo que otras cartas ven pasar: quien hace el hecho casi nunca es quien anota la jugada (daño, vínculo vital, un coste…),
 * así que espera en S.espera y sale con soltarDisparos(), cuando la jugada ya quedó anotada.
 */
const esperar = ev => { S.espera = [...(S.espera || []), ev]; };
/** «Cuando ganas / pierdes vidas» (CR 119.9): cada fuente cuenta por separado. */
registrarConsecuencia({ tipo: 'vida', hacer: ev => {
  if (!ev.d || (ev.d < 0 && ev.previo <= 0)) return;   // ganar 0 no es ganar (CR 119.9); quien ya estaba en 0 salió de la partida
  const k = claveTurno(), T = S.vidaTurno && S.vidaTurno.k === k ? S.vidaTurno : { k, ya: [], perdio: {} }, marca = `${ev.p}|${ev.d > 0 ? 'gana' : 'pierde'}`;
  esperar({ type: 'vida', ctrl: ev.p, d: ev.d, n: Math.abs(ev.d), primera: !T.ya.includes(marca) });
  const P = T.perdio || {};
  S.vidaTurno = { k, ya: [...new Set([...T.ya, marca])], perdio: ev.d < 0 ? { ...P, [ev.p]: (P[ev.p] || 0) - ev.d } : P };
} });
/** ¿Perdió? Sin vidas o por robar de una biblioteca vacía (CR 704.5a, 704.5b). */
const estaFuera = p => S.life[p] <= 0 || !!(S.vacias || {})[p];
/** ¿Perdieron todos los oponentes? (CR 104.2a) */
const rivalesFuera = () => seatList().slice(1).every(estaFuera);
registrarConsecuencia({ tipo: 'dano', hacer: ev => { if (ev.jugador && ev.fuente && ev.n > 0) esperar({ type: 'dano', perm: ev.fuente, ctrl: ev.fuente.ctrl, jugador: ev.jugador, n: ev.n, combate: ev.combate }); } });
registrarConsecuencia({ tipo: 'endereza', hacer: ev => { esperar({ type: 'endereza', perm: ev.q, ctrl: ev.q.ctrl }); } });
registrarConsecuencia({ tipo: 'robar', hacer: ev => {
  if (ev.vacia) return;
  const k = claveTurno(), T = S.robosTurno && S.robosTurno.k === k ? S.robosTurno : { k, n: {} }, van = (T.n[ev.p] || 0) + 1, enPaso = step().k === 'draw' && S.active === ev.p;
  S.robosTurno = { k, n: { ...T.n, [ev.p]: van }, enPaso: T.enPaso || enPaso };
  esperar({ type: 'robo', ctrl: ev.p, van, delPaso: enPaso && !T.enPaso });
} });
/** Una carta que va a un cementerio desde cualquier zona. Una ficha o una copia no son cartas (CR 111.1, 707.10a). */
registrarConsecuencia({ tipo: 'zona', hacer: ev => { if (ev.a === 'gy' && !ev.desaparece) esperar({ type: 'gy', ctrl: ev.p, nombre: ev.nombre, de: ev.perm ? 'bf' : ev.de, lote: ev.lote || `${S.log.length}` }); } });
/** Pone en la pila lo que esperaba. La llama revisarMuertes, cuando la jugada ya quedó anotada (CR 603.3). */
function soltarDisparos() {
  const l = S.espera || [];
  if (!l.length) return;
  S.espera = [];
  if (S.life.you <= 0 || rivalesFuera() || S.fin) return;   // la partida ya terminó (CR 104.2, 704.5a)
  l.forEach((ev, turno) => fireTriggers({ ...ev, ...(ev.perm ? { perm: buscarPerm(ev.perm.id) || ev.perm } : {}), junto: l, turno }, null));
}
registrarDisparo({ tipo: 'entra', hacer: (ev, causa) => { fireTriggers({ type: 'etb', perm: ev.q, ctrl: ev.q.ctrl }, causa); } });
registrarDisparo({ tipo: 'entra', hacer: ev => { for (const tipo of new Set(ev.puestos)) fireTriggers({ type: 'counters', perm: ev.q, ctrl: ev.q.ctrl, tipo }, null); } });   // CR 122.6
registrarDisparo({ tipo: 'contadores', hacer: ev => { if (!ev.alEntrar && ev.ahora > ev.previo) fireTriggers({ type: 'counters', perm: ev.q, ctrl: ev.q.ctrl, tipo: ev.contador }, null); } });
registrarDisparo({ tipo: 'zona', hacer: ev => { if (ev.perm && ev.a === 'gy') fireTriggers({ type: 'dies', perm: ev.perm, ctrl: ev.perm.ctrl, era: ev.era }, null); } });
registrarDisparo({ tipo: 'zona', hacer: ev => { if (ev.perm) fireTriggers({ type: 'sale', perm: ev.perm, ctrl: ev.perm.ctrl, era: ev.era }, null); } });   // a cualquier zona (CR 603.6c)
/** Lo que su fuente dejó en la pila recuerda la fuerza que tenía al irse (CR 608.2h). */
registrarConsecuencia({ tipo: 'zona', hacer: ev => { if (ev.perm && ev.era) for (const o of S.stack) if (o.srcPerm === ev.perm.id) o.fuerzaAlIrse = ev.era.p; } });

/* ---------- ajustes a mano y cambios de lado: no son sucesos del juego, así que nada los reemplaza ni se dispara ---------- */
const corregirVida = (p, n) => { S.life[p] = n; };
const sacarDeLaMesa = q => { S.bf[q.ctrl] = S.bf[q.ctrl].filter(x => x !== q); };
const sacarDeLaMano = (p, nombre) => { const i = S.hand[p].indexOf(nombre); if (i >= 0) S.hand[p].splice(i, 1); };
const anotarEnLaMano = (p, nombre) => { S.hand[p].push(nombre); };
/** El permanente pasa al otro lado de la mesa: sigue en el campo, es el mismo objeto. */
function pasarDeLado(q, p) { sacarDeLaMesa(q); q.ctrl = p; S.bf[p].push(q); }
