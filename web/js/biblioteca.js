/* =========================================================================
   LA BIBLIOTECA (etapa 2e del laboratorio de combos, PLAN.md)
   Moler, robar con reemplazos, ganar o perder por la biblioteca y los disparos
   que miran un robo, un daño a un jugador, una carta que va al cementerio o un
   permanente que se endereza. Los hechos viven en pizarra.js.
   ========================================================================= */

/* ---------- quién sigue en la partida ---------- */
/** p gana la partida ahora mismo: ningún jugador recibe prioridad después (CR 104.2b). */
function ganarPartida(p, porque) {
  S.fin = { gana: p, porque };
  return F('ok', `${quien(p, 'Ganas', 'gana')} la partida: ${porque}`, '104.2b', 'La partida termina en ese momento, aunque queden cosas en la pila.');
}
/** Robar con la biblioteca vacía hace perder la próxima vez que se revisen las acciones basadas en estado (CR 704.5b). */
function anotarVacia(p) {
  S.vacias = { ...(S.vacias || {}), [p]: true };
  if (S.partida) S.partida.vacia = { ...(S.partida.vacia || {}), [p]: true };
}
/** Laboratory Maniac y Jace, Wielder of Mysteries. */
registrarLinea('ganaSinBiblioteca', /^if you would draw a card while your library has no cards in it, you win the game instead\.?$/i);
registrarReemplazo({ tipo: 'robar', linea: 'ganaSinBiblioteca', si: (ev, src) => src.ctrl === ev.p && !zonaDe('lib', ev.p).length, cambia: (ev, src) => {
  ev.nulo = true;
  return [F('ok', `${src.name}: ${quien(ev.p, 'ibas', 'iba')} a robar con la biblioteca vacía`, '614.11', 'Es un reemplazo: ese robo no ocurre, así que nadie pierde por la biblioteca vacía.'), ganarPartida(ev.p, src.name)];
} });

/* ---------- a quién le pasa: «target player», «each opponent», «that player», «its controller»… ---------- */
const DE_QUIEN = "(target (?:player|opponent)|each (?:player|opponent|other player)|that player|they|(?:its|that \\w+'s) controller|defending player|you)";
/** Lee a quién se refiere: { objetivo } | { cada } | { ese } | { suControl } | { defensor } | { tu }. */
function leerQuien(txt) {
  const t = String(txt || 'you').toLowerCase();
  if (/^target/.test(t)) return { objetivo: { n: 1, hasta: false, filtro: leerBlanco(t) } };
  if (/^each/.test(t)) return { cadaJug: /opponent|other/.test(t) ? 'rivales' : 'todos' };
  if (/controller/.test(t)) return { suControl: true };
  if (/^defending/.test(t)) return { defensor: true };
  return /^you$/.test(t) ? { tu: true } : { ese: true };
}
/** Los jugadores de una oración ya leída. null si no se sabe a quién se refiere. */
function jugadoresDe(o, g, { elegidos = [], c = {} }) {
  if (g.objetivo) return elegidos.filter(x => x.zona === 'jugador').map(x => x.p);
  if (g.cadaJug) return seatList().filter(p => g.cadaJug === 'todos' || p !== o.ctrl);
  if (g.tu) return [o.ctrl];
  if (g.defensor) { const q = buscarPerm(o.srcPerm); return q && q.attacking ? [defensorDe(q)] : null; }
  if (g.dePrevio) return (c.previos || []).slice(0, 1).map(q => q.ctrl);   // «Destroy target creature. Its controller mills two cards.»
  const p = g.suControl ? o.controlEv : c.jugador || o.jugadorEv;   // «that player»: el que ya se nombró, o el del suceso
  return p ? [p] : null;
}
const leQuedan = p => (p === 'you' ? 'Te quedan' : `A ${pname(p)} le quedan`);
const NO_SE_QUIEN = s => F('warn', `No sé de qué jugador habla: «${s}». Hazlo a mano`, '608.2');
/** Los datos que un disparo recuerda de lo que pasó: de qué jugador y de qué permanente habla. */
function deQuienHabla(ev, src) {
  if (ev.type === 'attack') {
    const ds = src.attacking ? [defensorDe(src)] : [...new Set(ev.perms.map(defensorDe))];
    return ds.length === 1 ? { jugadorEv: ds[0] } : {};
  }
  const p = ev.jugador || ev.player || ev.ctrl;
  return { ...(p ? { jugadorEv: p } : {}), ...(ev.perm ? { controlEv: ev.perm.ctrl } : p ? { controlEv: p } : {}) };
}

/* ---------- moler (CR 701.17) y robar otros ---------- */
const N_CARTAS = { ...N_EN, eleven: 11, twelve: 12, thirteen: 13, fifteen: 15, twenty: 20 };
const CUANTAS = "(?:(?:up to )?(a|an|one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|thirteen|fifteen|twenty|\\d+) (?:additional )?cards?|half (?:their|your|his or her) library, rounded (up|down))";
/** Cuántas cartas son para ese jugador: un número o la mitad de su biblioteca (CR 107.1a). */
const cuantasDe = (g, p) => { const n = zonaDe('lib', p).length; return g.mitad ? Math[g.mitad === 'up' ? 'ceil' : 'floor'](n / 2) : g.n; };
const leerCuantas = (n, mitad) => (mitad ? { mitad: mitad.toLowerCase() } : { n: /^\d+$/.test(n) ? +n : N_CARTAS[n.toLowerCase()] });
ORACIONES.push(
  { verbo: 'moler', re: re_(`^(?:${DE_QUIEN} mills?|mill) ${CUANTAS}\\.?$`), lee: m => ({ ...leerQuien(m[1]), ...leerCuantas(m[2], m[3]) }) },
  { verbo: 'robaOtro', re: re_(`^${DE_QUIEN} draws ${CUANTAS}\\.?$`), lee: m => ({ ...leerQuien(m[1]), ...leerCuantas(m[2], m[3]) }) },
  { verbo: 'vidaEse', re: re_("^(?:you may have )?(that player|they|(?:its|that \\w+'s) controller|defending player) (loses?|gains?) (\\d+) life(?: and you (gain|lose) (\\d+) life)?\\.?$"),
    lee: m => ({ ...leerQuien(m[1]), n: (/gain/i.test(m[2]) ? 1 : -1) * m[3], tuyas: m[5] ? (/gain/i.test(m[4]) ? 1 : -1) * m[5] : 0 }) },
  { verbo: 'danarEse', re: /^(it|this \w+|[A-Z].*?) deals (\d+) damage to (that player|its controller|that \w+'s controller|defending player)\.?$/i,
    lee: m => (RE_OTRO_SUJETO.test(m[1]) && !/^it$/i.test(m[1]) || /, /.test(m[1]) ? null : { ...leerQuien(m[3]), ello: /^it$/i.test(m[1]), n: +m[2] }) },
  { verbo: 'repetirMoler', re: /^if two cards that share a color were milled this way, repeat this process\.?$/i },   // Grindstone
  { verbo: 'ganar', re: /^(?:then )?(if your library has no cards in it, )?you win the game\.?$/i, lee: m => ({ siVacia: !!m[1] }) },
);
const comunes = (a, b) => [...a].some(x => b.includes(x));
/** Un jugador muele n: lo anota y recuerda qué cartas fueron. Los que no llevan biblioteca en la mesa, a mano. */
function hacerMoler(o, p, n, f) {
  if (!hayBiblioteca(p)) { f.push(F('note', `${quien(p, 'Mueles', 'muele')} ${n} carta${n === 1 ? '' : 's'}: Playmat no lleva esa biblioteca, hazlo en la mesa`, '701.17a')); return []; }
  if (n <= 0) return [];
  const ev = molerCartas(p, n, o.ctrl), l = ev.cartas || [], quedan = zonaDe('lib', p).length;
  f.push(...conMensaje(ev, F('ok', l.length ? `${quien(p, 'Mueles', 'muele')} ${l.length}: ${l.slice(0, 6).join(', ')}${l.length > 6 ? ` y ${l.length - 6} más` : ''} (${quedan === 1 ? 'queda 1' : `quedan ${quedan}`} en la biblioteca)` : `${quien(p, 'No te quedan', 'no tiene')} cartas en la biblioteca: no se muele nada`, l.length < ev.n ? '701.17b' : '701.17a',
    l.length < ev.n ? 'Si no alcanzan, se muelen todas las que haya. Quedarse sin biblioteca no hace perder: eso pasa al robar.' : 'Van de arriba de la biblioteca al cementerio.')));
  return l;
}
Object.assign(VERBOS, {
  moler: (o, g, { f, elegidos, c, s }) => {
    const ps = jugadoresDe(o, g, { elegidos, c });
    if (!ps) return void f.push(NO_SE_QUIEN(s));
    c.molidas = ps.map(p => [p, hacerMoler(o, p, cuantasDe(g, p), f)]); c.ultimoMoler = g; c.jugador = ps.length === 1 ? ps[0] : c.jugador;
  },
  /** «repeat this process»: mientras dos de las que se molieron compartan un color. Cada vez saca cartas, así que siempre termina. */
  repetirMoler: (o, g, { f, c }) => {
    const comparten = l => l.some((a, i) => l.some((b, j) => j > i && comunes(coloresDeCarta(cardByName(a)), coloresDeCarta(cardByName(b)))));
    for (const [p, primeras] of c.molidas || []) {
      let l = primeras, veces = 0; const g2 = [];
      while (l.length > 1 && comparten(l) && veces < 500) { l = hacerMoler(o, p, c.ultimoMoler.n, g2); veces++; }
      if (veces) f.push(F('ok', `Dos comparten color: el proceso se repite ${vecesEnTexto(veces)}. ${leQuedan(p)} ${zonaDe('lib', p).length} en la biblioteca`, '608.2c', `Las últimas: ${l.join(', ') || 'ninguna'}.`));
      else f.push(F('note', 'No hay dos que compartan color: no se repite', '608.2c'));
    }
  },
  robaOtro: (o, g, { f, elegidos, c, s }) => {
    const ps = jugadoresDe(o, g, { elegidos, c });
    if (!ps) return void f.push(NO_SE_QUIEN(s));
    if (ps.length === 1) c.jugador = ps[0];
    for (const p of ps) { const n = cuantasDe(g, p); if (hayBiblioteca(p)) f.push(...robarCartas(p, n)); else f.push(F('note', `${quien(p, 'Robas', 'roba')} ${n} carta(s): Playmat no lleva esa biblioteca`, '121.1')); }
  },
  vidaEse: (o, g, { f, elegidos, c, s }) => {
    const ps = jugadoresDe(o, g, { elegidos, c });
    if (!ps) return void f.push(NO_SE_QUIEN(s));
    ps.forEach(p => vidasDe(p, g.n, o, f)); vidasDe(o.ctrl, g.tuyas, o, f);
  },
  danarEse: (o, g, { f, src, elegidos, c, s }) => {
    const ps = jugadoresDe(o, g, { elegidos, c });
    if (!ps) return void f.push(NO_SE_QUIEN(s));
    for (const p of ps) { const ev = hacerDano({ fuente: src, por: o.ctrl, jugador: p, n: g.n }); f.push(...conMensaje(ev, F('ok', `${ev.n} de daño a ${pname(p)} → ${S.life[p]} vidas`, '120.3a')), ...sinVidas([p])); }
  },
  ganar: (o, g, { f, fuente }) => {
    if (g.siVacia && !hayBiblioteca(o.ctrl)) f.push(F('note', 'Sin partida en curso no hay biblioteca: revisa a mano si te queda alguna carta', '104.2b'));
    else if (g.siVacia && zonaDe('lib', o.ctrl).length) f.push(F('note', `${leQuedan(o.ctrl)} ${zonaDe('lib', o.ctrl).length} cartas en la biblioteca: todavía no gana`, '608.2c'));
    else f.push(ganarPartida(o.ctrl, fuente));
  },
});
/** Bruvac y The Water Crystal: un rival muele más (CR 614.1a). Se aplican uno por uno; el orden lo elige quien muele (CR 616.1). */
registrarLinea('muelenMas', /^if an opponent would mill one or more cards, they mill (?:(twice) that many cards|that many cards plus (\w+)) instead\.?$/i);
registrarReemplazo({ tipo: 'moler', linea: 'muelenMas', si: (ev, src) => ev.p !== src.ctrl && ev.n > 0, cambia: (ev, src) => {
  const m = lineaDe(src.card, 'muelenMas'), antes = ev.n;
  ev.n = m[1] ? antes * 2 : antes + N_CARTAS[m[2].toLowerCase()];
  return [F('ok', `${src.name}: ${quien(ev.p, 'mueles', 'muele')} ${ev.n} en vez de ${antes}`, '614.1a')];
} });

/* ---------- cuándo se disparan ---------- */
const RE_CUANDO_ROBA = /^whenever (you|an opponent|another player|a player) draws? (?:(a card)( except the first one (?:you|they) draw in each of (?:your|their) draw steps)?|(?:your|their) (first|second|third|fourth) card each turn)$/i;
const RE_CUANDO_DANA = /^whenever (.+?) deals? (combat |noncombat )?damage to (a player|an opponent|one of your opponents|one or more players)$/i;
const RE_CUANDO_AL_GY = /^whenever (?:a creature dies or )?(a|an|one or more)(?: ((?:(?!\bdies\b)[^,])+?))? cards? (?:is|are) put into (?:(your|an opponent's|a) graveyard|graveyards) from (anywhere|your library|their library|a library|anywhere other than the battlefield)$/i;
const RE_CUANDO_ENDEREZA = /^whenever (.+?) becomes untapped$/i;
/** Quién hace algo, visto desde la carta que lo mira: { propio } | { unida } | { otro: filtro, menosEsta, varios }. null si no se entiende. */
function quienEs(txt, nombre) {
  if (nombraA(txt, nombre)) return { propio: true };
  if (/^(?:enchanted|equipped) (?:creature|permanent|land|artifact)$/i.test(txt)) return { unida: true };
  const m = String(txt).match(/^(an?|another|one or more(?: other)?) (.+)$/i), otro = m && filtroPlural(m[2]);
  if (!m || otro.zona !== 'bf' || otro.mv || !filtroEntendido(otro) || /\bsources?\b/i.test(m[2])) return null;
  return { otro, menosEsta: /other/i.test(m[1]), varios: /^one or more/i.test(m[1]) };
}
function esQuien(s, q, src) {
  if (!s || !q) return false;
  if (s.propio) return q.id === src.id;
  if (s.unida) return src.adj === q.id;
  return !(s.menosEsta && q.id === src.id) && cumpleFiltroPerm(q, s.otro, src.ctrl);
}
const deEseLado = (txt, p, ctrl) => (/^(?:your|you)$/i.test(txt) ? p === ctrl : /opponent/i.test(txt) ? p !== ctrl : true);
const ORDINAL_EN = { first: 1, second: 2, third: 3, fourth: 4 };
/** Un disparo por cada suceso que lo cumple; «one or more», una sola vez por los que pasaron a la vez (CR 603.2c). */
const soloElPrimero = (ev, vale) => (ev.junto || [ev]).findIndex(vale) === (ev.turno || 0);
const CUANDO = {
  robo: { re: RE_CUANDO_ROBA, entiende: () => true, cumple(m, ev, src) {
    if (!whoMatches(m[1], ev.ctrl, src.ctrl)) return false;
    return m[4] ? ev.van === ORDINAL_EN[m[4].toLowerCase()] : !(m[3] && ev.delPaso);
  } },
  dano: { re: RE_CUANDO_DANA, entiende: (m, nombre) => !!quienEs(m[1], nombre), cumple(m, ev, src, nombre) {
    const s = quienEs(m[1], nombre), vale = x => x.type === 'dano' && !(m[2] && /^combat/i.test(m[2]) !== !!x.combate) && !(/opponent/i.test(m[3]) && x.jugador === src.ctrl) && esQuien(s, x.perm, src);
    if (!vale(ev)) return false;
    return !(s.varios || /one or more/i.test(m[3])) || soloElPrimero(ev, x => vale(x) && (/one or more/i.test(m[3]) || x.jugador === ev.jugador));
  } },
  gy: { re: RE_CUANDO_AL_GY, entiende: m => !(m[2] || '').trim() || filtroEntendido(leerFiltro(m[2].trim())), cumple(m, ev, src) {
    const desde = m[4].toLowerCase(), F0 = (m[2] || '').trim() && leerFiltro(m[2].trim());
    const vale = x => x.type === 'gy' && deEseLado(m[3], x.ctrl, src.ctrl) && !(/library/.test(desde) && x.de !== 'lib') && !(/other than/.test(desde) && x.de === 'bf') && (!F0 || cumpleFiltroCarta(cardByName(x.nombre), F0));
    return vale(ev) && (!/^one/i.test(m[1]) || soloElPrimero(ev, x => vale(x) && x.ctrl === ev.ctrl && x.lote === ev.lote));
  } },
  endereza: { re: RE_CUANDO_ENDEREZA, entiende: (m, nombre) => !!quienEs(m[1], nombre), cumple: (m, ev, src, nombre) => esQuien(quienEs(m[1], nombre), ev.perm, src) },
};
/** ¿Playmat detecta ese momento? Lo pregunta el mapa (cobertura.js). */
const cuandoEntendido = (cond, nombre) => Object.values(CUANDO).some(x => { const m = String(cond).trim().match(x.re); return m && x.entiende(m, nombre); });
/** ¿La condición calza con el suceso? Lo pregunta condMatches (motor-disparos.js). */
function cumpleCuando(cl, ev, src) {
  const x = CUANDO[ev.type], m = cl.cond.trim().match(x.re), nombre = (src.card && src.card.n) || src.name;
  if (!m || !x.entiende(m, nombre) || cl.aparte) return null;
  return x.cumple(m, ev, src, nombre) ? { sure: true } : null;
}
/** ¿Dice «that many» con una cantidad que el suceso trae? */
const traeCantidad = cond => RE_CUANDO_VIDA.test(cond.trim()) || RE_CUANDO_DANA.test(cond.trim());

/* ---------- el color elegido: Painter's Servant (CR 105.3) ---------- */
const COLOR_NOMBRE = { W: 'blanco', U: 'azul', B: 'negro', R: 'rojo', G: 'verde' };
registrarLinea('elegirColor', /^as this \w+ enters, choose a color\.?$/i);
registrarLinea('pintaTodo', /^all cards that aren't on the battlefield, spells, and permanents are the chosen color in addition to their other colors\.?$/i);
const pideColor = card => !!lineaDe(card, 'elegirColor');
const faltaColor = q => !!q && !q.color && pideColor(q.card);
registrarReemplazo({ tipo: 'entra', si: ev => pideColor(ev.q.card), cambia: ev => [F('warn', `Al entrar eliges un color para ${ev.q.name}`, '614.12', 'Se elige mientras entra: no usa la pila y nadie puede responder antes.')] });
function elegirColor(permId, color) {
  const q = buscarPerm(permId);
  if (!q || !pideColor(q.card)) return push('Elegir color', 'err', [F('err', 'Esta carta no pide elegir un color', '614.12')]);
  if (!COLOR_NOMBRE[color]) return push(`${q.name}: elegir color`, 'err', [F('err', 'Tiene que ser blanco, azul, negro, rojo o verde', '105.1')]);
  q.color = color;
  const f = [F('ok', `${q.name}: eliges ${COLOR_NOMBRE[color]}`, '614.12', 'La elección queda fija mientras siga en el campo.')];
  if (lineaViva(q, 'pintaTodo')) f.push(F('note', `Ahora todas las cartas son también de color ${COLOR_NOMBRE[color]}: las de la mesa, las de la pila y las de cualquier otra zona`, '105.3', 'No pierden sus otros colores.'));
  return push(`${q.name}: color elegido ${COLOR_NOMBRE[color]}`, 'ok', f);
}
/** Los colores que Painter's Servant suma a todo. No pregunta por las características: las capas lo usan (caracteristicas.js). */
const coloresPintados = () => { const todos = [...S.bf.you, ...S.bf.opp]; return todos.filter(q => q.color && lineaDe(q.card, 'pintaTodo') && !todos.some(a => a.adj === q.id && lineaDe(a.card, 'esTierra'))).map(q => q.color).join(''); };
const sumarColores = (a, b) => [...new Set((a || '') + b)].join('');
/** Los colores de una carta en cualquier zona o de un hechizo. */
const coloresDeCarta = card => sumarColores(card && card.c, coloresPintados());

/* ---------- Thassa's Oracle ---------- */
registrarFrase({ id: 'oraculo', re: /look at the top x cards of your library, where x is your devotion to (white|blue|black|red|green)\. put up to one of them on top of your library and the rest on the bottom of your library in a random order\. if x is greater than or equal to the number of cards in your library, you win the game\.?/i, decide: true, hacer: (o, m) => {
  const p = o.ctrl, x = devocionDe(p, [m[1]]), n = zonaDe('lib', p).length, fuente = o.card.n;
  const f = [F('ok', `Tu devoción al ${COLOR_NOMBRE[COLORES_W[m[1].toLowerCase()]]} es ${x}`, '700.5', 'Son los símbolos de ese color en los costes de tus permanentes. Se cuenta al resolverse.')];
  if (!hayBiblioteca(p)) return [...f, F('warn', `Playmat no conoce tu biblioteca: si te quedan ${x} cartas o menos, ganas`, '104.2b')];
  if (x >= n) return [...f, F('ok', `Te ${n === 1 ? 'queda 1 carta' : `quedan ${n} cartas`}: ${x} es ${x === n ? 'igual' : 'mayor'}`, '608.2c'), ganarPartida(p, fuente)];
  f.push(F('note', `Te quedan ${n} cartas, más que ${x}: no ganas todavía`, '608.2c'));
  if (!x) return f;
  decisionPendiente(o, { tipo: 'tomarArriba', cartas: S.lib[p].slice(0, x), elegibles: Array.from({ length: x }, (_, i) => i), destinos: ['arriba'], resto: 'fondo', azar: true, puedes: true, motivo: '', fuente });
  return [...f, F('warn', `${fuente}: miras ${x === 1 ? 'la de arriba' : `las ${x} de arriba`}; elige cuál se queda arriba, si quieres`, '608.2c')];
} });

/* ---------- Demonic Consultation y Divining Witch: nombrar una carta (CR 201.4) ---------- */
registrarFrase({ id: 'nombrarYExiliar', en: ['trigger', 'ability', 'spell'], decide: true,
  re: /choose a card name\. exile the top (six) cards of your library, then reveal cards from the top of your library until you reveal a card with the chosen name\. put that card into your hand and exile all other cards revealed this way\.?/i,
  hacer: (o, m) => {
    if (!hayBiblioteca(o.ctrl)) return [F('note', 'Playmat no conoce tu biblioteca: nombra la carta y hazlo en la mesa', '201.4')];
    decisionPendiente(o, { tipo: 'nombrar', n: N_CARTAS[m[1].toLowerCase()], fuente: o.card.n });
    return [F('warn', `${o.card.n}: nombra una carta`, '201.4', 'Puede ser cualquiera, incluso una que no esté en tu biblioteca: en ese caso se exilia entera.')];
  } });
/** Una carta que no está en la biblioteca de p, para nombrarla y exiliarla entera. */
const cartaAjena = p => ['Storm Crow', 'Colossal Dreadmaw', 'Chimney Imp', 'One with Nothing'].find(n => cardByName(n) && !zonaDe('lib', p).some(x => norm(x) === norm(n)));
const dichas = l => `${l.slice(0, 6).join(', ')}${l.length > 6 ? ` y ${l.length - 6} más` : ''}`;
function cumplirNombrar(id, nombre) {
  const d = (S.pend || []).find(x => x.id === id), c = cardByName(nombre);
  if (!d) return push('Nombrar una carta', 'err', [F('err', 'Esa decisión ya se resolvió', '608.2')]);
  if (!c) return push(`${d.fuente}: nombrar`, 'err', [F('err', `«${nombre}» no es el nombre de una carta`, '201.4a', 'Escríbelo en inglés, como está impreso.')]);
  quitarPend(id);
  const p = d.p, primeras = moverDeArriba(p, d.n, 'ex'), resto = [];
  const f = [F('ok', `${quien(p, 'Nombras', 'nombra')} ${c.n}`, '201.4'), F('ok', `Se exilian las ${d.n} de arriba: ${dichas(primeras)}`, '406.3', primeras.some(n => norm(n) === norm(c.n)) ? `Entre ellas iba ${c.n}: esa ya no la recuperas.` : 'Estas se van sin importar cuáles sean.')];
  let hallada = false;
  while (zonaDe('lib', p).length && !hallada) {
    if (norm(zonaDe('lib', p)[0]) === norm(c.n)) { moverDeArriba(p, 1, 'hand'); hallada = true; } else resto.push(...moverDeArriba(p, 1, 'ex'));
  }
  f.push(hallada ? F('ok', `${c.n} va a tu mano`, '608.2c') : F('note', `${c.n} no apareció: se exilió toda la biblioteca`, '608.2c', 'Quedarse sin biblioteca no hace perder: se pierde al robar de una biblioteca vacía (CR 704.5b).'));
  if (resto.length) f.push(F('note', `Además se exiliaron ${resto.length}: ${dichas(resto)}`, '406.3'));
  f.push(F('note', `Quedan ${zonaDe('lib', p).length} en la biblioteca`, null));
  return push(`${d.fuente}: ${c.n}`, 'ok', f);
}

/* ---------- Tainted Pact: exiliar de a una hasta quedarse con una o repetir nombre ---------- */
registrarFrase({ id: 'pacto', en: ['trigger', 'ability', 'spell'], decide: true,
  re: /exile the top card of your library\. you may put that card into your hand unless it has the same name as another card exiled this way\. repeat this process until you put a card into your hand or you exile two cards with the same name, whichever comes first\.?/i,
  hacer: o => {
    if (!hayBiblioteca(o.ctrl)) return [F('note', 'Playmat no conoce tu biblioteca: hazlo en la mesa', '608.2')];
    const f = [], vistas = exiliarOtra(o.ctrl, [], f);
    if (vistas) decisionPendiente(o, { tipo: 'pacto', vistas, fuente: o.card.n });
    return f;
  } });
/** Exilia la de arriba. Devuelve las vistas, o null si el proceso terminó (nombre repetido o biblioteca vacía). */
function exiliarOtra(p, vistas, f) {
  const [n] = moverDeArriba(p, 1, 'ex');
  if (!n) { f.push(F('note', `No quedan cartas en la biblioteca: se exiliaron ${vistas.length}`, '608.2c', 'Quedarse sin biblioteca no hace perder: se pierde al robar.')); return null; }
  if (vistas.some(x => norm(x) === norm(n))) { f.push(F('note', `Sale otra vez ${n}: el proceso termina y no te quedas con ninguna`, '608.2c')); return null; }
  return [...vistas, n];
}
/** que: 'mano' (te quedas con la última), 'seguir' o 'todo' (hasta el final). */
function cumplirPacto(id, que) {
  const d = (S.pend || []).find(x => x.id === id);
  if (!d) return push('Exiliar de a una', 'err', [F('err', 'Esa decisión ya se resolvió', '608.2')]);
  const f = [], p = d.p, ultima = d.vistas[d.vistas.length - 1];
  if (que === 'mano') {
    quitarPend(id); moverCarta(p, 'ex', ultima, 'hand');
    return push(`${d.fuente}: ${ultima} a la mano`, 'ok', [F('ok', `Te quedas con ${ultima} y el proceso termina. Se exiliaron ${d.vistas.length - 1} más`, '608.2c')]);
  }
  let v = d.vistas;
  do { v = exiliarOtra(p, v, f); if (v) d.vistas = v; } while (v && que === 'todo');
  if (!v) quitarPend(id); else f.push(F('ok', `Se exilia ${v[v.length - 1]}`, '608.2c'));
  return push(`${d.fuente}: ${v ? `sigues, sale ${v[v.length - 1]}` : `termina (quedan ${zonaDe('lib', p).length} en la biblioteca)`}`, 'ok', f);
}
