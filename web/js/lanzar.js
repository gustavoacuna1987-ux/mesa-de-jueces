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
function modosDeHechizo(card) {
  if (!card || (!isType(card, 'instant') && !isType(card, 'sorcery'))) return null;
  const pars = paragraphs(card);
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
const faltanModos = o => !!o && o.kind === 'spell' && !o.modos && !o.modosMano && !!modosDeHechizo(o.card);
/** Texto que resuelve un hechizo con modos: los elegidos, en el orden impreso (CR 700.2a). */
function textoDeModos(o) {
  const m = modosDeHechizo(o.card);
  if (!m || !o.modos) return null;
  return o.modos.slice().sort((a, b) => a - b).map(k => m.opciones[k]).filter(Boolean).join('\n');
}
/** Elige los modos (índices en las viñetas; con «el mismo más de una vez» se pueden repetir). */
function elegirModos(stackId, indices) {
  const o = S.stack.find(x => x.id === stackId);
  if (!o) return push('Elegir modos', 'err', [F('err', 'Ese hechizo ya no está en la pila', '601.2b')]);
  const m = modosDeHechizo(o.card);
  if (!m) return push('Elegir modos', 'err', [F('err', `${o.name} no tiene modos`, '700.2')]);
  const f = [];
  if (indices.length < m.min || indices.length > m.max) f.push(F('err', `Hay que elegir ${m.min === m.max ? m.min : `entre ${m.min} y ${m.max}`} (elegiste ${indices.length})`, '700.2'));
  if (!m.repetir && new Set(indices).size !== indices.length) f.push(F('err', 'No se puede elegir el mismo modo dos veces: la carta no lo permite', '700.2d'));
  if (f.length) return push(`${o.name}: modos`, 'err', f);
  o.modos = indices.slice();
  const cuenta = {};
  indices.forEach(k => { cuenta[k] = (cuenta[k] || 0) + 1; });
  f.push(F('ok', Object.keys(cuenta).sort((a, b) => a - b).map(k => `${cuenta[k] > 1 ? cuenta[k] + '× ' : ''}«${m.opciones[k]}»`).join(' · '), '601.2b', 'Los modos se eligen al lanzar, antes que los objetivos; no se pueden cambiar después.'));
  if (m.repetir && Object.values(cuenta).some(n => n > 1)) f.push(F('note', 'Un modo elegido dos veces se hace dos veces, cada uno con su propio objetivo', '700.2d'));
  return push(`${o.name}: modos elegidos`, 'ok', f);
}
/** «Los elijo en la mesa»: Playmat no hará los modos. */
function modosAMano(stackId) {
  const o = S.stack.find(x => x.id === stackId);
  if (!o) return null;
  o.modosMano = true;
  return push(`${o.name}: modos a mano`, 'note', [F('note', 'Los modos se eligen en la mesa; Playmat no hará el efecto: hazlo tú', '601.2b')]);
}

/* ---------- kicker ---------- */
/** «Kicker {G} and/or {1}{U}» → ['{G}', '{1}{U}'] (Multikicker no cuenta). */
function costesKicker(card) {
  const m = card && fullText(card).match(/^Kicker ((?:\{[^}]+\})+)(?: and\/or ((?:\{[^}]+\})+))?/im);
  return m ? [m[1], m[2]].filter(Boolean) : [];
}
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
function costeMultikicker(card) {
  const m = card && fullText(card).match(/^Multikicker ((?:\{[^}]+\})+)/im);
  return m ? m[1] : null;
}
/** Cuántas veces alcanza la reserva para pagar el multikicker además de `base` (0 si no sabe: reserva vacía). */
function vecesMultikickerPosibles(p, card, base) {
  const mk = costeMultikicker(card), pool = (S.pool[p] || '') + manaCondicionadoPara(p, card);
  const conRebaja = coste => costeRebajado(coste, rebajaAplicable(p, card, 0, null, coste).efectiva);
  if (!mk || !pool.trim()) return 0;
  let n = 0;
  while (n < 20 && canPay(conRebaja(base + mk.repeat(n + 1)), pool) === true) n++;
  return n;
}
const vecesEnTexto = n => (n === 1 ? 'una vez' : n === 2 ? 'dos veces' : n === 3 ? 'tres veces' : `${n} veces`);
/** Nombres de contadores en inglés → los de la mesa (los mismos de la hoja «Contadores»). */
const CONTADOR_EN = { charge: 'carga', time: 'tiempo', shield: 'escudo', loyalty: 'lealtad', '+1/+1': '+1/+1', '-1/-1': '-1/-1' };
const contadorDe = en => CONTADOR_EN[String(en).toLowerCase()] || String(en).toLowerCase();
/** «This artifact enters with a charge counter on it for each time it was kicked.» (CR 614.1c, 702.33d) */
const RE_ENTRA_POR_KICKER = /^(?:this \w+|[\w ,'-]+?) enters with an? ([\w+/-]+) counter on it for each time it was kicked\.?$/i;
/** Al entrar: un contador por cada vez que se pagó el kicker. q.pateado lo pone la pila al resolverse. */
function contadoresPorKicker(q) {
  const par = q && paragraphs(q.card).find(t => RE_ENTRA_POR_KICKER.test(t.trim()));
  if (!par) return [];
  const tipo = contadorDe(par.trim().match(RE_ENTRA_POR_KICKER)[1]), n = q.pateado || 0;
  if (n) {
    fijarContador(q, tipo, (contadoresDe(q)[tipo] || 0) + n);
    return [F('ok', `${q.name} entra con ${n} contador${n === 1 ? '' : 'es'} de ${tipo}: pagaste el multikicker ${vecesEnTexto(n)}`, '614.1c', 'Es un efecto de reemplazo: entra con ellos, no se le ponen después (CR 122.6).')];
  }
  return [F('warn', `${q.name} entra sin contadores de ${tipo}: ${q.pateado == null ? 'no se lanzó' : 'no pagaste el multikicker'}`, '702.33d', 'Cuenta las veces que se pagó al lanzarla; sin contadores, lo que dependa de ellos no hace nada.')];
}
/** «Add {C} for each charge counter on this artifact.» → 'CC' según sus contadores ('' si no tiene). null si no es esa frase. */
const RE_MANA_POR_CONTADOR = /^add \{([WUBRGC])\} for each ([\w+/-]+) counter on (?:this \w+|it)\.?$/i;
function manaPorContadores(q, efecto) {
  const m = String(efecto || '').trim().match(RE_MANA_POR_CONTADOR);
  if (!m) return null;
  return m[1].toUpperCase().repeat(q ? contadoresDe(q)[contadorDe(m[2])] || 0 : 0);
}

/* ---------- ciclo desde la mano (paso 11: Ash Barrens y los Landscapes, CR 702.29) ---------- */
/** «Cycling {G}{W}{U}» / «Basic landcycling {1}» → [{ clave, coste, efecto, tipo }] (tipo: '' o 'basic land', 'swamp'…). */
function ciclosDe(card) {
  if (!card) return [];
  return paragraphs(card).map(t => t.trim().match(/^((?:([\w ]+?))?cycling) ((?:\{[^}]+\})+)(?:\s*\((.*)\))?/i)).filter(Boolean).map(m => {
    const tipo = (m[2] || '').trim().toLowerCase();
    const recordatorio = m[4] && m[4].match(/:\s*(.+?)\.?$/);
    const efecto = recordatorio ? recordatorio[1] + '.' : tipo ? `Search your library for a ${tipo} card, reveal it, put it into your hand, then shuffle.` : 'Draw a card.';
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
  const pay = canPay(c.coste, S.pool[p] || '');
  if (pay === false) f.push(F('warn', `El maná declarado (${S.pool[p]}) no alcanza para ${c.coste}`, '602.2b'));
  if (f.some(x => x.lvl === 'err')) return push(titulo, 'err', f);
  S.hand[p].splice(i, 1);
  S.gy[p].push(nombre);
  f.push(F('ok', `Pagas ${c.coste} y descartas ${nombre}: es parte del coste, así que va al cementerio ahora`, c.tipo ? '702.29e' : '702.29a', 'Si contrarrestan la habilidad, la carta igual quedó descartada.'));
  S.stack.push({ id: uid++, kind: 'ability', name: `${nombre} — ${textoCiclo(c)}`, card, ctrl: p, targets: '', effect: c.efecto });
  f.push(F('note', c.tipo ? `Al resolverse buscas una carta ${c.tipo === 'basic land' ? 'de tierra básica' : c.tipo} y va a tu mano` : 'Al resolverse robas una carta', '602.2', 'Usa la pila: se puede responder.'));
  S.priority = p; S.passes = 0;
  const e = push(titulo, worst(f), f);
  if (typeof pagarYAnotar === 'function') pagarYAnotar(p, c.coste, 0, e, card, 'habilidad');   // partida.js
  return e;
}

/* ---------- paso 12: contadores al entrar, quitar contadores como coste y evocar ---------- */
/** «This land enters with a charge counter on it.» (Tendo Ice Bridge, CR 614.1c). El kicker va aparte. */
const RE_ENTRA_CON_CONTADORES = /^(?:this \w+|[\w ,'-]+?) enters with (a|an|one|two|three|four|five|six|seven|eight|ten|\d+) ([\w+/-]+) counters? on it\.?$/i;
const cantidadEn = w => NUMW[String(w).toLowerCase()] || +w || 1;
/** Al entrar: le pone sus contadores (una sola vez aunque se llame de nuevo) y devuelve el hallazgo. */
function contadoresAlEntrar(q) {
  const par = q && q.card && paragraphs(q.card).find(t => RE_ENTRA_CON_CONTADORES.test(t.trim()));
  if (!par) return [];
  const m = par.trim().match(RE_ENTRA_CON_CONTADORES), n = cantidadEn(m[1]), tipo = contadorDe(m[2]);
  if (!q.contEntrada) { fijarContador(q, tipo, (contadoresDe(q)[tipo] || 0) + n); q.contEntrada = true; }
  return [F('ok', `${q.name} entra con ${n === 1 ? 'un contador' : n + ' contadores'} de ${tipo}`, '614.1c', 'Es un efecto de reemplazo: entra con ellos, no se le ponen después (CR 122.6).')];
}
/* ---------- sed de sangre (CR 702.54): «Bloodthirst N» impreso o dado (Twins of Discord) ---------- */
function contadoresPorSed(q) {
  if (!q || q.contSed != null || !S.bf[q.ctrl] || !S.bf[q.ctrl].includes(q)) return [];
  const C = caracteristicas(q);
  const ns = (C.claves.get('bloodthirst') || []).filter(v => typeof v === 'number');
  if (!ns.length || !C.tipos.includes('creature')) return [];
  const total = ns.reduce((a, b) => a + b, 0), de = C.origen.filter(x => /^sed de sangre/.test(x.texto)).map(x => x.fuente);
  const quien = de.length ? ` (${[...new Set(de)].join(', ')})` : '';
  const rivales = seatList().filter(s => s !== q.ctrl && danoEsteTurno(s) > 0);
  if (!rivales.length) { q.contSed = 0; return [F('note', `${q.name} tiene sed de sangre ${ns.join(' + ')}${quien}, pero ningún rival recibió daño este turno: entra sin contadores`, '702.54a', 'Playmat cuenta el daño de combate y de efectos. Si un rival recibió daño que anotaste a mano, ponle los contadores desde su hoja.')]; }
  q.contSed = total;
  fijarContador(q, '+1/+1', (contadoresDe(q)['+1/+1'] || 0) + total);
  return [F('ok', `Sed de sangre${quien}: ${q.name} entra con ${total} contadores +1/+1 porque ${rivales.map(pname).join(' y ')} recibió daño este turno`, '702.54a', ns.length > 1 ? 'Cada sed de sangre se aplica por separado (CR 702.54c).' : 'Es un efecto de reemplazo: entra con ellos, no se le ponen después.')];
}
/** «{T}, Remove a charge counter from this land: …» → { n, tipo } (null si el coste no quita contadores). */
const RE_COSTE_CONTADOR = /remove (a|an|one|two|three|four|five|\d+) ([\w+/-]+) counters? from [^,:]+/i;
function costeContador(h) {
  const m = String((h && h.coste) || '').match(RE_COSTE_CONTADOR);
  return m ? { n: cantidadEn(m[1]), tipo: contadorDe(m[2]) } : null;
}
/** Sin los contadores del coste no se puede activar (CR 602.2b, 118.3). */
function faltaContadorCoste(q, h) {
  const c = costeContador(h);
  if (!c || !q) return null;
  const tiene = contadoresDe(q)[c.tipo] || 0;
  return tiene >= c.n ? null : F('err', `${q.name} no tiene ${c.n === 1 ? 'un contador' : c.n + ' contadores'} de ${c.tipo} para quitar (tiene ${tiene})`, '602.2b', 'Quitar el contador es parte del coste: si no puedes pagarlo entero, no puedes activar la habilidad (CR 118.3).');
}
function pagarContadorCoste(q, h, e) {
  const c = costeContador(h);
  if (!c || !q) return;
  const queda = Math.max(0, (contadoresDe(q)[c.tipo] || 0) - c.n);
  fijarContador(q, c.tipo, queda);
  e.findings.push(F('ok', `Quitas ${c.n === 1 ? 'un contador' : c.n + ' contadores'} de ${c.tipo} de ${q.name} (le ${queda === 1 ? 'queda 1' : `quedan ${queda}`})`, '602.2b'));
}

/** «Evoke {2}{U}» → '{2}{U}' (null si no tiene). */
function costeEvocar(card) {
  const m = card && paragraphs(card).map(t => t.trim().match(/^evoke ((?:\{[^}]+\})+)/i)).find(Boolean);
  return m ? m[1] : null;
}
/** Al entrar un permanente evocado se dispara su sacrificio (CR 702.74a). */
function dispararEvocar(q) {
  if (!q || !q.evocado) return [];
  S.stack.push({ id: uid++, kind: 'trigger', name: `${q.card ? q.card.n : q.name} — evocar`, card: q.card, ctrl: q.ctrl, targets: '', effect: 'Sacrifice it.', evocar: q.id, auto: true });
  S.passes = 0;
  return [F('note', `Se dispara evocar: al resolverse sacrificas ${q.name}`, '702.74a', 'Mientras el disparo está en la pila, lo que pase «al entrar» ya ocurrió; puedes responder antes del sacrificio.')];
}
function resolverEvocar(o) {
  const q = buscarPerm(o.evocar);
  if (!q) return [F('note', 'Ya no está en el campo: no hay nada que sacrificar', '400.7')];
  moverPermanente(q.id, 'gy');
  return [F('ok', `Sacrificas ${q.name}: se lanzó por evocar`, '702.74a', 'Sacrificar no es destruir: lo indestructible no lo evita (CR 701.21a).')];
}
