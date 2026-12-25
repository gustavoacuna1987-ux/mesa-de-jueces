/* =========================================================================
   FICHA DE CADA CARTA (etapa 2 de «Ordenar el motor», PLAN.md)
   El único lugar que lee el texto de una carta. Lo lee una vez y guarda lo que
   entendió; el resto del motor pregunta a la ficha y nunca vuelve al texto.

   Para enseñarle algo nuevo a Playmat basta una entrada en una de estas listas,
   puesta junto a la función que la usa:
   - definirCampo('evocar', (card, x) => …)   un dato de la carta: coste de kicker, ciclo, custodia…
   - registrarLinea('entraGirada', /…/, …)    un efecto permanente escrito en un párrafo entero.
   - registrarFrase({ id, re, en, hacer })    un efecto especial que se resuelve con su propia función.
   - ORACIONES y VERBOS (gramatica.js)        «verbo + a quién»: exiliar, destruir, poner contadores…
   El mapa «Qué entiende Playmat» (cobertura.js) lee estas mismas listas: lo que está
   aquí se hace y figura como hecho; lo que no está, se avisa.
   ========================================================================= */

/* ---------- la ficha: cada dato se calcula la primera vez que se pide ---------- */
const FICHAS = new WeakMap();
const FICHA_BASE = {};
const CARTA_VACIA = { n: '', ot: '', tl: '' };
/** Agrega un dato a la ficha: leer(card, ficha) se llama una sola vez por carta. */
function definirCampo(nombre, leer) {
  Object.defineProperty(FICHA_BASE, nombre, { configurable: true, get() {
    const v = leer(this.card, this);
    Object.defineProperty(this, nombre, { value: v });
    return v;
  } });
}
function fichaDe(card) {
  const c = card || CARTA_VACIA;
  let x = FICHAS.get(c);
  if (!x) { x = Object.create(FICHA_BASE); x.card = c; FICHAS.set(c, x); }
  return x;
}
/** Una habilidad que otra carta concede («{T}: Add {C}») se lee como una carta que solo dice eso. */
const TEXTOS_DADOS = new Map();
function cartaDeTexto(texto) {
  if (!TEXTOS_DADOS.has(texto)) TEXTOS_DADOS.set(texto, { n: '', ot: texto, tl: '' });
  return TEXTOS_DADOS.get(texto);
}

/** Una copia con habilidades de más («except it has haste»): los párrafos se agregan al final (copiar.js, CR 707.9a). */
const agregarTexto = (c, parrafos) => ({ ot: [c.ot || '', ...parrafos].filter(Boolean).join('\n') });

/* ---------- los datos básicos ---------- */
/** «Landfall — Whenever…» → «Whenever…»: la palabra de habilidad no cambia nada (CR 207.2c). */
const RE_PALABRA_HABILIDAD = /^[A-ZÁÉÍÓÚ][\w' -]{2,24}\s+—\s+/;
const RE_EMPIEZA_DISPARO = /^(whenever|when|at the beginning of)\b/i;
definirCampo('impreso', c => c.ot || '');
definirCampo('texto', c => fullText(c));
definirCampo('busqueda', (c, x) => norm(x.texto + ' ' + (c.kw || []).join(' ')));
/** Párrafos sin el texto recordatorio entre paréntesis (los de las dos caras, si las tiene). */
definirCampo('parrafos', c => (c.f ? c.f.map(cara => cara.ot || '').join('\n') : c.ot || '').replace(/\([^)]*\)/g, ' ').split('\n').map(s => s.trim()).filter(Boolean));
/** Los párrafos que no valen de entrada: los del reverso (CR 712.6c, 710.2) y los de un nivel que todavía no tiene (CR 711.2, 717.3). */
definirCampo('aparte', c => {
  const caras = c.f ? c.f.map(cara => cara.ot || '') : [c.ot || ''], out = [];
  caras.forEach((ot, i) => { let nivel = false;
    for (const s of ot.replace(/\([^)]*\)/g, ' ').split('\n').map(t => t.trim()).filter(Boolean)) { if (/^(?:LEVEL \d|(?:\{[^}]+\})+: Level \d)/.test(s)) nivel = true; out.push(i > 0 || nivel); } });
  return out;
});
/** Párrafos que no son habilidades disparadas: las instrucciones de un instantáneo o conjuro. */
definirCampo('instrucciones', (c, x) => x.parrafos.filter(t => !RE_EMPIEZA_DISPARO.test(t.replace(RE_PALABRA_HABILIDAD, ''))));
/** Líneas de palabras clave impresas: [{ texto, nombre, valor }] (caracteristicas.js). */
definirCampo('claves', (c, x) => x.parrafos.filter(esLineaClave).flatMap(par => piezasClave(par).map(k => ({ texto: k.trim(), ...(leerClave(k) || { nombre: null }) }))));
/** El primer párrafo que calza: devuelve lo que encontró la expresión, o null. */
const buscarEnFicha = (x, re) => { for (const t of x.parrafos) { const m = t.match(re); if (m) return m; } return null; };

/** Los párrafos de una carta (sin texto recordatorio). */
const paragraphs = card => fichaDe(card).parrafos;
/** ¿«que» nombra a la propia carta? «this creature», «it», su nombre o su nombre corto (CR 201.5). */
function nombraA(que, nombreCarta) {
  const t = norm(que).trim(), nombre = String(nombreCarta || '');
  return /^(this \w+|it)$/.test(t) || nombre.split(' // ').some(n => t && [n, n.split(',')[0], n.split(/[ ,]/)[0]].some(x => norm(x) === t));
}

/** «put a +1/+1 counter on Heliod» → «… on this permanent»: la carta se nombra a sí misma (CR 201.5). */
definirCampo('reNombre', c => {
  const n = String(c.n || '').split(' // ').flatMap(x => [x, x.split(',')[0]]).filter(x => x.length > 2).sort((a, b) => b.length - a.length);
  return n.length ? new RegExp(`\\b(counters? on|[Ss]acrifice|[Ee]xile|[Rr]eturn|[Uu]ntap) (?:${n.map(x => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')})(?=[.,]|$| and | to its owner)`, 'g') : null;
});
const conNombrePropio = (texto, card) => { const re = card && fichaDe(card).reNombre; return re ? String(texto || '').replace(re, (m, verbo) => `${verbo} this permanent`) : texto; };
/** Al avisar lo que falta, la carta vuelve a llamarse por su nombre. */
const conSuNombre = (texto, card) => (card && fichaDe(card).reNombre && !/this permanent/.test(card.ot || '') ? texto.replace(/(counters? on|sacrifice|exile|return|untap) this permanent/gi, `$1 ${card.n.split(/,| \/\/ /)[0]}`) : texto);

/* ---------- líneas: efectos permanentes escritos en un párrafo entero ---------- */
const LINEAS = [];
/**
 * registrarLinea(id, re, { si, mapa })
 *   si(m, card)   → condición extra para que la línea valga (por defecto, siempre).
 *   mapa(m, card) → ¿el motor la hace solo? (por defecto sí; false = solo avisa, el mapa no la cuenta).
 *   activa        → true: no vale si está en el reverso o en un nivel que la carta todavía no tiene.
 */
function registrarLinea(id, re, { si = null, mapa = true, activa = false } = {}) { LINEAS.push({ id, re, si, mapa, activa }); }
/** ¿Ese párrafo solo está en el reverso o en un nivel? */
const estaAparte = (x, par) => x.parrafos.every((t, i) => t !== par || x.aparte[i]);
/** Líneas de la carta por tipo: Map id → [{ m, par }]. */
definirCampo('lineas', (c, x) => {
  const out = new Map();
  for (const par of x.parrafos) for (const L of LINEAS) {
    const m = par.match(L.re);
    if (!m || (L.si && !L.si(m, c)) || (L.activa && estaAparte(x, par))) continue;
    if (!out.has(L.id)) out.set(L.id, []);
    out.get(L.id).push({ m, par });
  }
  return out;
});
/** Todas las líneas de ese tipo ([] si no tiene): cada una es lo que encontró su expresión. */
const lineasDe = (card, id) => (card && fichaDe(card).lineas.get(id) || []).map(x => x.m);
/** La primera, o null. */
const lineaDe = (card, id) => { const l = card && fichaDe(card).lineas.get(id); return l ? l[0].m : null; };
/** La línea de un permanente de la mesa, si no perdió sus habilidades (CR 613.1f). */
const lineaViva = (q, id) => (q && q.card && lineaDe(q.card, id) && !caracteristicas(q).anula ? lineaDe(q.card, id) : null);
/** ¿El motor aplica solo este párrafo? (lo pregunta el mapa) */
const lineaConocida = (card, par) => LINEAS.some(L => { const m = par.match(L.re); return m && (!L.si || L.si(m, card)) && !(L.activa && estaAparte(fichaDe(card), par)) && (typeof L.mapa === 'function' ? L.mapa(m, card) : L.mapa); });

/* ---------- efectos: el texto que se resuelve, convertido en pasos ---------- */
const FRASES = [];
/**
 * registrarFrase({ id, re, en, lealtad, si, dentro, decide, hacer })
 *   en       → dónde vale: ['trigger', 'ability'] (por defecto) o también 'spell'.
 *   lealtad  → solo en habilidades de lealtad.
 *   dentro   → m => texto que viene dentro de la frase y también hay que entender (para el mapa).
 *   decide   → al resolverse deja una decisión pendiente: lo que siga y dependa de ella se avisa.
 *   hacer(o, m) → hallazgos. La hace la función que vive junto a la frase.
 */
function registrarFrase(f) { FRASES.push({ en: ['trigger', 'ability'], ...f }); }
/** Objetos de la pila que se resuelven con su propia función (cascada, custodia, evocar…): campo → función. */
const RESOLUTORES = new Map();
const registrarResolutor = (campo, hacer) => RESOLUTORES.set(campo, hacer);

/** Oraciones que no son instrucciones (restricciones y conectores que el motor ya trata). */
const RE_NO_ES_INSTRUCCION = [
  /^activate only\b/i, /^spend this mana only\b/i, /^(?:then )?shuffle\.?$/i,
  /^it'?s still a land\.?$/i, /^[\s.,;—-]*$/, /^(?:it|they) (?:has|have) "/i,   // habilidades de la ficha creada
  /^(?:strive — )?this spell costs (?:\{[^}]+\})+ more to cast for each target beyond the first\.?$/i,   // copiar.js: se cobra al elegir los objetivos
  /^add an additional \{C\}\.?$/i,   // Forsaken Monument: lo suma al girar para maná (mesa-estado.js, CR 605.1b)
];
const noEsInstruccion = s => RE_NO_ES_INSTRUCCION.some(re => re.test(s));
/** Restos de una oración ya leída por una frase especial («this way.»): menos de tres palabras. */
const esResto = s => s.replace(/[^\w\s{}]/g, ' ').trim().split(/\s+/).filter(Boolean).length < 3;
/** Condiciones que el motor no sabe revisar dentro de una oración: antes que adivinar, se avisa. */
const RE_CONDICION = /^(?:then )?(?:if|unless|otherwise|when you do|as long as|for as long as)\b|\b(?:if|unless|instead)\b/i;
/** Algo que no pasa ahora sino después: no se adelanta. */
const RE_DESPUES = /\bat the beginning\b|\bat end\b|\bnext\b|\bwhenever\b|\bemblem\b/i;
/** Lo que se paga o decide al resolver un disparo: lo maneja actResolve (CR 603.5). */
const RE_PUEDES_PAGAR = /^you may pay (?:\{[^}]+\})+\.?$/i;
const RE_SI_LO_HACES = /^if you do, /i;
/** Las copias de hechizos y habilidades: las pone actResolve en la pila (CR 707.10). */
const RE_COPIA = /\bcopy (?:it|that spell|the spell|that ability|all spells you control|all other activated and triggered abilities you control)\b/i;
const RE_COPIA_OBJETIVOS = /^you may choose (?:a )?new targets? for (?:the|that|those|any of the) cop(?:y|ies)\.?$/i;

/** «Copy it if you gained life this turn»: una copia con una condición que no sabe revisar no se hace, se avisa. */
const copiaConCondicion = s => RE_COPIA.test(s) && RE_CONDICION.test(s.replace(RE_SI_LO_HACES, '').replace(RE_SI_CONTROLAS, '').replace(RE_SI_CONTROLAS_UNA, ''));
const sinCopiasConCondicion = efecto => oracionesDe(efecto).filter(s => !copiaConCondicion(s)).join(' ');

/** Lo que una oración dice además de lo que parseEffects entendió, sin los sujetos ni los conectores. '' si nada. */
function sobraDe(txt) {
  const s = String(txt || '').replace(/^\s*(?:this \w+|it|you)\s/i, ' ').replace(/\bnamed [\w ']+/i, ' ').replace(/\bwith (?:"[^"]*"|[\w ,]+)/i, ' ')
    .replace(/\s+([.,])/g, '$1').replace(/^[\s.,;]+|[\s.,;]+$/g, '').replace(/^(?:then|and|you may|you)\b\s*/i, '').replace(/\s+(?:and|then|you may|you)$/i, '').replace(/^[\s.,;]+|[\s.,;]+$/g, '').replace(/\s+/g, ' ').trim();
  return esResto(s) ? '' : s;
}
/** Parte un efecto en oraciones, sin el texto recordatorio. */
const oracionesDe = efecto => String(efecto || '').replace(/\([^)]*\)/g, ' ').replace(/"[^"]*"/g, q => q.replace(/\s/g, '\uE002'))   // lo que va entre comillas es de otro objeto
  .split(/(?<=\.|\.")\s+/).map(s => s.replace(/\uE002/g, ' ').trim()).filter(Boolean);
const PLANES = new Map();
/**
 * Lee un efecto una sola vez y lo convierte en { pasos, faltan, total, copia }.
 *   pasos  → en el orden escrito: { frase, m } | { g } (verbo y a quién) | { acts } (daño, vida, robar, fichas),
 *            con s (la oración) y si (condición «if you control…» que se revisa al resolver).
 *   faltan → oraciones que el motor no sabe hacer: el mapa las muestra y al resolver se avisan.
 * kind: 'trigger' | 'ability' | 'spell'.
 */
function leerEfecto(texto, { kind = 'trigger', lealtad = false } = {}) {
  const k = `${kind}|${lealtad ? 1 : 0}|${texto || ''}`;
  if (PLANES.has(k)) return PLANES.get(k);
  if (PLANES.size > 20000) PLANES.clear();
  const plan = armarPlan(String(texto || ''), kind, lealtad);
  PLANES.set(k, plan);
  return plan;
}
function armarPlan(texto, kind, lealtad) {
  const v = kind === 'spell' ? versionesKicker(texto) : null;   // tormenta.js: para el mapa, hay que entender las dos versiones
  if (v) { const a = armarPlan(v.sin, kind, lealtad), b = armarPlan(v.con, kind, lealtad), mas = b.faltan.filter(s => !a.faltan.includes(s)); return { ...a, faltan: [...a.faltan, ...mas], total: a.total + 1 }; }
  const plan = { pasos: [], faltan: [], total: 0, copia: false };
  let resto = texto.replace(/\([^)]*\)/g, ' ').replace(/[ \t]+/g, ' ').trim();
  const halladas = [];
  // 1. frases especiales: se cambian por una marca que conserva su lugar en el texto
  for (const fr of FRASES) {
    if (!fr.en.includes(kind) || (fr.lealtad && !lealtad)) continue;
    const m = resto.match(fr.re);
    if (!m || (fr.si && !fr.si(m, kind))) continue;
    halladas.push({ frase: fr, m, s: m[0].trim() });
    resto = resto.replace(m[0], () => ` \uE000${halladas.length - 1}\uE001 `);
  }
  const propia = rebajaPropia(resto);   // costes.js: ya se aplicó al pagar
  if (propia) resto = resto.replace(propia.texto, ' ');
  resto = resto.replace(RE_GASTO, ' ').replace(RE_ACTIVAR_SI, ' ').replace(/[ \t]+/g, ' ').trim();
  // 2. el resto, oración por oración
  const lineas = resto.split('\n').map(l => l.trim()).filter(l => l && !(kind === 'spell' && esLineaClave(l)));
  let decidir = false, previaEntendida = true, primera = true, siSeHizo = false;
  const falta = s => { plan.faltan.push(s.replace(/[\uE000-\uE001]\d*/g, '').trim()); previaEntendida = false; };
  const leerTexto = (s, esPedazo) => {
    if (esPedazo) s = s.replace(/^[\s,.;]+/, '').replace(/^(?:then|and)\s+/i, '');
    if (/^if you do,?$/i.test(s) && previaEntendida && !primera) { siSeHizo = true; return; }   // «If you do, search your library…»: lo que sigue es una frase especial
    if (!s || noEsInstruccion(s) || (esPedazo && esResto(s))) return;
    plan.total++;
    if (kind === 'trigger') {
      if (copiaConCondicion(s)) return falta(s);
      if (RE_COPIA.test(s)) { plan.copia = true; previaEntendida = true; return; }
      if (plan.copia && RE_COPIA_OBJETIVOS.test(s)) return;
      if (primera && RE_PUEDES_PAGAR.test(s)) return;
    }
    if (/^[•●▪]/.test(s)) return falta(s);
    let t = s, si = '', siHizo = false;
    const cond = leerSi(t);   // dinamicas.js
    if (cond) { si = t; t = t.slice(cond[0].length); }
    else if (RE_SI_LO_HACES.test(t) && previaEntendida && !primera) { t = t.replace(RE_SI_LO_HACES, ''); siHizo = true; }
    const g = leerOracion(s) || (t !== s ? leerOracion(t) : null) || (kind === 'trigger' && primera && /^you may /i.test(t) ? leerOracion(t.replace(/^you may /i, '')) : null);   // si no quieres, se decide en la pila (CR 603.5)
    if (g) {
      if (g.ese || g.suControl || g.defensor) {   // «that player», «its controller»: el del objetivo anterior o el del disparo (biblioteca.js)
        const ult = plan.pasos.filter(x => x.g && x.g.objetivo).map(x => x.g.objetivo.filtro.zona).pop();
        if (ult ? (g.suControl ? ult !== 'bf' : g.defensor || ult !== 'jugador') : kind !== 'trigger') return falta(s);
        if (ult && g.suControl) g.dePrevio = true;
      }
      if (g.verbo === 'repetirMoler' && !plan.pasos.some(x => x.g && x.g.verbo === 'moler')) return falta(s);
      const antes = plan.pasos.some(x => x.g && (x.g.objetivo || x.g.crea));   // «that creature», «they», «it»: el objetivo anterior
      const refiere = antes || plan.pasos.some(x => (x.g && x.g.si) || (x.acts && x.acts.some(a => a.k === 'token')));   // o la propia carta, o la ficha recién creada
      if (g.verbo === 'enderezarse' && antes && /^untap it\b/i.test(t)) g.verbo = 'enderezarEsos';
      if (g.verbo === 'nuevosObjetivos' && !plan.pasos.some(x => x.g && x.g.verbo === 'copiarHechizo')) return falta(s);
      if (/Esos$/.test(g.verbo) && !refiere) return falta(s);   // no se sabe a quién se refiere
      if (g.verbo === 'danar' && g.ello && antes) return falta(s);   // «it deals…»: lo haría el objetivo anterior, no esta carta
      plan.pasos.push({ s, g, si, siHizo }); previaEntendida = true; return;
    }
    if (kind === 'trigger' && primera) t = t.replace(/^you may (?=gain \d)/i, 'you ');   // si no quieres, se decide en la pila (CR 603.5)
    const acts = RE_CONDICION.test(t) ? [] : parseEffects(t), sobra = sobraDe(acts.sobra);
    if (!acts.length || RE_DESPUES.test(sobra) || sobraDe(acts.antes) ||   // «baraja tu mano…, then draw seven»: depende de lo anterior
        (decidir && acts.some(a => a.k === 'draw'))) return enDos(s) || falta(s);
    plan.pasos.push({ s, acts, si, siHizo }); previaEntendida = true;
    if (sobra) {   // «Draw a card, then discard a card»: roba, y lo otro se lee aparte
      leerTexto(sobra, true); previaEntendida = true; }
  };
  /** «Put a +1/+1 counter on this creature and you draw a card»: dos instrucciones, cada una con su sujeto. Solo si se entienden las dos. */
  const enDos = s => {
    const m = !RE_CONDICION.test(s) && s.match(/^(.+?),? and ((?:you|that player|each (?:player|opponent)|target (?:player|opponent)|its controller) .+)$/i);
    if (!m) return false;
    const antes = [plan.pasos.length, plan.faltan.length, plan.total], ya = primera;
    leerTexto(m[1], false); if (plan.faltan.length === antes[1]) { primera = false; leerTexto(m[2], false); primera = ya; }
    if (plan.faltan.length === antes[1] && plan.pasos.length > antes[0] + 1) return true;
    plan.pasos.length = antes[0]; plan.faltan.length = antes[1]; plan.total = antes[2]; return false;
  };
  for (const l of lineas) for (const s of oracionesDe(l)) {
    const trozos = s.split(/(\uE000\d+\uE001)/);
    for (const z of trozos) {
      const marca = z.match(/^\uE000(\d+)\uE001$/);
      if (!marca) { if (z.trim()) leerTexto(z.trim(), trozos.length > 1); continue; }
      const h = halladas[+marca[1]];
      plan.total++; plan.pasos.push(siSeHizo ? { ...h, siHizo: true } : h); previaEntendida = true; siSeHizo = false;
      if (h.frase.decide) decidir = true;
      const dentro = h.frase.dentro && h.frase.dentro(h.m);
      if (dentro) { const pd = leerEfecto(dentro, { kind, lealtad }); plan.faltan.push(...pd.faltan); plan.total += pd.total; }
    }
    primera = false;
  }
  plan.objetivos = plan.pasos.map((x, i) => (x.g && x.g.objetivo ? { ...x.g.objetivo, i, verbo: x.g.verbo, texto: x.s } : null)).filter(Boolean);
  return plan;
}
/** ¿Muele, roba o nombra una biblioteca? La mesa de combos pone bibliotecas si alguna carta las usa (combos.js). */
definirCampo('usaBiblioteca', (c, x) => x.parrafos.some(p => /\b(?:library|libraries|mills?|draws?)\b/i.test(p)));
/** «Wax // Wane»: se lanza una sola mitad y Playmat no sabe cuál, así que no hace ninguna y lo avisa (CR 709.3). */
definirCampo('dosMitades', c => !!c.f && c.f.length > 1 && c.f.every(cara => /\b(?:instant|sorcery)\b/i.test(cara.tl || '')));
definirCampo('planDeMitades', (c, x) => ({ pasos: [], objetivos: [], copia: false, total: x.instrucciones.length, faltan: x.instrucciones }));
/** El plan de un objeto de la pila (o de un hechizo antes de lanzarlo). */
const planDe = o => (o.kind === 'spell' && fichaDe(o.card).dosMitades) ? fichaDe(o.card).planDeMitades : leerEfecto(conNombrePropio(effectSource(o), o.kind === 'spell' ? null : o.card), { kind: o.kind, lealtad: !!o.lealtad });
