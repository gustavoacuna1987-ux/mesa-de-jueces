/* =========================================================================
   LECTOR POR GRAMÁTICA (paso 3 de PLAN.md)
   En vez de una regla por carta, lee cada oración de un efecto como
   «verbo + a quién»: exiliar, destruir, devolver, contrarrestar, poner
   contadores, enderezar… sobre un OBJETIVO («target …»), sobre CADA uno que
   cumpla un filtro («each …») o sobre SÍ MISMO («this artifact»).
   - ORACIONES: cómo se escribe cada instrucción. VERBOS: qué hace. Una instrucción nueva es una entrada ahí.
   - leerOracion(s): qué dice una oración, o null si no la entiende.
   - objetivosPedidos(o): qué objetivos hay que elegir para un objeto de la pila.
   - candidatosObjetivo(o, spec): los objetivos legales (CR 115.1, 702.11b, 702.18a).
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
/**
 * A quién se le puede hacer daño o cambiar las vidas (CR 115.4): «any target», «target opponent», «target creature or planeswalker»…
 * jugadores: 'todos' | 'rival' | nada; zona 'jugador' si no puede ser un permanente. La defensa de una batalla se lleva a mano.
 */
function leerBlanco(txt) {
  const t = String(txt).toLowerCase().replace(/^(?:up to one )?(?:any )?(?:an)?(?:other )?target ?/, '').trim();
  const partes = t.split(/,\s*(?:or\s+)?|\s+or\s+/).filter(Boolean), jug = partes.filter(x => /^(?:player|opponent)$/.test(x)), resto = partes.filter(x => !jug.includes(x));
  const jugadores = !t ? 'todos' : !jug.length ? null : jug.includes('player') ? 'todos' : 'rival';
  if (jugadores && !resto.length && t) return { quien: null, alternativas: [], mv: null, zona: 'jugador', texto: txt, jugadores };
  return { ...leerFiltro(!t ? 'creature, planeswalker, or battle' : jug.length ? resto.join(' or ') : t), texto: txt, jugadores, cualquiera: !t };
}
/** «Goblins and Orcs you control», «all artifacts, creatures, and lands»: cualquiera de ellos sirve. */
function filtroPlural(txt) {
  const partes = /\band\b/i.test(txt) && !/\bor\b(?! (?:less|greater|more))/i.test(txt) ? String(txt).split(/,\s*(?:and\s+)?|\s+and\s+/i) : [txt], F0 = leerFiltro(txt);
  return partes.length < 2 ? F0 : { ...F0, alternativas: partes.flatMap(p => leerFiltro(p).alternativas) };
}
/** Los jugadores que siguen en la partida y que `ctrl` puede apuntar, los rivales primero (CR 800.4a). */
const jugadoresPosibles = (F0, ctrl) => (F0.jugadores ? [...seatList().filter(p => p !== ctrl), ...(F0.jugadores === 'todos' ? [ctrl] : [])].filter(p => !estaFuera(p)) : []);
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
  if (F0.mv) {   // «creature cards with power 2 or less»: la impresa. Si es «*», se deja elegir
    const v = F0.mv[1] === 'mana value' ? card.cmc || 0 : numPT(F0.mv[1] === 'power' ? card.p : card.t);
    if (v != null && !(F0.mv[3] === 'greater' ? v >= +F0.mv[2] : v <= +F0.mv[2])) return false;
  }
  return true;
}
/** «nonland permanent you don't control» → «permanente que no es tierra que no controlas». */
function filtroAlEspanol(F0) {
  const jug = F0.jugadores === 'rival' ? 'un oponente' : 'un jugador';
  if (F0.zona === 'jugador') return jug;
  if (F0.cualquiera) return 'cualquier objetivo: un jugador, una criatura, un planeswalker o una batalla';
  if (F0.jugadores) return `${jug} o ${filtroAlEspanol({ ...F0, jugadores: null })}`;
  const W = { lands: 'tierras', artifacts: 'artefactos', enchantments: 'encantamientos', planeswalkers: 'planeswalkers', nontoken: 'que no es ficha', white: 'de color blanco', blue: 'de color azul', black: 'de color negro', red: 'de color rojo', green: 'de color verde',
    permanent: 'permanente', permanents: 'permanentes', creature: 'criatura', creatures: 'criaturas', artifact: 'artefacto', enchantment: 'encantamiento',
    land: 'tierra', planeswalker: 'planeswalker', nonland: 'que no es tierra', nonbasic: 'no básica', basic: 'básica', colorless: 'incolora', colored: 'con color', spell: 'hechizo', eldrazi: 'Eldrazi' };
  const alt = F0.alternativas.map(ws => {
    const sust = ws.filter(w => ['permanent', 'permanents', 'creature', 'creatures', 'artifact', 'enchantment', 'land', 'planeswalker', 'lands', 'artifacts', 'enchantments', 'planeswalkers'].includes(w)), varios = sust.some(w => /s$/.test(w));
    const adj = ws.filter(w => !sust.includes(w));
    return [...sust.map(w => W[w] || w), ...adj.map(w => (varios ? (W[w] || w).replace('que no es ', 'que no son ').replace('ficha', 'fichas') : W[w] || w))].join(' ') || 'permanente';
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
  if (/^any/i.test(hasta || '')) return { n: 99, hasta: true, libre: true, filtro: F0, ...extra };   // «any number of target creatures»
  return { n: nEn(cuantos), hasta: !!hasta, filtro: F0, ...extra };
}
const OBJ = '(?:you may )?';
const re_ = (txt) => new RegExp(txt, 'i');
const puedes = t => /^you may/i.test(t);
/** Palabras clave que se pueden dar «hasta el fin del turno»: las que el motor aplica de verdad. */
const CLAVES_DE_TURNO = ['flying', 'first strike', 'double strike', 'deathtouch', 'haste', 'hexproof', 'indestructible', 'lifelink', 'menace', 'reach', 'shroud', 'trample', 'vigilance'];
/** «+2/+2» y «flying and lifelink» → { dp, dt, claves }, o null si algo no está en la lista. */
function regaloDeTurno(dp, dt, txt) {
  const ks = txt ? txt.toLowerCase().split(/,\s*(?:and\s+)?|\s+and\s+/).map(s => s.trim()).filter(Boolean) : [];
  if ((dp == null && !ks.length) || !ks.every(k => CLAVES_DE_TURNO.includes(k))) return null;
  return { dp: +dp || 0, dt: +dt || 0, claves: ks.map(leerClave) };
}
const con = (datos, extra) => datos && { ...datos, ...extra };
const GANA_HASTA_FIN = '(?: gets? ([+-]\\d+)\\/([+-]\\d+))?(?:(?: and)? gains? ([\\w ,]+?))? until end of turn\\.?$';
/** Quién hace el daño: la propia carta («Lightning Bolt», «this creature», «it»); no otra criatura («target creature you control deals…»). */
const RE_OTRO_SUJETO = /^(?:target|that|each|equipped|enchanted|those|the|another|any|you|an?|its|creature|up|if|when|whenever|then|two|one)\b/i;
/**
 * Una entrada por forma de escribir una instrucción: { verbo, re, lee(m, t) }. `lee` completa los datos
 * (objetivo, cada, n…); lo que hace el verbo está en VERBOS, más abajo. Se prueban en orden.
 */
const ORACIONES = [
  { verbo: 'revivir', re: re_(`^${OBJ}return (up to )?(?:(one|two) )?target (.+?) from your graveyard to (the battlefield|your hand)\\.?$`),
    lee: (m, t) => ({ destino: /battlefield/i.test(m[4]) ? 'bf' : 'hand', objetivo: specObjetivo(m[1], m[2], m[3] + ' card from your graveyard'), puedes: puedes(t) }) },
  { verbo: 'exiliar', re: re_(`^${OBJ}exile (up to |any number of )?(?:(one|two|three) )?(?:(other|another) )?target (.+?)(, then return (?:it|them|that card|those cards) to the battlefield( tapped)? under (?:(?:its|their) owners?'?s?'? control|(your) control))?\\.?$`),
    lee: (m, t) => ({ verbo: m[5] ? 'parpadear' : 'exiliar', girada: !!m[6], mio: !!m[7], objetivo: specObjetivo(m[1], m[2], m[4], { otro: !!m[3] }), puedes: puedes(t) }) },
  { verbo: 'parpadear', re: re_(`^${OBJ}exile this (?:creature|permanent|artifact|enchantment|land), then return it to the battlefield( tapped)? under (?:its owner's control|(your) control)\\.?$`),
    lee: (m, t) => ({ si: true, girada: !!m[1], mio: !!m[2], puedes: puedes(t) }) },
  { verbo: 'irse', re: re_(`^${OBJ}(?:(sacrifice|exile) this (?:creature|permanent|artifact|enchantment|land|aura|equipment|vehicle|token)|return this (?:creature|permanent|artifact|enchantment|land|aura|equipment|vehicle|token) to its owner's hand)\\.?$`),
    lee: (m, t) => ({ si: true, a: { sacrifice: 'gy', exile: 'ex' }[(m[1] || '').toLowerCase()] || 'hand', puedes: puedes(t) }) },
  { verbo: 'destruir', re: re_(`^${OBJ}destroy (up to )?(?:(one|two|three) )?target (.+?)\\.?$`),
    lee: (m, t) => ({ objetivo: specObjetivo(m[1], m[2], m[3]), puedes: puedes(t) }) },
  { verbo: 'aMano', re: re_(`^${OBJ}return (up to )?(?:(one|two) )?target (.+?) to (?:its|their) owners?'s? hands?\\.?$`),
    lee: (m, t) => ({ objetivo: specObjetivo(m[1], m[2], m[3]), puedes: puedes(t) }) },
  { verbo: 'contrarrestar', re: /^counter target (.+?)(?: unless (?:its controller|they|that player) pays? ((?:\{[^}]+\})+))?\.?$/i,
    lee: m => ({ salvo: m[2] || null, objetivo: specObjetivo(null, null, m[1].replace(/\bspell\b/, '').trim() + ' spell') }) },
  { verbo: 'mejorar', re: /^(another )?target (.+?) gets ([+-]\d+)\/([+-]\d+) until end of turn\.?$/i,
    lee: m => ({ dp: +m[3], dt: +m[4], objetivo: specObjetivo(null, null, m[2], { otro: !!m[1] }) }) },
  { verbo: 'darHastaFin', re: re_('^(up to one )?(another )?target (.+?)' + GANA_HASTA_FIN),
    lee: m => con(regaloDeTurno(m[4], m[5], m[6]), { objetivo: specObjetivo(m[1], null, m[3], { otro: !!m[2] }) }) },
  { verbo: 'darHastaFin', re: re_('^((?:other )?[\\w ]+? you control)' + GANA_HASTA_FIN), lee: m => con(regaloDeTurno(m[2], m[3], m[4]), { cada: filtroPlural(m[1]) }) },
  { verbo: 'darHastaFin', re: re_('^this (?:creature|permanent)' + GANA_HASTA_FIN), lee: m => con(regaloDeTurno(m[1], m[2], m[3]), { si: true }) },
  { verbo: 'darHastaFin', re: re_('^(?:enchanted|equipped) creature' + GANA_HASTA_FIN), lee: m => con(regaloDeTurno(m[1], m[2], m[3]), { unida: true }) },
  { verbo: 'danar', re: /^(.+?) deals (\d+) damage to ((?:up to one )?(?:any (?:other )?|another )?target\b.*?)(?: and (?:you (gain|lose) (\d+) life|(\d+) damage to you))?\.?$/i,
    lee: m => (RE_OTRO_SUJETO.test(m[1]) || /, or /.test(m[1]) || !/^(?:it|this \w+|[A-Z].*)$/.test(m[1]) ? null
      : { ello: /^it$/i.test(m[1]), n: +m[2], tuyas: m[5] ? (/gain/i.test(m[4]) ? 1 : -1) * m[5] : 0, ati: +m[6] || 0, objetivo: { n: 1, hasta: /^up to/i.test(m[3]), otro: /other/i.test(m[3]), filtro: leerBlanco(m[3]) } }) },
  { verbo: 'danar', re: /^(it|this \w+|[A-Z].*?) deals damage equal to its power to ((?:up to one )?(?:any (?:other )?|another )?target\b.*?)\.?$/i,   // Murderous Redcap
    lee: m => (RE_OTRO_SUJETO.test(m[1]) && !/^it$/i.test(m[1]) || /, /.test(m[1]) ? null : { ello: /^it$/i.test(m[1]), n: 0, fuerza: true, tuyas: 0, ati: 0, objetivo: { n: 1, hasta: /^up to/i.test(m[2]), otro: /other/i.test(m[2]), filtro: leerBlanco(m[2]) } }) },
  { verbo: 'vidaObjetivo', re: /^target (player|opponent) (gains|loses) (\d+) life(?: and you (gain|lose) (\d+) life)?\.?$/i,
    lee: m => ({ n: (/gain/i.test(m[2]) ? 1 : -1) * m[3], tuyas: m[5] ? (/gain/i.test(m[4]) ? 1 : -1) * m[5] : 0, objetivo: { n: 1, hasta: false, filtro: leerBlanco('target ' + m[1]) } }) },
  { verbo: 'contadores', re: re_(`^${OBJ}put (a|an|one|two|three|\\d+) ([+-]\\d+\\/[+-]\\d+|\\w+) counters? on (up to )?(?:(one|two|another) )?target (.+?)\\.?$`),
    lee: m => ({ n: nEn(m[1]), tipo: m[2], objetivo: specObjetivo(m[3], /another/i.test(m[4]) ? null : m[4], m[5], { otro: /another/i.test(m[4]) }) }) },
  { verbo: 'girar', re: re_(`^${OBJ}(tap or untap|tap|untap) (up to |any number of )?(?:(one|two|three) )?(?:(other|another) )?target (.+?)\\.?$`),
    lee: (m, t) => ({ verbo: { tap: 'girar', untap: 'enderezar' }[m[1].toLowerCase()] || 'girarOEnderezar', objetivo: specObjetivo(m[2], m[3], m[5], { otro: !!m[4] }), puedes: puedes(t) }) },
  { verbo: 'girarUnida', re: re_(`^${OBJ}(tap or untap|tap|untap) (?:enchanted|equipped|fortified) (?:creature|permanent|land|artifact)\\.?$`),   // Freed from the Real
    lee: m => ({ que: { tap: 'girar', untap: 'enderezar' }[m[1].toLowerCase()] || 'girarOEnderezar' }) },
  { verbo: 'enderezarTodas', re: /^untap (?:all|each) (.+?)\.?$/i, lee: (m, t) => (/\btarget\b/i.test(t) ? null : { cada: filtroPlural(m[1]) }) },
  { verbo: 'enderezarHasta', re: re_(`^${OBJ}untap up to (one|two|three|four|five|six|seven|\\d+) ((?!.*\\btarget\\b).+?)\\.?$`), lee: m => ({ n: nEn(m[1]), filtro: filtroPlural(m[2]) }) },   // copiar.js
  { verbo: 'enderezarse', re: /^untap (?:this (?:artifact|creature|land|permanent)|it)\.?$/i },
  { verbo: 'contadores', re: /^put (a|an|one|two|three|\d+) ([+-]\d+\/[+-]\d+|\w+) counters? on each (.+?)\.?$/i,
    lee: m => ({ n: nEn(m[1]), tipo: m[2], cada: filtroPlural(m[3]) }) },
  { verbo: 'contadores', re: /^put (a|an|one|two|three|\d+) ([+-]\d+\/[+-]\d+|\w+) counters? on this (?:creature|artifact|enchantment|land|permanent)\.?$/i,
    lee: m => ({ n: nEn(m[1]), tipo: m[2], si: true }) },
  { verbo: 'adaptar', re: /^adapt (\d+)\.?$/i, lee: m => ({ n: +m[1] }) },
  { verbo: 'sacrificarTodos', re: /^each player sacrifices all (.+?) they control(?: that are (one or more colors|colorless))?\.?$/i,
    lee: m => ({ cada: filtroPlural(m[1] + (m[2] === 'one or more colors' ? " that's one or more colors" : m[2] ? ' colorless' : '')) }) },
  { verbo: 'devolverCada', re: /^return (?:each|all) (.+?) to (?:its|their) owners?'s? hands?\.?$/i, lee: m => ({ cada: filtroPlural(m[1]) }) },
  { verbo: 'aniquilar', re: /^defending player sacrifices (a|an|one|two|three|four|five|six|\d+) permanents?(?: of their choice)?\.?$/i, lee: m => ({ n: nEn(m[1]) }) },
  { verbo: 'controlar', re: /^for each opponent, gain control of up to one target (creature|artifact|permanent) that player controls( until end of turn)?\.?$/i,
    lee: m => ({ hastaFin: !!m[2], objetivo: specObjetivo('up to ', 'one', `${m[1]} an opponent controls`, { cadaRival: true }) }) },   // control.js
  { verbo: 'controlar', re: re_(`^${OBJ}gain control of (up to )?(?:(one|two) )?target (.+?)( until end of turn)?\\.?$`),
    lee: m => ({ hastaFin: !!m[4], objetivo: specObjetivo(m[1], m[2], m[3]) }) },
  { verbo: 'enderezarEsos', re: /^untap (?:them|that (?:creature|permanent|land|artifact|token)|those (?:creatures|permanents|lands|artifacts|tokens))\.?$/i },
  { verbo: 'concederEsos', re: /^(?:they|it|that (?:creature|permanent|token)|those (?:creatures|permanents|tokens)) gains? (.+?)( until end of turn)?\.?$/i,
    lee: m => { const { claves } = leerConcedido(m[1]); return claves.length && (m[2] || claves.every(c => CLAVES_DE_TURNO.includes(c.nombre)) && !/"|\bfor as long\b|\buntil\b/i.test(m[1])) ? { claves, siempre: !m[2] } : null; } },
  { verbo: 'controlarJugador', re: /^you gain control of target opponent during that player's next turn\.?$/i },
  { verbo: 'nada', re: /^after that turn, that player takes an extra turn\.?$/i },   // lo hace controlarJugador
  { verbo: 'paridad', re: /^(?:whenever you attack, )?choose odd or even\.?$/i },
  { verbo: 'nada', re: /^creatures with mana value of (?:that|the chosen) quality can't block this turn\.?$/i },   // lo aplica la elección de «par o impar»
  { verbo: 'destruirCada', re: /^(destroy|exile) (?:each|all) (.+?)\.?$/i,
    lee: (m, t) => (/\btarget\b/i.test(t) ? null : { verbo: m[1].toLowerCase() === 'destroy' ? 'destruirCada' : 'exiliarCada', cada: filtroPlural(m[2]) }) },
];
/** Palabras que descriptorEn y descriptorMatches saben revisar: colores, tipos y subtipos que existen en alguna carta. */
const PALABRAS_FILTRO = new Set(['permanent', 'spell', 'colorless', 'colored', 'multicolored', 'monocolored', 'historic', 'token', ...Object.keys(COLORES_W)]);
let TIPOS_EN_CARTAS = null;
function palabraDeFiltro(w) {
  if (/^(?:and|or|you|your|the|of|with|that|to|in|on|for|each|any)$/.test(w)) return false;   // son de la frase, aunque alguna carta las tenga en su línea de tipo
  if (!TIPOS_EN_CARTAS) { TIPOS_EN_CARTAS = new Set(); for (const c of DB.cards) for (const t of norm(fullTypes(c)).split(/[^a-z0-9'-]+/)) TIPOS_EN_CARTAS.add(t); }
  return [w, w.replace(/^non-?/, '')].flatMap(singulares).some(x => PALABRAS_FILTRO.has(x) || TIPOS_EN_CARTAS.has(x));
}
/** ¿Se entiende todo el «a quién»? «creature with flying» o «creature if it's white», no: mejor avisar que adivinar. */
const filtroEntendido = F0 => !F0 || F0.alternativas.every(ws => ws.every(palabraDeFiltro));
/**
 * Lee una oración. Devuelve { verbo, objetivo?: spec, cada?: filtro, ... } o null si no la entiende.
 * Las viñetas de modos («• …») no se leen aquí: los modos se eligen antes (lanzar.js).
 */
function leerOracion(s) {
  const t = String(s || '').replace(/\([^)]*\)/g, ' ').replace(/\s+/g, ' ').trim().replace(/^until end of turn, (.+?)\.?$/i, '$1 until end of turn.');
  if (!t || /^[•●▪]/.test(t)) return null;
  for (const O of ORACIONES) {
    const m = t.match(O.re), datos = m && (O.lee ? O.lee(m, t) : {});
    if (datos) { const g = { verbo: O.verbo, ...datos }; return filtroEntendido(g.objetivo && g.objetivo.filtro) && filtroEntendido(g.cada) && filtroEntendido(g.filtro) ? g : null; }
  }
  return null;
}

/* ---------- objetivos (CR 115, 601.2c, 603.3d) ---------- */
/** Los objetivos que pide un objeto de la pila: [spec + { i (paso), texto }]. Salen de su plan (ficha.js). */
function objetivosPedidos(o) {
  if (!o || o.objetivoId) return [];   // ya lo eligió al activar (Aetheric Amplifier, Equipar)
  const specs = planDe(o).objetivos;
  return o.previosObj ? specs.map((sp, k) => ({ ...sp, n: (o.previosObj[k] || []).length, hasta: !(o.previosObj[k] || []).length })) : specs;   // una copia cambia de objetivo, no de cantidad (CR 707.10c)
}
/** Lo que impide apuntar a un permanente: manto (cualquiera) y antimaleficio (rivales) (CR 702.18a, 702.11b). */
function noSePuedeApuntar(q, ctrl, fuente = null) {
  if (tieneClave(q, 'shroud')) return 'tiene manto';
  if (tieneClave(q, 'hexproof') && q.ctrl !== ctrl) return 'tiene antimaleficio';
  const pr = fuente ? protegidaDe(q, fuente) : null;   // caracteristicas.js
  if (pr) return `tiene protección contra ${calidadES(pr)}`;   // CR 702.16b
  return null;
}
/**
 * Objetivos legales para un spec: [{ zona, id?, p?, nombre, aviso? }].
 * zona 'jugador': jugadores (p); 'bf': permanentes; 'gy': cartas de tu cementerio (por nombre, sin repetir); 'pila': hechizos.
 */
function candidatosObjetivo(o, spec) {
  const ctrl = o.ctrl, F0 = spec.filtro;
  if (F0.zona === 'gy') return [...new Set(S.gy[ctrl] || [])].filter(n => cumpleFiltroCarta(cardByName(n), F0)).map(n => ({ zona: 'gy', p: ctrl, nombre: n }));
  if (F0.zona === 'pila') return S.stack.filter(x => x !== o && x.kind === 'spell' && x.card && (!F0.quien || (F0.quien === 'rival') === (x.ctrl !== ctrl))
    && cumpleFiltroCarta(x.card, { ...F0, alternativas: F0.alternativas.map(ws => ws.filter(w => w !== 'spell')) })).map(x => ({ zona: 'pila', id: x.id, nombre: x.name }));
  const jugadores = jugadoresPosibles(F0, ctrl).map(p => ({ zona: 'jugador', p, nombre: pname(p) }));
  if (F0.zona === 'jugador') return jugadores;
  const perms = [...S.bf.you, ...S.bf.opp].filter(q => q.id !== o.srcPerm || !(spec.otro || /\bother\b/i.test(F0.texto))).filter(q => cumpleFiltroPerm(q, F0, ctrl) && !noSePuedeApuntar(q, ctrl, fuenteDe(o)))
    .map(q => ({ zona: 'bf', id: q.id, nombre: q.name, aviso: tieneClave(q, 'ward') && q.ctrl !== ctrl ? 'tiene custodia: se dispara y pide pagar su coste' : proteccionDudosa(q) ? 'tiene protección: revisa de qué' : '' }));
  return [...jugadores, ...perms];
}
/** ¿Sigue siendo legal el objetivo elegido? (CR 608.2b) */
function objetivoSigueLegal(o, spec, x) {
  if (!x) return false;
  if (x.zona === 'gy') return (S.gy[x.p] || []).some(n => norm(n) === norm(x.nombre)) && cumpleFiltroCarta(cardByName(x.nombre), spec.filtro);
  if (x.zona === 'pila') return S.stack.some(y => y.id === x.id);
  if (x.zona === 'jugador') return jugadoresPosibles(spec.filtro, o.ctrl).includes(x.p);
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
    for (const x of elegidos) if (!objetivoSigueLegal(o, sp, x)) return push(`${o.name}: objetivos`, 'err', [F('err', `${x.nombre} no es un objetivo legal`, '601.2c')]);
    f.push(F('ok', elegidos.length ? `Objetivo: ${elegidos.map(x => x.nombre).join(' y ')}` : `Sin objetivo para «${sp.texto}» (dice «hasta»)`, REGLA_OBJETIVO[o.kind] || '601.2c'));
    elegidos.filter(x => candidatosObjetivo(o, sp).find(c => c.id === x.id && c.aviso && !/custodia/.test(c.aviso))).forEach(x => f.push(F('warn', `${x.nombre} ${candidatosObjetivo(o, sp).find(c => c.id === x.id).aviso}`, '702.21a')));
  }
  const cobro = cobroEsfuerzo(o, porSpec.flat().length);   // copiar.js: Twinflame
  o.objetivos = porSpec.map(l => (l || []).map(x => ({ ...x })));
  delete o.previosObj;
  o.targets = o.objetivos.flat().map(x => x.nombre).join(', ');
  if (typeof dispararCustodia === 'function') f.push(...dispararCustodia(o, o.objetivos.flat().filter(x => x.zona === 'bf').map(x => x.id)));   // custodia.js (CR 702.21a)
  f.push(F('note', 'Los objetivos se eligen al poner el objeto en la pila y se revisan al resolverse', '608.2b', 'Si un objetivo deja de ser legal antes, esa parte no hace nada.'));
  const e = push(`${o.name.split(' — ')[0]}: objetivos elegidos`, 'ok', f);
  if (cobro) { o.esfuerzo = (o.esfuerzo || 0) + cobro.veces; e.findings.push(F('note', `Cada objetivo después del primero cuesta más: se cobra ${cobro.coste}`, '601.2f')); pagarMana(o.ctrl, cobro.coste, e, o.card); }
  if (o.objetivos.flat().some(x => x.zona === 'jugador')) e.eligeJugador = true;   // combos.js: en otra vuelta puedes elegir a otro
  return e;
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
  if (tipo === 'loyalty') tipo = LEALTAD;
  const ev = cambiarContadores(q, tipo, n);   // pizarra.js
  f.push(...conMensaje(ev, F('ok', `${q.name}: ${ev.d} contador${ev.d === 1 ? '' : 'es'} ${tipo} (${ev.previo} → ${ev.ahora})`, '122.1')));
  disparar(ev);
}
/** Mueve un permanente con su causa: muere / se exilia / vuelve a la mano (dispara lo que corresponde). */
function moverPorEfecto(q, destino, f, verbo) {
  const e = moverPermanente(q.id, destino);
  if (e) f.push(F('ok', `${q.name} ${verbo}`, destino === 'gy' ? '701.8a' : destino === 'ex' ? '406.2' : '400.7'));
}
/** Las cartas exiliadas vuelven juntas al campo, como objetos nuevos (CR 400.7). mio: bajo el control de quien lo hizo. Devuelve los permanentes. */
function volverDelExilio(o, cosas, { girada = false, mio = false }, f) {
  const evs = [];
  for (const x of cosas) {
    if (x.ficha) { f.push(F('note', `${x.nombre} era una ficha: deja de existir y no vuelve`, '111.7')); continue; }
    if (!moverCarta(x.p, 'ex', x.nombre, 'pila')) continue;
    const p = mio ? o.ctrl : x.p, ev = entrar(p, x.nombre, { sick: true, girada, ...(p !== x.p ? { dueno: x.p } : {}) });
    f.push(F('ok', `${x.nombre} vuelve al campo${girada ? ' girado' : ''} como un objeto nuevo`, '400.7', 'Pierde contadores, auras y lo que tenía; dispara «cuando entra».'), ...hallazgosDe(ev));
    evs.push(ev);
  }
  evs.forEach(ev => disparar(ev));
  return evs.map(ev => ev.q);
}
/** «Each other creature you control»: los que cumplen, sin la propia fuente si dice «other». */
const cadaUno = (o, F0) => [...S.bf.you, ...S.bf.opp].filter(q => cumpleFiltroPerm(q, F0, o.ctrl) && !(q.id === o.srcPerm && /\bother\b/i.test(F0.texto)));
/** El permanente al que está unida la fuente («enchanted creature»): [él] o []. */
const laUnida = src => (src && src.adj && buscarPerm(src.adj) ? [buscarPerm(src.adj)] : []);
/** Un jugador gana (n > 0) o pierde vidas por el efecto de o (CR 119.3). */
function vidasDe(p, n, o, f) {
  if (!n) return;
  const ev = cambiarVida(p, n, { por: o.ctrl });
  f.push(...conMensaje(ev, F('ok', `${n > 0 ? quien(p, 'Ganas', 'gana') : quien(p, 'Pierdes', 'pierde')} ${Math.abs(ev.d)} vida${Math.abs(ev.d) === 1 ? '' : 's'} → ${S.life[p]}`, '119.3')), ...(n < 0 ? sinVidas([p]) : []));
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
  enderezarEsos: (o, g, { f, esos }) => { esos.forEach(q => { enderezarPerm(q); f.push(F('ok', `Se endereza ${q.name}`, '701.26b')); }); },
  concederEsos: (o, g, { f, esos, fuente }) => {
    esos.forEach(q => {
      if (g.siempre) {   // «That token gains haste»: sin plazo, dura mientras esté en el campo (CR 611.2a)
        q.gana = [...(q.gana || []), ...g.claves.map(c => [c.nombre, c.valor, fuente])];
        f.push(F('ok', `${q.name} gana ${g.claves.map(c => CLAVE_ES[c.nombre] || c.nombre).join(', ')}`, '613.1f'));
        return;
      }
      S.hastaFin = [...(S.hastaFin || []), { id: q.id, dp: 0, dt: 0, claves: g.claves.map(c => [c.nombre, c.valor]), fuente }];
      f.push(F('ok', `${q.name} gana ${g.claves.map(c => `${CLAVE_ES[c.nombre] || c.nombre}${c.valor !== true ? ' ' + c.valor : ''}`).join(', ')} hasta el fin del turno`, '613.1f'));
    });
  },
  darHastaFin: (o, g, { f, perms, src, fuente }) => {   // a quiénes afecta se decide ahora y no cambia después (CR 611.2c)
    const blancos = g.objetivo ? perms : g.unida ? laUnida(src) : g.si ? (src ? [src] : []) : cadaUno(o, g.cada);
    if (!blancos.length) f.push(F('note', g.cada ? `No tienes nada que cumpla (${filtroAlEspanol(g.cada)})` : 'El permanente ya no está: no pasa nada', '608.2b'));
    const claves = g.claves.map(c => [c.nombre, c.valor]), mas = g.dp || g.dt ? `${g.dp >= 0 ? '+' : ''}${g.dp}/${g.dt >= 0 ? '+' : ''}${g.dt}` : '';
    if (blancos.length) S.hastaFin = [...(S.hastaFin || []), ...blancos.map(q => ({ id: q.id, dp: g.dp, dt: g.dt, ...(claves.length ? { claves } : {}), fuente }))];
    blancos.forEach(q => f.push(F('ok', `${q.name} recibe ${[mas, ...g.claves.map(c => CLAVE_ES[c.nombre] || c.nombre)].filter(Boolean).join(', ')} hasta el fin del turno${mas ? ` → ${ptVivo(q) || '?'}` : ''}`, claves.length ? '613.1f' : '613.4c')));
  },
  danar: (o, g0, { f, perms, elegidos, src }) => {
    const g = g0.fuerza ? { ...g0, n: Math.max(0, (src ? caracteristicas(src).p : o.fuerzaAlIrse) || 0) } : g0;   // si ya no está, la que tenía al irse (CR 608.2h)
    if (g0.fuerza) f.push(F('note', `Hace daño igual a su fuerza: ${g.n}${src ? '' : ' (la que tenía al dejar el campo)'}`, '608.2h'));
    if (g0.fuerza && !g.n) return;   // 0 de daño no es daño (CR 120.8)
    for (const x of elegidos.filter(y => y.zona === 'jugador')) {
      const ev = hacerDano({ fuente: src, por: o.ctrl, jugador: x.p, n: g.n });
      f.push(...conMensaje(ev, F('ok', `${ev.n} de daño a ${pname(x.p)} → ${S.life[x.p]} vidas`, '120.3a')), ...sinVidas([x.p]));
    }
    for (const q of perms) { const ev = hacerDano({ fuente: src, por: o.ctrl, a: q, n: g.n }); f.push(...conMensaje(ev, F('ok', `${ev.n} de daño a ${q.name}`, tipoVivo(q, 'creature') ? '120.3e' : '120.3c'))); if (tipoVivo(q, 'battle')) f.push(F('warn', `Quítale ${g.n} a la defensa de ${q.name}: Playmat no la lleva`, '120.3h')); }
    if (g.ati) { const ev = hacerDano({ fuente: src, por: o.ctrl, jugador: o.ctrl, n: g.ati }); f.push(...conMensaje(ev, F('ok', `${ev.n} de daño a ${pname(o.ctrl)} → ${S.life[o.ctrl]} vidas`, '120.3a')), ...sinVidas([o.ctrl])); }
    vidasDe(o.ctrl, g.tuyas, o, f);
  },
  vidaObjetivo: (o, g, { f, elegidos }) => { elegidos.forEach(x => vidasDe(x.p, g.n, o, f)); vidasDe(o.ctrl, g.tuyas, o, f); },
  controlarJugador: (o, g, { f }) => { f.push(...controlarJugador(o)); },
  exiliar: (o, g, { f, perms }) => { perms.forEach(q => moverPorEfecto(q, 'ex', f, 'se exilia')); },
  parpadear: (o, g, { f, perms, src }) => {
    const qs = g.si ? (src ? [src] : []) : perms, cosas = qs.map(q => ({ p: q.dueno || q.ctrl, nombre: q.name, ficha: q.token }));
    if (g.si && !src) f.push(F('note', 'El permanente ya no está en el campo: no pasa nada', '608.2b'));
    qs.forEach(q => moverPorEfecto(q, 'ex', f, 'se exilia'));   // salen todas y vuelven todas
    return volverDelExilio(o, cosas, g, f);
  },
  irse: (o, g, { f, src, c }) => {
    if (!src || (g.a === 'gy' && src.ctrl !== o.ctrl)) c.noHecho = true;
    if (!src) f.push(g.a === 'hand' && o.kind === 'trigger' ? F('warn', 'La carta ya no está en el campo: si su texto la devuelve desde otra zona, hazlo a mano', '400.7') : F('note', 'El permanente ya no está en el campo: no pasa nada', '608.2b'));
    else if (g.a === 'gy') {
      if (src.ctrl !== o.ctrl) f.push(F('note', `No controlas ${src.name}: no la puedes sacrificar`, '701.21a'));
      else { moverPermanente(src.id, 'gy'); f.push(F('ok', `Sacrificas ${src.name}`, '701.21a')); }
    } else moverPorEfecto(src, g.a, f, g.a === 'ex' ? 'se exilia' : 'vuelve a la mano de su dueño');
  },
  destruir: (o, g, { f, perms }) => {
    for (const q of perms) {
      const ev = seDestruye(q);
      f.push(...ev.antes);
      if (ev.nulo) continue;
      moverPorEfecto(q, 'gy', f, 'se destruye y va al cementerio');
    }
  },
  aMano: (o, g, { f, perms }) => { perms.forEach(q => moverPorEfecto(q, 'hand', f, 'vuelve a la mano de su dueño')); },
  revivir: (o, g, { f, elegidos }) => {
    const nuevos = [];
    for (const x of elegidos) {
      const ev = moverCarta(x.p, 'gy', x.nombre, g.destino === 'hand' ? 'hand' : 'pila');
      if (!ev) continue;
      if (g.destino === 'hand') { f.push(...conMensaje(ev, F('ok', `${x.nombre} vuelve de tu cementerio a tu mano`, '400.7'))); continue; }
      const en = entrar(x.p, x.nombre, { sick: true });
      f.push(F('ok', `${x.nombre} vuelve de tu cementerio al campo`, '400.7'), ...hallazgosDe(en));
      disparar(en); nuevos.push(en.q);
    }
    if (nuevos.length) return nuevos;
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
  enderezar: (o, g, { f, perms }) => { perms.forEach(q => { enderezarPerm(q); f.push(F('ok', `Se endereza ${q.name}`, '701.26b')); }); },
  girarOEnderezar: (o, g, { f, perms }) => { perms.forEach(q => { if (!enderezarPerm(q)) q.tapped = true; f.push(F('ok', `Se ${q.tapped ? 'gira' : 'endereza'} ${q.name}`, q.tapped ? '701.26a' : '701.26b', 'Girar lo que ya está girado no hace nada: por eso se hace lo contrario de como estaba. Si no quieres, desmarca «Hacerlo» en la pila.')); }); },
  girarUnida: (o, g, { f, src }) => {
    const qs = laUnida(src);
    if (!qs.length) f.push(F('note', 'No está unida a nada: no se gira ni se endereza nada', '608.2b'));
    VERBOS[g.que](o, g, { f, perms: qs });
  },
  enderezarTodas: (o, g, { f }) => {
    const qs = cadaUno(o, g.cada).filter(q => q.tapped);
    qs.forEach(enderezarPerm);
    f.push(F('ok', qs.length ? `Se enderezan ${qs.length}: ${qs.map(q => q.name).join(', ')}` : `No hay nada girado que enderezar (${filtroAlEspanol(g.cada)})`, '701.26b'));
  },
  enderezarHasta: (o, g, { f }) => { enderezarHasta(o, g, f); },   // copiar.js
  enderezarse: (o, g, { f, src }) => { if (src) { enderezarPerm(src); f.push(F('ok', `Se endereza ${src.name}`, '701.26b')); } else f.push(F('note', 'El permanente ya no está: no se endereza nada', '608.2b')); },
  contadores: (o, g, { f, perms, src }) => {
    const blancos = g.objetivo ? perms : g.si ? (src ? [src] : []) : cadaUno(o, g.cada);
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
    if (new Set(paridadesDelTurno().map(x => x.par)).size > 1) { f.push(F('note', 'Ya elegiste par e impar este turno: ninguna criatura puede bloquear, así que esta elección no cambia nada', '509.1b')); return; }
    decisionPendiente(o, { tipo: 'paridad', fuente: o.card ? o.card.n : o.name.split(' — ')[0] });
    f.push(F('warn', 'Elige par o impar: esas criaturas no podrán bloquear este turno', '608.2'));
  },
  nada: () => {},
  sacrificarTodos: (o, g, { f }) => {
    const todos = [...S.bf.you, ...S.bf.opp].filter(q => g.verbo === 'sacrificarTodos' ? cumpleFiltroPerm(q, g.cada, q.ctrl) : cadaUno(o, g.cada).includes(q));
    const dest = g.verbo === 'exiliarCada' ? 'ex' : 'gy';
    const vivos = g.verbo === 'destruirCada' ? todos.filter(q => !seDestruye(q).nulo) : todos;
    f.push(F('ok', vivos.length ? `${g.verbo === 'sacrificarTodos' ? 'Se sacrifican' : g.verbo === 'destruirCada' ? 'Se destruyen' : 'Se exilian'} a la vez ${vivos.length}: ${vivos.map(q => q.name).join(', ')}` : `No hay ningún ${filtroAlEspanol(g.cada)}`,
      g.verbo === 'sacrificarTodos' ? '701.21a' : g.verbo === 'destruirCada' ? '701.8a' : '406.2', 'Todos dejan el campo al mismo tiempo; los «cuando muere» de todos se disparan juntos (CR 603.10a).'));
    vivos.forEach(q => moverPermanente(q.id, dest));
  },
  destruirCada: (o, g, c) => VERBOS.sacrificarTodos(o, g, c),
  exiliarCada: (o, g, c) => VERBOS.sacrificarTodos(o, g, c),
  devolverCada: (o, g, { f }) => {
    const todos = cadaUno(o, g.cada);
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
    if (!elegidos.length) c.noHecho = true;
    if (lista.length && !elegidos.length) return;
    if (g.puedes && o.pay === false) { c.f.push(F('note', `Decidiste no hacerlo: «${s}»`, '603.5')); return; }
  }
  const perms = elegidos.filter(x => x.zona === 'bf').map(x => buscarPerm(x.id)).filter(Boolean), esos = c.previos;
  const src = o.srcPerm ? buscarPerm(o.srcPerm) : null;
  if (g.objetivo) c.previos = perms; else if (g.si) c.previos = src ? [src] : [];
  const nuevos = VERBOS[g.verbo](o, g, { f: c.f, perms, esos, elegidos, src, fuente: o.card ? o.card.n : o.name.split(' — ')[0], c, s });
  if (Array.isArray(nuevos)) c.previos = nuevos;   // «create a token… Exile it»: lo recién creado o devuelto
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
