/* =========================================================================
   MODOS Y KICKER AL LANZAR (paso 5 de PLAN.md)
   - Modos de un hechizo: se eligen al lanzarlo, antes que los objetivos (CR 601.2b, 700.2).
   - Kicker: coste adicional opcional (CR 702.33); los disparos «if it was kicked» son una
     condición «si» intermedia (CR 603.4): sin el kicker pagado ni se disparan.
   ========================================================================= */

/* ---------- modos ---------- */
const RE_MODOS_HECHIZO = /^choose (one|two|three|four|one or both|one or more|any number)\b/i;
const RE_MISMO_MODO = /you may choose the same mode more than once/i;
const CANTIDAD_MODOS = { one: [1, 1], two: [2, 2], three: [3, 3], four: [4, 4], 'one or both': [1, 2] };
/** Modos de un instantáneo o conjuro: { min, max, repetir, linea, opciones: [texto] } o null. */
const modosDeHechizo = card => fichaDe(card).modos;
definirCampo('modos', (card, x) => leerModos(card, x.parrafos));
function leerModos(card, pars) {
  if (!isType(card, 'instant') && !isType(card, 'sorcery')) return null;
  const i = pars.findIndex(p => RE_MODOS_HECHIZO.test(p));
  if (i < 0) return null;
  const opciones = [];
  for (let j = i + 1; j < pars.length && /^[•●▪]/.test(pars[j]); j++) opciones.push(pars[j].replace(/^[•●▪]\s*/, ''));
  if (!opciones.length) return null;
  const palabra = pars[i].match(RE_MODOS_HECHIZO)[1].toLowerCase();
  const repetir = RE_MISMO_MODO.test(pars[i]);
  const [min, max] = CANTIDAD_MODOS[palabra] || (palabra === 'one or more' ? [1, opciones.length] : [0, opciones.length]);
  return { min, max: repetir ? max : Math.min(max, opciones.length), repetir, linea: pars[i], opciones };
}
/** ¿Falta elegir los modos de un hechizo en la pila? */
const faltanModos = o => !!o && !o.modos && !o.modosMano && !!modosDeObjeto(o);
/** Los modos de un objeto de la pila: los de su carta si es un hechizo, o los de ese disparo («When this creature enters, choose one —»). */
const modosDeObjeto = o => (o.kind === 'spell' ? modosDeHechizo(o.card) : o.modosDe || null);
/** Modos de un disparo, leídos de las viñetas que siguen a su párrafo. */
const RE_MODOS_DISPARO = /^choose (one or both|one or more|one|two|three|any number)\s*[—–.]?$/i;
function modosDeDisparo(efecto, siguientes) {
  const m = efecto.trim().match(RE_MODOS_DISPARO), opciones = [];
  for (const p of m ? siguientes : []) { if (!/^[•●▪]/.test(p)) break; opciones.push(p.replace(/^[•●▪]\s*/, '')); }
  if (!opciones.length) return null;
  const palabra = m[1].toLowerCase(), [min, max] = CANTIDAD_MODOS[palabra] || (palabra === 'one or more' ? [1, opciones.length] : [0, opciones.length]);
  return { min, max: Math.min(max, opciones.length), repetir: false, linea: efecto.trim(), opciones };
}
/** Un modo que pide un objetivo que no existe no se puede elegir (CR 700.2b). */
const modoPosible = (o, k) => o.kind === 'spell' || leerEfecto(conNombrePropio(modosDeObjeto(o).opciones[k], o.card), { kind: o.kind }).objetivos.every(sp => sp.hasta || candidatosObjetivo(o, sp).length >= sp.n);
/** Texto que resuelve un hechizo con modos: los elegidos, en el orden impreso (CR 700.2a). */
function textoDeModos(o) {
  const m = modosDeObjeto(o);
  if (!m || !o.modos) return null;
  return o.modos.slice().sort((a, b) => a - b).map(k => m.opciones[k]).filter(Boolean).join('\n');
}
/** Elige los modos (índices en las viñetas; con «el mismo más de una vez» se pueden repetir). */
function elegirModos(stackId, indices) {
  const o = S.stack.find(x => x.id === stackId);
  if (!o) return push('Elegir modos', 'err', [F('err', 'Ese hechizo ya no está en la pila', '601.2b')]);
  const m = modosDeObjeto(o), disparo = o.kind !== 'spell';
  if (!m) return push('Elegir modos', 'err', [F('err', `${o.name} no tiene modos`, '700.2')]);
  const f = [];
  if (indices.length < m.min || indices.length > m.max) f.push(F('err', `Hay que elegir ${m.min === m.max ? m.min : `entre ${m.min} y ${m.max}`} (elegiste ${indices.length})`, '700.2'));
  if (!m.repetir && new Set(indices).size !== indices.length) f.push(F('err', 'No se puede elegir el mismo modo dos veces: la carta no lo permite', '700.2d'));
  for (const k of indices) if (m.opciones[k] && !modoPosible(o, k)) f.push(F('err', `«${m.opciones[k]}» no tiene ningún objetivo legal: no se puede elegir`, '700.2b'));
  if (f.length) return push(`${o.name}: modos`, 'err', f);
  o.modos = indices.slice();
  const cuenta = {};
  indices.forEach(k => { cuenta[k] = (cuenta[k] || 0) + 1; });
  f.push(F('ok', Object.keys(cuenta).sort((a, b) => a - b).map(k => `${cuenta[k] > 1 ? cuenta[k] + '× ' : ''}«${m.opciones[k]}»`).join(' · '), disparo ? '700.2b' : '601.2b', `Los modos se eligen al ${disparo ? 'poner el disparo en la pila' : 'lanzar'}, antes que los objetivos; no se pueden cambiar después.`));
  if (m.repetir && Object.values(cuenta).some(n => n > 1)) f.push(F('note', 'Un modo elegido dos veces se hace dos veces, cada uno con su propio objetivo', '700.2d'));
  return push(`${o.name}: modos elegidos`, 'ok', f);
}
/** «Los elijo en la mesa»: Playmat no hará los modos. */
function modosAMano(stackId) {
  const o = S.stack.find(x => x.id === stackId);
  if (!o) return null;
  o.modosMano = true;
  return push(`${o.name}: modos a mano`, 'note', [F('note', 'Los modos se eligen en la mesa; Playmat no hará el efecto: hazlo tú', o.kind === 'spell' ? '601.2b' : '700.2b')]);
}

/* ---------- kicker ---------- */
/** «Kicker {G} and/or {1}{U}» → ['{G}', '{1}{U}'] (Multikicker no cuenta). */
definirCampo('kicker', (card, x) => { const m = buscarEnFicha(x, /^Kicker ((?:\{[^}]+\})+)(?: and\/or ((?:\{[^}]+\})+))?/i); return m ? [m[1], m[2]].filter(Boolean) : []; });
const costesKicker = card => fichaDe(card).kicker;
/** «if it was kicked [with its {G} kicker], X» → { coste: '{G}' | null, resto: 'X' }. */
const RE_SI_PATEADO = /^if it was kicked(?: with its ((?:\{[^}]+\})+) kicker)?, (.+)$/i;
function condicionKicker(efecto) {
  const m = String(efecto || '').trim().match(RE_SI_PATEADO);
  return m ? { coste: m[1] || null, resto: m[2].charAt(0).toUpperCase() + m[2].slice(1) } : null;
}
const kickerPagado = (pagados, coste) => (coste ? (pagados || []).some(c => norm(c) === norm(coste)) : (pagados || []).length > 0);
/** Texto corto para la hoja: «con kicker {G}», «con los dos kickers». */
const textoKicker = ks => (ks.length > 1 ? 'con los dos kickers' : `con kicker ${ks[0]}`);

/* ---------- multikicker (paso 8: Everflowing Chalice, CR 702.33c) ---------- */
/** «Multikicker {2}» → '{2}' (o null). */
definirCampo('multikicker', (card, x) => { const m = buscarEnFicha(x, /^Multikicker ((?:\{[^}]+\})+)/i); return m ? m[1] : null; });
const costeMultikicker = card => fichaDe(card).multikicker;
/** Cuántas veces alcanza la reserva para pagar el multikicker además del coste (0 si no sabe: reserva vacía). */
function vecesMultikickerPosibles(p, card) {
  const pool = reservaPara(p, card);   // costes.js
  if (!costeMultikicker(card) || !pool.trim()) return 0;
  let n = 0;
  while (n < 20 && canPay(costeDeLanzar(p, card, { multikicker: n + 1 }).coste, pool) === true) n++;
  return n;
}
const vecesEnTexto = n => (n === 1 ? 'una vez' : n === 2 ? 'dos veces' : n === 3 ? 'tres veces' : `${n} veces`);
/** Nombres de contadores en inglés → los de la mesa (los mismos de la hoja «Contadores»). */
const CONTADOR_EN = { charge: 'carga', time: 'tiempo', shield: 'escudo', loyalty: 'lealtad', '+1/+1': '+1/+1', '-1/-1': '-1/-1' };
const contadorDe = en => CONTADOR_EN[String(en).toLowerCase()] || String(en).toLowerCase();
/** «This artifact enters with a charge counter on it for each time it was kicked.» (CR 614.1c, 702.33d) */
registrarLinea('entraPorKicker', /^(.+?) enters with an? ([\w+/-]+) counter on it for each time it was kicked\.?$/i, { si: (m, card) => nombraA(m[1], card.n) });
/** Al entrar: un contador por cada vez que se pagó el kicker. q.pateado lo pone la pila al resolverse. */
registrarReemplazo({ tipo: 'entra', si: ev => !!lineaDe(ev.q.card, 'entraPorKicker'), cambia: ev => {
  const q = ev.q, tipo = contadorDe(lineaDe(q.card, 'entraPorKicker')[2]), n = q.pateado || 0;
  if (n) {
    entraConContadores(ev, tipo, n);
    return [F('ok', `${q.name} entra con ${n} contador${n === 1 ? '' : 'es'} de ${tipo}: pagaste el multikicker ${vecesEnTexto(n)}`, '614.1c', 'Es un efecto de reemplazo: entra con ellos, no se le ponen después (CR 122.6).')];
  }
  return [F('warn', `${q.name} entra sin contadores de ${tipo}: ${q.pateado == null ? 'no se lanzó' : 'no pagaste el multikicker'}`, '702.33d', 'Cuenta las veces que se pagó al lanzarla; sin contadores, lo que dependa de ellos no hace nada.')];
} });
/** «Add {C} for each charge counter on this artifact.» → 'CC' según sus contadores ('' si no tiene). null si no es esa frase. */
const RE_MANA_POR_CONTADOR = /^add \{([WUBRGC])\} for each ([\w+/-]+) counter on (?:this \w+|it)\.?$/i;
function manaPorContadores(q, efecto) {
  const m = String(efecto || '').trim().match(RE_MANA_POR_CONTADOR);
  if (!m) return null;
  return m[1].toUpperCase().repeat(q ? contadoresDe(q)[contadorDe(m[2])] || 0 : 0);
}

/* ---------- ciclo desde la mano (paso 11: Ash Barrens y los Landscapes, CR 702.29) ---------- */
/** «Cycling {G}{W}{U}» / «Basic landcycling {1}» → [{ clave, coste, efecto, tipo }] (tipo: '' o 'basic land', 'swamp'…). */
const ciclosDe = card => fichaDe(card).ciclos;
definirCampo('ciclos', (card, x) => leerCiclos(x.parrafos));
function leerCiclos(parrafos) {
  return parrafos.map(t => t.match(/^((?:([\w ]+?))?cycling) ((?:\{[^}]+\})+)/i)).filter(Boolean).map(m => {
    const tipo = (m[2] || '').trim().toLowerCase();
    const efecto = tipo ? `Search your library for a ${tipo} card, reveal it, put it into your hand, then shuffle.` : 'Draw a card.';
    return { clave: m[1].toLowerCase(), coste: m[3], efecto, tipo };
  });
}
const textoCiclo = c => (c.tipo ? `ciclo de ${c.tipo === 'basic land' ? 'tierra básica' : c.tipo}` : 'ciclo');
/** Activa el ciclo k de una carta de la mano: paga, la descarta (coste) y pone la habilidad en la pila. */
function actCiclo(p, nombre, k = 0) {
  const card = cardByName(nombre), c = ciclosDe(card)[k];
  const titulo = `${pname(p)} activa el ${c ? textoCiclo(c) : 'ciclo'} de ${nombre}`;
  if (!c) return push(titulo, 'err', [F('err', `${nombre} no tiene ciclo`, '702.29a')]);
  const i = S.hand[p].findIndex(x => norm(x) === norm(nombre));
  if (i < 0) return push(titulo, 'err', [F('err', `${nombre} no está en tu mano: el ciclo solo se activa desde la mano`, '702.29a')]);
  const f = [];
  if (!step().prio) f.push(F('err', `En "${step().n}" nadie recibe prioridad: no se puede activar`, step().r));
  else if (S.priority !== p) f.push(F('warn', `${pname(p)} no tiene la prioridad`, '117.1b'));
  const h = { coste: c.coste, efecto: c.efecto, tipo: 'normal', ciclo: true, texto: `${c.coste}: ${c.efecto}` }, sinMana = faltaMana(p, costeDeHabilidad(p, null, h, c.coste).coste, card, 'habilidad');   // costes.js
  if (sinMana) f.push(sinMana);
  if (f.some(x => x.lvl === 'err')) return push(titulo, 'err', f);
  f.push(...hallazgosDe(moverCarta(p, 'hand', i, 'gy')));
  f.push(F('ok', `Pagas ${c.coste} y descartas ${nombre}: es parte del coste, así que va al cementerio ahora`, c.tipo ? '702.29e' : '702.29a', 'Si contrarrestan la habilidad, la carta igual quedó descartada.'));
  S.stack.push({ id: uid++, kind: 'ability', name: `${nombre} — ${textoCiclo(c)}`, card, ctrl: p, targets: '', effect: c.efecto });
  f.push(F('note', c.tipo ? `Al resolverse buscas una carta ${c.tipo === 'basic land' ? 'de tierra básica' : c.tipo} y va a tu mano` : 'Al resolverse robas una carta', '602.2', 'Usa la pila: se puede responder.'));
  S.priority = p; S.passes = 0;
  const e = push(titulo, worst(f), f);
  const o = S.stack[S.stack.length - 1];
  pagarManaHabilidad(p, null, h, c.coste, e, card);   // costes.js
  dispararActivada(p, null, h, o, card);   // copiar.js: el ciclo es una habilidad activada (CR 702.29a)
  return e;
}

/* ---------- paso 12: contadores al entrar, quitar contadores como coste y evocar ---------- */
/** «This land enters with a charge counter on it.» (Tendo Ice Bridge, CR 614.1c). El kicker va aparte. */
registrarLinea('entraConContadores', /^(.+?) enters with (a|an|one|two|three|four|five|six|seven|eight|ten|\d+) ([\w+/-]+) counters? on it\.?$/i, { si: (m, card) => nombraA(m[1], card.n) });
const cantidadEn = w => NUMW[String(w).toLowerCase()] || +w || 1;
registrarReemplazo({ tipo: 'entra', si: ev => !!lineaDe(ev.q.card, 'entraConContadores'), cambia: ev => {
  const m = lineaDe(ev.q.card, 'entraConContadores'), n = cantidadEn(m[2]), tipo = contadorDe(m[3]), c = entraConContadores(ev, tipo, n);
  if (c.nulo) return c.antes;
  return [F('ok', `${ev.q.name} entra con ${n === 1 ? 'un contador' : n + ' contadores'} de ${tipo}`, '614.1c', 'Es un efecto de reemplazo: entra con ellos, no se le ponen después (CR 122.6).')];
} });
/* ---------- cuántos contadores se ponen: Vizier of Remedies, Hardened Scales, Branching Evolution (CR 614.1a) ---------- */
const reContadores = cuanto => new RegExp(`^if one or more (?:([+-]\\d+\\/[+-]\\d+|\\w+) )?counters would be put on (.+?), ${cuanto} are put on (?:it|that \\w+) instead\\.?$`, 'i');
/** «Creatures you control can't have -1/-1 counters put on them», «This creature can't have counters put on it», Solemnity (CR 614.17). Va primero: lo que no puede pasar no se cambia. */
const RE_SIN_CONTADORES = /^(.+?) can't have (?:([+-]\d+\/[+-]\d+|\w+) )?counters put on (?:it|them)\.?$|^counters can't be put on (.+?)\.?$/i;
const deQuienes = m => (m[1] || m[3]).replace(/, and /i, ', or ').replace(/\b(artifact|creature|enchantment|land)s\b/gi, '$1');
registrarLinea('sinContadores', RE_SIN_CONTADORES, { si: (m, card) => nombraA(m[1] || '', card.n) || filtroEntendido(leerFiltro(deQuienes(m))) });
/** ¿Qué permanente impide ponerle ese contador a q? null si nada. */
function impideContador(q, contador) {
  return [...S.bf.you, ...S.bf.opp].find(src => {
    const m = lineaViva(src, 'sinContadores');
    if (!m || (m[2] && contadorDe(m[2]) !== contador)) return false;
    return m[1] && nombraA(m[1], src.card.n) ? src === q : cumpleFiltroPerm(q, leerFiltro(deQuienes(m)), src.ctrl);
  }) || null;
}
registrarReemplazo({ tipo: 'contadores', si: ev => ev.d > 0 && !ev.aMano && !!impideContador(ev.q, ev.contador), cambia: ev => {
  ev.nulo = true;
  return [F('ok', `${ev.q.name} no recibe contadores ${ev.contador}: ${impideContador(ev.q, ev.contador).name} lo impide`, '614.17')];
} });
/** Primero «uno más» y después «el doble»: eliges el orden y así son más (CR 616.1). */
for (const [id, cuanto, hacer] of [['contadoresMas', 'that many plus one (?:of each of those kinds of|\\S+) counters', n => n + 1], ['contadoresMenos', 'that many \\S+ counters minus one', n => n - 1], ['contadoresDoble', 'twice that many (?:of each of those kinds of|\\S+) counters', n => n * 2]]) {
  registrarLinea(id, reContadores(cuanto), { si: (m, card) => nombraA(m[2], card.n) || filtroEntendido(leerFiltro(m[2])) });
  registrarReemplazo({ tipo: 'contadores', linea: id,
    si: (ev, src) => {
      const m = lineaDe(src.card, id), propia = nombraA(m[2], src.card.n);
      if (ev.aMano || ev.d <= 0 || (m[1] && contadorDe(m[1]) !== ev.contador)) return false;
      if (propia) return ev.q === src;
      return !(ev.alEntrar && ev.q === src) && !(ev.q === src && /\banother\b/i.test(m[2])) && cumpleFiltroPerm(ev.q, leerFiltro(m[2]), src.ctrl);   // al entrar, todavía no la controlabas (CR 614.12)
    },
    cambia: (ev, src) => { const antes = ev.d; ev.d = hacer(antes); return [F('ok', `${src.name}: se ${ev.d === 1 ? 'pone 1 contador' : `ponen ${ev.d} contadores`} ${ev.contador} en vez de ${antes}`, '614.1a')]; } });
}
/* ---------- sed de sangre (CR 702.54): «Bloodthirst N» impreso o dado (Twins of Discord) ---------- */
/** La que tiene ahora, impresa o dada: null si no es criatura o no tiene. */
function sedDe(q) {
  const C = caracteristicas(q);
  const ns = (C.claves.get('bloodthirst') || []).filter(v => typeof v === 'number');
  return ns.length && C.tipos.includes('creature') ? { ns, C } : null;
}
registrarReemplazo({ tipo: 'entra', si: ev => !!sedDe(ev.q), cambia: ev => {
  const q = ev.q, { ns, C } = sedDe(q), total = ns.reduce((a, b) => a + b, 0), de = C.origen.filter(x => /^sed de sangre/.test(x.texto)).map(x => x.fuente);
  const quien = de.length ? ` (${[...new Set(de)].join(', ')})` : '';
  const rivales = seatList().filter(s => s !== q.ctrl && danoEsteTurno(s) > 0);
  if (!rivales.length) return [F('note', `${q.name} tiene sed de sangre ${ns.join(' + ')}${quien}, pero ningún rival recibió daño este turno: entra sin contadores`, '702.54a', 'Playmat cuenta el daño de combate y de efectos. Si un rival recibió daño que anotaste a mano, ponle los contadores desde su hoja.')];
  entraConContadores(ev, '+1/+1', total);
  return [F('ok', `Sed de sangre${quien}: ${q.name} entra con ${total} contadores +1/+1 porque ${rivales.map(pname).join(' y ')} recibió daño este turno`, '702.54a', ns.length > 1 ? 'Cada sed de sangre se aplica por separado (CR 702.54c).' : 'Es un efecto de reemplazo: entra con ellos, no se le ponen después.')];
} });
/** «Evoke {2}{U}» → '{2}{U}' (null si no tiene). */
definirCampo('evocar', (card, x) => { const m = buscarEnFicha(x, /^evoke ((?:\{[^}]+\})+)/i); return m ? m[1] : null; });
const costeEvocar = card => fichaDe(card).evocar;
/** Al entrar un permanente evocado se dispara su sacrificio (CR 702.74a). */
registrarConsecuencia({ tipo: 'entra', hacer: ({ q }) => {
  if (!q.evocado) return;
  S.stack.push({ id: uid++, kind: 'trigger', name: `${q.card ? q.card.n : q.name} — evocar`, card: q.card, ctrl: q.ctrl, targets: '', effect: 'Sacrifice it.', evocar: q.id, auto: true });
  S.passes = 0;
  return [F('note', `Se dispara evocar: al resolverse sacrificas ${q.name}`, '702.74a', 'Mientras el disparo está en la pila, lo que pase «al entrar» ya ocurrió; puedes responder antes del sacrificio.')];
} });
registrarResolutor('evocar', o => resolverEvocar(o));
function resolverEvocar(o) {
  const q = buscarPerm(o.evocar);
  if (!q) return [F('note', 'Ya no está en el campo: no hay nada que sacrificar', '400.7')];
  moverPermanente(q.id, 'gy');
  return [F('ok', `Sacrificas ${q.name}: se lanzó por evocar`, '702.74a', 'Sacrificar no es destruir: lo indestructible no lo evita (CR 701.21a).')];
}
