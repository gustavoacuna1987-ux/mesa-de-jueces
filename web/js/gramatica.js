/* =========================================================================
   LECTOR POR GRAMÁTICA (paso 3 de PLAN.md)
   En vez de una regla por carta, lee cada oración de un efecto como
   «verbo + a quién»: exiliar, destruir, devolver, contrarrestar, poner
   contadores, enderezar… sobre un OBJETIVO («target …»), sobre CADA uno que
   cumpla un filtro («each …») o sobre SÍ MISMO («this artifact»).
   - ORACIONES: cómo se escribe cada instrucción. VERBOS: qué hace. Una instrucción nueva es una entrada ahí.
   - leerOracion(s): qué dice una oración, o null si no la entiende.
   - objetivosPedidos(o): qué objetivos hay que elegir para un objeto de la pila.
   - candidatosObjetivo(o, spec): los objetivos legales (CR 115.4, 702.11b, 702.18b).
   - elegirObjetivos / sinObjetivosLegales: guardar la elección o sacar el disparo (CR 603.3d).
   - hacerOracion(o, g, s, c): ejecuta una oración; efectos.js las hace en el orden escrito (CR 608.2c).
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
const re_ = (txt) => new RegExp(txt, 'i');
const puedes = t => /^you may/i.test(t);
/**
 * Una entrada por forma de escribir una instrucción: { verbo, re, lee(m, t) }. `lee` completa los datos
 * (objetivo, cada, n…); lo que hace el verbo está en VERBOS, más abajo. Se prueban en orden.
 */
const ORACIONES = [
  { verbo: 'revivir', re: re_(`^${OBJ}return (up to )?(?:(one|two) )?target (.+?) from your graveyard to (the battlefield|your hand)\\.?$`),
    lee: (m, t) => ({ destino: /battlefield/i.test(m[4]) ? 'bf' : 'hand', objetivo: specObjetivo(m[1], m[2], m[3] + ' card from your graveyard'), puedes: puedes(t) }) },
  { verbo: 'exiliar', re: re_(`^${OBJ}exile (up to )?(?:(one|two|three) )?target (.+?)(, then return (?:it|that card) to the battlefield( tapped)? under its owner's control)?\\.?$`),
    lee: (m, t) => ({ verbo: m[4] ? 'parpadear' : 'exiliar', girada: !!m[5], objetivo: specObjetivo(m[1], m[2], m[3]), puedes: puedes(t) }) },
  { verbo: 'destruir', re: re_(`^${OBJ}destroy (up to )?(?:(one|two|three) )?target (.+?)\\.?$`),
    lee: (m, t) => ({ objetivo: specObjetivo(m[1], m[2], m[3]), puedes: puedes(t) }) },
  { verbo: 'aMano', re: re_(`^${OBJ}return (up to )?(?:(one|two) )?target (.+?) to (?:its|their) owners?'s? hands?\\.?$`),
    lee: (m, t) => ({ objetivo: specObjetivo(m[1], m[2], m[3]), puedes: puedes(t) }) },
  { verbo: 'contrarrestar', re: /^counter target (.+?)(?: unless (?:its controller|they|that player) pays? ((?:\{[^}]+\})+))?\.?$/i,
    lee: m => ({ salvo: m[2] || null, objetivo: specObjetivo(null, null, m[1].replace(/\bspell\b/, '').trim() + ' spell') }) },
  { verbo: 'mejorar', re: /^target (.+?) gets ([+-]\d+)\/([+-]\d+) until end of turn\.?$/i,
    lee: m => ({ dp: +m[2], dt: +m[3], objetivo: specObjetivo(null, null, m[1]) }) },
  { verbo: 'contadores', re: re_(`^${OBJ}put (a|an|one|two|three|\\d+) ([+-]\\d+\\/[+-]\\d+|\\w+) counters? on (up to )?(?:(one|two) )?target (.+?)\\.?$`),
    lee: m => ({ n: nEn(m[1]), tipo: m[2], objetivo: specObjetivo(m[3], m[4], m[5]) }) },
  { verbo: 'girar', re: re_(`^${OBJ}(tap|untap) (up to )?(?:(one|two) )?target (.+?)\\.?$`),
    lee: m => ({ verbo: m[1].toLowerCase() === 'tap' ? 'girar' : 'enderezar', objetivo: specObjetivo(m[2], m[3], m[4]) }) },
  { verbo: 'enderezarse', re: /^untap (?:this (?:artifact|creature|land|permanent)|it)\.?$/i },
  { verbo: 'contadores', re: /^put (a|an|one|two|three|\d+) ([+-]\d+\/[+-]\d+|\w+) counters? on each (.+?)\.?$/i,
    lee: m => ({ n: nEn(m[1]), tipo: m[2], cada: leerFiltro(m[3]) }) },
  { verbo: 'contadores', re: /^put (a|an|one|two|three|\d+) ([+-]\d+\/[+-]\d+|\w+) counters? on this (?:creature|artifact|permanent)\.?$/i,
    lee: m => ({ n: nEn(m[1]), tipo: m[2], si: true }) },
  { verbo: 'adaptar', re: /^adapt (\d+)\.?$/i, lee: m => ({ n: +m[1] }) },
  { verbo: 'sacrificarTodos', re: /^each player sacrifices all (.+?) they control(?: that are (one or more colors|colorless))?\.?$/i,
    lee: m => ({ cada: leerFiltro(m[1] + (m[2] === 'one or more colors' ? " that's one or more colors" : m[2] ? ' colorless' : '')) }) },
  { verbo: 'devolverCada', re: /^return (?:each|all) (.+?) to (?:its|their) owners?'s? hands?\.?$/i, lee: m => ({ cada: leerFiltro(m[1]) }) },
  { verbo: 'aniquilar', re: /^defending player sacrifices (a|an|one|two|three|four|five|six|\d+) permanents?(?: of their choice)?\.?$/i, lee: m => ({ n: nEn(m[1]) }) },
  { verbo: 'controlar', re: /^for each opponent, gain control of up to one target (creature|artifact|permanent) that player controls( until end of turn)?\.?$/i,
    lee: m => ({ hastaFin: !!m[2], objetivo: specObjetivo('up to ', 'one', `${m[1]} an opponent controls`, { cadaRival: true }) }) },   // control.js
  { verbo: 'controlar', re: re_(`^${OBJ}gain control of (up to )?(?:(one|two) )?target (.+?)( until end of turn)?\\.?$`),
    lee: m => ({ hastaFin: !!m[4], objetivo: specObjetivo(m[1], m[2], m[3]) }) },
  { verbo: 'enderezarEsos', re: /^untap (?:those creatures|that creature|them|those permanents)\.?$/i },
  { verbo: 'concederEsos', re: /^(?:they|it|that creature|those creatures) gains? (.+?) until end of turn\.?$/i,
    lee: m => { const { claves } = leerConcedido(m[1]); return claves.length ? { claves } : null; } },
  { verbo: 'controlarJugador', re: /^you gain control of target opponent during that player's next turn\.?$/i },
  { verbo: 'nada', re: /^after that turn, that player takes an extra turn\.?$/i },   // lo hace controlarJugador
  { verbo: 'paridad', re: /^(?:whenever you attack, )?choose odd or even\.?$/i },
  { verbo: 'nada', re: /^creatures with mana value of (?:that|the chosen) quality can't block this turn\.?$/i },   // lo aplica la elección de «par o impar»
  { verbo: 'destruirCada', re: /^(destroy|exile) (?:each|all) (.+?)\.?$/i,
    lee: (m, t) => (/\btarget\b/i.test(t) ? null : { verbo: m[1].toLowerCase() === 'destroy' ? 'destruirCada' : 'exiliarCada', cada: leerFiltro(m[2]) }) },
];
/** Palabras que descriptorEn y descriptorMatches saben revisar: colores, tipos y subtipos que existen en alguna carta. */
const PALABRAS_FILTRO = new Set(['permanent', 'spell', 'colorless', 'colored', 'multicolored', 'monocolored', 'historic', 'token', ...Object.keys(COLORES_W)]);
let TIPOS_EN_CARTAS = null;
function palabraDeFiltro(w) {
  if (!TIPOS_EN_CARTAS) { TIPOS_EN_CARTAS = new Set(); for (const c of DB.cards) for (const t of norm(fullTypes(c)).split(/[^a-z0-9'-]+/)) TIPOS_EN_CARTAS.add(t); }
  return [w, w.replace(/s$/, ''), w.replace(/^non-?/, ''), w.replace(/^non-?/, '').replace(/s$/, '')].some(x => PALABRAS_FILTRO.has(x) || TIPOS_EN_CARTAS.has(x));
}
/** ¿Se entiende todo el «a quién»? «creature with flying» o «creature if it's white», no: mejor avisar que adivinar. */
const filtroEntendido = F0 => !F0 || F0.alternativas.every(ws => ws.every(palabraDeFiltro));
/**
 * Lee una oración. Devuelve { verbo, objetivo?: spec, cada?: filtro, ... } o null si no la entiende.
 * Las viñetas de modos («• …») no se leen aquí: los modos se eligen antes (lanzar.js).
 */
function leerOracion(s) {
  const t = String(s || '').replace(/\([^)]*\)/g, ' ').replace(/\s+/g, ' ').trim();
  if (!t || /^[•●▪]/.test(t)) return null;
  for (const O of ORACIONES) {
    const m = t.match(O.re), datos = m && (O.lee ? O.lee(m, t) : {});
    if (datos) { const g = { verbo: O.verbo, ...datos }; return filtroEntendido(g.objetivo && g.objetivo.filtro) && filtroEntendido(g.cada) ? g : null; }
  }
  return null;
}

/* ---------- objetivos (CR 115, 601.2c, 603.3d) ---------- */
/** Los objetivos que pide un objeto de la pila: [spec + { i (paso), texto }]. Salen de su plan (ficha.js). */
function objetivosPedidos(o) {
  if (!o || o.objetivoId) return [];   // ya lo eligió al activar (Aetheric Amplifier, Equipar)
  return planDe(o).objetivos;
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
/**
 * Qué hace cada verbo de ORACIONES: (o, g, c) con c = { f: hallazgos, perms: objetivos en la mesa que siguen
 * siendo legales, esos: los de la oración anterior («those creatures»), elegidos, src: la fuente, fuente: su nombre }.
 */
const VERBOS = {
  controlar: (o, g, { f, perms, fuente }) => {
    perms.forEach(q => f.push(...ganarControl(q, o.ctrl, { hastaFin: g.hastaFin, fuente })));
    if (g.objetivo.cadaRival && S.seats > 2) f.push(F('note', 'De los otros oponentes también puedes tomar una: Playmat solo lleva el campo del Oponente 1, hazlo a mano', '613.1b'));
  },
  enderezarEsos: (o, g, { f, esos }) => { esos.forEach(q => { q.tapped = false; f.push(F('ok', `Se endereza ${q.name}`, '701.26b')); }); },
  concederEsos: (o, g, { f, esos, fuente }) => {
    esos.forEach(q => {
      S.hastaFin = [...(S.hastaFin || []), { id: q.id, dp: 0, dt: 0, claves: g.claves.map(c => [c.nombre, c.valor]), fuente }];
      f.push(F('ok', `${q.name} gana ${g.claves.map(c => `${CLAVE_ES[c.nombre] || c.nombre}${c.valor !== true ? ' ' + c.valor : ''}`).join(', ')} hasta el fin del turno`, '613.1f'));
    });
  },
  controlarJugador: (o, g, { f }) => { f.push(...controlarJugador(o)); },
  exiliar: (o, g, { f, perms }) => { perms.forEach(q => moverPorEfecto(q, 'ex', f, 'se exilia')); },
  parpadear: (o, g, { f, perms }) => {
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
  },
  destruir: (o, g, { f, perms }) => {
    for (const q of perms) {
      if (tieneClave(q, 'indestructible')) { f.push(F('ok', `${q.name} es indestructible: no se destruye`, '702.12b')); continue; }
      moverPorEfecto(q, 'gy', f, 'se destruye y va al cementerio');
    }
  },
  aMano: (o, g, { f, perms }) => { perms.forEach(q => moverPorEfecto(q, 'hand', f, 'vuelve a la mano de su dueño')); },
  revivir: (o, g, { f, elegidos }) => {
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
  },
  contrarrestar: (o, g, { f, elegidos }) => {
    for (const x of elegidos) {
      const sp = S.stack.find(y => y.id === x.id);
      if (!sp) continue;
      if (g.salvo) { decisionPendiente(o, { tipo: 'pagaOno', stackId: sp.id, coste: g.salvo, nombre: sp.name }); f.push(F('warn', `${sp.name} se contrarresta salvo que su controlador pague ${g.salvo}: di si pagó`, '701.6a', 'Pagar es opcional y lo decide quien controla el hechizo.')); }
      else { const e = quitarDeLaPila(sp.id); if (e) f.push(...e.findings); }
    }
  },
  mejorar: (o, g, { f, perms }) => { perms.forEach(q => { mejorarHastaFin(q, g.dp, g.dt, o.name.split(' — ')[0]); f.push(F('ok', `${q.name} recibe ${g.dp >= 0 ? '+' : ''}${g.dp}/${g.dt >= 0 ? '+' : ''}${g.dt} hasta el fin del turno → ${ptVivo(q) || '?'}`, '613.4c')); }); },
  girar: (o, g, { f, perms }) => { perms.forEach(q => { q.tapped = true; f.push(F('ok', `Se gira ${q.name}`, '701.26a')); }); },
  enderezar: (o, g, { f, perms }) => { perms.forEach(q => { q.tapped = false; f.push(F('ok', `Se endereza ${q.name}`, '701.26b')); }); },
  enderezarse: (o, g, { f, src }) => { if (src) { src.tapped = false; f.push(F('ok', `Se endereza ${src.name}`, '701.26b')); } else f.push(F('note', 'El permanente ya no está: no se endereza nada', '608.2b')); },
  contadores: (o, g, { f, perms, src }) => {
    const blancos = g.objetivo ? perms : g.si ? (src ? [src] : []) : [...S.bf.you, ...S.bf.opp].filter(q => cumpleFiltroPerm(q, g.cada, o.ctrl));
    if (!blancos.length) f.push(F('note', g.cada ? `No tienes nada que cumpla (${filtroAlEspanol(g.cada)}): no se ponen contadores` : 'No hay dónde poner los contadores', '608.2b'));
    blancos.forEach(q => ponerContadores(q, g.tipo, g.n, f));
  },
  adaptar: (o, g, { f, src }) => {
    if (!src) return;
    if (contadoresDe(src)['+1/+1']) f.push(F('ok', `${src.name} ya tiene contadores +1/+1: adaptar no hace nada`, '701.46a'));
    else ponerContadores(src, '+1/+1', g.n, f);
  },
  aniquilar: (o, g, { f }) => { f.push(...resolverAniquilar(o, g.n)); },   // combate.js
  paridad: (o, g, { f }) => {
    decisionPendiente(o, { tipo: 'paridad', fuente: o.card ? o.card.n : o.name.split(' — ')[0] });
    f.push(F('warn', 'Elige par o impar: esas criaturas no podrán bloquear este turno', '608.2'));
  },
  nada: () => {},
  sacrificarTodos: (o, g, { f }) => {
    const todos = [...S.bf.you, ...S.bf.opp].filter(q => g.verbo === 'sacrificarTodos' ? cumpleFiltroPerm(q, g.cada, q.ctrl) : cumpleFiltroPerm(q, g.cada, o.ctrl));
    const dest = g.verbo === 'exiliarCada' ? 'ex' : 'gy';
    const vivos = g.verbo === 'destruirCada' ? todos.filter(q => !tieneClave(q, 'indestructible')) : todos;
    f.push(F('ok', vivos.length ? `${g.verbo === 'sacrificarTodos' ? 'Se sacrifican' : g.verbo === 'destruirCada' ? 'Se destruyen' : 'Se exilian'} a la vez ${vivos.length}: ${vivos.map(q => q.name).join(', ')}` : `No hay ningún ${filtroAlEspanol(g.cada)}`,
      g.verbo === 'sacrificarTodos' ? '701.21a' : g.verbo === 'destruirCada' ? '701.8a' : '406.2', 'Todos dejan el campo al mismo tiempo; los «cuando muere» de todos se disparan juntos (CR 603.10a).'));
    vivos.forEach(q => moverPermanente(q.id, dest));
  },
  destruirCada: (o, g, c) => VERBOS.sacrificarTodos(o, g, c),
  exiliarCada: (o, g, c) => VERBOS.sacrificarTodos(o, g, c),
  devolverCada: (o, g, { f }) => {
    const todos = [...S.bf.you, ...S.bf.opp].filter(q => cumpleFiltroPerm(q, g.cada, o.ctrl));
    f.push(F('ok', todos.length ? `Vuelven a la mano de su dueño: ${todos.map(q => q.name).join(', ')}` : `No hay ningún ${filtroAlEspanol(g.cada)}`, '400.7'));
    todos.forEach(q => moverPermanente(q.id, 'hand'));
  },
};
/** Hace una oración ya leída. c guarda lo que pasa de una a otra: { f, k (objetivo que toca), previos }. */
function hacerOracion(o, g, s, c) {
  let elegidos = [];
  if (g.objetivo) {
    const sp = planDe(o).objetivos[c.k], lista = (o.objetivos && o.objetivos[c.k]) || [];
    c.k++;
    if (!o.objetivos) return;
    elegidos = lista.filter(x => objetivoSigueLegal(o, sp, x));
    lista.filter(x => !elegidos.includes(x)).forEach(x => c.f.push(F('note', `${x.nombre} ya no es un objetivo legal: esa parte no le hace nada`, '608.2b')));
    if (lista.length && !elegidos.length) return;
    if (g.puedes && o.pay === false) { c.f.push(F('note', `Decidiste no hacerlo: «${s}»`, '603.5')); return; }
  }
  const perms = elegidos.filter(x => x.zona === 'bf').map(x => buscarPerm(x.id)).filter(Boolean), esos = c.previos;
  if (g.objetivo) c.previos = perms;
  VERBOS[g.verbo](o, g, { f: c.f, perms, esos, elegidos, src: o.srcPerm ? buscarPerm(o.srcPerm) : null, fuente: o.card ? o.card.n : o.name.split(' — ')[0] });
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
