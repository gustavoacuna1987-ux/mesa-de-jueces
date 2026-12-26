/* =========================================================================
   COMBATE (paso 4 de PLAN.md)
   - A quién ataca cada criatura (CR 506.2) y «ataca cada combate si puede» (508.1d).
   - Aniquilador: un disparo por instancia al atacar (CR 702.86a-b).
   - Twins of Discord: par o impar no bloquean este turno.
   - Daño de combate como acción del turno al empezar el paso de daño (CR 510):
     reparto entre bloqueadoras (510.1c), arrolladora (702.19b), toque mortal
     (702.2c), vínculo vital (702.15b), «daña primero» y «doble daño» (510.4),
     daño de comandante (903.10a) y muertes por daño letal (704.5g-h).
   ========================================================================= */

const PASOS_COMBATE = ['begin', 'attack', 'block', 'damage', 'endcbt'];
/** A qué jugador ataca una criatura: el elegido, o el oponente de quien ataca. */
const defensorDe = q => (q && q.atacaA) || (q && q.ctrl === 'opp' ? 'you' : 'opp');
/** Oponentes a los que puede atacar el jugador activo (en mesa de 3 o 4 se elige, CR 506.2). */
const oponentesAtacables = p => seatList().filter(s => (p === 'you' ? s !== 'you' : s === 'you'));
registrarLinea('atacaSiempre', /^this creature attacks each combat if able\.?$/i);
const debeAtacar = q => !!lineaViva(q, 'atacaSiempre');
/** ¿Puede atacar ahora? (para «ataca cada combate si puede») */
const puedeAtacar = q => tipoVivo(q, 'creature') && !q.tapped && (!q.sick || tieneClave(q, 'haste')) && !tieneClave(q, 'defender');

/** Al terminar el combate las criaturas dejan de estar en combate (CR 506.4). */
function salirDelCombate() {
  for (const q of [...S.bf.you, ...S.bf.opp]) { q.attacking = false; q.blocking = null; delete q.bloqueada; delete q.atacaA; }
}
/** En la limpieza se borra el daño marcado (CR 514.2). */
function borrarDano() {
  for (const q of [...S.bf.you, ...S.bf.opp]) { delete q.dano; delete q.danoMortal; }
}

/** Lo llama advance() al entrar a cada paso. */
let DANO_PENDIENTE = false;
function alCambiarPasoCombate(f) {
  const k = step().k;
  if (!PASOS_COMBATE.includes(k)) salirDelCombate();
  if (k === 'cleanup' && [...S.bf.you, ...S.bf.opp].some(q => q.dano)) {
    borrarDano();
    if (f) f.push(F('note', 'Se borra el daño marcado en las criaturas', '514.2'));
  }
  DANO_PENDIENTE = k === 'damage' && [...S.bf.you, ...S.bf.opp].some(q => q.attacking);
  if (DANO_PENDIENTE && f) f.push(F('note', 'Empieza el paso de daño: las criaturas hacen su daño de combate (entrada siguiente)', '510.1'));
}
/** Después de anotar el avance: hace el daño de combate si se acaba de entrar al paso de daño. */
function trasAvanzar() {
  if (!DANO_PENDIENTE || step().k !== 'damage') { DANO_PENDIENTE = false; return null; }
  DANO_PENDIENTE = false;
  return danoDeCombate();
}

/* ---------- lo marcado en la mesa y todavía sin declarar ---------- */
/** Qué hay marcado para el paso actual: { que: 'atacantes' | 'bloqueos', n } o null. */
function marcadas() {
  const k = step().k;
  if (k === 'attack' && MESA.atacantes.size) return { que: 'atacantes', n: MESA.atacantes.size };
  if (k === 'block' && MESA.bloqueos.length) return { que: 'bloqueos', n: MESA.bloqueos.length };
  return null;
}
function olvidarMarcas() { MESA.atacantes.clear(); MESA.atacaA.clear(); MESA.bloqueos = []; }
/** Declara lo marcado. Pasar de paso nunca debe perder un ataque sin avisar: «Nadie responde» lo llama primero. */
function declararMarcadas() {
  const m = marcadas();
  if (!m) return null;
  const e = m.que === 'atacantes' ? actAttack([...MESA.atacantes], Object.fromEntries(MESA.atacaA)) : actBlock(MESA.bloqueos.map(x => [x[0], x[1]]));
  olvidarMarcas();
  return e;
}

/**
 * Tocar una fase en la barra de arriba: salta a ese paso a mano. Hacia adelante no pierde un ataque: declara lo marcado y,
 * al llegar a «Daño», hace el daño de combate igual que «Nadie responde».
 */
function irAPaso(i) {
  const adelante = i > S.step, dec = adelante && declararMarcadas();
  if (dec && (S.stack.length || dec.lvl === 'err')) return dec;   // primero se resuelve lo que se disparó
  const pega = adelante && STEPS[i].k === 'damage' && [...S.bf.you, ...S.bf.opp].some(q => q.attacking);
  if (pega && S.stack.length) return push('Pasar a Daño', 'err', [F('err', 'Primero resuelve lo que hay en la pila: el daño viene después', '500.2')]);
  S.step = i; S.passes = 0; S.priority = S.active;
  if (!PASOS_COMBATE.includes(step().k)) salirDelCombate();
  if (step().k === 'cleanup') borrarDano();
  olvidarMarcas();
  DANO_PENDIENTE = pega;
  return trasAvanzar();
}

/* ---------- al atacar ---------- */
/** Revisa «ataca cada combate si puede» al declarar atacantes. */
function faltaQueAtaquen(p, ids) {
  return (S.bf[p] || []).filter(q => !ids.map(Number).includes(q.id) && debeAtacar(q) && puedeAtacar(q))
    .map(q => F('err', `${q.name} ataca cada combate si puede: hay que declararla`, '508.1d', 'Es un requisito: si puede atacar, debe hacerlo.'));
}
/** Disparos de aniquilador de los atacantes (uno por cada instancia, CR 702.86b). */
function dispararAniquilador(atacantes) {
  let n = 0;
  for (const q of atacantes) {
    const valores = caracteristicas(q).claves.get('annihilator') || [];
    for (const v of valores) {
      if (!(v > 0)) continue;
      const def = defensorDe(q);
      S.stack.push({ id: uid++, kind: 'trigger', name: `${q.name} — aniquilador ${v}`, card: q.card, ctrl: q.ctrl, targets: '', effect: `Defending player sacrifices ${v} permanent${v > 1 ? 's' : ''}.`,
        optional: false, cost: '', pay: true, srcPerm: q.id, defensor: def, auto: true });
      push(`⚡ Disparo: ${q.name} — aniquilador ${v}`, 'note', [F('note', `Al atacar, ${pname(def)} sacrificará ${v} permanente${v > 1 ? 's' : ''} a su elección`, '702.86a', 'Es una habilidad disparada: va a la pila y se puede responder.')]);
      n++;
    }
  }
  if (n) S.passes = 0;
  return n;
}
/** Al resolverse el aniquilador: el defensor elige qué sacrificar. */
function resolverAniquilar(o, n) {
  const def = o.defensor || OPP(o.ctrl);
  const suyos = S.bf[def];
  if (!suyos) return [F('note', `Playmat no lleva el campo de ${pname(def)}: que sacrifique ${n} permanente${n > 1 ? 's' : ''} en la mesa`, '701.21a')];
  if (!suyos.length) return [F('note', `${pname(def)} no tiene permanentes: no sacrifica nada`, '701.21a')];
  if (suyos.length <= n) {
    const nombres = suyos.map(q => q.name);
    suyos.slice().forEach(q => moverPermanente(q.id, 'gy'));
    return [F('ok', `${pname(def)} sacrifica todo lo que tiene (${nombres.join(', ')})`, '701.21a')];
  }
  decisionPendiente(o, { tipo: 'sacrificar', p: def, n, fuente: o.name.split(' — ')[0] });
  return [F('warn', `${pname(def)} elige ${n} permanente${n > 1 ? 's' : ''} para sacrificar`, '701.21a', 'Elige quien sacrifica; no se puede elegir algo que no controle.')];
}
function cumplirSacrificar(id, ids) {
  const d = (S.pend || []).find(x => x.id === id);
  if (!d) return push('Sacrificar', 'err', [F('err', 'Esa decisión ya se resolvió', '701.21a')]);
  const elegidos = ids.map(buscarPerm).filter(q => q && q.ctrl === d.p);
  const deben = Math.min(d.n, S.bf[d.p].length);
  if (elegidos.length !== deben) return push('Sacrificar', 'err', [F('err', `Hay que elegir ${deben}`, '701.21a')]);
  quitarPend(id);
  const e = push(`${pname(d.p)} sacrifica ${elegidos.map(q => q.name).join(', ')}`, 'ok', [d.motivo === 'custodia' ? F('ok', `Para pagar la custodia de ${d.fuente}`, '702.21a') : F('ok', `Por el aniquilador de ${d.fuente}`, '702.86a')]);
  elegidos.forEach(q => moverPermanente(q.id, 'gy'));
  return e;
}

/* ---------- Twins of Discord: par o impar no bloquean ---------- */
function cumplirParidad(id, par) {
  const d = (S.pend || []).find(x => x.id === id);
  if (!d) return push('Par o impar', 'err', [F('err', 'Esa decisión ya se resolvió', '608.2')]);
  quitarPend(id);
  const ya = paridadesDelTurno();   // cada disparo suma: con par e impar no bloquea nadie
  S.noBloquean = [...ya, { par, k: claveTurno(), fuente: d.fuente }];
  return push(`${d.fuente}: eliges ${par ? 'par' : 'impar'}`, 'ok', [F('ok', `Las criaturas con valor de maná ${par ? 'par (el 0 es par)' : 'impar'} no pueden bloquear este turno`, '509.1b'), ...(ya.some(x => x.par !== par) ? [F('ok', 'Ya elegiste par e impar: ninguna criatura puede bloquear este turno', '509.1b')] : [])]);
}
/** Las elecciones de par o impar que valen este turno. */
const paridadesDelTurno = () => (S.noBloquean || []).filter(x => x.k === claveTurno());
registrarLinea('noBloquea', /^(.+?) can't block\.?$/i, { activa: true, si: (m, card) => nombraA(m[1], card.n) });   // Gravecrawler
/** ¿Algo le impide bloquear? Devuelve el motivo o null. */
function noPuedeBloquear(q) {
  if (lineaViva(q, 'noBloquea')) return 'lo dice su texto';
  const v = (q.card && q.card.cmc) || 0, nb = paridadesDelTurno().find(x => (v % 2 === 0) === x.par);
  return nb ? `${nb.fuente}: las de valor ${nb.par ? 'par' : 'impar'} no bloquean este turno` : null;
}

/**
 * Acciones basadas en estado de las criaturas (CR 704.5f-h): con resistencia 0 o menos, daño letal o toque mortal, mueren.
 * Se repite hasta que no quede ninguna: al irse una, otra puede perder su mejora. Las de resistencia impresa 0 o variable
 * solo se avisan (actSBA), porque Playmat puede no saber con qué contadores entran.
 */
function revisarMuertes(f) {
  soltarDisparos();   // pizarra.js: lo que otras cartas vieron pasar (vidas, daño, robos, cementerio…)
  for (const q of [...S.bf.you, ...S.bf.opp].filter(x => tipoVivo(x, 'planeswalker') && contadoresDe(x)[LEALTAD] === 0 && +x.card.l > 0)) {
    f.push(F('ok', `${q.name} queda con 0 de lealtad y va al cementerio`, '704.5i')); moverPermanente(q.id, 'gy');
  }
  const salvadas = new Set();
  for (let vueltas = 0; vueltas < 50; vueltas++) {
    const caen = [...S.bf.you, ...S.bf.opp].filter(q => tipoVivo(q, 'creature') && !salvadas.has(q.id)).map(q => {
      const t = resistenciaDe(q);
      if (t != null && t <= 0 && (numPT(q.card && q.card.t) > 0 || q.tuvoMas)) return { q, regla: '704.5f', msg: `${q.name} muere: tiene resistencia ${t}` };
      if (!q.dano || !((t != null && q.dano >= t) || q.danoMortal)) return null;
      return { q, dano: true, regla: q.danoMortal ? '704.5h' : '704.5g', msg: `${q.name} muere: ${q.danoMortal ? 'recibió daño de una criatura con toque mortal' : `tiene ${q.dano} de daño y resistencia ${t}`}` };
    }).filter(Boolean);
    for (const q of [...S.bf.you, ...S.bf.opp]) {   // al mismo tiempo que las muertes: la que cae se va con los contadores que tenía (CR 704.3)
      const ct = contadoresDe(q), n = Math.min(ct['+1/+1'] || 0, ct['-1/-1'] || 0);
      if (!n || caen.some(x => x.q === q)) continue;
      cambiarContadores(q, '+1/+1', -n); cambiarContadores(q, '-1/-1', -n);
      f.push(F('ok', `${q.name}: ${n === 1 ? 'un contador +1/+1 y uno -1/-1 se anulan' : `${n} contadores +1/+1 y ${n} -1/-1 se anulan`}`, '704.5q'));
    }
    if (!caen.length) return;
    for (const x of caen) {
      if (!buscarPerm(x.q.id)) continue;
      if (x.dano) {   // la resistencia 0 no destruye: ni indestructible la salva
        const ev = seDestruye(x.q, { porDano: true });
        f.push(...ev.antes);
        if (ev.nulo) { salvadas.add(x.q.id); continue; }
      }
      f.push(F('ok', x.msg, x.regla));
      moverPermanente(x.q.id, 'gy');
    }
  }
}
/* ---------- daño de combate (CR 510) ---------- */
const golpeaPrimero = q => tieneClave(q, 'first strike') || tieneClave(q, 'double strike');
/** Daño que falta para que muera (con toque mortal basta 1, CR 702.2c). */
function letalPara(b, conToque) {
  const t = resistenciaDe(b);
  if (t == null || conToque) return 1;
  return Math.max(0, t - (b.dano || 0));
}
/** Reparte el daño de una atacante bloqueada entre sus bloqueadoras y, con arrolladora, al jugador (CR 510.1c, 702.19b). */
function repartir(a, bls, poder) {
  const toque = tieneClave(a, 'deathtouch'), arrolla = tieneClave(a, 'trample');
  const out = [];
  let resto = poder;
  bls.forEach((b, i) => {
    if (resto <= 0) return;
    const ultima = i === bls.length - 1;
    const n = ultima && !arrolla ? resto : Math.min(resto, letalPara(b, toque));
    if (n > 0) { out.push({ a: b, n }); resto -= n; }
  });
  if (resto > 0) {
    if (arrolla) out.push({ jugador: defensorDe(a), n: resto });
    else if (out.length) out[out.length - 1].n += resto;
  }
  return out;
}
/** Hace el daño de combate. Devuelve la entrada de la bitácora, o null si nadie ataca. */
function danoDeCombate() {
  const atacantes0 = [...S.bf.you, ...S.bf.opp].filter(q => q.attacking);
  if (!atacantes0.length) return null;
  const f = [];
  const e = push('Daño de combate', 'ok', f);   // primero la entrada: las muertes y sus disparos se anotan después
  e.destacar = true;   // el resumen de arriba muestra esta entrada y no «avanza el paso»
  const enCombate = () => [...S.bf.you, ...S.bf.opp].filter(q => q.attacking || q.blocking);
  const dosPasos = enCombate().some(golpeaPrimero);
  const yaGolpeo = new Set();
  for (const paso of dosPasos ? ['primero', 'normal'] : ['normal']) {
    const golpea = q => (paso === 'primero' ? golpeaPrimero(q) : !yaGolpeo.has(q.id) || tieneClave(q, 'double strike'));
    const dano = [];   // { src, a: perm } | { src, jugador }
    for (const a of [...S.bf.you, ...S.bf.opp].filter(q => q.attacking)) {
      if (!golpea(a)) continue;
      const poder = poderDe(a) || 0;
      if (poder <= 0) continue;
      const bls = [...S.bf.you, ...S.bf.opp].filter(b => +b.blocking === a.id);
      if (!a.bloqueada) dano.push({ src: a, jugador: defensorDe(a), n: poder });
      else if (!bls.length) {
        if (tieneClave(a, 'trample')) dano.push({ src: a, jugador: defensorDe(a), n: poder });
        else f.push(F('note', `${a.name} fue bloqueada y ya no tiene bloqueadoras: no hace daño`, '510.1a'));
      } else repartir(a, bls, poder).forEach(x => dano.push({ src: a, ...x }));
    }
    for (const b of [...S.bf.you, ...S.bf.opp].filter(q => q.blocking)) {
      const a = buscarPerm(b.blocking);
      if (!a || !a.attacking || !golpea(b)) continue;
      const poder = poderDe(b) || 0;
      if (poder > 0) dano.push({ src: b, a, n: poder });
    }
    if (dosPasos) f.push(F('note', paso === 'primero' ? 'Primer paso de daño: solo las que dañan primero o tienen doble daño' : 'Segundo paso de daño: las demás y las de doble daño', '510.4'));
    // todo el daño se hace a la vez (CR 510.2)
    for (const d of dano) {
      yaGolpeo.add(d.src.id);
      const ev = hacerDano({ fuente: d.src, a: d.a, jugador: d.jugador, n: d.n, combate: true });   // pizarra.js: protección, vínculo vital, comandante
      f.push(...conMensaje(ev, d.a
        ? F('ok', `${d.src.name} hace ${ev.n} de daño a ${d.a.name}${tieneClave(d.src, 'deathtouch') ? ' (toque mortal)' : ''}`, d.src.attacking ? '510.1c' : '510.1d')
        : F('ok', `${d.src.name} hace ${ev.n} de daño a ${pname(d.jugador)} → ${S.life[d.jugador]} vidas${ev.comandante ? ` (daño de comandante: ${ev.comandante}/21)` : ''}`,
          ev.comandante ? '903.10a' : d.src.bloqueada ? '702.19b' : '510.1a')));
    }
    revisarMuertes(f);   // CR 704.5f-h, antes del segundo paso
  }
  f.push(...sinVidas(seatList()));
  if (!f.some(x => /daño/.test(x.msg))) f.push(F('note', 'Ninguna criatura hace daño', '510.1'));
  e.lvl = worst(f);
  return e;
}
