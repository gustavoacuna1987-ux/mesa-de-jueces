/* =========================================================================
   DINÁMICAS DE CARTAS QUE PIDEN DECISIONES
   - Impronta (Ugin's Labyrinth…): al entrar, elegir qué carta de la mano exiliar.
   - Maná condicional: «Add {C}. If a card is exiled with this land, add {C}{C} instead.»
   - Rebajas de coste: «Colorless spells you cast cost {2} less to cast.» (Ugin, the Ineffable)
   - Maná con condición: «Spend this mana only to…» (Eldrazi Temple, Shrine…) va aparte en la reserva (CR 106.6);
     «Activate only if you control N or more…» (CR 602.5b) y disparos con «if you control…» (CR 603.4).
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
  if (cumpleSiIntermedio(o.ctrl, ef) === false)
    return [F('note', `Al resolverse ya no se cumple su condición (${faltaSiIntermedio(ef)}): no hace nada`, '603.4')];
  if (o.kind === 'ability' && RE_DOBLAR_PERM.test(ef)) return doblarContadores(o);
  if (o.kind === 'ability' && RE_DOBLAR_JUGADOR.test(ef)) return doblarContJug(o);   // mesa-estado.js
  if (o.kind === 'ability' && o.lealtad) { const mana = manaDeLealtad(o); if (mana) return mana; }
  if ((m = ef.match(RE_IMPRONTA))) return resolverImpronta(o, m);
  if (RE_DEVOLVER_IMPRONTA.test(ef)) return devolverImpronta(o);
  if ((m = ef.match(RE_ADIVINAR))) return resolverAdivinar(o, +m[1]);
  if ((m = ef.match(RE_BUSCAR_ARRIBA))) {
    if (!hayBiblioteca(o.ctrl)) return [F('note', 'Sin partida en curso no hay biblioteca: busca y apúntalo a mano', '701.23a')];
    decisionPendiente(o, { tipo: 'buscar', filtro: m[2].trim(), min: m[3] ? +m[3] : 0, destino: 'arriba', puedes: !!m[1] });
    return [F('warn', `Buscas una carta ${filtroEnEspanol(m[2].trim())}${m[3] ? ` de valor de maná ${m[3]} o más` : ''}: se baraja y queda arriba de tu biblioteca`, '701.23a')];
  }
  if ((m = ef.match(RE_BUSCAR_VARIAS))) return resolverBuscarVarias(o, m);
  if ((m = ef.match(RE_BUSCAR))) return resolverBuscar(o, m);
  if (o.kind === 'ability' && RE_EQUIPAR.test(ef)) return resolverEquipar(o);
  if (RE_CONTADORES.test(ef)) {
    decisionPendiente(o, { tipo: 'contadores' });
    return [F('warn', 'Quitas todos los contadores de hasta un permanente u oponente: di cuántos quitaste', '122.1',
      'Playmat no lleva todos los contadores: si era un planeswalker, ajusta también su lealtad.')];
  }
  return null;
}
/** Maná que da una habilidad «Add {C}. If a card is exiled with this land, add {C}{C} instead.» con carta exiliada. */
function manaConImpronta(q, efecto) {
  const m = String(efecto || '').match(RE_MANA_IMPRONTA);
  if (!m || !cartaImpronta(q)) return null;
  return m[1].replace(/\{(\d+)\}/g, (_, n) => 'C'.repeat(+n)).replace(/[{}]/g, '');
}

/* ---------- rebajas de coste (CR 601.2f) ---------- */
const RE_REBAJA = /^(.*?)\bspells? (you cast )?(each turn )?(of the chosen type )?(with mana value (\d+) or greater )?costs? \{(\d+)\} less to cast\.?$/i;
const RE_REBAJA_CEMENTERIO = /^this spell costs \{1\} less to cast for each card type among cards in your graveyard\.?$/i;
const TIPOS_DE_CARTA = ['artifact', 'battle', 'creature', 'enchantment', 'instant', 'kindred', 'land', 'planeswalker', 'sorcery'];
/** Clave del turno en curso (para «each turn» y «this turn»). */
const claveTurno = () => `${S.turn}|${S.active}`;
/** Hechizos que p lanzó en este turno (nombres), según lo anotado al lanzar. */
const lanzadosEsteTurno = p => (S.lanzados || []).filter(x => x.k === claveTurno() && x.p === p).map(x => x.n);
/** Tipos de carta distintos entre las cartas del cementerio de p (Emrakul, the Promised End). */
function tiposEnCementerio(p) {
  const t = new Set();
  for (const n of S.gy[p] || []) {
    const tl = norm(fullTypes(cardByName(n) || { tl: '' })).replace('tribal', 'kindred');
    for (const k of TIPOS_DE_CARTA) if (tl.includes(k)) t.add(k);
  }
  return [...t];
}

/** Qué rebaja el coste de esta carta para p: [{ fuente, n, texto }] (CR 601.2f). */
function rebajasDeCoste(p, card) {
  const out = [];
  if (!card || isType(card, 'land')) return out;
  const palabrasOk = f => f.split(/\s+/).filter(Boolean).every(w => descriptorMatches(card, w));
  for (const q of [...S.bf.you, ...S.bf.opp]) {
    if (!q.card) continue;
    for (const par of paragraphs(q.card)) {
      const m = par.trim().match(RE_REBAJA);
      if (!m) continue;
      let filtro = m[1].trim();
      if (/\b(opponents?|that|this)\b/i.test(filtro)) continue;            // variantes que aún no se leen
      if (m[2] && q.ctrl !== p) continue;                                   // «you cast»: solo los de su controlador
      if (!m[2] && /\byou\b/i.test(filtro)) continue;
      const primero = /^the first\b/i.test(filtro);
      filtro = filtro.replace(/^the first\s+/i, '');
      if (primero && !m[3]) continue;
      if (!palabrasOk(filtro)) continue;
      if (m[4] && (!q.tipo || !descriptorMatches(card, q.tipo))) continue;   // «of the chosen type»
      if (m[6] && (card.cmc || 0) < +m[6]) continue;                       // «with mana value N or greater»
      if (primero && lanzadosEsteTurno(p).some(n => { const c = cardByName(n); return c && filtro.split(/\s+/).every(w => descriptorMatches(c, w)); })) continue;
      out.push({ fuente: q.name, n: +m[7], texto: par.trim() });
    }
  }
  // la propia carta: «This spell costs {1} less to cast for each card type among cards in your graveyard»
  if (paragraphs(card).some(t => RE_REBAJA_CEMENTERIO.test(t.trim()))) {
    const tipos = tiposEnCementerio(p);
    if (tipos.length) out.push({ fuente: `${card.n} (${tipos.length} tipo${tipos.length === 1 ? '' : 's'} en tu cementerio)`, n: tipos.length, texto: 'This spell costs {1} less…' });
  }
  // «The next spell you cast this turn costs {1} less…» (Mutated Cultist)
  const sig = S.rebajaSig;
  if (sig && sig.p === p && sig.k === claveTurno() && sig.n > 0) out.push({ fuente: sig.fuente, n: sig.n, texto: 'The next spell you cast this turn…' });
  return out;
}
/** Al lanzar: anotar el hechizo del turno y gastar «el próximo hechizo cuesta menos». */
function registrarLanzamiento(p, card) {
  const k = claveTurno();
  S.lanzados = (S.lanzados || []).filter(x => x.k === k);
  S.lanzados.push({ k, p, n: card.n });
  if (S.rebajaSig && S.rebajaSig.p === p) S.rebajaSig = null;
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
function rebajaAplicable(p, card, extra = 0, fijadas = null, coste = card && card.mc) {
  const rebajas = fijadas || rebajasDeCoste(p, card);
  const total = rebajas.reduce((s, r) => s + r.n, 0);
  return { rebajas, total, efectiva: Math.min(total, genericoDe(coste) + extra) };
}
/** Anota las rebajas en la entrada del registro y devuelve el genérico extra ya rebajado (puede ser negativo). */
function anotarRebajas(p, card, extra, e, coste = card.mc) {
  if (!e || e.lvl === 'err') return extra;
  const enPila = e.spellId && S.stack.find(o => o.id === e.spellId);
  const { rebajas, total, efectiva } = rebajaAplicable(p, card, extra, enPila && enPila.rebajas, coste);
  if (!rebajas.length) return extra;
  const quien = rebajas.map(r => `${r.fuente} (−{${r.n}})`).join(', ');
  const gen = genericoDe(coste), deLaCarta = Math.min(efectiva, gen), deExtra = extra - (efectiva - deLaCarta);
  const paga = costeRebajado(coste, deLaCarta) + (deExtra > 0 ? ` + {${deExtra}}` : '');
  e.findings.push(F('ok', `Cuesta {${total}} menos por ${quien}: pagas ${paga} en vez de ${coste}${extra ? ` + {${extra}}` : ''}`, '601.2f',
    'La rebaja se aplica al calcular el coste total, antes de pagar. Solo baja la parte genérica (el número): nunca los símbolos de color ni {C}.'));
  if (efectiva < total) e.findings.push(F('note', `La rebaja sobra en {${total - efectiva}}: el coste no puede bajar de {0} ni tocar los símbolos de color`, '601.2f'));
  return extra - efectiva;
}
/** Texto corto para la opción «Lanzar»: «Cuesta {C} (Ugin, the Ineffable −{2})». */
function textoRebaja(p, card, coste = card.mc) {
  const { rebajas, efectiva } = rebajaAplicable(p, card, 0, null, coste);
  if (!rebajas.length || !efectiva) return '';
  return `Cuesta ${costeRebajado(coste, efectiva)} en vez de ${coste}: ${rebajas.map(r => `${r.fuente} −{${r.n}}`).join(', ')} (CR 601.2f)`;
}

/* ---------- al entrar: girada y «as this enters, choose a creature type» (CR 614.1c, 614.12) ---------- */
const RE_ENTRA_GIRADA = /^this \w+ enters tapped\.?$/i;
const RE_NO_SE_ENDEREZA = /^this \w+ doesn't untap during (?:your|its controller's) untap step\.?$/i;
/** ¿Se queda girado en el paso de enderezar? (Basalt Monolith, CR 502.3) */
const noSeEndereza = q => !!q && !caracteristicas(q).anula && paragraphs(q.card).some(t => RE_NO_SE_ENDEREZA.test(t.trim()));
const RE_ELEGIR_TIPO = /^as this \w+ enters, choose a creature type\.?$/i;
const entraGirada = card => !!card && paragraphs(card).some(t => RE_ENTRA_GIRADA.test(t.trim()) || norm(t.trim()) === norm(`${card.n.split(',')[0]} enters tapped.`));   // «Timeless Lotus enters tapped.»
const pideTipo = card => !!card && paragraphs(card).some(t => RE_ELEGIR_TIPO.test(t.trim()));
const faltaTipo = q => !!q && !q.tipo && pideTipo(q.card);
/** Lo que pasa al entrar un permanente, antes de cualquier disparo. Devuelve hallazgos para el registro. */
function alEntrar(q) {
  const f = [];
  if (q && entraGirada(q.card)) { q.tapped = true; f.push(F('ok', `${q.name} entra girada`, '614.1c', 'Es un efecto de reemplazo: entra así, no se gira después.')); }
  if (q && pideTipo(q.card)) f.push(F('warn', `Al entrar eliges un tipo de criatura para ${q.name}`, '614.12', 'Se elige mientras entra: no usa la pila y nadie puede responder antes.'));
  f.push(...contadoresIniciales(q));
  f.push(...contadoresPorPalacio(q));   // Opal Palace
  if (typeof contadoresPorKicker === 'function') f.push(...contadoresPorKicker(q));   // multikicker (lanzar.js)
  if (typeof contadoresAlEntrar === 'function') f.push(...contadoresAlEntrar(q));   // Tendo Ice Bridge (lanzar.js)
  if (typeof contadoresPorExilio === 'function') f.push(...contadoresPorExilio(q));   // Ulamog, the Defiler (cascada.js)
  if (typeof contadoresPorSed === 'function') f.push(...contadoresPorSed(q));   // sed de sangre (lanzar.js)
  if (typeof dispararEvocar === 'function') f.push(...dispararEvocar(q));   // evocar (lanzar.js)
  if (q && esAura(q) && !q.adj) f.push(F('warn', `Al entrar eliges a qué se une ${q.name}`, '303.4a', 'Un aura siempre está unida a algo; si no hay nada que pueda encantar, va al cementerio (CR 704.5m).'));
  if (typeof avisoAlEntrar === 'function') f.push(...avisoAlEntrar(q));   // lo que no aplica solo (cobertura.js)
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
const RE_BUSCAR_ARRIBA = /(you may )?search your library for an? ([\w -]+?) card(?: with mana value (\d+) or greater)?, reveal it, then shuffle and put that card on top/i;
const RE_CONTADORES = /remove all counters from up to one target permanent or opponent\. the next spell you cast this turn costs \{1\} less to cast for each counter removed/i;
const RE_BUSCAR = /(you may )?search your library for an? ([\w ,-]+?) card, (?:reveal it, )?put (?:that card|it) (onto the battlefield( tapped)?|into your hand)/i;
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
const FILTRO_ES = { 'colorless nonland': 'incoloras que no son tierra', 'colorless creature card': 'de criatura incolora', 'basic land': 'de tierra básica', land: 'de tierra', creature: 'de criatura', artifact: 'de artefacto', 'colorless creature': 'de criatura incolora', 'eldrazi creature': 'de criatura Eldrazi' };
const TIERRA_ES = { plains: 'Llanura', island: 'Isla', swamp: 'Pantano', mountain: 'Montaña', forest: 'Bosque' };
/** «Swamp or Mountain» → «Pantano o Montaña»; «basic Forest, Plains, or Island» → «básica Bosque, Llanura o Isla». */
function filtroEnEspanol(f) {
  const t = String(f || '');
  if (FILTRO_ES[t.toLowerCase()]) return FILTRO_ES[t.toLowerCase()];
  const alt = alternativasFiltro(t);
  if (alt.length < 2) return t;
  const nombre = ws => ws.map(w => TIERRA_ES[w] || (w === 'basic' ? 'básica' : w)).join(' ');
  const comun = alt[0].filter(w => alt.every(a => a.includes(w)));
  const solas = alt.map(a => nombre(a.filter(w => !comun.includes(w))));
  return `${comun.length ? nombre(comun) + ' ' : ''}${solas.slice(0, -1).join(', ')} o ${solas[solas.length - 1]}`;
}
/**
 * Un filtro con «o» se lee como alternativas (CR 701.23a: basta con una):
 * «Swamp or Mountain» → [[swamp], [mountain]]; «basic Forest, Plains, or Island» → [[basic, forest], [basic, plains], [basic, island]].
 */
function alternativasFiltro(filtro) {
  const partes = String(filtro || '').toLowerCase().split(/,\s*(?:or\s+)?|\s+or\s+/).map(s => s.trim()).filter(Boolean);
  if (partes.length < 2) return [partes.join(' ').split(/\s+/).filter(Boolean)];
  const primera = partes[0].split(/\s+/), prefijo = partes.slice(1).every(p => !p.includes(' ')) ? primera.slice(0, -1) : [];
  return partes.map((p, i) => [...prefijo, ...(i === 0 && prefijo.length ? primera.slice(-1) : p.split(/\s+/))]);
}
/** ¿La carta cumple el filtro de búsqueda («basic land», «Eldrazi creature», «Swamp or Mountain»)? */
const cumpleFiltro = (card, filtro, min = 0) => !!card && (card.cmc || 0) >= min && alternativasFiltro(filtro).some(ws => ws.every(w => descriptorMatches(card, w)));
/** Opciones de una búsqueda pendiente: nombres distintos de la biblioteca que sirven, con cuántas hay. */
function candidatosBusqueda(d) {
  const cuenta = new Map();
  for (const n of S.lib[d.p] || []) if (cumpleFiltro(cardByName(n), d.filtro, d.min)) cuenta.set(n, (cuenta.get(n) || 0) + 1);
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
  if (!cumpleFiltro(cardByName(nombre), d.filtro, d.min)) return push(`Buscar ${nombre}`, 'err', [F('err', `${nombre} no es una carta ${filtroEnEspanol(d.filtro)}`, '701.23a')]);
  quitarPend(id);
  return buscarEnBiblioteca(d.p, S.lib[d.p].indexOf(nombre), d.destino);
}
/* ---------- buscar varias, exiliarlas y lanzarlas gratis (Ugin, Eye of the Storms −11) ---------- */
const RE_BUSCAR_VARIAS = /search your library for any number of ([\w -]+?) cards, exile them, then shuffle\.(\s*until end of turn, you may cast (?:those cards|them) without paying their mana costs)?/i;
function resolverBuscarVarias(o, m) {
  if (!hayBiblioteca(o.ctrl)) return [F('note', 'Sin partida en curso no hay biblioteca: busca, exilia y lanza a mano', '701.23a')];
  const gratis = !!m[2];
  decisionPendiente(o, { tipo: 'buscarVarias', filtro: m[1].trim(), gratis });
  const f = [F('warn', `Buscas todas las cartas ${filtroEnEspanol(m[1].trim())} que quieras: se exilian y se baraja la biblioteca`, '701.23a')];
  if (gratis) f.push(F('note', 'Hasta el fin del turno puedes lanzarlas desde el exilio sin pagar su coste de maná', '118.9'));
  return f;
}
/** Cumplir «buscar varias»: lista de nombres (puede ir vacía: igual se baraja, CR 701.23b). */
function cumplirBuscarVarias(id, nombres) {
  const d = (S.pend || []).find(x => x.id === id);
  if (!d) return push('Buscar', 'err', [F('err', 'Esa búsqueda ya se resolvió', '701.23a')]);
  const lib = S.lib[d.p].slice(), elegidas = [];
  for (const n of nombres || []) {
    const i = lib.findIndex(x => norm(x) === norm(n));
    if (i < 0) return push(`Buscar ${n}`, 'err', [F('err', `No queda otra ${n} en tu biblioteca`, '701.23a')]);
    if (!cumpleFiltro(cardByName(lib[i]), d.filtro)) return push(`Buscar ${n}`, 'err', [F('err', `${lib[i]} no es una carta ${filtroEnEspanol(d.filtro)}`, '701.23a')]);
    elegidas.push(lib.splice(i, 1)[0]);
  }
  quitarPend(id);
  S.lib[d.p] = lib;
  S.ex[d.p].push(...elegidas);
  barajarLista(S.lib[d.p]);
  const f = [F('ok', elegidas.length ? `Exilias ${elegidas.length}: ${elegidas.join(', ')}` : 'No exilias ninguna', '701.23a',
    elegidas.length ? 'Al buscar se miran todas las cartas de la biblioteca.' : 'No estás obligado a encontrar las cartas aunque estén (CR 701.23b).'),
    F('ok', 'Barajas la biblioteca', '701.24a')];
  if (d.gratis && elegidas.length) {
    S.gratis = S.gratis || [];
    for (const n of elegidas) S.gratis.push({ n, p: d.p, turno: S.turn, fuente: d.fuente });
    f.push(F('note', `Hasta el fin del turno puedes lanzarlas desde el exilio sin pagar su coste de maná (permiso de ${d.fuente})`, '118.9'),
      F('note', 'Se respeta el momento: criaturas y conjuros solo en tu fase principal con la pila vacía. Si un hechizo dispara algo al lanzarse, resuélvelo antes de lanzar el siguiente', '117.1a'));
  }
  return push(`${d.fuente}: ${elegidas.length ? `exilias ${elegidas.length} carta${elegidas.length === 1 ? '' : 's'}` : 'no exilias ninguna'}`, 'ok', f);
}
/** Cartas que p puede lanzar gratis desde el exilio este turno (una por cada permiso que siga en el exilio). */
function gratisDisponibles(p) {
  const quedan = (S.ex[p] || []).slice();
  return (S.gratis || []).filter(g => {
    if (g.p !== p || g.turno !== S.turn) return false;
    const i = quedan.findIndex(x => norm(x) === norm(g.n));
    if (i < 0) return false;
    quedan.splice(i, 1);
    return true;
  });
}
/** Lanzar una carta exiliada con permiso «sin pagar su coste de maná» (CR 601.3, 118.9). */
function lanzarGratis(p, nombre) {
  const g = gratisDisponibles(p).find(x => norm(x.n) === norm(nombre));
  if (!g) return push(`Lanzar ${nombre} desde el exilio`, 'err', [F('err', 'No tienes permiso para lanzar esa carta desde el exilio en este turno', '601.3',
    'Solo se puede lanzar un hechizo si una regla o un efecto lo permite; el permiso de «hasta el fin del turno» se acaba en la limpieza (CR 514.2).')]);
  const card = cardByName(nombre);
  const e = actCast(p, nombre, { desde: 'ex', gratis: true });
  if (e.lvl === 'err') return e;
  S.gratis.splice(S.gratis.indexOf(g), 1);
  const extra = [F('ok', `Lanzas ${nombre} desde el exilio sin pagar su coste de maná (permiso de ${g.fuente})`, '118.9', 'Lanzarla así no cambia su valor de maná (CR 118.9c).')];
  if (card && /\{X\}/.test(card.mc || '')) extra.push(F('note', 'Su X vale 0, porque no pagas su coste de maná', '107.3b'));
  e.findings.unshift(...extra);
  e.text = `${quien(p, 'Lanzas', 'lanza')} ${nombre} desde el exilio, gratis`;
  e.lvl = worst(e.findings);
  return e;
}
/** En la limpieza terminan los permisos «hasta el fin del turno» (CR 514.2). */
function terminarGratis() {
  const vivos = ['you', 'opp'].flatMap(p => gratisDisponibles(p));
  const habia = (S.gratis || []).length;
  S.gratis = [];
  if (!habia) return null;
  return vivos.length ? F('note', `Termina el permiso para lanzar gratis: ${vivos.map(g => g.n).join(', ')} queda${vivos.length === 1 ? '' : 'n'} en el exilio`, '514.2') : null;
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
  const ley = leyendasRepetidas();
  if (ley) return { clave: 'ley' + ley.qs.map(q => q.id).join('-'), tipo: 'leyenda', ...ley };
  for (const p of ['you', 'opp']) {
    for (const q of S.bf[p] || []) {
      if (q.imprintPend) return { clave: 'imp' + q.id, tipo: 'impronta', q };
      if (faltaTipo(q)) return { clave: 'tipo' + q.id, tipo: 'tipo', q };
      if (esAura(q) && !q.adj && !q.unirNo) return { clave: 'unir' + q.id, tipo: 'unir', q };
    }
  }
  for (const o of S.stack.slice().reverse()) {
    if (typeof faltanModos === 'function' && faltanModos(o)) return { clave: 'mod' + o.id, tipo: 'modos', o };   // lanzar.js (CR 601.2b)
    if (typeof faltanObjetivos === 'function' && faltanObjetivos(o)) return { clave: 'obj' + o.id, tipo: 'objetivos', o };   // gramatica.js
  }
  const d = (S.pend || [])[0];
  return d ? { clave: 'pend' + d.id, tipo: d.tipo, d } : null;
}

/* ---------- «When you cast this spell» (CR 603.2: la fuente es el hechizo en la pila) ---------- */
function dispararAlLanzar(p, card, spellId) {
  if (!S.autoTriggers || !card) return 0;
  const clausulas = triggerClauses(card).filter(t => /^when you cast this spell(?: and whenever this \w+ attacks)?$/i.test(t.cond.trim()));   // Titans' Vanguard: las dos
  let n = 0;
  const hechizo = S.stack.find(o => o.id === spellId);
  for (const cl of clausulas) {
    let efecto = cl.effect;
    const ck = typeof condicionKicker === 'function' ? condicionKicker(efecto) : null;   // lanzar.js (CR 603.4)
    if (ck) {
      const lanzado = S.log.slice().reverse().find(e => e.spellId === spellId);
      if (!kickerPagado(hechizo && hechizo.kicker, ck.coste)) {
        if (lanzado) lanzado.findings.push(F('note', `No pagaste ${ck.coste ? `el kicker ${ck.coste}` : 'el kicker'}: no se dispara «${ck.resto}»`, '603.4', 'Es una condición «si» intermedia: si no se cumple al lanzar, el disparo ni siquiera va a la pila.'));
        continue;
      }
      efecto = ck.resto;
    }
    const eff = analyseEffect(efecto);
    const amp = extraTriggers({}, { id: spellId, card, ctrl: p, name: card.n, esHechizo: true });
    for (let i = 0; i <= amp.extra; i++) {
      S.stack.push({ id: uid++, kind: 'trigger', name: `${card.n} — al lanzarlo`, card, ctrl: p, targets: '', effect: efecto,
        optional: eff.optional, cost: eff.cost, pay: true, copy: eff.copy, copyAbil: eff.copyAbil, causeId: spellId, srcPerm: null, auto: true });
      const f = [F('note', 'Se dispara al lanzar el hechizo: va a la pila encima de él y se resuelve antes', '603.3',
        'Aunque contrarresten el hechizo, este disparo se resuelve igual.')];
      if (i) f.push(F('note', `Disparo adicional por ${amp.why.join(', ')}`, '603.2d'));
      if (eff.optional) f.push(F('warn', 'Es un «puedes»: la decisión se toma al resolver', '603.5'));
      push(`⚡ Disparo: ${card.n} — al lanzarlo`, 'note', f);
      n++;
    }
  }
  if (n) S.passes = 0;
  return n;
}
/** Mutated Cultist: cuántos contadores se quitaron → el próximo hechizo de este turno cuesta eso menos. */
function cumplirContadores(id, n) {
  const d = (S.pend || []).find(x => x.id === id);
  if (!d) return push('Contadores', 'err', [F('err', 'Esa decisión ya se resolvió', '122.1')]);
  n = Math.max(0, Math.floor(+n || 0));
  quitarPend(id);
  if (!n) return push(`${d.fuente}: no quitaste contadores`, 'ok', [F('ok', 'Sin contadores quitados no hay rebaja', '601.2f')]);
  S.rebajaSig = { p: d.p, n, k: claveTurno(), fuente: d.fuente };
  return push(`${d.fuente}: quitaste ${n} contador${n === 1 ? '' : 'es'}`, 'ok', [
    F('ok', `Tu próximo hechizo de este turno cuesta {${n}} menos`, '601.2f', 'Solo baja la parte genérica del coste. Si no lanzas otro hechizo este turno, se pierde.')]);
}

/* ---------- maná con condición (CR 106.6) y habilidades con requisito (CR 602.5b) ---------- */
const RE_GASTO = /\s*Spend this mana only (?:to|on) ([^.]+)\./i;
const RE_ACTIVAR_SI = /\s*Activate only if you control (\w+) or more (lands?|artifacts?|creatures?|enchantments?)\./i;
const RE_SI_CONTROLAS = /^if you control (\w+) or more (lands?|artifacts?|creatures?|enchantments?), /i;
const NUM_EN = { one: 1, two: 2, three: 3, four: 4, five: 5, six: 6, seven: 7, eight: 8, nine: 9, ten: 10 };
const TIPO_ES = { land: 'tierras', artifact: 'artefactos', creature: 'criaturas', enchantment: 'encantamientos' };
const numeroEn = w => (/^\d+$/.test(w) ? +w : NUM_EN[String(w).toLowerCase()] || 0);
const tipoSingular = t => t.toLowerCase().replace(/s$/, '');
const cuantosControla = (p, tipo) => (S.bf[p] || []).filter(q => tipoVivo(q, tipo)).length;

/** La condición de gasto de una habilidad de maná («cast colorless spells»…) o null. */
const condicionDeGasto = efecto => { const m = String(efecto || '').match(RE_GASTO); return m ? m[1].trim() : null; };
/** El efecto sin las oraciones de condición (para leer qué hace). */
const efectoSinCondiciones = efecto => String(efecto || '').replace(RE_GASTO, '').replace(RE_ACTIVAR_SI, '').trim();

/** «Activate only if you control seven or more lands»: el hallazgo de error si no se cumple, o null. */
function faltaRequisito(p, h) {
  const m = String((h && h.efecto) || '').match(RE_ACTIVAR_SI);
  if (!m) return null;
  const n = numeroEn(m[1]), tipo = tipoSingular(m[2]), hay = cuantosControla(p, tipo);
  if (hay >= n) return null;
  return F('err', `Solo se puede activar si controlas ${n} o más ${TIPO_ES[tipo] || m[2]} (tienes ${hay})`, '602.5b',
    'Es una restricción de la habilidad: mientras no se cumpla, no se puede activar.');
}

/** «Activate only if an opponent controls four or more lands» (Tectonic Edge): aviso si en la mesa no se ven. */
function faltaRequisitoRival(p, h) {
  const m = String((h && h.efecto) || '').match(/Activate only if an opponent controls (\w+) or more (lands?|artifacts?|creatures?|enchantments?)\./i);
  if (!m) return null;
  const n = numeroEn(m[1]), tipo = tipoSingular(m[2]), hay = cuantosControla(OPP(p), tipo);
  return hay >= n ? null : F('warn', `Solo se puede activar si un oponente controla ${n} o más ${TIPO_ES[tipo] || m[2]} (en la mesa tiene ${hay}): confírmalo`, '602.5b');
}

/* ---------- maná que hace algo cuando se gasta: Path of Ancestry y Opal Palace (CR 106.6) ---------- */
const RE_MARCA_ADIVINAR = /when that mana is spent to cast a creature spell that shares a creature type with your commander, scry (\d+)/i;
const RE_MARCA_COMANDANTE = /if you spend this mana to cast your commander, it enters with a number of additional \+1\/\+1 counters/i;
/** Al agregar ese maná se anota de dónde salió; va en la reserva normal. */
function marcarMana(p, q, h, mana, e) {
  const adiv = String(h.efecto).match(RE_MARCA_ADIVINAR), cmd = RE_MARCA_COMANDANTE.test(h.efecto);
  if (!adiv && !cmd) return;
  S.marcas = S.marcas || { you: [], opp: [] };
  for (const m of mana) (S.marcas[p] = S.marcas[p] || []).push({ m, tipo: adiv ? 'adivinar' : 'comandante', n: adiv ? +adiv[1] : 0, fuente: q ? q.name : '' });
  e.findings.push(F('note', adiv ? `Si lo gastas en una criatura que comparte tipo con tu comandante, adivinas ${adiv[1]}` : 'Si lo gastas en tu comandante, entra con contadores +1/+1', '106.6'));
}
function marcaSirve(p, r, card) {
  const cmd = cardByName(S.commander[p]);
  if (!card || !cmd) return false;
  if (r.tipo === 'comandante') return norm(cmd.n) === norm(card.n);
  if (!isType(card, 'creature')) return false;
  return has(card, 'changeling') || has(cmd, 'changeling') || subtiposDe(card).some(s => subtiposDe(cmd).some(x => norm(x) === norm(s)));
}
const marcasUtiles = (p, card) => ((S.marcas && S.marcas[p]) || []).filter(r => marcaSirve(p, r, card));
/** Al pagar: cuáles de esos manás se gastaron (los que sirven se cuentan primero) y qué provocan. */
function gastarMarcas(p, card, antes, despues, e, uso) {
  const lista = (S.marcas && S.marcas[p]) || [];
  if (!lista.length) return;
  const a = contarSimbolos(antes), d = contarSimbolos(despues), quedan = [], usadas = [];
  for (const c of 'WUBRGC') {
    let gasto = (a[c] || 0) - (d[c] || 0), sinMarca = Math.max(0, (a[c] || 0) - lista.filter(r => r.m === c).length);
    const sirve = r => uso === 'hechizo' && marcaSirve(p, r, card);
    for (const r of lista.filter(x => x.m === c).sort((x, y) => sirve(y) - sirve(x))) {
      if (gasto > 0 && sirve(r)) { gasto--; usadas.push(r); }
      else if (gasto > sinMarca) gasto--;
      else quedan.push(r);
    }
  }
  S.marcas[p] = quedan;
  for (const r of usadas) {
    const enPila = e && S.stack.find(o => o.id === e.spellId);
    if (r.tipo === 'comandante') { if (enPila) enPila.contadoresCmd = r.fuente; e.findings.push(F('ok', `Gastas maná de ${r.fuente} en tu comandante: entrará con contadores +1/+1`, '106.6')); continue; }
    S.stack.push({ id: uid++, kind: 'trigger', name: `${r.fuente} — al gastar su maná`, card: cardByName(r.fuente), ctrl: p, targets: '', effect: `Scry ${r.n}.`, optional: false, cost: '', pay: true, auto: true });
    push(`⚡ Disparo: ${r.fuente} — adivinar ${r.n}`, 'note', [F('note', `Gastaste su maná en ${card.n}, que comparte tipo con tu comandante`, '603.2', 'Va a la pila encima del hechizo: se resuelve antes.')]);
    S.passes = 0;
  }
}
/** Opal Palace: el comandante entra con un contador +1/+1 por cada vez que se lanzó desde la zona de mando. */
function contadoresPorPalacio(q) {
  const n = q && q.contadoresCmd ? S.cmdCast[q.ctrl] || 0 : 0;
  if (!n) return [];
  fijarContador(q, '+1/+1', (contadoresDe(q)['+1/+1'] || 0) + n);
  return [F('ok', `${q.contadoresCmd}: ${q.name} entra con ${n} contador${n === 1 ? '' : 'es'} +1/+1 (veces que se lanzó desde la zona de mando)`, '614.1c')];
}

/* ---------- regla de leyendas (CR 704.5j) ---------- */
/** Dos o más legendarios con el mismo nombre de un jugador: { p, nombre, qs } o null. */
function leyendasRepetidas() {
  for (const p of ['you', 'opp']) {
    const por = new Map();
    for (const q of S.bf[p] || []) if (q.card && isType(q.card, 'legendary')) por.set(norm(q.card.n), [...(por.get(norm(q.card.n)) || []), q]);
    for (const qs of por.values()) if (qs.length > 1) return { p, nombre: qs[0].card.n, qs };
  }
  return null;
}
/** Te quedas con uno; los demás van al cementerio (no es sacrificar ni destruir). */
function cumplirLeyenda(id) {
  const q = buscarPerm(id);
  if (!q) return null;
  const otros = S.bf[q.ctrl].filter(x => x !== q && x.card && norm(x.card.n) === norm(q.card.n));
  const e = push(`Regla de leyendas: ${quien(q.ctrl, 'conservas', 'conserva')} ${q.name}`, 'ok', [F('ok', `${otros.map(x => x.name).join(', ')} va al cementerio`, '704.5j', 'Con dos legendarios del mismo nombre eliges uno. No se sacrifica ni se destruye: indestructible no lo salva. No usa la pila.')]);
  e.destacar = true;
  otros.forEach(x => moverPermanente(x.id, 'gy'));
  return e;
}

/** Cómo se dice la condición en la mesa, corto: «Eldrazi incoloros», «criaturas Elf»… */
function condicionCorta(r) {
  const c = String(r.cond || '').toLowerCase();
  if (/colorless eldrazi/.test(c)) return 'Eldrazi incoloros';
  if (/colorless spells?/.test(c)) return 'hechizos incoloros';
  if (/devoid/.test(c)) return 'hechizos con vacío';
  if (/chosen type/.test(c)) return r.tipo ? `criaturas ${r.tipo}` : 'el tipo elegido';
  return 'con condición';
}
/** La condición completa en español. */
function condicionLarga(r) {
  const c = String(r.cond || '').toLowerCase();
  if (/colorless eldrazi/.test(c)) return 'lanzar hechizos Eldrazi incoloros o activar habilidades de Eldrazi incoloros';
  if (/colorless spells?/.test(c)) return 'lanzar hechizos incoloros';
  if (/devoid/.test(c)) return 'lanzar hechizos con vacío (devoid)';
  if (/chosen type/.test(c)) return `lanzar hechizos de criatura ${r.tipo || 'del tipo elegido'}${/activate an ability/.test(c) ? ' o activar habilidades de criaturas de ese tipo' : ''}`;
  return `«${r.cond}»`;
}
/**
 * ¿Ese maná sirve para esta carta? uso: 'hechizo' (lanzarla) o 'habilidad' (activar una habilidad suya).
 * true / false; null si no entiendo la condición (se deja usar y se avisa).
 */
function manaSirve(r, card, uso = 'hechizo') {
  if (!card) return false;
  const c = String(r.cond || '').toLowerCase();
  const incolora = !(card.c || '');
  const esDe = sub => has(card, 'changeling') || subtiposDe(card).some(s => norm(s) === norm(sub));
  if (/colorless eldrazi/.test(c)) return incolora && esDe('Eldrazi') && (uso === 'hechizo' || /activate abilities/.test(c));
  if (/^cast colorless spells?$/.test(c)) return uso === 'hechizo' && incolora;
  if (/spell with devoid/.test(c)) return uso === 'hechizo' && has(card, 'devoid');
  if (/chosen type/.test(c)) {
    if (!r.tipo || !isType(card, 'creature') || !esDe(r.tipo)) return false;
    return uso === 'hechizo' || /activate an ability/.test(c);
  }
  return null;
}
/** El maná con condición de p que sirve para esta carta, como texto de reserva («CC»). */
const manaCondicionadoPara = (p, card, uso = 'hechizo') =>
  ((S.poolR && S.poolR[p]) || []).filter(r => manaSirve(r, card, uso) !== false).map(r => r.m).join('');

/** Al activar una habilidad de maná con «Spend this mana only…»: el maná va a la reserva con condición. */
function agregarManaCondicionado(p, q, h, mana, e) {
  const cond = condicionDeGasto(h.efecto);
  if (!cond || !mana) return false;
  S.poolR = S.poolR || { you: [], opp: [] };
  S.poolR[p] = S.poolR[p] || [];
  const r = { m: mana, cond, tipo: (q && q.tipo) || '', fuente: q ? q.name : '' };
  S.poolR[p].push(r);
  e.findings.push(F('ok', `Se agrega ${mana} con condición: solo sirve para ${condicionLarga(r)}`, '106.6',
    'Va aparte en tu reserva. Al pagar un hechizo que cumple, se usa primero este maná; si no cumple, no se puede usar.'));
  if (/chosen type/i.test(cond) && !r.tipo) e.findings.push(F('warn', `${q ? q.name : 'La tierra'} no tiene tipo elegido: elígelo en la carta`, '614.12'));
  return true;
}

/** Cuenta símbolos de un texto de reserva. */
const contarSimbolos = s => { const m = {}; for (const ch of String(s || '').toUpperCase()) if (/[WUBRGC]/.test(ch)) m[ch] = (m[ch] || 0) + 1; return m; };
/**
 * Paga usando primero el maná con condición que sirve y después la reserva normal.
 * Devuelve { ok, resto, usados: [{ fuente, m }], noSirven: [r], conTodo } sin cambiar nada si !ok.
 */
function pagarConCondiciones(p, mc, extra, card, uso = 'hechizo') {
  const R = (S.poolR && S.poolR[p]) || [];
  const sirven = R.filter(r => manaSirve(r, card, uso) !== false), noSirven = R.filter(r => manaSirve(r, card, uso) === false);
  const N = S.pool[p] || '';
  const total = sirven.map(r => r.m).join('') + N;
  const resto = pagarConReserva(total, mc, extra, preferenciasDePago(p, card, uso, (sirven.map(r => r.m).join('').match(/C/g) || []).length));
  if (resto == null) {
    const conTodo = noSirven.length > 0 && pagarConReserva(R.map(r => r.m).join('') + N, mc, extra) != null;
    return { ok: false, noSirven, conTodo };
  }
  const usado = contarSimbolos(total), quedan = contarSimbolos(resto);
  for (const k of Object.keys(usado)) usado[k] -= quedan[k] || 0;
  const usados = [];
  for (const r of sirven) {
    let nuevo = '', gasto = '';
    for (const ch of r.m) { if (usado[ch] > 0) { usado[ch]--; gasto += ch; } else nuevo += ch; }
    if (gasto) usados.push({ fuente: r.fuente, m: gasto, r });
    r.m = nuevo;
  }
  const normal = contarSimbolos(N);
  for (const k of Object.keys(usado)) normal[k] = (normal[k] || 0) - usado[k];
  S.pool[p] = reservaEnTexto(normal);
  S.poolR[p] = R.filter(r => r.m);
  return { ok: true, resto: S.pool[p], usados, noSirven };
}
/** Texto de la reserva con lo condicionado: «C + CC (solo Eldrazi incoloros)». */
function reservaCompleta(p) {
  const partes = [];
  if (S.pool[p]) partes.push(S.pool[p]);
  for (const r of (S.poolR && S.poolR[p]) || []) partes.push(`${r.m} (solo ${condicionCorta(r)})`);
  return partes.join(' + ');
}
/** Vacía el maná con condición (CR 106.4). Devuelve el hallazgo o null. */
function vaciarManaCondicionado(p) {
  const R = (S.poolR && S.poolR[p]) || [];
  if (!R.length) return null;
  const txt = R.map(r => `${r.m} de ${r.fuente}`).join(', ');
  S.poolR[p] = [];
  return F('note', `Se vacía también el maná con condición (${txt})`, '106.4');
}
/** Quita a mano un maná con condición de la reserva (por si se pagó de otra forma). */
function quitarManaCondicionado(p, i) {
  const R = (S.poolR && S.poolR[p]) || [];
  const r = R[i];
  if (!r) return null;
  R.splice(i, 1);
  return push(`Se quita ${r.m} de ${r.fuente} de la reserva`, 'ok', [F('ok', 'Ajuste manual de la reserva de maná', '106.4')]);
}

/** Disparos con «if you control N or more X,» (cláusula «si» intermedia, CR 603.4): ¿se cumple ahora? */
const RE_SI_CONTROLAS_UNA = /^if you control an? ([\w -]+?), /i;
const VALOR_ES = { power: 'poder', toughness: 'resistencia', 'mana value': 'valor de maná' };
const UNA_ES = { creature: 'una criatura', artifact: 'un artefacto', enchantment: 'un encantamiento', land: 'una tierra', planeswalker: 'un planeswalker' };
/** «if you control a creature with power 4 or greater» → «no controlas una criatura con poder 4 o más». */
function faltaSiIntermedio(efecto) {
  const ef = String(efecto || '').trim();
  let m = ef.match(RE_SI_CONTROLAS);
  if (m) return `no controlas ${numeroEn(m[1])} o más ${TIPO_ES[tipoSingular(m[2])] || m[2]}`;
  m = ef.match(RE_SI_CONTROLAS_UNA);
  if (!m) return `no se cumple «${ef.split(',')[0]}»`;
  const mv = m[1].match(RE_CON_VALOR), desc = (mv ? m[1].replace(mv[0], '') : m[1]).trim().toLowerCase();
  return `no controlas ${UNA_ES[desc] || desc}${mv ? ` con ${VALOR_ES[mv[1]]} ${mv[2]} o ${mv[3] === 'greater' ? 'más' : 'menos'}` : ''}`;
}
function cumpleSiIntermedio(ctrl, efecto) {
  const ef = String(efecto || '').trim();
  let m = ef.match(RE_SI_CONTROLAS);
  if (m) return cuantosControla(ctrl, tipoSingular(m[2])) >= numeroEn(m[1]);
  m = ef.match(RE_SI_CONTROLAS_UNA);   // «if you control a creature with power 4 or greater»
  if (!m) return null;
  let desc = m[1];
  const mv = desc.match(RE_CON_VALOR);
  if (mv) desc = desc.replace(mv[0], '').trim();
  const words = desc.split(/\s+/).filter(Boolean);
  if (!words.length || words.some(w => /^(or|and|with|that|without)$/.test(w))) return null;   // no lo entiendo: no bloquear
  let dudoso = false;
  for (const q of S.bf[ctrl] || []) {
    if (!words.every(w => descriptorVivo(q, w))) continue;
    const ok = mv ? cumpleValor(q, mv) : true;
    if (ok) return true;
    if (ok === null) dudoso = true;
  }
  return dudoso ? null : false;
}
/** Para la hoja de la carta: qué maná con condición usaría al lanzarla (o cuál no le sirve). */
function textoManaCondicionado(p, card) {
  const R = (S.poolR && S.poolR[p]) || [];
  if (!R.length || !card || isType(card, 'land')) return '';
  const llaves = m => m.split('').map(ch => `{${ch}}`).join('');
  const si = R.filter(r => manaSirve(r, card) !== false), no = R.filter(r => manaSirve(r, card) === false);
  if (si.length) return `Usa primero ${si.map(r => `${llaves(r.m)} de ${r.fuente}`).join(' y ')}`;
  return `${no.map(r => `${llaves(r.m)} de ${r.fuente}`).join(' y ')} no ${no.length > 1 ? 'sirven' : 'sirve'} para esta carta`;
}

/* ---------- contadores en los permanentes (CR 122), lealtad (CR 306.5, 606) y doblar (CR 701.10e) ---------- */
const LEALTAD = 'lealtad';
const contadoresDe = q => (q && q.cont) || {};
/** Lealtad de un planeswalker: sus contadores de lealtad (si aún no se anotaron, la impresa). null si no tiene. */
function lealtadDe(q) {
  if (!q) return null;
  if (q.cont && q.cont[LEALTAD] != null) return q.cont[LEALTAD];
  if (!isType(q.card, 'planeswalker')) return null;
  const l = parseInt(q.card && q.card.l, 10);
  return isNaN(l) ? null : l;
}
/** Cambia los contadores de un tipo. Siempre un objeto nuevo: las fotos de probar() comparten el viejo. */
function fijarContador(q, tipo, n) {
  const c = { ...contadoresDe(q) };
  if (tipo === LEALTAD && c[LEALTAD] == null && lealtadDe(q) != null) c[LEALTAD] = lealtadDe(q);
  c[tipo] = Math.max(0, n);
  if (!c[tipo] && tipo !== LEALTAD) delete c[tipo];
  q.cont = c;
  return c[tipo] || 0;
}
const NOMBRE_CONTADOR = t => (t === LEALTAD ? 'lealtad' : t);
/** «lealtad 7 · +1/+1 2» */
function resumenContadores(q) {
  const c = { ...contadoresDe(q) };
  if (c[LEALTAD] == null && lealtadDe(q) != null) c[LEALTAD] = lealtadDe(q);
  return Object.entries(c).filter(([, n]) => n > 0 || false).map(([t, n]) => `${NOMBRE_CONTADOR(t)} ${n}`).join(' · ');
}
/** Al entrar: el planeswalker recibe sus contadores de lealtad (CR 306.5b). */
function contadoresIniciales(q) {
  if (!q || !isType(q.card, 'planeswalker') || (q.cont && q.cont[LEALTAD] != null)) return [];
  const l = lealtadDe(q);
  if (l == null) return [];
  fijarContador(q, LEALTAD, l);
  return [F('ok', `${q.name} entra con ${l} contadores de lealtad`, '306.5b', 'Es un efecto de reemplazo: entra con ellos, no se le ponen después.')];
}
/** Coste de lealtad de una habilidad: +2 → 2, 0 → 0, −11 → −11; null si es X o no es de lealtad. */
function costeLealtad(h) {
  if (!h || h.tipo !== 'loyalty') return null;
  const m = String(h.coste).trim().match(/^([+−\-]?)(\d+)$/);
  if (!m) return null;
  return (m[1] === '−' || m[1] === '-' ? -1 : 1) * +m[2];
}
/** −N exige tener al menos N contadores de lealtad (CR 606.6). */
function faltaLealtad(q, h) {
  const n = costeLealtad(h), l = lealtadDe(q);
  if (n == null || n >= 0 || l == null || l >= -n) return null;
  return F('err', `${q.name} tiene ${l} de lealtad: no alcanza para ${h.coste}`, '606.6', 'Una habilidad con coste de lealtad negativo solo se activa si el permanente tiene al menos esa cantidad de contadores.');
}
/** Paga el coste de lealtad al activar (CR 606.4). Si queda en 0, va al cementerio (CR 704.5i). */
function pagarLealtad(q, h, e) {
  const n = costeLealtad(h), l = lealtadDe(q);
  if (n == null || l == null || !e || e.lvl === 'err') return;
  const nueva = fijarContador(q, LEALTAD, l + n);
  e.findings.push(F('ok', `Pagas ${h.coste}: lealtad de ${q.name} ${l} → ${nueva}`, '606.4', 'El coste se paga al activar: los contadores se ponen o se quitan antes de que la habilidad se resuelva.'));
  if (/^add\b/i.test(h.efecto))
    e.findings.push(F('warn', `Es una habilidad de lealtad, no de maná: usa la pila y con ella ya usaste la habilidad de lealtad de ${q.name} este turno`, '605.1a',
      'Las habilidades de lealtad nunca son de maná. Si la usas, no puedes activar otra de este planeswalker hasta tu próximo turno (CR 606.3).'));
  if (!nueva) {
    e.findings.push(F('warn', `${q.name} queda con 0 de lealtad y va al cementerio`, '704.5i', 'La habilidad ya está en la pila y se resuelve igual (CR 113.7a).'));
    e.lvl = worst(e.findings);
    S.bf[q.ctrl] = S.bf[q.ctrl].filter(x => x !== q);
    if (!q.token) S.gy[q.ctrl].push(q.name);
  }
}
/** Ajuste a mano desde la hoja de la carta (daño a un planeswalker, efectos que Playmat no lee). */
function ajustarContador(id, tipo, d) {
  const q = buscarPerm(id);
  if (!q) return null;
  const antes = tipo === LEALTAD ? (lealtadDe(q) || 0) : (contadoresDe(q)[tipo] || 0);
  const ahora = fijarContador(q, tipo, antes + d);
  const f = [F('ok', `${NOMBRE_CONTADOR(tipo)}: ${antes} → ${ahora}`, '122.1', 'Ajuste manual de los contadores.')];
  if (tipo === LEALTAD && !ahora && isType(q.card, 'planeswalker')) {
    S.bf[q.ctrl] = S.bf[q.ctrl].filter(x => x !== q);
    if (!q.token) S.gy[q.ctrl].push(q.name);
    f.push(F('warn', `${q.name} queda con 0 de lealtad y va al cementerio`, '704.5i'));
  }
  const e = push(`Contadores de ${q.name}`, worst(f), f);
  if (ahora > antes) fireTriggers({ type: 'counters', perm: q, ctrl: q.ctrl, tipo }, null);   // «cuando le ponen contadores» (CR 122.6)
  return e;
}

/** Habilidades con modos: «Choose one.» seguida de viñetas «• …». */
const RE_ELIGE_MODO = /\bchoose (one|two|one or more|any number)\b/i;
const RE_DOBLAR_PERM = /^double the number of each kind of counter on target permanent\.?$/i;
const RE_DOBLAR_JUGADOR = /^double the number of each kind of counter you have\.?$/i;
/** Permanentes con contadores que pueden ser objetivo de «doblar los contadores» (de cualquier jugador). */
const conContadores = () => [...S.bf.you, ...S.bf.opp].filter(q => resumenContadores(q));
/** Al resolverse: a cada tipo de contador se le pone otro tanto (CR 701.10e). */
function doblarContadores(o) {
  if (!o.objetivoId) return [F('warn', 'No se eligió el permanente objetivo: dobla los contadores a mano', '701.10e')];
  const q = buscarPerm(o.objetivoId);
  if (!q) return [F('note', 'El objetivo ya no está en el campo: la habilidad no hace nada', '608.2b')];
  const antes = resumenContadores(q);
  if (!antes) return [F('note', `${q.name} no tiene contadores: no pasa nada`, '701.10e')];
  const c = { ...contadoresDe(q) };
  if (c[LEALTAD] == null && lealtadDe(q) != null) c[LEALTAD] = lealtadDe(q);
  for (const t of Object.keys(c)) c[t] *= 2;
  q.cont = c;
  for (const t of Object.keys(c)) if (c[t] > 0 && t !== LEALTAD) fireTriggers({ type: 'counters', perm: q, ctrl: q.ctrl, tipo: t }, null);
  return [F('ok', `Se doblan los contadores de ${q.name}: ${antes} → ${resumenContadores(q)}`, '701.10e',
    'Se le ponen tantos contadores de cada tipo como ya tiene (ruling de Aetheric Amplifier). Cuenta como poner contadores.')];
}
/** Habilidad de lealtad que agrega maná (el 0 de Ugin, Eye of the Storms): el maná llega al resolverse. */
const RE_MANA_LEALTAD = /^add ((?:\{[WUBRGC0-9]\})+)\.?$/i;
function manaDeLealtad(o) {
  const m = String(o.effect || '').match(RE_MANA_LEALTAD);
  if (!m) return null;
  const mana = m[1].replace(/\{(\d+)\}/g, (_, n) => 'C'.repeat(+n)).replace(/[{}]/g, '');
  S.pool[o.ctrl] = (S.pool[o.ctrl] || '') + mana;
  return [F('ok', `Se agrega ${mana} a la reserva (ahora: ${S.pool[o.ctrl]})`, '605.1a', 'Llega al resolverse, porque una habilidad de lealtad usa la pila aunque agregue maná.')];
}
