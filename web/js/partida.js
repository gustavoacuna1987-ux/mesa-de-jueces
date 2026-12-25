/* =========================================================================
   PARTIDA DE PRUEBA — biblioteca de verdad, barajar, robar, mulligan de
   Londres, mirar y buscar en la biblioteca, y maná que sale de girar
   permanentes y se paga al lanzar. No toca la pantalla: la interfaz llama
   a estas funciones. La biblioteca vive en S.lib (arriba = posición 0) y los
   datos de la partida en S.partida, así que deshacer y guardar los incluyen.
   ========================================================================= */

/* ---------- azar y barajado ---------- */
/** Entero al azar en [0, n), sin sesgo, con el generador criptográfico del navegador. */
function azar(n) {
  if (n <= 1) return 0;
  const lim = Math.floor(0x100000000 / n) * n, a = new Uint32Array(1);
  do crypto.getRandomValues(a); while (a[0] >= lim);
  return a[0] % n;
}
/** Fisher–Yates: cada orden es igual de probable (CR 701.24a). Cambia la lista y la devuelve. */
function barajarLista(l) {
  for (let i = l.length - 1; i > 0; i--) { const j = azar(i + 1); [l[i], l[j]] = [l[j], l[i]]; }
  return l;
}

/** ¿Playmat lleva la biblioteca de p? En la partida, si trajo su mazo; en la mesa de combos, las de todos si el combo las usa. */
const hayBiblioteca = p => !!(S.combo ? S.combo.biblioteca : S.partida && S.partida.mazo && S.partida.mazo[p]);
const enMulligan = () => !!(S.partida && S.partida.fase === 'mulligan');
/** «Robas» / «Oponente roba»: el registro habla de tú a tú. */
const quien = (p, tu, otro) => (p === 'you' ? tu : `${pname(p)} ${otro}`);

/* ---------- robar ---------- */
/** Roba n cartas, de una en una (CR 121.2). Devuelve los hallazgos para sumarlos a una entrada del registro. */
function robarCartas(p, n = 1) {
  const f = [], robadas = [];
  for (let i = 0; i < n; i++) {
    const ev = suceso('robar', { p });   // pizarra.js: Laboratory Maniac y Jace lo reemplazan (biblioteca.js)
    f.push(...hallazgosDe(ev));
    if (ev.nulo) break;
    if (ev.vacia) {
      anotarVacia(p);
      f.push(F('err', `${quien(p, 'Intentas', 'intenta')} robar de una biblioteca vacía: pierde la partida la próxima vez que alguien reciba prioridad`, '704.5b',
        'Robar de una biblioteca vacía no «falla sin más»: es una acción basada en estado que hace perder (CR 121.4).'));
      break;
    }
    robadas.push(ev.nombre);
  }
  if (robadas.length) f.unshift(F('ok', `${quien(p, 'Robas', 'roba')} ${p === 'you' ? robadas.join(', ') : `${robadas.length} carta${robadas.length > 1 ? 's' : ''}`}`, '121.1',
    `Quedan ${zonaDe('lib', p).length} en la biblioteca.`));
  return f;
}
function robar(p, n = 1) {
  const f = robarCartas(p, n), e = push(`${quien(p, 'Robas', 'roba')} ${n} carta${n > 1 ? 's' : ''}`, worst(f), f);
  soltarDisparos();   // «cuando robas una carta»
  return e;
}

/* ---------- empezar una partida ---------- */
const mulliganGratis = () => S.seats > 2 || S.fmt === 'brawl';            // CR 103.5c
/** Cartas que irán al fondo al quedarse con la mano (mulligan de Londres, CR 103.5). */
const cartasAlFondo = p => Math.max(0, (S.partida ? S.partida.mull[p] : 0) - (mulliganGratis() ? 1 : 0));
/** ¿Se puede hacer otro mulligan? No si la mano inicial quedaría en cero (CR 103.5). */
const puedeMulligan = p => enMulligan() && (S.partida.mull[p] + 1) - (mulliganGratis() ? 1 : 0) < 7;

/**
 * Empieza una partida de prueba: formato del mazo, comandante en la zona de mando,
 * mazos barajados como bibliotecas y 7 cartas para cada uno. Queda en la fase de mulligan.
 * yo / rival: ids de mazos guardados (rival puede ser null: el rival solo tiene vidas).
 */
function nuevaPartida({ yo, rival = null, empieza = 'you' }) {
  const mz = mazoPorId(yo);
  if (!mz) throw new Error('No encuentro ese mazo');
  const rv = rival ? mazoPorId(rival) : null;
  const leidos = { you: leerMazo(mz.texto), opp: rv ? leerMazo(rv.texto) : null };
  S.fmt = FORMATS[mz.formato] ? mz.formato : 'any';
  mesaNueva();
  S.commander = { you: '', opp: '' };
  S.cmdCast = { you: 0, opp: 0 };
  S.partida = { mazo: { you: yo, opp: rv ? rival : null }, empieza, fase: 'mulligan', mull: { you: 0, opp: 0 }, turnos: { you: 0, opp: 0 }, vacia: { you: false, opp: false } };
  MAZOS.usados.you = yo;
  if (rv) MAZOS.usados.opp = rival;
  guardarMazos();
  const f = [];
  for (const p of ['you', 'opp']) {
    const l = leidos[p];
    if (!l) continue;
    if (fmt().cmd && l.cmd[0]) {
      S.commander[p] = l.cmd[0].n;
      f.push(F('ok', `${l.cmd[0].n} empieza en la zona de mando`, '903.6', 'No forma parte de la biblioteca.'));
    }
    S.lib[p] = barajarLista(l.main.flatMap(x => Array(x.qty).fill(x.card.n)));
  }
  f.push(F('ok', `Se baraja${rv ? 'n los mazos' : ' el mazo'}: pasa${rv ? 'n' : ''} a ser la biblioteca`, fmt().cmd ? '903.6' : '103.3', `${S.lib.you.length} cartas en tu biblioteca.`));
  S.active = S.priority = empieza; S.turn = 1; S.step = 0; S.passes = 0;
  for (const p of ['you', 'opp']) if (leidos[p]) f.push(...robarCartas(p, 7));
  f.push(F('note', 'Cada jugador roba 7 y decide si hace mulligan', fmt().cmd ? '903.7' : '103.5',
    mulliganGratis() ? 'En multijugador el primer mulligan es gratis: no pones cartas al fondo (CR 103.5c).'
      : 'Mulligan de Londres: barajas la mano, robas 7 y, al quedarte, pones una carta al fondo por cada mulligan.'));
  resetTally();
  MESA.atacantes.clear(); MESA.atacaA.clear(); MESA.bloqueos = [];
  return push(`Nueva partida con «${mz.nombre}»${rv ? ` contra «${rv.nombre}»` : ''} · empieza ${pname(empieza) === 'Tú' ? 'tú' : pname(empieza)}`, 'ok', f);
}

/** Mulligan de Londres: la mano vuelve a la biblioteca, se baraja y se roban 7 (CR 103.5). */
function tomarMulligan(p = 'you') {
  if (!enMulligan()) return push('Mulligan', 'err', [F('err', 'Solo se puede hacer mulligan antes de empezar a jugar', '103.5')]);
  if (!puedeMulligan(p)) return push('Mulligan', 'err', [F('err', 'No quedan mulligans: la mano inicial quedaría en cero cartas', '103.5')]);
  while (S.hand[p].length) moverCarta(p, 'hand', 0, 'fondo');
  barajarLista(S.lib[p]);
  S.partida.mull[p]++;
  const k = cartasAlFondo(p);
  const f = [F('ok', 'Barajas la mano en la biblioteca y robas 7 de nuevo', '103.5',
    k ? `Al quedarte pondrás ${k} carta${k > 1 ? 's' : ''} al fondo.` : 'Este primer mulligan es gratis: no pones cartas al fondo (CR 103.5c).'), ...robarCartas(p, 7)];
  return push(`Mulligan n.º ${S.partida.mull[p]}`, 'ok', f);
}

/** Se queda con la mano: las cartas elegidas (posiciones en la mano) van al fondo y empieza el turno 1. */
function quedarseConMano(p = 'you', alFondo = [], { revelar = [] } = {}) {
  if (!enMulligan()) return push('Quedarse con la mano', 'err', [F('err', 'La partida ya empezó', '103.5')]);
  const k = cartasAlFondo(p);
  const idx = [...new Set(alFondo)].filter(i => i >= 0 && i < S.hand[p].length);
  if (idx.length !== k) return push('Quedarse con la mano', 'err', [F('err', `Tienes que elegir ${k} carta${k === 1 ? '' : 's'} para el fondo (elegiste ${idx.length})`, '103.5')]);
  const abajo = idx.sort((a, b) => a - b).map((i, k) => moverCarta(p, 'hand', i - k, 'fondo').nombre);
  S.partida.fase = 'jugando';
  S.partida.turnos[S.active] = 1;
  const fRev = [];
  if (revelar.length && typeof revelarIniciales === 'function') revelarIniciales(p, revelar, fRev);   // Devourer of Destiny (mirar.js)
  const f = [F('ok', `${quien(p, 'Te quedas', 'se queda')} con ${S.hand[p].length} cartas${k ? ` y ${p === 'you' ? 'pones' : 'pone'} ${k} al fondo (${p === 'you' ? abajo.join(', ') : k})` : ''}`, '103.5')];
  f.push(...fRev);
  S.step = 0;
  advance(f);                       // del «Enderezar» del turno 1 al mantenimiento
  f.push(F('note', `Empieza el turno 1 de ${pname(S.active)}`, '103.8',
    S.seats === 2 || fmt().teams ? 'En 1 contra 1, quien empieza no roba en su primer turno (CR 103.8a).' : 'En multijugador nadie se salta el robo del primer turno (CR 103.8c).'));
  return push(`${quien(p, 'Te quedas', 'se queda')} con la mano: ¡a jugar!`, 'ok', f);
}

/* ---------- lo que pasa al empezar cada paso (lo llama advance) ---------- */
/** Vacía el maná, cuenta los turnos, roba en el paso de robar y avisa del tamaño de mano en la limpieza. */
registrarLinea('manoSinMaximo', /(?:^|\. )(you) have no maximum hand size/i, { mapa: m => m.index === 0 });
function alEmpezarPaso(f) {
  if (step().k === 'cleanup' && (S.hastaFin || []).length) { S.hastaFin = []; if (f) f.push(F('note', 'Terminan los efectos «hasta el fin del turno»', '514.2')); }   // también en una mesa suelta
  if (!S.partida || S.partida.fase !== 'jugando') return;
  const g = f || [];
  for (const p of ['you', 'opp']) if (S.pool[p] && S.pool[p].trim()) {
    g.push(F('note', `Se vacía la reserva de maná de ${p === 'you' ? 'ti' : pname(p)} (${S.pool[p]})`, '106.4', 'El maná que no se usa se pierde al terminar cada paso y fase.'));
    S.pool[p] = ''; if (S.marcas) S.marcas[p] = [];
  }
  if (typeof vaciarManaCondicionado === 'function') for (const p of ['you', 'opp']) { const x = vaciarManaCondicionado(p); if (x) g.push(x); }
  const p = S.active, k = step().k;
  if (k === 'cleanup' && typeof terminarGratis === 'function') { const x = terminarGratis(); if (x) g.push(x); }   // dinamicas.js
  if (k === 'untap') S.partida.turnos[p] = (S.partida.turnos[p] || 0) + 1;
  if (k === 'upkeep' && S.partida.turnos[p] === 1 && typeof dispararReveladas === 'function') dispararReveladas(p, g);   // mirar.js
  if (k === 'draw' && hayBiblioteca(p)) {
    if (S.turn === 1 && (S.seats === 2 || fmt().teams)) g.push(F('note', `${quien(p, 'Empezaste', 'empezó')} la partida: no se roba en el primer turno`, fmt().teams ? '103.8b' : '103.8a'));
    else g.push(F('ok', 'Robo del turno: es una acción del turno y no usa la pila', '504.1'), ...robarCartas(p, 1));
  }
  if (k === 'cleanup' && S.hand[p].length > 7 && !S.bf[p].some(q => lineaViva(q, 'manoSinMaximo')))
    g.push(F('warn', `${quien(p, 'Tienes', 'tiene')} ${S.hand[p].length} cartas: hay que descartar hasta quedar con 7`, '514.1', 'Toca las cartas de la mano y elige «Descartar».'));
  if (!f && g.length) push(`Empieza ${step().n}`, worst(g), g);
}

/**
 * Atajo de práctica (mientras no haya un rival que juegue solo): se salta el turno completo
 * del rival y vuelve el tuyo, en el mantenimiento. No es una regla del juego.
 */
function saltarTurnoRival() {
  if (S.active === 'you' || S.stack.length) return push('Saltar el turno del rival', 'err', [F('err', S.stack.length ? 'Primero hay que resolver la pila' : 'Es tu turno', '500.1')]);
  if (enMulligan()) return push('Saltar el turno del rival', 'err', [F('err', 'Primero hay que decidir la mano inicial', '103.5')]);
  const f = [F('note', `Se salta el turno de ${pname(S.active)}: es un atajo de práctica, no una regla`, null,
    hayBiblioteca(S.active) ? 'No endereza, no roba ni juega en ese turno. Si quieres jugarlo, usa «Nadie responde» paso a paso.' : 'Si quieres jugarlo paso a paso, usa «Nadie responde».')];
  S.step = STEPS.length - 1;
  advance(f);                       // nuevo turno: tú enderezas
  advance(f);                       // mantenimiento
  return push(`Turno ${S.turn}: vuelve a ser tu turno`, 'ok', f);
}

/* ---------- mirar, buscar y barajar ---------- */
const DESTINOS_ARRIBA = { arriba: 'arriba', fondo: 'al fondo', gy: 'al cementerio', hand: 'a la mano', ex: 'al exilio' };
/**
 * Decide qué hacer con las cartas de arriba de la biblioteca (adivinar, vigilar o cualquier «mira las N de arriba»).
 * lista: [{ nombre, destino }] con las N de arriba en el orden en que deben quedar (la primera queda más arriba).
 */
function decidirArriba(p, lista, como = 'mirar') {
  const n = lista.length;
  const arriba = S.lib[p].slice(0, n);
  const a = arriba.map(norm).sort().join('|'), b = lista.map(x => norm(x.nombre)).sort().join('|');
  if (a !== b) return push('Mirar la biblioteca', 'err', [F('err', 'Las cartas elegidas no son las de arriba de la biblioteca', '401.2')]);
  const en = d => lista.filter(x => x.destino === d).map(x => x.nombre), salen = lista.filter(x => x.destino !== 'arriba' && x.destino !== 'fondo');
  S.lib[p].splice(0, n, ...salen.map(x => x.nombre), ...en('arriba'));   // las que se van, primero; las demás solo cambian de orden
  salen.forEach(x => moverCarta(p, 'lib', 0, x.destino));
  S.lib[p].push(...en('fondo'));
  const regla = { adivinar: '701.22a', vigilar: '701.25a' }[como] || '401.2';
  const titulo = { adivinar: `Adivinas ${n}`, vigilar: `Vigilas ${n}` }[como] || `Miras las ${n} de arriba`;
  const f = [F('ok', titulo, regla, como === 'mirar' ? 'Solo puedes mirar o reordenar la biblioteca cuando un efecto lo permite (CR 401.2).' : '')];
  for (const d of Object.keys(DESTINOS_ARRIBA)) {
    const ns = lista.filter(x => x.destino === d).map(x => x.nombre);
    if (ns.length) f.push(F('note', `${DESTINOS_ARRIBA[d][0].toUpperCase() + DESTINOS_ARRIBA[d].slice(1)}: ${ns.join(', ')}`, null));
  }
  return push(titulo, 'ok', f);
}
/** Busca una carta (posición en la biblioteca), la lleva a destino y baraja el resto (CR 701.23a, 701.24b). */
/** La carta que una búsqueda dejó arriba de la biblioteca de p, si sigue ahí (Conduit of Ruin y sus copias). */
const arribaConocida = p => { const a = S.arribaConocida && S.arribaConocida[p]; return a && S.lib[p] && S.lib[p][0] === a ? a : null; };
/** Aviso: al barajar se pierde la carta que se había dejado arriba (CR 701.24a). */
function avisoArribaSeMezcla(p, salvo = null) {
  const a = arribaConocida(p);
  if (S.arribaConocida) delete S.arribaConocida[p];
  return a && a !== salvo ? [F('note', `${a}, que habías dejado arriba, se mezcla con el resto al barajar`, '701.24a', 'Barajar deja todas las cartas en un orden al azar, también la que estaba arriba.')] : [];
}
function buscarEnBiblioteca(p, idx, destino = 'hand', { barajar = true } = {}) {
  const nombre = S.lib[p][idx];
  if (nombre == null) return push('Buscar en la biblioteca', 'err', [F('err', 'Esa carta ya no está en la biblioteca', '701.23a')]);
  const mezcla = barajar ? avisoArribaSeMezcla(p, idx === 0 ? nombre : null) : [];
  const ev = moverCarta(p, 'lib', idx, { bf: 'pila', bfg: 'pila' }[destino] || destino);
  const f = [F('ok', `${quien(p, 'Buscas', 'busca')} ${nombre}`, '701.23a', 'Al buscar se miran todas las cartas de la biblioteca.'), ...mezcla];
  let x = null;
  if (destino === 'bf' || destino === 'bfg') {
    x = entrar(p, nombre, { sick: true, girada: destino === 'bfg' });
    f.push(F('ok', `${nombre} entra al campo${destino === 'bfg' ? ' girada' : ''}`, '400.7'), ...hallazgosDe(x));
  } else f.push(...hallazgosDe(ev));
  if (destino === 'arriba') S.lib[p].shift();   // se aparta mientras se baraja
  if (barajar) { barajarLista(S.lib[p]); f.push(F('ok', 'Barajas el resto de la biblioteca', '701.24b', 'La carta encontrada no entra en el barajado.')); }
  if (destino === 'arriba') { S.lib[p].unshift(nombre); (S.arribaConocida = S.arribaConocida || {})[p] = nombre; f.push(F('ok', `${nombre} queda arriba de la biblioteca`, '701.24b')); }
  const e = push(`${quien(p, 'Buscas', 'busca')} ${nombre} → ${{ hand: 'mano', bf: 'campo', bfg: 'campo (girada)', gy: 'cementerio', ex: 'exilio', arriba: 'arriba' }[destino]}`, worst(f), f);
  if (x) disparar(x);
  return e;
}
function barajarBiblioteca(p) {
  const mezcla = avisoArribaSeMezcla(p);
  barajarLista(S.lib[p]);
  return push(`${quien(p, 'Barajas', 'baraja')} la biblioteca`, 'ok', [F('ok', 'Las cartas quedan en un orden al azar', '701.24a'), ...mezcla]);
}
/** Pone las N de arriba directamente en una zona (moler, exiliar desde arriba, revelar y poner en la mano). */
function arribaA(p, n, destino) {
  const cartas = moverDeArriba(p, n, destino);
  const verbo = { gy: 'al cementerio', ex: 'al exilio', hand: 'a la mano' }[destino];
  return push(`${cartas.length} carta${cartas.length === 1 ? '' : 's'} de arriba ${verbo}`, 'ok', [F('ok', cartas.join(', ') || 'La biblioteca estaba vacía', destino === 'gy' ? '701.17a' : '400.7')]);
}

/* ---------- maná: elegir color al girar y pagar al lanzar ---------- */
const COLORES = 'WUBRG';
/** Identidad de color del comandante (para Command Tower, Arcane Signet…). */
const identidadCmd = p => { const c = cardByName(S.commander[p]); return c && c.ci ? c.ci : ''; };
/**
 * Opciones de maná de una habilidad «Add …» (solo la primera oración). Cada opción es un texto como «W» o «CC».
 * [] si no se entiende (la reserva se escribe a mano).
 */
/** «Add five mana in any combination of colors.» → 5 (0 si no es así). Cascading Cataracts. */
const RE_MANA_COMBINACION = /^add (one|two|three|four|five|\d+) mana in any combination of colors\.?$/i;
const manaCombinacion = ef => { const m = String(ef || '').trim().match(RE_MANA_COMBINACION); return m ? (/^\d+$/.test(m[1]) ? +m[1] : numOf(m[1])) : 0; };
function opcionesDeMana(efecto, p) {
  const s = String(efecto || '').split(/\.\s/)[0].replace(/\.$/, '').trim();
  let m;
  if ((m = s.match(/^add ((?:\{[WUBRGC0-9]\})+(?:(?:,\s*|,?\s+or\s+)(?:\{[WUBRGC0-9]\})+)*)$/i))) {
    return m[1].split(/,\s*or\s+|,\s*|\s+or\s+/).map(g => g.replace(/\{(\d+)\}/g, (_, n) => 'C'.repeat(+n)).replace(/[{}]/g, ''));
  }
  if ((m = s.match(/^add (one|two|three|four|five) mana of any (?:one )?(color|type)(.*)$/i))) {
    const n = numOf(m[1]);
    let cols = COLORES;
    if (/commander's color identity/i.test(m[3])) cols = COLORES.split('').filter(c => identidadCmd(p).includes(c)).join('');
    const lista = cols.split('').map(c => c.repeat(n));
    if (/type/i.test(m[2])) lista.push('C'.repeat(n));
    return lista;
  }
  return [];
}
/* ---------- maná que se cuenta: Priest of Titania, Elvish Archdruid, Viridian Joiner, Bloom Tender ---------- */
const RE_MANA_POR_COLOR = /^for each color among permanents you control, add one mana of that color\.?$/i;
const RE_MANA_CUENTA = /^add (?:\{([WUBRGC])\} for each (.+)|an amount of \{([WUBRGC])\} equal to (.+))$/i;
/** «Elf you control», «creature you control with defender», «this creature's power», «your devotion to green»: función (q, p) → cuántos, o null. */
function leerCuenta(txt, nombre) {
  let t = String(txt).trim(), m;
  if ((m = t.match(/^(.+?)(?:'s|’s) (power|toughness)$/i)) && nombraA(m[1], nombre)) return q => Math.max(0, (m[2].toLowerCase() === 'power' ? poderDe(q) : resistenciaDe(q)) || 0);   // CR 107.1b
  if (/^the greatest power among creatures you control$/i.test(t)) return (q, p) => Math.max(0, ...S.bf[p].filter(x => tipoVivo(x, 'creature')).map(x => poderDe(x) || 0));
  if ((m = t.match(/^your devotion to (white|blue|black|red|green)$/i))) return (q, p) => devocionDe(p, [m[1]]);
  if ((m = t.match(/^(.*?)\bcards? in your graveyard$/i))) { const F0 = leerFiltro(m[1] || ''); return filtroEntendido(F0) ? (q, p) => (S.gy[p] || []).filter(n => cumpleFiltroCarta(cardByName(n), F0)).length : null; }
  if (/^cards? in your hand$/i.test(t)) return (q, p) => (S.hand[p] || []).length;
  if (!/ (?:you control|your opponents control|on the battlefield)\b/i.test(t)) return null;
  const clave = t.match(new RegExp(` with (${[...CLAVES_DE_TURNO, 'defender'].join('|')})$`, 'i'));
  if (clave) t = t.slice(0, clave.index);
  const F0 = leerFiltro(t.replace(/ on the battlefield$/i, ''));
  if (F0.zona !== 'bf' || !filtroEntendido(F0)) return null;
  return (q, p) => cadaUno({ ctrl: p, srcPerm: q.id }, F0).filter(x => !clave || tieneClave(x, clave[1])).length;
}
/** Lee la habilidad entera: función (q, p) → el maná de ahora («GGG», o '' si da 0). null si no es de contar o dice algo más que no se entiende. */
function leerManaContado(efecto, nombre) {
  const e = efectoSinCondiciones(efecto).replace(/\s*Activate only [^.]+\.$/i, '').replace(/\.$/, '').trim();   // el límite se avisa aparte (dinamicas.js)
  if (RE_MANA_POR_COLOR.test(e)) return (q, p) => COLORES.split('').filter(c => S.bf[p].some(x => caracteristicas(x).colores.includes(c))).join('');
  const m = /\.\s/.test(e) ? null : e.match(RE_MANA_CUENTA), cuenta = m && leerCuenta(m[2] || m[4], nombre);
  return cuenta ? (q, p) => (m[1] || m[3]).toUpperCase().repeat(cuenta(q, p)) : null;
}
/** El maná que daría ahora una habilidad que cuenta algo ('' si nada), o null si no es de esas. */
function manaContado(q, efecto, p = q.ctrl) {
  const porContadores = manaPorContadores(q, efecto), lee = porContadores == null && leerManaContado(efecto, (q.card && q.card.n) || q.name);
  return lee ? lee(q, p) : porContadores;
}
/** Exotic Orchard: «any color that a land an opponent controls could produce». */
const RE_MANA_DE_RIVAL = /any color that a land an opponent controls could produce/i;
/** Colores que podrían dar las tierras del rival anotadas en la mesa (sin contar otra que dependa de las tuyas, CR 106.7). */
function coloresDelRival(p) {
  const out = new Set(), r = OPP(p);
  for (const q of S.bf[r] || []) if (tipoVivo(q, 'land')) for (const h of habilidadesDePerm(q)) {
    if (h.tipo !== 'mana' || RE_MANA_DE_RIVAL.test(h.efecto)) continue;
    const todo = manaCombinacion(h.efecto) ? COLORES : [manaQueAgrega(h.efecto) || manaContado(q, h.efecto, r) || '', ...opcionesDeMana(h.efecto, r)].join('');
    for (const c of todo) if (COLORES.includes(c)) out.add(c);
  }
  return out;
}
/** Aviso si ese color no sale de ninguna tierra del rival en la mesa. No se prohíbe: puede faltar anotarla. */
function faltaManaRival(p, h, mana) {
  if (!RE_MANA_DE_RIVAL.test(h.efecto || '')) return null;
  const hay = coloresDelRival(p);
  if ([...mana].every(c => hay.has(c))) return null;
  return F('warn', `Ninguna tierra del rival en la mesa puede dar {${mana[0]}}${hay.size ? ` (dan ${[...hay].map(c => `{${c}}`).join('')})` : ''}: úsalo solo si un oponente tiene una que lo dé`, '106.7',
    'Solo da colores que podría producir una tierra de un oponente. Playmat mira las que anotaste en el campo rival; en mesas de más jugadores puede haber otras.');
}
