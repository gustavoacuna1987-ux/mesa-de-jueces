/* =========================================================================
   MOTOR DE HABILIDADES DISPARADAS
   Lee el texto oracle de cada permanente, detecta qué se dispara con cada
   evento y lo pone en la pila encima del objeto que lo causó (CR 603.3).
   ========================================================================= */

/* Divide "Whenever X, Y" en condición y efecto. */
const PALABRA_LISTA = '(?:\\d+|artifact|instant|sorcery|creature|enchantment|planeswalker|land|battle|white|blue|black|red|green)';
const RE_LISTA = new RegExp(`\\b${PALABRA_LISTA}(?:, ${PALABRA_LISTA})+,? or ${PALABRA_LISTA}\\b`, 'gi');
function splitClause(par) {
  const p = par.replace(RE_PALABRA_HABILIDAD, '');   // quita "Landfall — "
  // las comas de una lista («mana value 4, 5, or 6», «an artifact, instant, or sorcery spell») no terminan la condición
  const tapado = p.replace(RE_LISTA, s => s.replace(/,/g, '\u0001')), abrir = s => s.replace(/\u0001/g, ',').trim();
  const m = tapado.match(/^((?:whenever|when|at the beginning of)\b[^,]*(?:,[^,]*?)??),\s*(.+)$/i);
  if (!m) return null;
  const cond = abrir(m[1]), effect = abrir(m[2]);
  return { cond, effect: RE_OTRO_EN_LA_CONDICION.test(cond) ? effect.replace(/\bit deals damage equal to its power\b/i, 'that creature deals damage equal to its power') : effect, raw: p };
}
/** «Whenever a creature you control enters, it deals damage…»: «it» es la otra, no esta carta (Warstorm Surge). */
const RE_OTRO_EN_LA_CONDICION = /^when(?:ever)? (?:(?:an?|another|each|one or more|equipped|enchanted) |.+? or another )/i;
/** Habilidades disparadas de una carta: [{ cond, effect, raw }]. */
definirCampo('disparos', (card, x) => x.parrafos.map((par, i) => {
  const cl = RE_EMPIEZA_DISPARO.test(par.replace(RE_PALABRA_HABILIDAD, '')) ? splitClause(par) : null, modos = cl && modosDeDisparo(cl.effect, x.parrafos.slice(i + 1));   // lanzar.js
  return cl && { ...cl, ...(modos ? { modos } : {}), aparte: x.aparte[i] };
}).filter(Boolean));
const triggerClauses = card => fichaDe(card).disparos;

/* ---------- ¿el hechizo encaja con el filtro del disparo? ---------- */
const COLORW = { white: 'W', blue: 'U', black: 'B', red: 'R', green: 'G' };
const CARDTYPES = ['creature', 'instant', 'sorcery', 'artifact', 'enchantment', 'planeswalker', 'land', 'battle', 'kindred'];

function descriptorMatches(card, word) {
  const w = word.toLowerCase().replace(/[^a-z]/g, '');
  if (!w || w === 'spell' || w === 'spells' || w === 'a' || w === 'an' || w === 'another' || w === 'other') return true;
  const tl = norm(fullTypes(card));
  const colors = coloresDeCarta(card);   // biblioteca.js: con lo que suma Painter's Servant
  if (w === 'colorless') return !colors;
  if (w === 'colored') return !!colors;
  if (w === 'multicolored') return colors.length > 1;
  if (w === 'monocolored') return colors.length === 1;
  if (COLORW[w]) return colors.includes(COLORW[w]);
  if (w.startsWith('non')) return !descriptorMatches(card, w.slice(3));
  if (w === 'permanent') return !/instant|sorcery/.test(tl);
  if (w === 'historic') return /legendary|artifact|saga/.test(tl);
  if (CARDTYPES.includes(w) || w === 'legendary' || w === 'basic' || w === 'snow' || w === 'token') return tl.includes(w);
  return singulares(w).some(x => tl.includes(x));   // subtipo: Eldrazi, Goblin, Dragon…
}
/** «with power 4 or greater», «with toughness 2 or less», «with mana value 3 or greater». */
const RE_CON_VALOR = /\bwith (power|toughness|mana value) (\d+) or (greater|less)\b/;
/** Poder, resistencia o valor de maná de un permanente, con sus contadores +1/+1 y −1/−1. null si no se sabe (p. ej. «*»). */
function valorDePerm(q, que) {
  if (!q || !q.card) return null;
  if (que === 'mana value') return q.card.cmc || 0;
  if (typeof caracteristicas === 'function') { const C = caracteristicas(q); return que === 'power' ? C.p : C.t; }   // con anthems, auras y contadores (CR 613)
  const base = parseInt(que === 'power' ? q.card.p : q.card.t, 10);
  if (isNaN(base)) return null;
  const ct = typeof contadoresDe === 'function' ? contadoresDe(q) : {};
  return base + (ct['+1/+1'] || 0) - (ct['-1/-1'] || 0);
}
/** ¿El permanente cumple el «with power N or greater» ya leído? null si no se sabe. */
function cumpleValor(q, m) {
  const v = valorDePerm(q, m[1]);
  if (v == null) return null;
  return m[3] === 'greater' ? v >= +m[2] : v <= +m[2];
}
/** Evalúa "an Eldrazi spell", "a colorless creature spell", "an instant or sorcery spell". */
function spellMatchesFilter(card, filter) {
  if (!card) return { ok: true, sure: false };
  let f = filter.toLowerCase()
    .replace(/\bfrom (your|anywhere|exile|a graveyard|their)\b[^,]*/g, '')
    .replace(/\bthis (turn|way)\b/g, '')
    .replace(/\byour first\b/, '').replace(/\beach turn\b/, '')
    .trim();
  let sure = true;
  if (/first spell|second spell|two or more|during (each|an) opponent|unless|if you/i.test(filter)) sure = false;

  const mv = f.match(/mana value (\d+) or (greater|less)/);
  if (mv) {
    const n = +mv[1], greater = mv[2] === 'greater';
    if (!(greater ? (card.cmc || 0) >= n : (card.cmc || 0) <= n)) return { ok: false, sure };
    f = f.replace(/with mana value \d+ or (greater|less)/, '');
  }
  const lista = !mv && f.match(/mana value ((?:\d+, )*\d+(?:,? or \d+)?)(?![\w ]*(?:greater|less))/);   // «mana value 4, 5, or 6»
  if (lista) {
    if (!lista[1].match(/\d+/g).includes(String(card.cmc || 0))) return { ok: false, sure };
    f = f.replace(/with mana value [\d, or]+/, '');
  }
  f = f.replace(/\bspells?\b/g, ' ').replace(/\bwith\b[\s\S]*$/, '').trim();
  if (!f) return { ok: true, sure };

  // grupos separados por "or" → basta con que uno encaje
  for (const group of f.split(/,?\s+or\s+|,\s*/)) {
    const words = group.split(/\s+/).filter(w => !['a', 'an', 'the', 'another', 'other', 'any'].includes(w));
    if (!words.length) return { ok: true, sure };
    if (words.every(w => descriptorMatches(card, w))) return { ok: true, sure };
  }
  return { ok: false, sure };
}

/* ---------- ¿quién? ---------- */
function whoMatches(who, evCtrl, srcCtrl) {
  who = (who || '').toLowerCase().trim();
  if (!who || who === 'a player' || who === 'each player' || who === 'any player') return true;
  if (who === 'you') return evCtrl === srcCtrl;
  if (/opponent/.test(who) || who === 'another player') return evCtrl !== srcCtrl;
  return true;
}

/* ---------- ganar y perder vidas (CR 119.3, 119.9) ---------- */
const RE_CUANDO_VIDA = /^when(?:ever)? (you|an opponent|another player|a player|one or more opponents) (gains?|loses?|gains? or loses?) life(?: for the first time (each turn|during each of (?:your|their) turns))?( during (?:your|their) turn)?$/i;
/** «that much life», «that many cards»: al dispararse se escribe la cantidad real. */
const conCantidad = (efecto, n) => efecto.replace(/\bthat much (life|damage)\b/gi, `${n} $1`).replace(/\bthat many\b/gi, n);
/** El efecto como se lee para el mapa: con una cantidad cualquiera donde diga «esa cantidad». */
const efectoParaLeer = cl => (traeCantidad(cl.cond) ? conCantidad(cl.effect, 2) : RE_CUANDO_ACTIVA.test(cl.cond.trim()) ? cl.effect.replace(RE_SI_NO_ES_MANA, '') : cl.effect);
/* ---------- activar una habilidad (CR 602.2): Rings of Brighthearth, Illusionist's Bracers ---------- */
const RE_CUANDO_ACTIVA = /^whenever (?:you activate an? (loyalty )?ability(?: of (?:an? ((?:(?! that ).)+)|enchanted planeswalker))?( that isn't a mana ability)?|an ability of (?:equipped|enchanted) creature is activated)$/i;
const RE_SI_NO_ES_MANA = /^if it isn't a mana ability, /i;
/** ¿Se entiende de qué habilidades habla? «of an artifact or creature», «of a Sarkhan planeswalker». */
const condicionActivaEntendida = c => { const m = String(c).trim().match(RE_CUANDO_ACTIVA); return !!m && (!m[2] || filtroEntendido(leerFiltro(m[2]))); };
function cumpleCuandoActiva(cl, ev, src) {
  const cond = cl.cond.trim(), m = cond.match(RE_CUANDO_ACTIVA), h = ev.h;
  if (!m || !condicionActivaEntendida(cond)) return null;
  if (h.tipo === 'mana' && (m[3] || RE_SI_NO_ES_MANA.test(cl.effect))) return null;
  if (/ (?:equipped|enchanted) (?:creature|planeswalker)\b/i.test(cond)) { if (!ev.q || src.adj !== ev.q.id) return null; } else if (ev.ctrl !== src.ctrl) return null;
  if (m[1] && h.tipo !== 'loyalty') return null;
  if (m[2] && !leerFiltro(m[2]).alternativas.some(ws => ws.every(w => (ev.q ? descriptorVivo(ev.q, w) : descriptorMatches(ev.card, w))))) return null;
  return { sure: true };
}
function cumpleCuandoVida(cond, ev, src) {
  const m = cond.trim().match(RE_CUANDO_VIDA);
  if (!m || !whoMatches(m[1], ev.ctrl, src.ctrl)) return null;
  if (!(ev.d > 0 ? /gain/i : /lose/i).test(m[2])) return null;
  if (m[3] && !ev.primera) return null;
  const turno = (m[3] || '') + (m[4] || '');
  if (/\byour\b/i.test(turno) && S.active !== src.ctrl) return null;
  if (/\btheir\b/i.test(turno) && S.active !== ev.ctrl) return null;
  if (/one or more/i.test(m[1]) && (ev.junto || [ev]).find(x => x.ctrl !== src.ctrl && x.d * ev.d > 0).ctrl !== ev.ctrl) return null;   // una vez aunque pierdan varios (CR 603.2c)
  return { sure: true };
}

/* ---------- dejar el campo, a cualquier zona (CR 603.6c): Reveillark, Thragtusk, Vela the Night-Clad ---------- */
const RE_CUANDO_SALE = /^when(?:ever)? (.+?)(?: enters or| dies or)? leaves the battlefield$/i;
/** Quién tiene que salir: { propio, unida, otro (filtro), menosEsta }. null si no se entiende. */
function quienSale(cond, nombre) {
  const m = String(cond).trim().match(RE_CUANDO_SALE);
  if (!m) return null;
  const [, a, b] = m[1].match(/^(.+?) or (another .+)$/i) || [null, m[1], null], propio = nombraA(a, nombre);
  if (propio && !b) return { propio };
  if (!b && /^(?:enchanted|equipped) \w+$/i.test(a)) return { unida: true };
  const s = (b || a).match(/^(an?|another) (.+)$/i), otro = s && leerFiltro(s[2]);
  if (!s || (b && !propio) || otro.zona !== 'bf' || otro.mv || !filtroEntendido(otro)) return null;
  return { propio, otro, menosEsta: /^another$/i.test(s[1]) };
}
function cumpleCuandoSale(cond, ev, src) {
  const s = quienSale(cond, (src.card && src.card.n) || src.name), q = ev.perm;
  if (!s) return null;
  if (s.propio && q.id === src.id) return { sure: true };
  if (s.unida) return src.adj === q.id ? { sure: true } : null;
  if (!s.otro || (s.menosEsta && q.id === src.id) || (s.otro.quien === 'tu' && q.ctrl !== src.ctrl) || (s.otro.quien === 'rival' && q.ctrl === src.ctrl)) return null;
  return s.otro.alternativas.some(ws => ws.every(w => descriptorEn(ev.era, q, w))) ? { sure: true } : null;   // como era justo antes (CR 603.10a)
}
/** «Whenever you cast a spell from your graveyard»: desde dónde se lanzó ('hand', 'gy', 'ex', 'cmd'; nada si no se sabe). */
function desdeCalza(filtro, desde) {
  const m = filtro.match(/\bfrom (anywhere other than your hand|(?:your|a|their) (?:hand|graveyard|library)|exile)\b/i);
  if (!m || !desde) return true;
  const z = m[1].toLowerCase();
  return /other than/.test(z) ? desde !== 'hand' : /hand/.test(z) ? desde === 'hand' : /graveyard/.test(z) ? desde === 'gy' : /exile/.test(z) ? desde === 'ex' : false;
}

/* ---------- emparejar condición con evento ---------- */
function condMatches(cond, ev, src) {
  const c = cond.toLowerCase();
  const corto = norm(((src.card && src.card.n) || src.name).split(',')[0]);   // «Whenever Ulamog attacks»: la carta se nombra con la parte antes de la coma (CR 201.5c)
  const selfNames = [norm(src.name), corto.length > 2 ? corto : '', 'this creature', 'this permanent', 'this artifact', 'this enchantment', 'this land', 'this'];
  const isSelf = txt => selfNames.some(n => n && norm(txt).includes(n));

  if (ev.type === 'cast') {
    const m = c.match(/when(?:ever)?\s+(you|an opponent|another player|a player|each player|one or more opponents)\s+casts?\s+(.+)$/);
    if (!m) return null;
    if (!whoMatches(m[1], ev.ctrl, src.ctrl) || !desdeCalza(m[2], ev.desde)) return null;
    const r = spellMatchesFilter(ev.card, m[2]);
    return r.ok ? { sure: r.sure } : null;
  }
  if (ev.type === 'etb') {
    if (!/enters/.test(c)) return null;
    const isSelfTrigger = /^when\b/.test(c) && isSelf(cond);
    if (isSelfTrigger) return ev.perm.id === src.id ? { sure: true } : null;
    if (ev.perm.id === src.id && /another/.test(c) && !/\bor another\b/.test(c)) return null;
    const m = c.match(/when(?:ever)?\s+(?:another\s+)?(.+?)\s+enters/);
    if (!m) return null;
    const nombre = (src.card && src.card.n) || src.name, oOtra = m[1].match(/^(.+?) or another (.+)$/);
    if (nombraA(m[1], nombre)) return ev.perm.id === src.id ? { sure: true } : null;   // «Whenever this creature enters or attacks»
    if (oOtra && nombraA(oOtra[1], nombre)) { if (ev.perm.id === src.id) return { sure: true }; m[1] = oOtra[2]; }   // «Whenever this creature or another Ally you control enters»
    let subj = m[1].replace(/\bunder your control\b/, '').trim();
    const yours = /you control/.test(subj);
    subj = subj.replace(/\byou control\b/, '').replace(/\ban opponent controls\b/, '').trim();
    if (yours && ev.perm.ctrl !== src.ctrl) return null;
    if (/opponent controls/.test(m[1]) && ev.perm.ctrl === src.ctrl) return null;
    let seguro = !/one or more/.test(c);
    const mv = subj.match(RE_CON_VALOR);   // «a creature you control with power 4 or greater»
    if (mv) {
      subj = subj.replace(mv[0], '').trim();
      const ok = cumpleValor(ev.perm, mv);
      if (ok === false) return null;
      if (ok === null) seguro = false;
    }
    if (/ or /.test(subj) && !/one or more/.test(subj)) {   // «another Nightmare or Horror», «an artifact or creature»
      const F0 = leerFiltro(subj.replace(/^an? /, ''));
      if (filtroEntendido(F0)) return cumpleFiltroPerm(ev.perm, F0, src.ctrl) ? { sure: seguro } : null;
    }
    // TODAS las palabras del sujeto deben encajar: "colorless creature", "Eldrazi creature",
    // "artifact creature"… (antes solo se comprobaba la última y colaba cualquier color)
    const words = subj.split(/\s+/).filter(w => w && !['a', 'an', 'the', 'any', 'one', 'or', 'more'].includes(w));
    if (!words.length) return { sure: seguro };
    if (words.every(w => descriptorVivo(ev.perm, w))) return { sure: seguro };   // como está ahora (CR 613)
    return null;
  }
  if (ev.type === 'attack') {
    if (!/attacks?\b/.test(c) || !/when/.test(c)) return null;
    if (/^whenever you attack\b/.test(c)) return ev.ctrl === src.ctrl && ev.perms.length ? { sure: true } : null;   // una vez por declaración (CR 508.3a)
    if (isSelf(cond)) return ev.perms.some(p => p.id === src.id) ? { sure: true } : null;
    const yours = /you control/.test(c);
    if (yours && ev.ctrl !== src.ctrl) return null;
    if (/creature|creatures/.test(c)) return ev.perms.length ? { sure: true } : null;
    return null;
  }
  if (ev.type === 'step') {
    if (!/at the beginning of/.test(c)) return null;
    if (!c.includes(ev.step)) return null;
    if (/your (upkeep|end step|draw step|precombat|postcombat)/.test(c) && ev.player !== src.ctrl) return null;
    if (/each opponent'?s?/.test(c) && ev.player === src.ctrl) return null;
    return { sure: true };
  }
  if (ev.type === 'vida') return cumpleCuandoVida(cond, ev, src);
  if (ev.type === 'sale') return cumpleCuandoSale(cond, ev, src);
  if (ev.type === 'counters') {   // «Whenever one or more +1/+1 counters are put on this creature» (CR 122.6)
    const m = c.match(/counters? (?:are|is) put on (.+)$/);
    if (!m || !isSelf(m[1]) || ev.perm.id !== src.id) return null;
    const tipo = c.match(/(\+1\/\+1|-1\/-1|\w+) counters?/);
    return !tipo || tipo[1] === ev.tipo || !/[+-]1\//.test(tipo[1]) ? { sure: true } : null;
  }
  if (ev.type === 'dies') {
    if (!/dies|is put into a graveyard/.test(c) || (RE_CUANDO_AL_GY.test(cond.trim()) && !/\bdies or\b/.test(c))) return null;   // «from anywhere»: biblioteca.js
    if (isSelf(cond) && ev.perm.id === src.id) return { sure: true };
    if (isSelf(cond) && !/\bor another\b/.test(c)) return null;
    if (/you control/.test(c) && ev.perm.ctrl !== src.ctrl) return null;
    const era = ev.era || caracteristicas(ev.perm), esCriatura = descriptorEn(era, ev.perm, 'creature');   // CR 603.10a
    if (/\bcreatures?\b/.test(c) && !/artifact|enchantment|land|planeswalker|permanent|vehicle/.test(c) && !esCriatura) return null;   // una tierra o un artefacto no «mueren» como criatura
    if (/\banother\b/.test(c) && !/\bor another\b/.test(c) && ev.perm.id === src.id) return null;
    if (/\b(?:enchanted|equipped|fortified) \w+ (?:dies|is put)\b/.test(c)) return src.adj === ev.perm.id ? { sure: true } : null;   // solo la que tiene unida
    const s = c.match(/^when(?:ever)? (?:.+? or )??(?:another|an?) ([^,]+?)(?: you control)? dies$/);   // «another nontoken Elf or Berserker you control dies»
    const alts = s ? s[1].split(/ or /).map(x => x.split(/\s+/).filter(w => !/^(?:an?|another|nontoken)$/.test(w))) : [];
    if (!alts.length || !alts.every(ws => ws.length && ws.every(w => w === 'creature' || palabraDeFiltro(w)))) return { sure: false };
    if (/\bnontoken\b/.test(s[1]) && ev.perm.token) return null;
    if (alts.some(ws => ws.every(w => descriptorEn(era, ev.perm, w)))) return { sure: true };
    return era.claves.has('changeling') ? { sure: false } : null;   // es de todos los tipos (CR 702.73a)
  }
  return null;
}

/* ---------- qué hace el disparo ---------- */
function analyseEffect(effect) {
  const e = effect.toLowerCase();
  const out = { optional: false, cost: '', copy: null };
  const pay = effect.match(/you may pay ((?:\{[^}]+\})+)/i);
  if (pay) { out.optional = true; out.cost = pay[1]; }
  else if (/^(?:if [^,.]+, )?you may\b/i.test(effect.trim())) out.optional = true;
  const c = sinCopiasConCondicion(e);
  if (/copy all other activated and triggered abilities you control/.test(c)) out.copyAbil = true;
  if (/copy all spells you control/.test(c)) out.copy = 'allYourSpells';
  else if (/copy (it|that spell|the spell)/.test(c)) out.copy = 'cause';
  return out;
}

/* ---------- amplificadores: "that ability triggers an additional time" ---------- */
registrarLinea('disparoExtra', /^(.*?)triggers? an additional time/i, { mapa: m => /if a triggered ability of/i.test(m[1]) });
function extraTriggers(trig, srcPerm) {
  let extra = 0; const why = [];
  for (const p of ['you', 'opp']) for (const q of S.bf[p]) {
    const m = lineaViva(q, 'disparoExtra');
    if (!m) continue;
    const cond = m[1].toLowerCase();
    if (/if a triggered ability of/.test(cond)) {
      const colorless = /colorless/.test(cond);
      const yours = /you control/.test(cond);
      const another = /another/.test(cond);
      if (yours && q.ctrl !== srcPerm.ctrl) continue;
      if (colorless && (srcPerm.esHechizo ? (srcPerm.card && srcPerm.card.c) : !descriptorVivo(srcPerm, 'colorless'))) continue;
      // "…o OTRO permanente incoloro que controles": no se amplifica a sí misma
      if (another && q.id === srcPerm.id) continue;
      // Roaming Throne: «another creature you control of the chosen type» (el tipo se elige al entrar)
      if (/\bcreature\b/.test(cond) && (srcPerm.esHechizo || !tipoVivo(srcPerm, 'creature'))) continue;   // un hechizo no es «creature you control»
      if (/chosen type/.test(cond) && (!q.tipo || !srcPerm.card || !descriptorVivo(srcPerm, q.tipo))) continue;
      extra++; why.push(q.name);
    }
  }
  return { extra, why };
}

/* =========================================================================
   EMISIÓN DE EVENTOS
   ========================================================================= */
function collectTriggers(ev) {
  const found = [];
  const seats = ['you', 'opp'];
  for (const p of seats) for (const src of [...S.bf[p], ...((ev.type === 'dies' || ev.type === 'sale') && ev.perm && ev.perm.ctrl === p && !S.bf[p].includes(ev.perm) ? [ev.perm] : [])]) {   // «cuando muere» mira hacia atrás (CR 603.10a)
    if (!src.card || caracteristicas(src).anula) continue;   // perdió sus habilidades (Imprisoned in the Moon…)
    const dadas = (src === ev.perm && ev.era ? ev.era : caracteristicas(src)).concedidas;   // «Enchanted creature has "Whenever…"»: el disparo es de la criatura
    for (const cl of [...triggerClauses(src.card), ...dadas.flatMap(t => triggerClauses(cartaDeTexto(t)))]) {
      const m = CUANDO[ev.type] ? cumpleCuando(cl, ev, src) : ev.type === 'activa' ? cumpleCuandoActiva(cl, ev, src) : condMatches(cl.cond, ev, src);   // CUANDO: biblioteca.js
      if (!m) continue;
      const cuanto = ev.n != null && traeCantidad(cl.cond) ? ev.n : null, efecto = cuanto != null ? conCantidad(cl.effect, cuanto) : ev.type === 'activa' ? cl.effect.replace(RE_SI_NO_ES_MANA, '') : cl.effect, eff = analyseEffect(efecto);
      if (ev.type === 'activa' && !/^if\b/i.test(efecto) && /\bcopy (?:it|that ability)\b/i.test(sinCopiasConCondicion(efecto))) eff.copy = 'cause';   // con otra condición («if life was paid»): se avisa y no se copia
      else if (ev.type === 'activa') eff.copy = null;
      const base = { src, ctrl: src.ctrl, cond: cl.cond, effect: efecto, sure: m.sure, ...eff, ...(cl.modos ? { modosDe: cuanto != null ? { ...cl.modos, opciones: cl.modos.opciones.map(t => conCantidad(t, cuanto)) } : cl.modos } : {}) };
      const amp = extraTriggers(base, src);
      found.push({ ...base, amp: amp.why });
      for (let i = 0; i < amp.extra; i++) found.push({ ...base, amp: amp.why, isExtra: true });
    }
  }
  // APNAP (CR 603.3b): primero el jugador activo, luego el resto.
  found.sort((a, b) => (a.ctrl === S.active ? 0 : 1) - (b.ctrl === S.active ? 0 : 1));
  return found;
}

/** Pone los disparos en la pila y los registra en la bitácora. */
function fireTriggers(ev, causeId) {
  if (!S.autoTriggers) return 0;
  const todos = collectTriggers(ev);
  const trigs = todos.filter(t => typeof cumpleSiIntermedio !== 'function' || cumpleSiIntermedio(t.ctrl, t.effect, t.src) !== false);   // CR 603.4
  for (const t of todos) if (!trigs.includes(t) && !t.isExtra)
    push(`${t.src.name}: no se dispara`, 'note', [F('note', `No se dispara: ${typeof faltaSiIntermedio === 'function' ? faltaSiIntermedio(t.effect) : t.effect.split(',')[0]}`, '603.4',
      'Una habilidad que dice «cuando…, si…» solo se dispara si la condición se cumple en ese momento, y se vuelve a revisar al resolverse.')]);
  if (!trigs.length) return 0;
  if (S.audit) {                                   // auditoría para el desglose del simulador
    const base = trigs.filter(t => !t.isExtra), extra = trigs.filter(t => t.isExtra);
    const esDano = t => /damage to each|each opponent loses/i.test(t.effect || '');
    S.audit.push({
      tipo: ev.type,
      quien: ev.perm ? ev.perm.name : (ev.card ? ev.card.n : ''),
      base: base.length, extra: extra.length,
      dmgBase: base.filter(esDano).length, dmgExtra: extra.filter(esDano).length,
      amp: [...new Set(trigs.flatMap(t => t.amp || []))],
    });
  }
  for (const t of trigs) {
    const obj = {
      id: uid++, kind: 'trigger', name: `${t.src.name} — ${t.cond}`, card: t.src.card, ctrl: t.ctrl,
      targets: '', effect: t.effect, optional: t.optional, cost: t.cost, pay: true,
      copy: t.copy, copyAbil: t.copyAbil, causeId, srcPerm: t.src.id, auto: true, ...deQuienHabla(ev, t.src), ...(t.src === ev.perm && ev.era ? { fuerzaAlIrse: ev.era.p } : {}), ...(t.modosDe ? { modosDe: t.modosDe } : {}),
    };
    S.stack.push(obj);
    const f = [
      F('note', `Se dispara por "${t.cond}"`, '603.2', 'El disparo es automático: ocurre en cuanto el evento sucede, aunque nadie lo anuncie.'),
      F('note', 'Va a la pila encima del objeto que lo causó, así que se resolverá antes', '603.3', 'Se pone en la pila la próxima vez que un jugador recibiría prioridad.'),
    ];
    if (t.isExtra) f.push(F('note', `Disparo adicional generado por ${t.amp.join(', ')}`, '603.2', 'Un efecto de tu campo hace que esta habilidad se dispare una vez más.'));
    if (t.optional) f.push(F('warn', `Es opcional${t.cost ? ` y cuesta ${t.cost}` : ''}: la decisión se toma AL RESOLVER, no ahora`, '603.3', 'Ponerla en la pila es obligatorio; pagar el coste es lo opcional.'));
    if (t.copy) f.push(ev.type === 'activa' ? F('note', 'Este disparo copia la habilidad que activaste', '707.10', 'La copia no se activa: no paga costes ni dispara «cuando actives una habilidad».')
      : F('note', 'Este disparo crea copias de hechizos', '707.10', 'Una copia no se "lanza": no dispara habilidades de "cuando lanzas un hechizo".'));
    if (!t.sure) f.push(F('warn', 'Condición compleja: confirma manualmente que se cumple', '603.2', 'El motor detectó el disparo pero su condición tiene matices (primer hechizo del turno, umbrales, etc.).'));
    push(`⚡ Disparo: ${t.src.name} — ${t.cond}`, 'note', f);
  }
  S.passes = 0;
  return trigs.length;
}

