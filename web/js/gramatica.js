/* =========================================================================
   LECTOR POR GRAMÁTICA (paso 3 de PLAN.md)
   En vez de una regla por carta, lee cada oración de un efecto como
   «verbo + a quién»: exiliar, destruir, devolver, contrarrestar, poner
   contadores, enderezar… sobre un OBJETIVO («target …»), sobre CADA uno que
   cumpla un filtro («each …») o sobre SÍ MISMO («this artifact»).
   - leerOracion(s): qué dice una oración, o null si no la entiende.
   - objetivosPedidos(o): qué objetivos hay que elegir para un objeto de la pila.
   - candidatosObjetivo(o, spec): los objetivos legales (CR 115.4, 702.11b, 702.18b).
   - elegirObjetivos / sinObjetivosLegales: guardar la elección o sacar el disparo (CR 603.3d).
   - resolverGramatica(o): al resolverse, ejecuta en orden lo que entiende (CR 608.2c).
   ========================================================================= */

/* ---------- filtros: «nonland permanent you don't control», «artifact, enchantment, or land» ---------- */
/**
 * Lee un filtro en inglés: { quien: 'tu'|'rival'|null, alternativas: [[palabras]], mv, zona, texto }.
 * zona: 'bf' (permanentes), 'gy' (cartas del cementerio) o 'pila' (hechizos).
 */
function leerFiltro(txt) {
  let t = String(txt || '').toLowerCase().trim().replace(/\.$/, '');
  const F0 = { quien: null, alternativas: [], mv: null, zona: 'bf', texto: txt };
  if (/\b(you don't control|an opponent controls|your opponents control|that player controls)\b/.test(t)) F0.quien = 'rival';
  else if (/\byou control\b/.test(t)) F0.quien = 'tu';
  t = t.replace(/\b(you don't control|an opponent controls|your opponents control|that player controls|you control)\b/g, ' ');
  const extra = [];
  if (/\bthat(?:'s| is| are) one or more colors\b/.test(t)) { extra.push('colored'); t = t.replace(/\bthat(?:'s| is| are) one or more colors\b/, ' '); }
  const mv = t.match(RE_CON_VALOR);
  if (mv) { F0.mv = mv; t = t.replace(mv[0], ' '); }
  if (/\bfrom your graveyard\b/.test(t) || /\bcards?\b/.test(t)) F0.zona = 'gy';
  if (/\bspells?\b/.test(t)) F0.zona = 'pila';
  t = t.replace(/\bfrom your graveyard\b/, ' ').replace(/\b(cards?|spells?)\b/g, ' ').replace(/\s+/g, ' ').trim();
  F0.alternativas = alternativasFiltro(t.replace(/\band\/or\b/g, 'or')).map(ws => [...ws, ...extra].filter(x => x && !['a', 'an', 'the', 'other', 'another'].includes(x)));   // dinamicas.js
  if (!F0.alternativas.length) F0.alternativas = [extra];
  return F0;
}
/** ¿El permanente cumple el filtro, mirado por el jugador `ctrl`? */
function cumpleFiltroPerm(q, F0, ctrl) {
  if (!q) return false;
  if (F0.quien === 'tu' && q.ctrl !== ctrl) return false;
  if (F0.quien === 'rival' && q.ctrl === ctrl) return false;
  if (!F0.alternativas.some(ws => ws.every(w => descriptorVivo(q, w)))) return false;
  return !F0.mv || cumpleValor(q, F0.mv) !== false;
}
/** ¿La carta (cementerio, biblioteca o pila) cumple el filtro? */
function cumpleFiltroCarta(card, F0) {
  if (!card) return false;
  if (!F0.alternativas.some(ws => ws.every(w => descriptorMatches(card, w)))) return false;
  if (F0.mv) { const v = card.cmc || 0; if (F0.mv[1] === 'mana value' && !(F0.mv[3] === 'greater' ? v >= +F0.mv[2] : v <= +F0.mv[2])) return false; }
  return true;
}
/** «nonland permanent you don't control» → «permanente que no es tierra que no controlas». */
function filtroAlEspanol(F0) {
  const W = { permanent: 'permanente', permanents: 'permanentes', creature: 'criatura', creatures: 'criaturas', artifact: 'artefacto', enchantment: 'encantamiento',
    land: 'tierra', planeswalker: 'planeswalker', nonland: 'que no es tierra', nonbasic: 'no básica', basic: 'básica', colorless: 'incolora', colored: 'con color', spell: 'hechizo', eldrazi: 'Eldrazi' };
  const alt = F0.alternativas.map(ws => {
    const sust = ws.filter(w => ['permanent', 'permanents', 'creature', 'creatures', 'artifact', 'enchantment', 'land', 'planeswalker'].includes(w));
    const adj = ws.filter(w => !sust.includes(w));
    return [...sust.map(w => W[w] || w), ...adj.map(w => W[w] || w)].join(' ') || 'permanente';
  });
  const base = alt.length > 1 ? `${alt.slice(0, -1).join(', ')} o ${alt[alt.length - 1]}` : alt[0];
  const z = F0.zona === 'gy' ? 'carta de ' + base + ' de tu cementerio' : F0.zona === 'pila' ? 'hechizo' + (base && base !== 'permanente' ? ' ' + base : '') : base;
  return z + (F0.quien === 'rival' ? (F0.zona === 'pila' ? ' de un oponente' : ' que no controlas') : F0.quien === 'tu' ? ' que controlas' : '');
}

/* ---------- oraciones: verbo + a quién ---------- */
const N_EN = { a: 1, an: 1, one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10 };
const nEn = w => (w == null ? 1 : /^\d+$/.test(w) ? +w : N_EN[String(w).toLowerCase()] || 1);
/** «(up to )(two )target X» → spec de objetivo. */
function specObjetivo(hasta, cuantos, filtro, extra = {}) {
  const F0 = leerFiltro(filtro);
  return { n: nEn(cuantos), hasta: !!hasta, filtro: F0, ...extra };
}
const OBJ = '(?:you may )?';
const RE_G = {
  exiliar: new RegExp(`^${OBJ}exile (up to )?(?:(one|two|three) )?target (.+?)(, then return (?:it|that card) to the battlefield( tapped)? under its owner's control)?\\.?$`, 'i'),
  destruir: new RegExp(`^${OBJ}destroy (up to )?(?:(one|two|three) )?target (.+?)\\.?$`, 'i'),
  revivir: new RegExp(`^${OBJ}return (up to )?(?:(one|two) )?target (.+?) from your graveyard to (the battlefield|your hand)\\.?$`, 'i'),
  aMano: new RegExp(`^${OBJ}return (up to )?(?:(one|two) )?target (.+?) to (?:its|their) owners?'s? hands?\\.?$`, 'i'),
  contrarrestar: /^counter target (.+?)(?: unless (?:its controller|they|that player) pays? ((?:\{[^}]+\})+))?\.?$/i,
  mejorar: /^target (.+?) gets ([+-]\d+)\/([+-]\d+) until end of turn\.?$/i,
  girarObj: new RegExp(`^${OBJ}(tap|untap) (up to )?(?:(one|two) )?target (.+?)\\.?$`, 'i'),
  enderezarse: /^untap (?:this (?:artifact|creature|land|permanent)|it)\.?$/i,
  contadoresCada: /^put (a|an|one|two|three|\d+) ([+-]\d+\/[+-]\d+|\w+) counters? on each (.+?)\.?$/i,
  contadoresObj: new RegExp(`^${OBJ}put (a|an|one|two|three|\\d+) ([+-]\\d+\\/[+-]\\d+|\\w+) counters? on (up to )?(?:(one|two) )?target (.+?)\\.?$`, 'i'),
  contadoresSi: /^put (a|an|one|two|three|\d+) ([+-]\d+\/[+-]\d+|\w+) counters? on this (?:creature|artifact|permanent)\.?$/i,
  adaptar: /^adapt (\d+)\.?$/i,
  sacrificarTodos: /^each player sacrifices all (.+?) they control(?: that are (one or more colors|colorless))?\.?$/i,
  devolverCada: /^return (?:each|all) (.+?) to (?:its|their) owners?'s? hands?\.?$/i,
  destruirCada: /^(destroy|exile) (?:each|all) (.+?)\.?$/i,
  aniquilar: /^defending player sacrifices (a|an|one|two|three|four|five|six|\d+) permanents?(?: of their choice)?\.?$/i,
  paridad: /^(?:whenever you attack, )?choose odd or even\.?$/i,
  sinBloqueoParidad: /^creatures with mana value of (?:that|the chosen) quality can't block this turn\.?$/i,
  controlarCada: /^for each opponent, gain control of up to one target (creature|artifact|permanent) that player controls( until end of turn)?\.?$/i,
  controlar: new RegExp(`^${OBJ}gain control of (up to )?(?:(one|two) )?target (.+?)( until end of turn)?\\.?$`, 'i'),
  enderezarEsos: /^untap (?:those creatures|that creature|them|those permanents)\.?$/i,
  concederEsos: /^(?:they|it|that creature|those creatures) gains? (.+?) until end of turn\.?$/i,
  controlarJugador: /^you gain control of target opponent during that player's next turn\.?$/i,
  turnoExtra: /^after that turn, that player takes an extra turn\.?$/i,
};
/**
 * Lee una oración. Devuelve { verbo, objetivo?: spec, cada?: filtro, ... } o null si no la entiende.
 * Las viñetas de modos («• …») no se leen aquí: elegir modos de un hechizo aún se hace a mano.
 */
function leerOracion(s) {
  const t = String(s || '').replace(/\([^)]*\)/g, ' ').replace(/\s+/g, ' ').trim();
  if (!t || /^[•●▪]/.test(t)) return null;
  let m;
  if ((m = t.match(RE_G.revivir))) return { verbo: 'revivir', destino: /battlefield/i.test(m[4]) ? 'bf' : 'hand', objetivo: specObjetivo(m[1], m[2], m[3] + ' card from your graveyard'), puedes: /^you may/i.test(t) };
  if ((m = t.match(RE_G.exiliar))) return { verbo: m[4] ? 'parpadear' : 'exiliar', girada: !!m[5], objetivo: specObjetivo(m[1], m[2], m[3]), puedes: /^you may/i.test(t) };
  if ((m = t.match(RE_G.destruir))) return { verbo: 'destruir', objetivo: specObjetivo(m[1], m[2], m[3]), puedes: /^you may/i.test(t) };
  if ((m = t.match(RE_G.aMano))) return { verbo: 'aMano', objetivo: specObjetivo(m[1], m[2], m[3]), puedes: /^you may/i.test(t) };
  if ((m = t.match(RE_G.contrarrestar))) return { verbo: 'contrarrestar', salvo: m[2] || null, objetivo: specObjetivo(null, null, m[1].replace(/\bspell\b/, '').trim() + ' spell') };
  if ((m = t.match(RE_G.mejorar))) return { verbo: 'mejorar', dp: +m[2], dt: +m[3], objetivo: specObjetivo(null, null, m[1]) };
  if ((m = t.match(RE_G.contadoresObj))) return { verbo: 'contadores', n: nEn(m[1]), tipo: m[2], objetivo: specObjetivo(m[3], m[4], m[5]) };
  if ((m = t.match(RE_G.girarObj))) return { verbo: m[1].toLowerCase() === 'tap' ? 'girar' : 'enderezar', objetivo: specObjetivo(m[2], m[3], m[4]) };
  if (RE_G.enderezarse.test(t)) return { verbo: 'enderezarse' };
  if ((m = t.match(RE_G.contadoresCada))) return { verbo: 'contadores', n: nEn(m[1]), tipo: m[2], cada: leerFiltro(m[3]) };
  if ((m = t.match(RE_G.contadoresSi))) return { verbo: 'contadores', n: nEn(m[1]), tipo: m[2], si: true };
  if ((m = t.match(RE_G.adaptar))) return { verbo: 'adaptar', n: +m[1] };
  if ((m = t.match(RE_G.sacrificarTodos))) return { verbo: 'sacrificarTodos', cada: leerFiltro(m[1] + (m[2] === 'one or more colors' ? " that's one or more colors" : m[2] ? ' colorless' : '')) };
  if ((m = t.match(RE_G.devolverCada))) return { verbo: 'devolverCada', cada: leerFiltro(m[1]) };
  if ((m = t.match(RE_G.aniquilar))) return { verbo: 'aniquilar', n: nEn(m[1]) };
  if ((m = t.match(RE_G.controlarCada))) return { verbo: 'controlar', hastaFin: !!m[2], objetivo: specObjetivo('up to ', 'one', `${m[1]} an opponent controls`, { cadaRival: true }) };   // control.js
  if ((m = t.match(RE_G.controlar))) return { verbo: 'controlar', hastaFin: !!m[4], objetivo: specObjetivo(m[1], m[2], m[3]) };
  if (RE_G.enderezarEsos.test(t)) return { verbo: 'enderezarEsos' };
  if ((m = t.match(RE_G.concederEsos)) && leerConcedido(m[1]).claves.length) return { verbo: 'concederEsos', claves: leerConcedido(m[1]).claves };
  if (RE_G.controlarJugador.test(t)) return { verbo: 'controlarJugador' };
  if (RE_G.turnoExtra.test(t)) return { verbo: 'nada' };   // lo hace controlarJugador
  if (RE_G.paridad.test(t)) return { verbo: 'paridad' };
  if (RE_G.sinBloqueoParidad.test(t)) return { verbo: 'nada' };   // lo aplica la elección de «par o impar»
  if ((m = t.match(RE_G.destruirCada)) && !/\btarget\b/i.test(t)) return { verbo: m[1].toLowerCase() === 'destroy' ? 'destruirCada' : 'exiliarCada', cada: leerFiltro(m[2]) };
  return null;
}

/* ---------- objetivos (CR 115, 601.2c, 603.3d) ---------- */
/** El texto que se resuelve de un objeto de la pila (disparo, habilidad, o instantáneo/conjuro). */
const textoQueResuelve = o => (o.kind === 'trigger' || o.kind === 'ability' ? (o.effect || '') : effectSource(o));
/** Oraciones de un efecto: por línea y por punto, sin texto recordatorio ni líneas de palabras clave («Devoid»). */
const oracionesEfecto = txt => String(txt || '').split('\n').map(l => l.replace(/\([^)]*\)/g, ' ').trim()).filter(l => l && !esLineaClave(l)).flatMap(oracionesDe);
/** Las oraciones que el lector entiende, en orden: [{ s, g }]. */
const oracionesLeidas = o => oracionesEfecto(textoQueResuelve(o)).map(s => ({ s, g: leerOracion(s) }));
/** Los objetivos que pide un objeto de la pila: [spec + { i (oración), texto }]. */
function objetivosPedidos(o) {
  if (!o || o.objetivoId) return [];   // ya lo eligió al activar (Aetheric Amplifier, Equipar)
  return oracionesLeidas(o).map(({ s, g }, i) => (g && g.objetivo ? { ...g.objetivo, i, verbo: g.verbo, texto: s } : null)).filter(Boolean);
}
/** Lo que impide apuntar a un permanente: manto (cualquiera) y antimaleficio (rivales) (CR 702.18b, 702.11b). */
function noSePuedeApuntar(q, ctrl, fuente = null) {
  if (tieneClave(q, 'shroud')) return 'tiene manto';
  if (tieneClave(q, 'hexproof') && q.ctrl !== ctrl) return 'tiene antimaleficio';
  const pr = fuente ? protegidaDe(q, fuente) : null;   // caracteristicas.js
  if (pr) return `tiene protección contra ${calidadES(pr)}`;   // CR 702.16b
  return null;
}
/**
 * Objetivos legales para un spec: [{ zona, id?, p?, nombre, aviso? }].
 * zona 'bf': permanentes; 'gy': cartas de tu cementerio (por nombre, sin repetir); 'pila': hechizos.
 */
function candidatosObjetivo(o, spec) {
  const ctrl = o.ctrl, F0 = spec.filtro;
  if (F0.zona === 'gy') return [...new Set(S.gy[ctrl] || [])].filter(n => cumpleFiltroCarta(cardByName(n), F0)).map(n => ({ zona: 'gy', p: ctrl, nombre: n }));
  if (F0.zona === 'pila') return S.stack.filter(x => x !== o && x.kind === 'spell' && x.card && (!F0.quien || (F0.quien === 'rival') === (x.ctrl !== ctrl))
    && cumpleFiltroCarta(x.card, { ...F0, alternativas: F0.alternativas.map(ws => ws.filter(w => w !== 'spell')) })).map(x => ({ zona: 'pila', id: x.id, nombre: x.name }));
  return [...S.bf.you, ...S.bf.opp].filter(q => q.id !== o.srcPerm || !/\bother\b/i.test(F0.texto)).filter(q => cumpleFiltroPerm(q, F0, ctrl) && !noSePuedeApuntar(q, ctrl, fuenteDe(o)))
    .map(q => ({ zona: 'bf', id: q.id, nombre: q.name, aviso: tieneClave(q, 'ward') && q.ctrl !== ctrl ? 'tiene custodia: se dispara y pide pagar su coste' : proteccionDudosa(q) ? 'tiene protección: revisa de qué' : '' }));
}
/** ¿Sigue siendo legal el objetivo elegido? (CR 608.2b) */
function objetivoSigueLegal(o, spec, x) {
  if (!x) return false;
  if (x.zona === 'gy') return (S.gy[x.p] || []).some(n => norm(n) === norm(x.nombre)) && cumpleFiltroCarta(cardByName(x.nombre), spec.filtro);
  if (x.zona === 'pila') return S.stack.some(y => y.id === x.id);
  const q = buscarPerm(x.id);
  return !!q && cumpleFiltroPerm(q, spec.filtro, o.ctrl) && !noSePuedeApuntar(q, o.ctrl, fuenteDe(o));
}
/** ¿Falta elegir objetivos para este objeto? */
const faltanObjetivos = o => !!o && !o.objetivos && !o.sinObjetivos && !(typeof faltanModos === 'function' && faltanModos(o)) && objetivosPedidos(o).length > 0;   // primero los modos (CR 601.2b)
/** Dónde dicen las reglas que se eligen los objetivos: hechizo, habilidad activada o disparada. */
const REGLA_OBJETIVO = { spell: '601.2c', ability: '602.2b', trigger: '603.3d' };
/** Guarda los objetivos elegidos: lista por spec, cada una un arreglo de candidatos. */
function elegirObjetivos(stackId, porSpec) {
  const o = S.stack.find(x => x.id === +stackId);
  if (!o) return push('Elegir objetivos', 'err', [F('err', 'Ese objeto ya no está en la pila', '608.1')]);
  const specs = objetivosPedidos(o), f = [];
  for (let k = 0; k < specs.length; k++) {
    const elegidos = porSpec[k] || [], sp = specs[k];
    if (elegidos.length > sp.n || (!sp.hasta && elegidos.length < sp.n && candidatosObjetivo(o, sp).length >= sp.n))
      return push(`${o.name}: objetivos`, 'err', [F('err', `Para «${sp.texto}» hay que elegir ${sp.hasta ? 'hasta ' : ''}${sp.n}`, '601.2c')]);
    for (const x of elegidos) if (!objetivoSigueLegal(o, sp, x)) return push(`${o.name}: objetivos`, 'err', [F('err', `${x.nombre} no es un objetivo legal`, '115.4')]);
    f.push(F('ok', elegidos.length ? `Objetivo: ${elegidos.map(x => x.nombre).join(' y ')}` : `Sin objetivo para «${sp.texto}» (dice «hasta»)`, REGLA_OBJETIVO[o.kind] || '601.2c'));
    elegidos.filter(x => candidatosObjetivo(o, sp).find(c => c.id === x.id && c.aviso && !/custodia/.test(c.aviso))).forEach(x => f.push(F('warn', `${x.nombre} ${candidatosObjetivo(o, sp).find(c => c.id === x.id).aviso}`, '702.21a')));
  }
  o.objetivos = porSpec.map(l => (l || []).map(x => ({ ...x })));
  o.targets = o.objetivos.flat().map(x => x.nombre).join(', ');
  if (typeof dispararCustodia === 'function') f.push(...dispararCustodia(o, o.objetivos.flat().filter(x => x.zona === 'bf').map(x => x.id)));   // custodia.js (CR 702.21a)
  f.push(F('note', 'Los objetivos se eligen al poner el objeto en la pila y se revisan al resolverse', '608.2b', 'Si un objetivo deja de ser legal antes, esa parte no hace nada.'));
  return push(`${o.name.split(' — ')[0]}: objetivos elegidos`, 'ok', f);
}
/** No hay objetivos legales: un disparo sale de la pila (CR 603.3d); un hechizo no se podía lanzar (CR 601.2c). */
function sinObjetivosLegales(stackId) {
  const o = S.stack.find(x => x.id === +stackId);
  if (!o) return null;
  if (o.kind === 'spell') { o.sinObjetivos = true; return push(`${o.name}: sin objetivos legales`, 'warn', [F('warn', 'Sin objetivos legales no se puede lanzar: usa Deshacer', '601.2c')]); }
  S.stack = S.stack.filter(x => x !== o);
  return push(`${o.name.split(' — ')[0]}: sale de la pila`, 'ok', [F('ok', 'No hay ningún objetivo legal: el disparo se quita de la pila sin hacer nada', '603.3d')]);
}

/* ---------- efectos hasta el fin del turno (capa 7c) ---------- */
/** «Target creature gets +3/−3 until end of turn»: lo lee caracteristicas.js; se borra en la limpieza (CR 514.2). */
function mejorarHastaFin(q, dp, dt, fuente) {
  S.hastaFin = [...(S.hastaFin || []), { id: q.id, dp, dt, fuente }];
}

/* ---------- al resolverse (CR 608.2c: en el orden escrito) ---------- */
/** Pone contadores y dispara «cuando le ponen contadores» (CR 122.6). */
function ponerContadores(q, tipo, n, f) {
  const antes = contadoresDe(q)[tipo] || 0;
  fijarContador(q, tipo, antes + n);
  f.push(F('ok', `${q.name}: ${n} contador${n === 1 ? '' : 'es'} ${tipo} (${antes} → ${antes + n})`, '122.1'));
  if (n > 0) fireTriggers({ type: 'counters', perm: q, ctrl: q.ctrl, tipo }, null);
}
/** Mueve un permanente con su causa: muere / se exilia / vuelve a la mano (dispara lo que corresponde). */
function moverPorEfecto(q, destino, f, verbo) {
  const e = moverPermanente(q.id, destino);
  if (e) f.push(F('ok', `${q.name} ${verbo}`, destino === 'gy' ? '701.8a' : destino === 'ex' ? '406.2' : '400.7'));
}
function resolverGramatica(o) {
  const leidas = oracionesLeidas(o);
  if (!leidas.some(x => x.g)) return null;
  const specs = objetivosPedidos(o);
  const f = [], src = o.srcPerm ? buscarPerm(o.srcPerm) : null;
  if (specs.length && !o.objetivos) {
    f.push(F('warn', 'No se eligieron objetivos: Playmat no hace la parte con «target»', '601.2c', 'Elige el objetivo cuando el objeto llega a la pila (se abre solo), o hazlo a mano.'));
  }
  let k = 0, previos = [];   // «Untap those creatures.»: los de la oración con objetivo anterior
  for (const { s, g } of leidas) {
    if (!g) continue;
    let elegidos = [];
    if (g.objetivo) {
      const sp = specs[k], lista = (o.objetivos && o.objetivos[k]) || [];
      k++;
      if (!o.objetivos) continue;
      elegidos = lista.filter(x => objetivoSigueLegal(o, sp, x));
      lista.filter(x => !elegidos.includes(x)).forEach(x => f.push(F('note', `${x.nombre} ya no es un objetivo legal: esa parte no le hace nada`, '608.2b')));
      if (lista.length && !elegidos.length) continue;
      if (g.puedes && o.pay === false) { f.push(F('note', `Decidiste no hacerlo: «${s}»`, '603.5')); continue; }
    }
    const perms = elegidos.filter(x => x.zona === 'bf').map(x => buscarPerm(x.id)).filter(Boolean);
    const esos = previos;
    if (g.objetivo) previos = perms;
    const fuenteG = o.card ? o.card.n : o.name.split(' — ')[0];
    switch (g.verbo) {
      case 'controlar':
        perms.forEach(q => f.push(...ganarControl(q, o.ctrl, { hastaFin: g.hastaFin, fuente: fuenteG })));
        if (g.objetivo.cadaRival && S.seats > 2) f.push(F('note', 'De los otros oponentes también puedes tomar una: Playmat solo lleva el campo del Oponente 1, hazlo a mano', '613.1b'));
        break;
      case 'enderezarEsos': esos.forEach(q => { q.tapped = false; f.push(F('ok', `Se endereza ${q.name}`, '701.26b')); }); break;
      case 'concederEsos':
        esos.forEach(q => {
          S.hastaFin = [...(S.hastaFin || []), { id: q.id, dp: 0, dt: 0, claves: g.claves.map(c => [c.nombre, c.valor]), fuente: fuenteG }];
          f.push(F('ok', `${q.name} gana ${g.claves.map(c => `${CLAVE_ES[c.nombre] || c.nombre}${c.valor !== true ? ' ' + c.valor : ''}`).join(', ')} hasta el fin del turno`, '613.1f'));
        });
        break;
      case 'controlarJugador': f.push(...controlarJugador(o)); break;
      case 'exiliar': perms.forEach(q => moverPorEfecto(q, 'ex', f, 'se exilia')); break;
      case 'parpadear':
        for (const q of perms) {
          const p = q.ctrl, nombre = q.name, ficha = q.token;
          moverPorEfecto(q, 'ex', f, 'se exilia');
          if (ficha) { f.push(F('note', `${nombre} era una ficha: deja de existir y no vuelve`, '111.7')); continue; }
          S.ex[p].splice(S.ex[p].lastIndexOf(nombre), 1);
          const n = agregarAlCampo(p, nombre, { sick: true });
          if (g.girada) n.tapped = true;
          f.push(F('ok', `${nombre} vuelve al campo${g.girada ? ' girado' : ''} como un objeto nuevo`, '400.7', 'Pierde contadores, auras y lo que tenía; dispara «cuando entra».'));
          f.push(...alEntrar(n));
          fireTriggers({ type: 'etb', perm: n, ctrl: p }, null);
        }
        break;
      case 'destruir':
        for (const q of perms) {
          if (tieneClave(q, 'indestructible')) { f.push(F('ok', `${q.name} es indestructible: no se destruye`, '702.12b')); continue; }
          moverPorEfecto(q, 'gy', f, 'se destruye y va al cementerio');
        }
        break;
      case 'aMano': perms.forEach(q => moverPorEfecto(q, 'hand', f, 'vuelve a la mano de su dueño')); break;
      case 'revivir':
        for (const x of elegidos) {
          const i = S.gy[x.p].findIndex(n => norm(n) === norm(x.nombre));
          if (i < 0) continue;
          if (g.destino === 'hand') { S.gy[x.p].splice(i, 1); S.hand[x.p].push(x.nombre); f.push(F('ok', `${x.nombre} vuelve de tu cementerio a tu mano`, '400.7')); }
          else {
            S.gy[x.p].splice(i, 1);
            const n = agregarAlCampo(x.p, x.nombre, { sick: true });
            f.push(F('ok', `${x.nombre} vuelve de tu cementerio al campo`, '400.7'), ...alEntrar(n));
            fireTriggers({ type: 'etb', perm: n, ctrl: x.p }, null);
          }
        }
        break;
      case 'contrarrestar':
        for (const x of elegidos) {
          const sp = S.stack.find(y => y.id === x.id);
          if (!sp) continue;
          if (g.salvo) { decisionPendiente(o, { tipo: 'pagaOno', stackId: sp.id, coste: g.salvo, nombre: sp.name }); f.push(F('warn', `${sp.name} se contrarresta salvo que su controlador pague ${g.salvo}: di si pagó`, '701.6a', 'Pagar es opcional y lo decide quien controla el hechizo.')); }
          else { const e = quitarDeLaPila(sp.id); if (e) f.push(...e.findings); }
        }
        break;
      case 'mejorar': perms.forEach(q => { mejorarHastaFin(q, g.dp, g.dt, o.name.split(' — ')[0]); f.push(F('ok', `${q.name} recibe ${g.dp >= 0 ? '+' : ''}${g.dp}/${g.dt >= 0 ? '+' : ''}${g.dt} hasta el fin del turno → ${ptVivo(q) || '?'}`, '613.4c')); }); break;
      case 'girar': perms.forEach(q => { q.tapped = true; f.push(F('ok', `Se gira ${q.name}`, '701.26a')); }); break;
      case 'enderezar': perms.forEach(q => { q.tapped = false; f.push(F('ok', `Se endereza ${q.name}`, '701.26b')); }); break;
      case 'enderezarse': if (src) { src.tapped = false; f.push(F('ok', `Se endereza ${src.name}`, '701.26b')); } else f.push(F('note', 'El permanente ya no está: no se endereza nada', '608.2b')); break;
      case 'contadores': {
        const blancos = g.objetivo ? perms : g.si ? (src ? [src] : []) : [...S.bf.you, ...S.bf.opp].filter(q => cumpleFiltroPerm(q, g.cada, o.ctrl));
        if (!blancos.length) f.push(F('note', g.cada ? `No tienes nada que cumpla (${filtroAlEspanol(g.cada)}): no se ponen contadores` : 'No hay dónde poner los contadores', '608.2b'));
        blancos.forEach(q => ponerContadores(q, g.tipo, g.n, f));
        break;
      }
      case 'adaptar':
        if (!src) break;
        if (contadoresDe(src)['+1/+1']) f.push(F('ok', `${src.name} ya tiene contadores +1/+1: adaptar no hace nada`, '701.46a'));
        else ponerContadores(src, '+1/+1', g.n, f);
        break;
      case 'aniquilar': f.push(...resolverAniquilar(o, g.n)); break;   // combate.js
      case 'paridad':
        decisionPendiente(o, { tipo: 'paridad', fuente: o.card ? o.card.n : o.name.split(' — ')[0] });
        f.push(F('warn', 'Elige par o impar: esas criaturas no podrán bloquear este turno', '608.2'));
        break;
      case 'nada': break;
      case 'sacrificarTodos': case 'destruirCada': case 'exiliarCada': {
        const todos = [...S.bf.you, ...S.bf.opp].filter(q => g.verbo === 'sacrificarTodos' ? cumpleFiltroPerm(q, g.cada, q.ctrl) : cumpleFiltroPerm(q, g.cada, o.ctrl));
        const dest = g.verbo === 'exiliarCada' ? 'ex' : 'gy';
        const vivos = g.verbo === 'destruirCada' ? todos.filter(q => !tieneClave(q, 'indestructible')) : todos;
        f.push(F('ok', vivos.length ? `${g.verbo === 'sacrificarTodos' ? 'Se sacrifican' : g.verbo === 'destruirCada' ? 'Se destruyen' : 'Se exilian'} a la vez ${vivos.length}: ${vivos.map(q => q.name).join(', ')}` : `No hay ningún ${filtroAlEspanol(g.cada)}`,
          g.verbo === 'sacrificarTodos' ? '701.21a' : g.verbo === 'destruirCada' ? '701.8a' : '406.2', 'Todos dejan el campo al mismo tiempo; los «cuando muere» de todos se disparan juntos (CR 603.10a).'));
        vivos.forEach(q => moverPermanente(q.id, dest));
        break;
      }
      case 'devolverCada': {
        const todos = [...S.bf.you, ...S.bf.opp].filter(q => cumpleFiltroPerm(q, g.cada, o.ctrl));
        f.push(F('ok', todos.length ? `Vuelven a la mano de su dueño: ${todos.map(q => q.name).join(', ')}` : `No hay ningún ${filtroAlEspanol(g.cada)}`, '400.7'));
        todos.forEach(q => moverPermanente(q.id, 'hand'));
        break;
      }
    }
  }
  return f;
}

/** Decisión «¿pagó?» de «counter target spell unless they pay {1}» (Hope-Ender Coatl). */
function cumplirPagaOno(id, pago) {
  const d = (S.pend || []).find(x => x.id === id);
  if (!d) return push('Contrarrestar', 'err', [F('err', 'Esa decisión ya se resolvió', '701.6a')]);
  quitarPend(id);
  if (pago && d.custodia && typeof pagarCustodia === 'function') return pagarCustodia(d);   // custodia.js
  if (pago) return push(`${d.nombre}: su controlador paga ${d.coste}`, 'ok', [F('ok', 'Pagó: el hechizo no se contrarresta', '701.6a', 'Anota el maná que gastó en su reserva.')]);
  return quitarDeLaPila(d.stackId) || push(`${d.nombre} ya no está en la pila`, 'note', [F('note', 'No hay nada que contrarrestar', '608.2b')]);
}
