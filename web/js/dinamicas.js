/* =========================================================================
   DINÁMICAS DE CARTAS QUE PIDEN DECISIONES
   - Impronta (Ugin's Labyrinth…): al entrar, elegir qué carta de la mano exiliar.
   - Maná condicional: «Add {C}. If a card is exiled with this land, add {C}{C} instead.»
   - Rebajas de coste: «Colorless spells you cast cost {2} less to cast.» (Ugin, the Ineffable)
   ========================================================================= */

/* ---------- impronta: exiliar una carta de la mano, ligada al permanente (CR 607.2a) ---------- */
const RE_IMPRONTA = /you may exile an? ([\w -]*?)card(?: with mana value (\d+) or greater)? from your hand/i;
const RE_DEVOLVER_IMPRONTA = /return the exiled card to its owner's hand/i;
const RE_MANA_IMPRONTA = /if a card is exiled with this \w+, add ((?:\{[WUBRGC0-9]\})+) instead/i;

/** ¿La carta de la mano cumple lo que pide la impronta pendiente? */
function sirveParaImpronta(card, pend) {
  if (!card || !pend) return false;
  const palabras = (pend.filtro || '').split(/\s+/).filter(Boolean);
  return palabras.every(w => descriptorMatches(card, w)) && (card.cmc || 0) >= (pend.min || 0);
}
/** Nombres (sin repetir) de las cartas de la mano que se pueden exiliar con la impronta pendiente. */
function candidatosImpronta(q) {
  if (!q || !q.imprintPend) return [];
  return [...new Set(S.hand[q.ctrl] || [])].filter(n => sirveParaImpronta(cardByName(n), q.imprintPend));
}
/** La carta exiliada con este permanente, si sigue en el exilio. */
function cartaImpronta(q) {
  if (!q || !q.imprint) return null;
  return (S.ex[q.ctrl] || []).includes(q.imprint) ? q.imprint : null;
}
/** Primer permanente tuyo que espera que elijas qué exiliar (o null). */
function improntaPendiente(p = 'you') {
  return (S.bf[p] || []).find(q => q.imprintPend) || null;
}

/** Resolver el disparo de impronta: deja la decisión pendiente en el permanente. */
function resolverImpronta(o, m) {
  const q = buscarPerm(o.srcPerm);
  if (!q) return [F('note', 'La carta ya no está en el campo: no hay con qué ligar la carta exiliada', '607.2a')];
  q.imprintPend = { filtro: (m[1] || '').trim(), min: m[2] ? +m[2] : 0 };
  const cands = candidatosImpronta(q);
  const PALABRA = { colorless: 'incolora', artifact: 'de artefacto', creature: 'de criatura', instant: 'instantánea', sorcery: 'de conjuro', land: 'de tierra' };
  const filtroEs = q.imprintPend.filtro.split(/\s+/).filter(Boolean).map(w => PALABRA[w.toLowerCase()] || w).join(' ');
  const que = `una carta ${filtroEs ? filtroEs + ' ' : ''}${q.imprintPend.min ? `de valor de maná ${q.imprintPend.min} o más` : ''}`.replace(/\s+/g, ' ').trim();
  if (!cands.length) {
    delete q.imprintPend;
    return [F('note', `No tienes en la mano ${que}: no se exilia nada`, '603.5', `${q.name} queda sin carta exiliada.`)];
  }
  return [F('warn', `Elige si exilias ${que} de tu mano (puedes no hacerlo): sirven ${cands.join(', ')}`, '603.5',
    'Es un «puedes»: la decisión se toma al resolverse el disparo. Toca la carta en el campo si la ventana se cerró.')];
}
/** Exiliar la carta elegida (o ninguna, con nombre vacío) y ligarla al permanente. */
function imprimir(permId, nombre) {
  const q = buscarPerm(permId);
  if (!q || !q.imprintPend) return push('Impronta', 'err', [F('err', 'Esta carta no está esperando que elijas qué exiliar', '607.2a')]);
  if (!nombre) {
    delete q.imprintPend;
    return push(`${q.name}: no exilia nada`, 'ok', [F('ok', 'Decidiste no exiliar ninguna carta: el «puedes» lo permite', '603.5'),
      F('note', `${q.name} produce su maná normal mientras no tenga una carta exiliada`, '607.2a')]);
  }
  const c = cardByName(nombre), i = S.hand[q.ctrl].indexOf(nombre);
  if (i < 0) return push(`${q.name} exilia ${nombre}`, 'err', [F('err', `${nombre} no está en tu mano`, '607.2a')]);
  if (!sirveParaImpronta(c, q.imprintPend)) return push(`${q.name} exilia ${nombre}`, 'err', [F('err', `${nombre} no cumple lo que pide ${q.name}`, '607.2a')]);
  delete q.imprintPend;
  S.hand[q.ctrl].splice(i, 1);
  S.ex[q.ctrl].push(nombre);
  q.imprint = nombre;
  const f = [F('ok', `${nombre} va de tu mano al exilio`, '406.3'),
    F('ok', `Queda ligada a ${q.name}: sus otras habilidades se fijan en «la carta exiliada»`, '607.2a',
      'Si este permanente deja el campo, la carta sigue exiliada pero ya no está ligada a nada (CR 607.2a y 400.7).')];
  const h = habilidadesActivadas(q.card).find(x => RE_MANA_IMPRONTA.test(x.efecto));
  if (h) f.push(F('note', `Desde ahora, al girarla agrega ${h.efecto.match(RE_MANA_IMPRONTA)[1]} en vez de lo normal`, '106.4'));
  return push(`${q.name} exilia ${nombre}`, 'ok', f);
}
/** «Return the exiled card to its owner's hand»: la carta ligada vuelve a la mano. */
function devolverImpronta(o) {
  const q = buscarPerm(o.srcPerm);
  const n = cartaImpronta(q);
  if (!n) return [F('note', 'No hay ninguna carta exiliada con este permanente: la habilidad no hace nada', '607.2a')];
  S.ex[q.ctrl].splice(S.ex[q.ctrl].indexOf(n), 1);
  S.hand[q.ctrl].push(n);
  delete q.imprint;
  return [F('ok', `${n} vuelve del exilio a tu mano`, '607.2a'),
    F('note', `${q.name} vuelve a producir su maná normal`, '106.4')];
}
/** Efectos de habilidades que el lector general no entiende. null si no corresponde. */
function efectosEspeciales(o) {
  if (o.kind !== 'trigger' && o.kind !== 'ability') return null;
  const ef = o.effect || '';
  let m;
  if ((m = ef.match(RE_IMPRONTA))) return resolverImpronta(o, m);
  if (RE_DEVOLVER_IMPRONTA.test(ef)) return devolverImpronta(o);
  if ((m = ef.match(RE_ADIVINAR))) return resolverAdivinar(o, +m[1]);
  if ((m = ef.match(RE_BUSCAR))) return resolverBuscar(o, m);
  return null;
}
/** Maná que da una habilidad «Add {C}. If a card is exiled with this land, add {C}{C} instead.» con carta exiliada. */
function manaConImpronta(q, efecto) {
  const m = String(efecto || '').match(RE_MANA_IMPRONTA);
  if (!m || !cartaImpronta(q)) return null;
  return m[1].replace(/\{(\d+)\}/g, (_, n) => 'C'.repeat(+n)).replace(/[{}]/g, '');
}

/* ---------- rebajas de coste (CR 601.2f) ---------- */
const RE_REBAJA = /^(.*?)\bspells you cast cost \{(\d+)\} less to cast\.?$/i;

/** Qué permanentes de p rebajan el coste de esta carta: [{ fuente, n, texto }]. */
function rebajasDeCoste(p, card) {
  const out = [];
  if (!card || isType(card, 'land')) return out;
  for (const q of S.bf[p] || []) {
    if (!q.card) continue;
    for (const par of paragraphs(q.card)) {
      const m = par.trim().match(RE_REBAJA);
      if (!m) continue;
      const filtro = m[1].trim();
      if (/\b(first|each turn|opponents?|that)\b/i.test(filtro)) continue;   // variantes que aún no se leen
      if (filtro.split(/\s+/).filter(Boolean).every(w => descriptorMatches(card, w)))
        out.push({ fuente: q.name, n: +m[2], texto: par.trim() });
    }
  }
  return out;
}
/** Parte genérica de un coste de maná ({3}{C} → 3). */
const genericoDe = mc => (String(mc || '').match(/\{(\d+)\}/g) || []).reduce((s, t) => s + +t.slice(1, -1), 0);
/** El coste con la parte genérica rebajada ({2}{C} − 2 → {C}). No baja de {0} (CR 601.2f). */
function costeRebajado(mc, n) {
  const simbolos = String(mc || '').match(/\{[^}]+\}/g) || [];
  const gen = Math.max(0, genericoDe(mc) - n);
  const resto = simbolos.filter(s => !/^\{\d+\}$/.test(s));
  const out = (gen ? `{${gen}}` : '') + resto.join('');
  return out || '{0}';
}
/** Total de la rebaja que de verdad se aplica (solo a la parte genérica, extra incluido). */
function rebajaAplicable(p, card, extra = 0) {
  const rebajas = rebajasDeCoste(p, card);
  const total = rebajas.reduce((s, r) => s + r.n, 0);
  return { rebajas, total, efectiva: Math.min(total, genericoDe(card && card.mc) + extra) };
}
/** Anota las rebajas en la entrada del registro y devuelve el genérico extra ya rebajado (puede ser negativo). */
function anotarRebajas(p, card, extra, e) {
  if (!e || e.lvl === 'err') return extra;
  const { rebajas, total, efectiva } = rebajaAplicable(p, card, extra);
  if (!rebajas.length) return extra;
  const quien = rebajas.map(r => `${r.fuente} (−{${r.n}})`).join(', ');
  const gen = genericoDe(card.mc), deLaCarta = Math.min(efectiva, gen), deExtra = extra - (efectiva - deLaCarta);
  const paga = costeRebajado(card.mc, deLaCarta) + (deExtra > 0 ? ` + {${deExtra}}` : '');
  e.findings.push(F('ok', `Cuesta {${total}} menos por ${quien}: pagas ${paga} en vez de ${card.mc}${extra ? ` + {${extra}}` : ''}`, '601.2f',
    'La rebaja se aplica al calcular el coste total, antes de pagar. Solo baja la parte genérica (el número): nunca los símbolos de color ni {C}.'));
  if (efectiva < total) e.findings.push(F('note', `La rebaja sobra en {${total - efectiva}}: el coste no puede bajar de {0} ni tocar los símbolos de color`, '601.2f'));
  return extra - efectiva;
}
/** Texto corto para la opción «Lanzar»: «Cuesta {C} (Ugin, the Ineffable −{2})». */
function textoRebaja(p, card) {
  const { rebajas, efectiva } = rebajaAplicable(p, card, 0);
  if (!rebajas.length) return '';
  return `Cuesta ${costeRebajado(card.mc, efectiva)} en vez de ${card.mc}: ${rebajas.map(r => `${r.fuente} −{${r.n}}`).join(', ')} (CR 601.2f)`;
}

/* ---------- al entrar: girada y «as this enters, choose a creature type» (CR 614.1c, 614.12) ---------- */
const RE_ENTRA_GIRADA = /^this \w+ enters tapped\.?$/i;
const RE_ELEGIR_TIPO = /^as this \w+ enters, choose a creature type\.?$/i;
const entraGirada = card => !!card && paragraphs(card).some(t => RE_ENTRA_GIRADA.test(t.trim()));
const pideTipo = card => !!card && paragraphs(card).some(t => RE_ELEGIR_TIPO.test(t.trim()));
const faltaTipo = q => !!q && !q.tipo && pideTipo(q.card);
/** Lo que pasa al entrar un permanente, antes de cualquier disparo. Devuelve hallazgos para el registro. */
function alEntrar(q) {
  const f = [];
  if (q && entraGirada(q.card)) { q.tapped = true; f.push(F('ok', `${q.name} entra girada`, '614.1c', 'Es un efecto de reemplazo: entra así, no se gira después.')); }
  if (q && pideTipo(q.card)) f.push(F('warn', `Al entrar eliges un tipo de criatura para ${q.name}`, '614.12', 'Se elige mientras entra: no usa la pila y nadie puede responder antes.'));
  return f;
}
/** Todos los tipos de criatura (CR 205.3m), leídos de las reglas. */
let TIPOS_CRIATURA = null;
function tiposDeCriatura() {
  if (TIPOS_CRIATURA) return TIPOS_CRIATURA;
  const t = ((DB.ruleByN && DB.ruleByN.get('205.3m')) || {}).t || '';
  const i = t.indexOf('Advisor');
  TIPOS_CRIATURA = i < 0 ? [] : t.slice(i).replace(/\.\s*$/, '').replace(/,? and /, ', ').split(/,\s*/).map(s => s.trim()).filter(Boolean);
  if (/Time Lord/.test(t) && !TIPOS_CRIATURA.includes('Time Lord')) TIPOS_CRIATURA.push('Time Lord');   // el único de dos palabras
  TIPOS_CRIATURA.sort((a, b) => a.localeCompare(b));
  return TIPOS_CRIATURA;
}
/** Subtipos de una carta (lo que va después de «—»). */
const subtiposDe = card => (String((card && card.tl) || '').split('—')[1] || '').split('//')[0].trim().split(/\s+/).filter(Boolean);
/** Tipos de criatura más comunes entre tus cartas (mazo, mano, campo, cementerio y comandante). */
function tiposSugeridos(p, max = 6) {
  const validos = new Set(tiposDeCriatura().map(norm));
  const cuenta = new Map();
  const nombres = [...(S.lib[p] || []), ...(S.hand[p] || []), ...(S.gy[p] || []), ...(S.bf[p] || []).map(q => q.name), S.commander[p]].filter(Boolean);
  for (const n of nombres) {
    const c = cardByName(n);
    if (!c || !/creature|kindred|tribal/i.test(c.tl || '')) continue;
    for (const s of subtiposDe(c)) if (validos.has(norm(s))) cuenta.set(s, (cuenta.get(s) || 0) + 1);
  }
  return [...cuenta].sort((a, b) => b[1] - a[1]).slice(0, max).map(([t, k]) => ({ tipo: t, k }));
}
/** Elegir el tipo de criatura de un permanente que lo pide al entrar. */
function elegirTipo(permId, tipo) {
  const q = buscarPerm(permId);
  if (!q || !pideTipo(q.card)) return push('Elegir tipo de criatura', 'err', [F('err', 'Esta carta no pide elegir un tipo de criatura', '614.12')]);
  const t = tiposDeCriatura().find(x => norm(x) === norm(tipo || ''));
  if (!t) return push(`${q.name}: elegir tipo`, 'err', [F('err', `«${tipo}» no es un tipo de criatura`, '205.3m', 'Debe ser uno de la lista oficial, como Eldrazi, Elf o Human.')]);
  q.tipo = t;
  const f = [F('ok', `${q.name}: eliges ${t}`, '614.12', 'La elección queda fija mientras siga en el campo; si sale y vuelve, se elige de nuevo (CR 400.7).')];
  const efectos = paragraphs(q.card).filter(x => /chosen type/i.test(x)).length;
  if (efectos) f.push(F('note', `Sus ${efectos} habilidad(es) que dicen «the chosen type» se refieren ahora a ${t}`, '607.2a'));
  return push(`${q.name}: tipo elegido ${t}`, 'ok', f);
}

/* ---------- decisiones al resolver: adivinar y buscar en la biblioteca ---------- */
const RE_ADIVINAR = /^scry (\d+)\b/i;
const RE_BUSCAR = /(you may )?search your library for an? ([\w -]+?) card, (?:reveal it, )?put (?:that card|it) (onto the battlefield( tapped)?|into your hand)/i;
/** Deja una decisión pendiente para el jugador (S.pend) y devuelve el hallazgo. */
function decisionPendiente(o, d) {
  S.pend = S.pend || [];
  S.pend.push({ id: uid++, p: o.ctrl, fuente: o.name.split(' — ')[0].split(':')[0], ...d });
}
function resolverAdivinar(o, n) {
  if (!hayBiblioteca(o.ctrl) || !S.lib[o.ctrl].length)
    return [F('note', `Adivinas ${n}: sin partida en curso no hay biblioteca, apúntalo si importa`, '701.22a')];
  decisionPendiente(o, { tipo: 'adivinar', n: Math.min(n, S.lib[o.ctrl].length) });
  return [F('warn', `Adivinas ${n}: mira la de arriba y decide si queda arriba o va al fondo`, '701.22a')];
}
function resolverBuscar(o, m) {
  const destino = m[3].startsWith('into') ? 'hand' : m[4] ? 'bfg' : 'bf';
  if (!hayBiblioteca(o.ctrl)) return [F('note', 'Sin partida en curso no hay biblioteca: busca y apúntalo a mano', '701.23a')];
  decisionPendiente(o, { tipo: 'buscar', filtro: m[2].trim(), destino, puedes: !!m[1] });
  return [F('warn', `Buscas una carta ${filtroEnEspanol(m[2].trim())} en tu biblioteca${m[1] ? ' (puedes no hacerlo)' : ''}`, '701.23a')];
}
/** «basic land» → «de tierra básica», para los textos. */
const FILTRO_ES = { 'basic land': 'de tierra básica', land: 'de tierra', creature: 'de criatura', artifact: 'de artefacto', 'colorless creature': 'de criatura incolora', 'eldrazi creature': 'de criatura Eldrazi' };
const filtroEnEspanol = f => FILTRO_ES[String(f || '').toLowerCase()] || String(f || '');
/** ¿La carta cumple el filtro de búsqueda («basic land», «land», «Eldrazi creature»)? */
const cumpleFiltro = (card, filtro) => !!card && filtro.split(/\s+/).filter(Boolean).every(w => descriptorMatches(card, w));
/** Opciones de una búsqueda pendiente: nombres distintos de la biblioteca que sirven, con cuántas hay. */
function candidatosBusqueda(d) {
  const cuenta = new Map();
  for (const n of S.lib[d.p] || []) if (cumpleFiltro(cardByName(n), d.filtro)) cuenta.set(n, (cuenta.get(n) || 0) + 1);
  return [...cuenta].map(([n, k]) => ({ n, k })).sort((a, b) => a.n.localeCompare(b.n));
}
const quitarPend = id => { S.pend = (S.pend || []).filter(x => x.id !== id); };
/** Cumplir una búsqueda pendiente: nombre elegido, '' = no encontré (se baraja), null = no buscar (no se baraja). */
function cumplirBusqueda(id, nombre) {
  const d = (S.pend || []).find(x => x.id === id);
  if (!d) return push('Buscar', 'err', [F('err', 'Esa búsqueda ya se resolvió', '701.23a')]);
  if (nombre === null) {
    quitarPend(id);
    return push(`${d.fuente}: no buscas`, 'ok', [F('ok', 'Decidiste no buscar: el «puedes» lo permite, y como no buscaste tampoco barajas', '603.5')]);
  }
  if (!nombre) { quitarPend(id); return barajarBiblioteca(d.p); }
  if (!cumpleFiltro(cardByName(nombre), d.filtro)) return push(`Buscar ${nombre}`, 'err', [F('err', `${nombre} no es una carta ${filtroEnEspanol(d.filtro)}`, '701.23a')]);
  quitarPend(id);
  return buscarEnBiblioteca(d.p, S.lib[d.p].indexOf(nombre), d.destino);
}
/** Cumplir un adivinar pendiente: lista [{ nombre, destino: 'arriba'|'fondo' }]. */
function cumplirAdivinar(id, lista) {
  const d = (S.pend || []).find(x => x.id === id);
  if (!d) return push('Adivinar', 'err', [F('err', 'Ese adivinar ya se resolvió', '701.22a')]);
  const e = decidirArriba(d.p, lista, 'adivinar');
  if (e.lvl !== 'err') quitarPend(id);
  return e;
}
/** La siguiente decisión que espera a un jugador (o null): { clave, tipo, ... }. */
function siguienteDecision() {
  for (const p of ['you', 'opp']) {
    for (const q of S.bf[p] || []) {
      if (q.imprintPend) return { clave: 'imp' + q.id, tipo: 'impronta', q };
      if (faltaTipo(q)) return { clave: 'tipo' + q.id, tipo: 'tipo', q };
    }
  }
  const d = (S.pend || [])[0];
  return d ? { clave: 'pend' + d.id, tipo: d.tipo, d } : null;
}
