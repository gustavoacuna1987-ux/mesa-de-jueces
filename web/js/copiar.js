/* =========================================================================
   COPIAR, DESPEDIR AL FINAL DEL TURNO Y EMPAREJAR (laboratorio de combos, etapa 2b de PLAN.md)
   - Fichas que son copia de un permanente (CR 707.2): lo impreso en el original más las excepciones de la carta.
   - Copias de un hechizo elegido, con sus modos y objetivos (CR 707.10).
   - «Al empezar el próximo paso final»: disparos que se crean ahora y salen después, una vez (CR 603.7).
   - Emparejar (soulbond, CR 702.95) y el coste por cada objetivo adicional (Twinflame, CR 601.2f).
   ========================================================================= */

/* ---------- la carta de una copia ---------- */
const ELLA = "(?:it|they|the tokens?|that token|those tokens)";
const CLAVE_AL_INICIO = new RegExp(`^(${[...CLAVES_DE_TURNO, 'defender'].join('|')})\\b`, 'i');
/** «it has haste and it isn't legendary» → { claves, textos, tipos, noLegendaria, pt }, o null si algo no se entiende. */
function leerExcepciones(txt) {
  const x = { claves: [], textos: [], tipos: [], noLegendaria: false, pt: null };
  let t = String(txt || '').trim().replace(/\.$/, ''), da = false;
  const comer = (re, hacer) => { const m = t.match(re); if (!m) return false; hacer(m); t = t.slice(m[0].length); return true; };
  const re = s => new RegExp(s, 'i');
  while (t) {
    if (comer(/^(?:,? and |, )/i, () => {})) continue;
    if (da && comer(/^"([^"]+)"/, m => x.textos.push(m[1]))) continue;
    if (da && comer(CLAVE_AL_INICIO, m => x.claves.push(m[1].toLowerCase()))) continue;
    if (comer(re(`^${ELLA} (?:has|have|gains?) (?=["\\w])`), () => { da = true; })) continue;
    if (comer(re(`^${ELLA} (?:isn't|aren't|is not|are not) legendary\\b`), () => { x.noLegendaria = true; da = false; })) continue;
    if (comer(re(`^${ELLA}(?:'s|'re| is| are) (?:an? )?(\\w+) in addition to (?:its|their) other types\\b`), m => { x.tipos.push(m[1]); da = false; })) { if (!palabraDeFiltro(x.tipos[x.tipos.length - 1].toLowerCase())) return null; continue; }
    if (comer(re(`^${ELLA}(?:'s|'re| is| are) (?:an? )?(\\d+)\\/(\\d+)(?=$|,| and )`), m => { x.pt = [m[1], m[2]]; da = false; })) continue;
    return null;
  }
  return x;
}
const COPIAS_HECHAS = new Map();
/** La carta que representa a la copia: la misma si no hay excepciones; si las hay, una hecha a partir de ella (CR 707.9a). */
function cartaCopia(card, x) {
  if (!card || !x || !(x.claves.length || x.textos.length || x.tipos.length || x.noLegendaria || x.pt)) return card;
  const k = `${card.o || JSON.stringify(card)}|${JSON.stringify(x)}`;
  if (COPIAS_HECHAS.has(k)) return COPIAS_HECHAS.get(k);
  const mas = [...x.claves.map(c => c[0].toUpperCase() + c.slice(1)), ...x.textos];
  const linea = tl => {
    let t = tl || '';
    if (x.noLegendaria) t = t.replace(/\bLegendary /g, '');
    for (const w of x.tipos) {
      if (new RegExp(`\\b${w}\\b`, 'i').test(t)) continue;
      const W = w[0].toUpperCase() + w.slice(1);
      t = CARDTYPES.includes(w.toLowerCase()) ? t.replace(/^((?:(?:Legendary|Basic|Snow|World|Token) )*)/, `$1${W} `) : /—/.test(t) ? `${t} ${W}` : `${t} — ${W}`;
    }
    return t;
  };
  const cambiar = c => ({ ...c, tl: linea(c.tl), ...(mas.length ? agregarTexto(c, mas) : {}), ...(x.pt ? { p: x.pt[0], t: x.pt[1] } : {}) });   // ficha.js
  const out = { ...(card.f ? { ...card, tl: linea(card.tl), f: card.f.map((cara, i) => (i ? cara : cambiar(cara))) } : cambiar(card)), o: '' };
  COPIAS_HECHAS.set(k, out);
  return out;
}
/** «con prisa, no es legendaria»: las excepciones, para contarlas. */
const excepcionesES = x => [x.claves.length ? 'con ' + x.claves.map(c => CLAVE_ES[c] || c).join(' y ') : '', x.noLegendaria ? 'no es legendaria' : '', x.pt ? x.pt.join('/') : '',
  ...x.tipos.map(t => `además es ${{ artifact: 'artefacto', creature: 'criatura', enchantment: 'encantamiento', land: 'tierra' }[t.toLowerCase()] || t}`), x.textos.length ? 'con una habilidad más' : ''].filter(Boolean).join(', ');

ORACIONES.push(
  { verbo: 'copiarFicha', re: /^(?:you may )?(?:for each of (?:them|those \w+), )?create (a|one|two|three|four|five) tokens? that(?:'s a copy| are copies|'re copies) of (.+?)(?:, except (.+?))?\.?$/i,
    lee: (m, t) => {
      const x = leerExcepciones(m[3]), base = { n: nEn(m[1]), ex: x, crea: true, puedes: puedes(t) }, ob = m[2].match(/^(up to one )?(?:(other|another) )?target (.+)$/i);
      if (!x) return null;
      if (ob) return { ...base, objetivo: specObjetivo(ob[1], null, ob[3], { otro: !!ob[2] }) };
      if (/^this (?:creature|permanent|artifact|enchantment|land|token)$/i.test(m[2])) return { ...base, si: true };
      return /^(?:it|that (?:creature|permanent|artifact|enchantment|land|token)|each of them)$/i.test(m[2]) ? { ...base, verbo: 'copiarFichaEsos' } : null;
    } },
  { verbo: 'elegirVarios', re: /^choose (any number of|up to (one|two|three|four)|one|two|three)?\s*(?:(other|another) )?target (.+?)\.?$/i,
    lee: m => ({ objetivo: specObjetivo(/^(?:any|up)/i.test(m[1]) && m[1], m[2] || (/^(?:one|two|three)$/i.test(m[1]) ? m[1] : null), m[4], { otro: !!m[3] }) }) },
  { verbo: 'alFinalEsos', re: /^(sacrifice|exile|destroy|return) (?:it|them|that (?:creature|permanent|token|card|artifact|land|enchantment)|those (?:creatures|permanents|tokens|cards|artifacts|lands))( to (?:its|their) owners?'?s?'? hands?| to your hand| to the battlefield( tapped)? under (?:(?:its|their) owners?'?s?'? control|(your) control))? at the beginning of (the|your) next end step\.?$/i,
    lee: m => leerAlFinal(m[1], m[2], m[3], m[4], m[5]) },
  { verbo: 'alFinalEsos', re: /^at the beginning of (the|your) next end step, (sacrifice|exile|destroy|return) (?:it|them|that (?:creature|permanent|token|card|artifact|land|enchantment)|those (?:creatures|permanents|tokens|cards|artifacts|lands))( to (?:its|their) owners?'?s?'? hands?| to your hand| to the battlefield( tapped)? under (?:(?:its|their) owners?'?s?'? control|(your) control))?\.?$/i,
    lee: m => leerAlFinal(m[2], m[3], m[4], m[5], m[1]) },
  { verbo: 'copiarHechizo', re: /^(?:you may )?copy target (.*?)\bspell( you control)?\.?$/i, lee: (m, t) => ({ puedes: puedes(t), objetivo: specObjetivo(null, null, `${m[1]}spell${m[2] || ''}`) }) },
  { verbo: 'nuevosObjetivos', re: RE_COPIA_OBJETIVOS },
);
Object.assign(VERBOS, {
  copiarFicha: (o, g, { f, perms, src, c }) => {
    const cards = g.si ? [src ? src.card : o.card] : perms.map(q => q.card);   // si la fuente ya se fue, se copia como era (CR 608.2h)
    return fichasCopia(o, cards, g, f, c.born);
  },
  copiarFichaEsos: (o, g, { f, esos, c }) => fichasCopia(o, esos.map(q => q.card), g, f, c.born),
  elegirVarios: () => {},
  alFinalEsos: (o, g, { f, esos, s }) => { programarAlFinal(o, g, esos, f, s); },
  copiarHechizo: (o, g, { f, elegidos, c }) => {
    c.copias = elegidos.map(x => S.stack.find(y => y.id === x.id)).filter(Boolean).map(t => copiaEnPila(t, o.ctrl, f));
  },
  nuevosObjetivos: (o, g, { c }) => { (c.copias || []).forEach(otrosObjetivos); },
});
/** Crea las fichas; quedan en `born` para que se disparen todas a la vez. Devuelve los permanentes nuevos. */
function fichasCopia(o, cards, g, f, born) {
  const evs = cards.filter(Boolean).flatMap(card => Array.from({ length: g.n }, () => { const c = cartaCopia(card, g.ex); return entrar(o.ctrl, c.n, { card: c, name: `${c.n} (ficha)`, sick: true, token: true }); }));
  born.push(...evs);
  const ex = excepcionesES(g.ex);
  evs.forEach(ev => f.push(F('ok', `Se crea una ficha que es copia de ${ev.q.card.n}${ex ? ` (${ex})` : ''}`, ex ? '707.9' : '707.2',
    'Copia lo que está impreso en el original: no sus contadores, auras, ni si estaba girado.'), ...hallazgosDe(ev)));
  if (!evs.length) f.push(F('note', 'No hay nada que copiar', '608.2b'));
  return evs.map(ev => ev.q);
}

/* ---------- copias de un hechizo (CR 707.10) ---------- */
/** Pone sobre la pila una copia de t con las decisiones que se tomaron al lanzarlo: modos, objetivos, kicker… */
function copiaEnPila(t, ctrl, f) {
  const c = { id: uid++, kind: 'spell', name: t.name + ' (copia)', card: t.card, ctrl, targets: t.targets, isCopy: true, kicker: t.kicker, multikicker: t.multikicker, evocado: t.evocado };
  if (t.modos) c.modos = t.modos.slice();
  if (t.modosMano) c.modosMano = true;
  if (t.objetivos) c.objetivos = t.objetivos.map(l => l.map(x => ({ ...x })));
  S.stack.push(c);
  S.tally.copies++;
  f.push(F('ok', `Se pone en la pila una copia de ${t.name}`, '707.10', 'Una copia NO se lanza: no dispara habilidades de "cuando lanzas un hechizo" ni paga costes.'));
  if (isPermanentSpell(t.card))
    f.push(F('note', `Al resolverse, la copia de ${t.name} se convertirá en una FICHA, no en la carta`, '111.13', 'CR 608.3f: una copia de un hechizo de permanente entra al campo como ficha, y no cuenta como ficha "creada".'));
  return c;
}
/** «Puedes elegir nuevos objetivos para la copia»: se vuelve a preguntar, y se pueden dejar los mismos (CR 707.10c). */
function otrosObjetivos(c) {
  if (!c.objetivos || !c.objetivos.flat().length) return;
  c.previosObj = c.objetivos;
  delete c.objetivos;
}
/** La copia se queda con los objetivos del original, aunque alguno ya no sea legal (CR 707.10c). */
function dejarObjetivos(stackId) {
  const o = S.stack.find(x => x.id === +stackId);
  if (!o || !o.previosObj) return null;
  o.objetivos = o.previosObj; delete o.previosObj;
  o.targets = o.objetivos.flat().map(x => x.nombre).join(', ');
  return push(`${o.name}: mismos objetivos`, 'ok', [F('ok', `La copia mantiene el objetivo: ${o.targets}`, '707.10c')]);
}

/* ---------- «Strive»: más maná por cada objetivo después del primero ---------- */
registrarLinea('esfuerzo', /^(?:strive — )?this spell costs ((?:\{[^}]+\})+) more to cast for each target beyond the first\.?$/i);
/** Lo que falta cobrar al elegir n objetivos: { coste, veces } o null. Una copia no paga (CR 707.10). */
function cobroEsfuerzo(o, n) {
  const m = o.kind === 'spell' && !o.isCopy && lineaDe(o.card, 'esfuerzo'), veces = Math.max(0, n - 1) - (o.esfuerzo || 0);
  return m && veces > 0 ? { coste: m[1].repeat(veces), veces } : null;
}

/* ---------- al empezar el próximo paso final (CR 603.7) ---------- */
function leerAlFinal(verbo, destino, girada, mio, cual) {
  const v = verbo.toLowerCase();
  if ((v === 'return') !== !!destino) return null;
  return { que: v === 'return' ? (/battlefield/i.test(destino) ? 'campo' : 'mano') : { sacrifice: 'sacrificar', exile: 'exiliar', destroy: 'destruir' }[v], girada: !!girada, mio: !!mio, tuyo: /your/i.test(cual) };
}
const AL_FINAL_ES = { sacrificar: 'se sacrifica', exiliar: 'se exilia', destruir: 'se destruye', mano: 'vuelve a la mano de su dueño', campo: 'vuelve al campo' };
/** Anota qué pasará y con qué objetos. Si uno está en el campo se sigue ahí; si se acaba de exiliar, en el exilio. */
function programarAlFinal(o, g, qs, f, texto) {
  if (!qs.length) { f.push(F('note', 'No quedó nada a lo que hacerle esto al final del turno', '603.7c')); return; }
  const cosas = qs.map(q => ({ id: q.id, nombre: q.name, p: q.dueno || q.ctrl, ficha: !!q.token, en: buscarPerm(q.id) ? 'bf' : 'ex' })), fuente = o.card ? o.card.n : o.name.split(' — ')[0];
  S.alFinal = [...(S.alFinal || []), { que: g.que, girada: g.girada, mio: g.mio, tuyo: g.tuyo, cosas, ctrl: o.ctrl, fuente, texto }];
  f.push(F('note', `Al empezar ${g.tuyo ? 'tu próximo' : 'el próximo'} paso final, ${qs.map(q => q.name).join(' y ')} ${AL_FINAL_ES[g.que]}`, '603.7', 'Es un disparo que ya quedó creado: sale una sola vez, aunque la carta que lo hizo ya no esté.'));
}
/** Al entrar al paso final: van a la pila los que esperaban este momento. Uno creado durante el paso espera al siguiente (CR 513.2). */
function dispararAlFinal() {
  const van = (S.alFinal || []).filter(x => !x.tuyo || x.ctrl === S.active);
  if (!van.length) return 0;
  S.alFinal = S.alFinal.filter(x => !van.includes(x));
  for (const x of van) {
    const card = cardByName(x.fuente);
    S.stack.push({ id: uid++, kind: 'trigger', name: `${x.fuente} — al empezar el paso final`, card, ctrl: x.ctrl, targets: x.cosas.map(c => c.nombre).join(', '), effect: x.texto, alFinal: x, auto: true });
    push(`⚡ Disparo: ${x.fuente} — al empezar el paso final`, 'note', [F('note', `${x.cosas.map(c => c.nombre).join(' y ')} ${AL_FINAL_ES[x.que]} cuando se resuelva`, '603.7b')]);
  }
  S.passes = 0;
  return van.length;
}
registrarResolutor('alFinal', o => resolverAlFinal(o));
function resolverAlFinal(o) {
  const x = o.alFinal, f = [], vuelven = [];
  for (const c of x.cosas) {
    const q = c.en === 'bf' ? buscarPerm(c.id) : null;
    if (c.en === 'bf' && !q) { f.push(F('note', `${c.nombre} ya no está en el campo: no le pasa nada`, '603.7c')); continue; }
    if (!q) {
      if (x.que === 'campo') vuelven.push(c);
      else if (x.que === 'mano' && !c.ficha) { const ev = moverCarta(c.p, 'ex', c.nombre, 'hand'); if (ev) f.push(...conMensaje(ev, F('ok', `${c.nombre} vuelve a la mano de su dueño`, '400.7'))); }
      continue;
    }
    if (x.que === 'sacrificar') {
      if (q.ctrl !== o.ctrl) { f.push(F('note', `No controlas ${q.name}: no la puedes sacrificar`, '701.21a')); continue; }
      moverPermanente(q.id, 'gy'); f.push(F('ok', `Sacrificas ${q.name}`, '701.21a'));
    } else if (x.que === 'exiliar') moverPorEfecto(q, 'ex', f, 'se exilia');
    else if (x.que === 'destruir') VERBOS.destruir(o, {}, { f, perms: [q] });
    else if (x.que === 'mano') moverPorEfecto(q, 'hand', f, 'vuelve a la mano de su dueño');
  }
  volverDelExilio(o, vuelven, x, f);
  return f;
}

/* ---------- emparejar (CR 702.95) ---------- */
const parejaDe = q => { const id = q && caracteristicas(q).pareja; return id ? buscarPerm(id) : null; };   // caracteristicas.js
const libreParaPareja = (q, p) => !!q && q.ctrl === p && tipoVivo(q, 'creature') && !parejaDe(q);
/** Cuando entra la que tiene la habilidad, o cuando entra otra y ella está sin pareja (CR 702.95a). */
registrarDisparo({ tipo: 'entra', hacer: ev => {
  const q = ev.q, p = q.ctrl;
  if (!S.autoTriggers || !libreParaPareja(q, p)) return;
  const otras = S.bf[p].filter(x => x !== q && libreParaPareja(x, p));
  const poner = (src, con) => {
    S.stack.push({ id: uid++, kind: 'trigger', name: `${src.name} — emparejar`, card: src.card, ctrl: p, targets: '', effect: 'You may pair this creature with another unpaired creature you control.',
      optional: true, cost: '', pay: true, pareja: { de: src.id, con: con ? con.id : null }, srcPerm: src.id, auto: true });
    push(`⚡ Disparo: ${src.name} — emparejar`, 'note', [F('note', `Puedes emparejar ${src.name} con ${con ? con.name : 'otra criatura tuya sin pareja'}`, '702.95a', 'Siguen emparejadas mientras las dos sean criaturas en el campo y las controles tú.')]);
    S.passes = 0;
  };
  if (tieneClave(q, 'soulbond') && otras.length) poner(q, null);
  otras.filter(x => tieneClave(x, 'soulbond')).forEach(x => poner(x, q));
} });
registrarResolutor('pareja', o => resolverPareja(o));
function resolverPareja(o) {
  const a = buscarPerm(o.pareja.de), con = o.pareja.con;
  const posibles = con ? [buscarPerm(con)].filter(q => libreParaPareja(q, o.ctrl)) : S.bf[o.ctrl].filter(q => q !== a && libreParaPareja(q, o.ctrl));
  if (!libreParaPareja(a, o.ctrl) || !posibles.length) return [F('note', 'Alguna de las dos ya no está, no es criatura o ya tiene pareja: no se emparejan', '702.95c')];
  if (posibles.length > 1) {
    decisionPendiente(o, { tipo: 'emparejar', de: a.id });
    return [F('warn', `Elige con quién se empareja ${a.name}`, '702.95a')];
  }
  return emparejar(a, posibles[0]);
}
function emparejar(a, b) {
  a.par = b.id; b.par = a.id;
  return [F('ok', `${a.name} y ${b.name} quedan emparejadas`, '702.95b', 'Una criatura solo puede tener una pareja (CR 702.95d).')];
}
function cumplirEmparejar(id, conId) {
  const d = (S.pend || []).find(x => x.id === id);
  if (!d) return push('Emparejar', 'err', [F('err', 'Esa decisión ya se resolvió', '608.2')]);
  const a = buscarPerm(d.de), b = conId == null ? null : buscarPerm(conId);
  if (conId != null && (!libreParaPareja(a, d.p) || !libreParaPareja(b, d.p) || a === b)) return push('Emparejar', 'err', [F('err', 'Esas dos no se pueden emparejar', '702.95c')]);
  quitarPend(id);
  return conId == null ? push(`${d.fuente}: no se empareja`, 'ok', [F('note', 'Es opcional: decidiste no emparejar', '702.95a')]) : push(`${a.name} y ${b.name}`, 'ok', emparejar(a, b));
}
/** Al cambiar de lado se acaba la pareja, aunque después vuelva (CR 702.95e). */
function separarPareja(q) { const b = q.par && buscarPerm(q.par); delete q.par; if (b && b.par === q.id) delete b.par; }

/* ---------- «endereza hasta N tierras»: si hay más giradas, eliges cuáles ---------- */
function enderezarHasta(o, g, f) {
  const giradas = S.bf[o.ctrl].filter(q => q.tapped && cumpleFiltroPerm(q, g.filtro, o.ctrl));
  if (giradas.length > g.n) {
    decisionPendiente(o, { tipo: 'enderezar', n: g.n, ids: giradas.map(q => q.id) });
    f.push(F('warn', `Elige hasta ${g.n} para enderezar: tienes ${giradas.length} giradas`, '608.2d'));
    return;
  }
  giradas.forEach(q => { q.tapped = false; });
  f.push(F('ok', giradas.length ? `Se enderezan ${giradas.length}: ${giradas.map(q => q.name).join(', ')}` : 'No tienes nada girado que enderezar', '701.26b', 'No usa objetivos: se elige al resolverse. También podría enderezar permanentes de otro jugador.'));
}
function cumplirEnderezar(id, ids) {
  const d = (S.pend || []).find(x => x.id === id);
  if (!d) return push('Enderezar', 'err', [F('err', 'Esa decisión ya se resolvió', '608.2')]);
  const qs = [...new Set(ids)].filter(x => d.ids.includes(x)).map(buscarPerm).filter(Boolean);
  if (qs.length > d.n) return push('Enderezar', 'err', [F('err', `Son hasta ${d.n}`, '608.2d')]);
  quitarPend(id);
  qs.forEach(q => { q.tapped = false; });
  return push(`${d.fuente}: endereza ${qs.length}`, 'ok', [F('ok', qs.length ? `Se enderezan ${qs.map(q => q.name).join(', ')}` : 'No enderezas nada', '701.26b')]);
}

/* ---------- «cuando actives una habilidad» y su copia (Rings of Brighthearth, Illusionist's Bracers) ---------- */
/** Se llama con el coste ya pagado: si la fuente del disparo se sacrificó para pagarlo, ya no lo ve (CR 602.2b, 603.2). q es null si se activó desde la mano o el cementerio. */
const dispararActivada = (p, q, h, o, card) => fireTriggers({ type: 'activa', ctrl: p, q, h, card }, o ? o.id : null);
/** Copia de una habilidad que está en la pila: misma fuente, modos y objetivos; no se activa ni paga nada (CR 707.10, 707.10b). */
function copiaDeHabilidad(t, ctrl, f) {
  const c = { ...t, id: uid++, name: t.name + ' (copia)', ctrl, isCopy: true, ...(t.objetivos ? { objetivos: t.objetivos.map(l => l.map(x => ({ ...x }))) } : {}), ...(t.modos ? { modos: t.modos.slice() } : {}) };
  S.stack.push(c);
  S.tally.copies++;
  f.push(F('ok', `Se pone en la pila una copia de la habilidad de ${t.card ? t.card.n : t.name}`, '707.10', 'La copia no se activa: no paga el coste otra vez. Se resuelve antes que la original.'));
  return c;
}

/* ---------- lanzar una copia de la carta exiliada (Isochron Scepter, CR 707.12) ---------- */
registrarFrase({ id: 'copiaImpronta', re: /^(?:you may )?copy the exiled card\. (?:if you do, )?you may cast the copy without paying its mana cost\.?/i, en: ['ability'], decide: true, hacer: o => resolverCopiaImpronta(o) });
function resolverCopiaImpronta(o) {
  const n = o.imprint && (S.ex[o.ctrl] || []).includes(o.imprint) ? o.imprint : null;
  if (!n) return [F('note', 'No hay ninguna carta exiliada con este permanente: no se copia nada', '607.2a')];
  decisionPendiente(o, { tipo: 'copiaImpronta', carta: n });
  return [F('warn', `Puedes copiar ${n} y lanzar la copia sin pagar su coste`, '707.12', 'Se decide ahora, mientras se resuelve: no la puedes guardar para después.')];
}
/** lanzar = true: se lanza la copia, y dispara «cuando lanzas un hechizo». La carta sigue en el exilio. */
function cumplirCopiaImpronta(id, lanzar) {
  const d = (S.pend || []).find(x => x.id === id);
  if (!d) return push('Copiar la carta exiliada', 'err', [F('err', 'Esa decisión ya se resolvió', '608.2')]);
  quitarPend(id);
  if (!lanzar) return push(`${d.fuente}: no lanzas la copia`, 'ok', [F('ok', `No copias ${d.carta}: es opcional`, '707.12')]);
  const e = actCast(d.p, d.carta, { copia: true, gratis: true, alResolver: true }), card = cardByName(d.carta);
  const extra = [F('ok', `Lanzas una copia de ${d.carta} sin pagar su coste de maná. La carta sigue en el exilio, unida a ${d.fuente}`, '707.12', 'La copia sí se lanza: dispara lo de «cuando lanzas un hechizo».')];
  if (card && /\{X\}/.test(card.mc || '')) extra.push(F('note', 'Su X vale 0, porque no pagas su coste de maná', '107.3b'));
  e.findings.unshift(...extra);
  e.text = `${quien(d.p, 'Lanzas', 'lanza')} una copia de ${d.carta} (${d.fuente})`;
  e.lvl = worst(e.findings); e.destacar = true;
  return e;
}
