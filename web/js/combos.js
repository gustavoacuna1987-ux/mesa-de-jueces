/* =========================================================================
   COMBOS: la lista, la mesa aparte y el detector de vueltas (sin pantalla).
   - S.combo existe solo en la mesa de combos: { id, nombre, cartas, mana, paso }. Tu partida queda guardada
     aparte (COMBO.guardada) y vuelve intacta al salir.
   - Detector: después de cada jugada se saca una foto de la mesa. Si una foto tiene todo lo de otra anterior
     y algo más, lo que se hizo entre las dos se puede repetir (CR 733.1b). Solo cuenta lo que el motor hizo:
     un coste sin pagar o un efecto que Playmat no sabe hacer deja la vuelta en duda, y lo dice.
   ========================================================================= */

/* ---------- jugar un paso escrito: si algo no calza con la mesa, se detiene ---------- */
const nombreBase = n => String(n).replace(/ \((?:ficha|copia)\)$/, '');
const JUGAR = {
  perm(n, cual = 0) {
    const q = S.bf.you.filter(x => nombreBase(x.name) === n)[cual];
    if (!q) throw new Error(`${n} no está en tu campo`);
    return q;
  },
  bien(e) {
    if (!e || e.lvl === 'err') throw new Error(((e && e.findings.find(f => f.lvl === 'err')) || { msg: 'no se pudo' }).msg);
    return e;
  },
  /** Activa la habilidad de n cuyo texto contiene «trozo». elige: las cartas que pide el coste («Tap an untapped creature you control»). */
  activa(n, trozo, color = null, ...elige) {
    const q = this.perm(n);
    let h = habilidadesDePerm(q).find(x => `${x.coste}: ${x.efecto}`.includes(trozo));
    if (!h) throw new Error(`${n} no tiene esa habilidad ahora`);
    for (let x; elige.length && (x = costePorElegir('you', q, h));) {   // costes.js
      const ids = [];
      for (const m of elige.splice(0, x.c.n)) { const y = x.hay.find(z => nombreBase(z.name) === m && !ids.includes(z.id)); if (!y) throw new Error(`${m} no sirve para pagar el coste`); ids.push(y.id); }
      h = { ...h, [x.campo]: ids };
    }
    return this.bien(activarHabilidad('you', q.id, h, color));
  },
  /** Isochron Scepter: exilia esa carta de tu mano con n. */
  graba(n, carta) { return this.bien(imprimir(this.perm(n).id, carta)); },
  /** Lanza la copia de la carta grabada, cuando la habilidad ya se resolvió. */
  lanzaCopia() {
    const d = (S.pend || []).find(x => x.tipo === 'copiaImpronta');
    if (!d) throw new Error('no hay ninguna copia que lanzar');
    return this.bien(cumplirCopiaImpronta(d.id, true));
  },
  lanza(n) {
    if (!S.hand.you.includes(n)) throw new Error(`${n} no está en tu mano`);
    return this.bien(lanzarDesdeMano('you', n));
  },
  /** Desde tu cementerio: lanzar la carta (Gravecrawler) o activar su habilidad (Reassembling Skeleton). */
  lanzaDelCementerio(n) { return this.bien(lanzarDelCementerio('you', n)); },
  activaDelCementerio(n) { return this.bien(activarDesdeCementerio('you', n)); },
  resuelve(veces = 1) {
    while (veces-- > 0) { if (!S.stack.length) throw new Error('la pila está vacía'); this.bien(actNoResponse()); }
  },
  /** Elige los objetivos del objeto más alto de la pila que los espera. */
  apunta(...nombres) {
    const o = [...S.stack].reverse().find(faltanObjetivos);
    if (!o) throw new Error('nada en la pila espera objetivos');
    const quedan = nombres.slice();
    const grupos = objetivosPedidos(o).map(sp => quedan.splice(0, sp.n).map(n => {
      const c = candidatosObjetivo(o, sp).find(x => (n === 'rival' ? x.zona === 'jugador' && x.p !== o.ctrl : nombreBase(x.nombre) === n));
      if (!c) throw new Error(`${n} no es un objetivo legal`);
      return c;
    }));
    return this.bien(elegirObjetivos(o.id, grupos));
  },
  /** Elige el modo que contiene «trozo» en el objeto más alto que lo espera. */
  modo(trozo) {
    const o = [...S.stack].reverse().find(faltanModos);
    if (!o) throw new Error('nada en la pila espera modos');
    const k = modosDeObjeto(o).opciones.findIndex(t => t.includes(trozo));
    return this.bien(elegirModos(o.id, k < 0 ? [] : [k]));
  },
  /** Gira para maná esa cantidad de permanentes con ese nombre. */
  gira(n, veces, color = null) {
    while (veces-- > 0) {
      const q = S.bf.you.find(x => nombreBase(x.name) === n && !x.tapped), h = q && habilidadesDePerm(q).find(x => x.tipo === 'mana');
      if (!h) throw new Error(`${n}: no queda ninguna enderezada`);
      this.bien(activarHabilidad('you', q.id, h, color));
    }
  },
  sacrifica(n, veces) { while (veces-- > 0) this.activa(n, 'Add'); },
  color(n, c) { return this.bien(elegirColor(this.perm(n).id, c)); },
  pendiente(tipo) { const d = (S.pend || []).find(x => x.tipo === tipo); if (!d) throw new Error('no hay nada que decidir'); return d; },
  /** Demonic Consultation: nombra esa carta, o una que no está en tu biblioteca. */
  nombra(n = cartaAjena('you')) { return this.bien(cumplirNombrar(this.pendiente('nombrar').id, n)); },
  pacto(que) { return this.bien(cumplirPacto(this.pendiente('pacto').id, que)); },
  /** Lanza del cementerio por su escape; paga primero con las cartas que no son del combo (combustible, tormenta.js). */
  escapa(n) {
    const x = escapesDe('you', cardByName(n))[0];
    return this.bien(lanzarConEscape('you', n, combustible('you', n).slice(0, x ? x.n : 0)));
  },
  /** Una tormenta de moler: las primeras `mias` apuntan a ti y las demás se reparten entre los oponentes a los que les quedan cartas. */
  reparte(mias, porCopia) {
    const quedan = Object.fromEntries(seatList().slice(1).map(s => [s, zonaDe('lib', s).length]));
    for (const o of [...S.stack].reverse().filter(faltanObjetivos)) {
      const s = mias-- > 0 ? 'you' : Object.keys(quedan).sort((a, b) => quedan[b] - quedan[a])[0], c = candidatosObjetivo(o, objetivosPedidos(o)[0]).find(x => x.p === s);
      this.bien(elegirObjetivos(o.id, [[c]])); if (s !== 'you') quedan[s] -= porCopia;
    }
  },
};

/* ---------- la lista: cartas públicas, explicadas con palabras propias ----------
   cartas: [nombre, zona, une, contadores, mareo] (bf campo, hand mano, gy cementerio; une = va unida a esa carta;
   contadores = con cuántos +1/+1 parte; mareo = recién entró). noUsa: { carta: texto (o lista) de lo que Playmat no hace y este combo no usa }. vida: con cuánta partes, si no es la normal.
   ayuda: qué cartas de la mesa no son piezas fijas y qué otra sirve en su lugar (combos-mazo.js).
   soloExilio: piezas que, destruidas, vuelven por el propio combo.
   inicio: lo que se hace una vez. vuelta: lo que se repite. Cada paso: { t: qué se hace y por qué, h: la jugada }. */
const COMBOS = [
  { id: 'basalt-monument', nombre: 'Basalt Monolith + Forsaken Monument', familia: 'Maná', gana: 'Maná incoloro sin límite',
    cartas: [['Basalt Monolith', 'bf'], ['Forsaken Monument', 'bf']], mana: '',
    idea: 'El Monolith da 3 y enderezarlo cuesta 3. Con Forsaken Monument da 4: en cada vuelta sobra 1.',
    ojo: 'Solo da maná: necesitas algo en qué gastarlo este mismo turno, porque se pierde al terminar la fase.',
    vuelta: [
      { t: 'Gira Basalt Monolith: {C}{C}{C}, y uno más por Forsaken Monument.', h: j => j.activa('Basalt Monolith', 'Add') },
      { t: 'Paga {3} para enderezarlo y resuelve. Te queda 1 de ganancia.', h: j => { j.activa('Basalt Monolith', 'Untap'); j.resuelve(); } }] },
  { id: 'tidespout-anillo', nombre: 'Tidespout Tyrant + Sol Ring', familia: 'Maná', gana: 'Maná incoloro y hechizos lanzados sin límite',
    cartas: [['Tidespout Tyrant', 'bf'], ['Sol Ring', 'bf'], ['Everflowing Chalice', 'hand']], mana: '',
    ayuda: [{ de: ['Everflowing Chalice'], pide: 'otro artefacto que cueste 0', sirve: k => isType(k, 'artifact') && !isType(k, 'creature') && !isType(k, 'land') && !!k.mc && !k.cmc }],
    idea: 'Cada hechizo que lanzas devuelve un permanente a la mano. Sol Ring y un artefacto que cueste 0 se devuelven uno al otro; Sol Ring da 2 y cuesta 1.',
    ojo: 'Sirve cualquier permanente que puedas lanzar por 0. Aquí se usa Everflowing Chalice sin pagar su multikicker. También puedes devolver permanentes del rival.',
    vuelta: [
      { t: 'Gira Sol Ring: {C}{C}.', h: j => j.activa('Sol Ring', 'Add') },
      { t: 'Lanza Everflowing Chalice por 0. Se dispara Tidespout Tyrant: devuelve Sol Ring a tu mano.', h: j => { j.lanza('Everflowing Chalice'); j.apunta('Sol Ring'); j.resuelve(2); } },
      { t: 'Lanza Sol Ring por {1}. El disparo devuelve Everflowing Chalice, y Sol Ring entra enderezado.', h: j => { j.lanza('Sol Ring'); j.apunta('Everflowing Chalice'); j.resuelve(2); } }] },
  { id: 'elder-lodge', nombre: 'Argothian Elder + Wirewood Lodge', familia: 'Maná', gana: 'Maná sin límite',
    cartas: [['Argothian Elder', 'bf'], ['Wirewood Lodge', 'bf'], ['Gruul Turf', 'bf']], mana: '',
    ayuda: [{ de: ['Gruul Turf'], pide: 'una tierra que dé dos o más manás, uno de ellos {G}', sirve: k => { const p = perfilCarta(k); return p.tierra && p.mana > 1 && p.colores.includes('G'); } }],
    idea: 'El Elder endereza dos tierras y Wirewood Lodge endereza al Elder. Si la otra tierra da 2 o más, sobra maná en cada vuelta.',
    ojo: 'Todo pasa en respuesta: Wirewood Lodge se activa mientras la habilidad del Elder espera en la pila. El Elder no puede tener mareo de invocación.',
    vuelta: [
      { t: 'Gira Gruul Turf: {R}{G}.', h: j => j.activa('Gruul Turf', 'Add') },
      { t: 'Gira Argothian Elder y apunta a Gruul Turf y Wirewood Lodge. No la resuelvas todavía.', h: j => { j.activa('Argothian Elder', 'Untap'); j.apunta('Gruul Turf', 'Wirewood Lodge'); } },
      { t: 'En respuesta, paga {G} y gira Wirewood Lodge: endereza al Elder.', h: j => { j.activa('Wirewood Lodge', 'Untap'); j.apunta('Argothian Elder'); j.resuelve(); } },
      { t: 'Ahora sí se resuelve la del Elder: se enderezan las dos tierras.', h: j => j.resuelve() }] },
  { id: 'basalt-rings', nombre: 'Basalt Monolith + Rings of Brighthearth', familia: 'Maná', gana: 'Maná incoloro sin límite',
    cartas: [['Basalt Monolith', 'bf'], ['Rings of Brighthearth', 'bf']], mana: 'CC',
    idea: 'Al pagar {3} para enderezar el Monolith, Rings copia esa habilidad por {2}. La copia lo endereza, lo giras otra vez y la original lo vuelve a enderezar: das 6 y gastas 5.',
    ojo: 'Para la primera vuelta necesitas {2} aparte; después se paga solo. Rings no copia las habilidades de maná, así que el Monolith no da el doble al girarse.',
    vuelta: [
      { t: 'Gira Basalt Monolith: {C}{C}{C}.', h: j => j.activa('Basalt Monolith', 'Add') },
      { t: 'Paga {3} para enderezarlo. Como activaste una habilidad que no es de maná, se dispara Rings of Brighthearth.', h: j => j.activa('Basalt Monolith', 'Untap') },
      { t: 'Resuelve Rings y paga {2}: una copia de la habilidad queda arriba de la original.', h: j => j.resuelve() },
      { t: 'Resuelve la copia: el Monolith se endereza.', h: j => j.resuelve() },
      { t: 'Con la original todavía en la pila, gíralo otra vez: {C}{C}{C}.', h: j => j.activa('Basalt Monolith', 'Add') },
      { t: 'Resuelve la original: se endereza de nuevo. Te queda 1 de ganancia.', h: j => j.resuelve() }] },
  { id: 'grim-power', nombre: 'Grim Monolith + Power Artifact', familia: 'Maná', gana: 'Maná incoloro sin límite',
    cartas: [['Grim Monolith', 'bf'], ['Power Artifact', 'bf', 'Grim Monolith']], mana: '',
    idea: 'Grim Monolith da 3 y enderezarlo cuesta {4}. Con Power Artifact cuesta {2}: sobra 1 en cada vuelta.',
    ojo: 'Con Basalt Monolith funciona igual y sobran 2, porque enderezarlo pasa de {3} a {1}. Power Artifact nunca deja el coste en menos de un maná.',
    vuelta: [
      { t: 'Gira Grim Monolith: {C}{C}{C}.', h: j => j.activa('Grim Monolith', 'Add') },
      { t: 'Paga {2} en vez de {4} para enderezarlo y resuelve. Te queda 1 de ganancia.', h: j => { j.activa('Grim Monolith', 'Untap'); j.resuelve(); } }] },
  { id: 'zirda-basalt', nombre: 'Zirda, the Dawnwaker + Basalt Monolith', familia: 'Maná', gana: 'Maná incoloro sin límite',
    cartas: [['Zirda, the Dawnwaker', 'bf'], ['Basalt Monolith', 'bf']], mana: '', noUsa: { 'Zirda, the Dawnwaker': ['Companion', "can't block this turn"] },
    idea: 'Zirda rebaja {2} a tus habilidades que no son de maná. Enderezar el Monolith cuesta {1} y girarlo da 3: sobran 2 en cada vuelta.',
    ojo: 'Zirda puede ser tu comandante, así que siempre la tienes a mano. No hace falta que se gire: sirve aunque recién haya entrado. Playmat no hace su Companion ni su habilidad de que una criatura no pueda bloquear, pero el combo no las usa.',
    vuelta: [
      { t: 'Gira Basalt Monolith: {C}{C}{C}.', h: j => j.activa('Basalt Monolith', 'Add') },
      { t: 'Paga {1} en vez de {3} para enderezarlo y resuelve. Te quedan 2 de ganancia.', h: j => { j.activa('Basalt Monolith', 'Untap'); j.resuelve(); } }] },
  { id: 'scepter-reversal', nombre: 'Isochron Scepter + Dramatic Reversal', familia: 'Maná', gana: 'Maná y hechizos lanzados sin límite',
    cartas: [['Sol Ring', 'bf'], ['Mind Stone', 'bf'], ['Isochron Scepter', 'hand'], ['Dramatic Reversal', 'hand']], mana: 'CC',
    ayuda: [{ de: ['Sol Ring', 'Mind Stone'], uno: 'una de las cartas que dan maná', pide: 'cartas que no sean tierras y den 3 de maná entre todas', mana: 3 }],
    idea: 'Isochron Scepter guarda Dramatic Reversal y lanza una copia por {2}. La copia endereza todo lo que no sea tierra, también el Scepter. Si tus artefactos dan 3 o más, sobra maná.',
    ojo: 'Las tierras no se enderezan: el maná tiene que venir de artefactos o criaturas. Si alguien destruye el Scepter en respuesta a la habilidad, igual puedes lanzar esa copia, pero no hay más vueltas.',
    inicio: [
      { t: 'Lanza Isochron Scepter por {2}. Al entrar se dispara su impronta.', h: j => { j.lanza('Isochron Scepter'); j.resuelve(2); } },
      { t: 'Exilia Dramatic Reversal de tu mano: queda unida al Scepter.', h: j => j.graba('Isochron Scepter', 'Dramatic Reversal') }],
    vuelta: [
      { t: 'Gira Sol Ring y Mind Stone: {C}{C}{C}.', h: j => { j.activa('Sol Ring', 'Add'); j.activa('Mind Stone', 'Add'); } },
      { t: 'Paga {2} y gira Isochron Scepter. Al resolverse, puedes copiar la carta exiliada.', h: j => { j.activa('Isochron Scepter', 'copy the exiled'); j.resuelve(); } },
      { t: 'Lanza la copia de Dramatic Reversal sin pagar su coste. La carta sigue en el exilio.', h: j => j.lanzaCopia() },
      { t: 'Resuelve la copia: se enderezan Sol Ring, Mind Stone y el Scepter. Te queda 1 de ganancia.', h: j => j.resuelve() }] },
  { id: 'priest-mantle', nombre: 'Priest of Titania + Umbral Mantle', familia: 'Maná', gana: 'Maná verde sin límite y una criatura enorme',
    cartas: [['Priest of Titania', 'bf'], ['Umbral Mantle', 'bf', 'Priest of Titania'], ['Llanowar Elves', 'bf'], ['Elvish Mystic', 'bf'], ['Fyndhorn Elves', 'bf']], mana: '',
    ayuda: [{ de: ['Llanowar Elves', 'Elvish Mystic', 'Fyndhorn Elves'], uno: 'uno de los otros Elfos', pide: 'otros tres Elfos', cuantas: 3, sirve: k => isType(k, 'creature') && isType(k, 'elf') }],
    idea: 'Priest of Titania da {G} por cada Elfo en la mesa. Umbral Mantle la endereza por {3} y le da +2/+2. Con 4 Elfos sobra 1 en cada vuelta.',
    ojo: 'Cuentan los Elfos de todos los jugadores. Priest of Titania no puede tener mareo de invocación, porque el símbolo {Q} de Umbral Mantle también lo exige.',
    vuelta: [
      { t: 'Gira Priest of Titania: hay 4 Elfos, así que da {G}{G}{G}{G}.', h: j => j.activa('Priest of Titania', 'Add') },
      { t: 'Paga {3} y enderézala: es parte del coste de la habilidad que le da Umbral Mantle.', h: j => j.activa('Priest of Titania', '{Q}') },
      { t: 'Resuelve: +2/+2 hasta el fin del turno. Te queda 1 de ganancia.', h: j => j.resuelve() }] },
  { id: 'archdruid-staff', nombre: 'Elvish Archdruid + Staff of Domination', familia: 'Maná', gana: 'Maná verde sin límite, y con él vidas y cartas',
    cartas: [['Elvish Archdruid', 'bf'], ['Staff of Domination', 'bf'], ['Llanowar Elves', 'bf'], ['Elvish Mystic', 'bf'], ['Fyndhorn Elves', 'bf'], ['Arbor Elf', 'bf']], mana: '',
    ayuda: [{ de: ['Llanowar Elves', 'Elvish Mystic', 'Fyndhorn Elves', 'Arbor Elf'], uno: 'uno de los otros Elfos', pide: 'otros cuatro Elfos', cuantas: 4, sirve: k => isType(k, 'creature') && isType(k, 'elf') }],
    idea: 'Elvish Archdruid da {G} por cada Elfo que controlas. Staff of Domination la endereza por {3} y se endereza a sí mismo por {1}. Con 5 Elfos sobra 1 en cada vuelta.',
    ojo: 'Con el maná acumulado, el mismo Staff gana vidas ({2}) y roba cartas ({5}), enderezándolo cada vez por {1}. Sirve cualquier criatura que dé 5 o más.',
    vuelta: [
      { t: 'Gira Elvish Archdruid: controlas 5 Elfos, así que da {G}{G}{G}{G}{G}.', h: j => j.activa('Elvish Archdruid', 'Add') },
      { t: 'Paga {3}, gira Staff of Domination y endereza a Elvish Archdruid.', h: j => { j.activa('Staff of Domination', 'Untap target'); j.apunta('Elvish Archdruid'); j.resuelve(); } },
      { t: 'Paga {1} para enderezar el Staff. Te queda 1 de ganancia.', h: j => { j.activa('Staff of Domination', 'Untap this'); j.resuelve(); } }] },
  { id: 'tender-freed', nombre: 'Bloom Tender + Freed from the Real', familia: 'Maná', gana: 'Maná verde sin límite',
    cartas: [['Bloom Tender', 'bf'], ['Freed from the Real', 'bf', 'Bloom Tender']], mana: '',
    idea: 'Bloom Tender da un maná de cada color que haya entre tus permanentes. Freed from the Real es azul: da {G}{U}, y enderezarla cuesta solo {U}.',
    ojo: 'Con más colores en la mesa gana más en cada vuelta. Bloom Tender no puede tener mareo de invocación.',
    vuelta: [
      { t: 'Gira Bloom Tender: tienes un permanente verde y uno azul, así que da {G}{U}.', h: j => j.activa('Bloom Tender', 'For each') },
      { t: 'Paga {U} en Freed from the Real para enderezarla y resuelve. Te queda {G} de ganancia.', h: j => { j.activa('Freed from the Real', 'Untap'); j.resuelve(); } }] },
  { id: 'devoted-vizier', nombre: 'Devoted Druid + Vizier of Remedies', familia: 'Maná', gana: 'Maná verde sin límite',
    cartas: [['Devoted Druid', 'bf'], ['Vizier of Remedies', 'bf']], mana: '',
    idea: 'Devoted Druid se endereza poniéndose un contador -1/-1. Vizier of Remedies hace que se ponga uno menos, o sea ninguno: enderezarse sale gratis.',
    ojo: 'El coste se considera pagado aunque no llegue ningún contador. Si Vizier sale del campo, el siguiente contador sí se pone. Devoted Druid no puede tener mareo de invocación.',
    vuelta: [
      { t: 'Gira Devoted Druid: {G}.', h: j => j.activa('Devoted Druid', 'Add') },
      { t: 'Enderézala con el coste del contador: Vizier lo deja en 0. Resuelve, y te queda {G} de ganancia.', h: j => { j.activa('Devoted Druid', 'Untap'); j.resuelve(); } }] },
  { id: 'earthcraft-nest', nombre: 'Earthcraft + Squirrel Nest', familia: 'Criaturas', gana: 'Ardillas sin límite',
    cartas: [['Forest', 'bf'], ['Earthcraft', 'bf'], ['Squirrel Nest', 'bf', 'Forest']], mana: '',
    ayuda: [{ de: ['Forest'], pide: 'una tierra básica', sirve: k => isType(k, 'basic') && isType(k, 'land') }],
    idea: 'Squirrel Nest le da a una tierra básica la habilidad de girarse para crear una Ardilla. Earthcraft gira esa Ardilla para enderezar la tierra.',
    ojo: 'La Ardilla recién creada sirve: girarla para Earthcraft no usa el símbolo {T}, así que el mareo no importa. Todas quedan giradas; atacan en tu próximo turno.',
    vuelta: [
      { t: 'Gira Forest con la habilidad que le da Squirrel Nest y resuelve: entra una Ardilla 1/1.', h: j => { j.activa('Forest', 'Create'); j.resuelve(); } },
      { t: 'Gira esa Ardilla con Earthcraft y apunta a Forest.', h: j => { j.activa('Earthcraft', 'Untap', null, 'Squirrel'); j.apunta('Forest'); } },
      { t: 'Resuelve: Forest se endereza y queda lista para otra Ardilla.', h: j => j.resuelve() }] },
  { id: 'gond-guard', nombre: 'Presence of Gond + Midnight Guard', familia: 'Criaturas', gana: 'Elfos sin límite, y con Impact Tremors, daño sin límite',
    cartas: [['Midnight Guard', 'bf'], ['Presence of Gond', 'bf', 'Midnight Guard'], ['Impact Tremors', 'bf']], mana: '',
    ayuda: [{ de: ['Impact Tremors'], siempre: true, pide: 'sin Impact Tremors ya tienes los Elfos sin límite; con ella, además, haces daño' }],
    idea: 'Presence of Gond deja que Midnight Guard se gire para crear un Elfo. Cuando entra otra criatura, Midnight Guard se endereza.',
    ojo: 'Midnight Guard no puede tener mareo de invocación. Impact Tremors no es parte del combo: es una forma de ganar en el mismo turno, sin esperar a atacar.',
    vuelta: [
      { t: 'Gira Midnight Guard: la habilidad que le da Presence of Gond va a la pila.', h: j => j.activa('Midnight Guard', 'Create') },
      { t: 'Resuelve: entra un Elfo 1/1 y se disparan Midnight Guard e Impact Tremors.', h: j => j.resuelve() },
      { t: 'Resuelve los dos disparos: 1 de daño a cada oponente y Midnight Guard queda enderezada.', h: j => j.resuelve(2) }] },
  { id: 'broodscale-crusade', nombre: "Basking Broodscale + Cathars' Crusade", familia: 'Criaturas', gana: 'Fichas, contadores y maná incoloro sin límite',
    cartas: [['Basking Broodscale', 'bf'], ["Cathars' Crusade", 'bf']], mana: 'GG',
    idea: "Un contador en Broodscale crea un Eldrazi Spawn. Al entrar, Cathars' Crusade pone un contador en cada criatura tuya, también en Broodscale, y todo empieza otra vez.",
    ojo: 'Crear la ficha es opcional: paras cuando quieras. Cada Eldrazi Spawn se puede sacrificar por {C}.',
    inicio: [{ t: 'Paga {1}{G} y adapta 1 con Basking Broodscale: recibe su primer contador +1/+1.', h: j => { j.activa('Basking Broodscale', 'Adapt'); j.resuelve(); } }],
    vuelta: [
      { t: "Se resuelve el disparo de Broodscale: entra un Eldrazi Spawn y se dispara Cathars' Crusade.", h: j => j.resuelve() },
      { t: "Se resuelve Cathars' Crusade: un contador +1/+1 a cada criatura tuya, y Broodscale vuelve a dispararse.", h: j => j.resuelve() }] },
  { id: 'baloth-denizen', nombre: 'Herd Baloth + Ivy Lane Denizen', familia: 'Criaturas', gana: 'Bestias 4/4 y contadores +1/+1 sin límite',
    cartas: [['Herd Baloth', 'bf'], ['Ivy Lane Denizen', 'bf'], ['Llanowar Elves', 'hand']], mana: 'G',
    ayuda: [{ de: ['Llanowar Elves'], pide: 'otra criatura verde', sirve: k => isType(k, 'creature') && (k.c || '').includes('G') }],
    idea: 'Un contador en Herd Baloth crea una Bestia verde 4/4. Cuando entra otra criatura verde, Ivy Lane Denizen pone un contador: siempre en Herd Baloth.',
    ojo: 'Para empezar basta cualquier criatura verde o cualquier contador +1/+1 en Herd Baloth. Crear la Bestia es opcional: paras cuando quieras.',
    inicio: [{ t: 'Lanza Llanowar Elves por {G}. Al entrar se dispara Ivy Lane Denizen.', h: j => { j.lanza('Llanowar Elves'); j.resuelve(); } }],
    vuelta: [
      { t: 'Ivy Lane Denizen apunta a Herd Baloth: recibe un contador +1/+1 y se dispara.', h: j => { j.apunta('Herd Baloth'); j.resuelve(); } },
      { t: 'Se resuelve Herd Baloth: entra una Bestia verde 4/4 y vuelve a dispararse Ivy Lane Denizen.', h: j => j.resuelve() }] },
  { id: 'ulalek-fleshraker', nombre: 'Ulalek + Glaring Fleshraker + Echoes of Eternity', familia: 'Daño', gana: 'Daño, fichas y copias sin límite',
    cartas: [['Ulalek, Fused Atrocity', 'bf'], ['Glaring Fleshraker', 'bf'], ['Echoes of Eternity', 'bf'], ['Matter Reshaper', 'hand']], mana: 'CCCCC',
    ayuda: [{ de: ['Matter Reshaper'], pide: 'otra criatura Eldrazi incolora, y {C}{C} además de su coste', sirve: k => isType(k, 'eldrazi') && isType(k, 'creature') && !(k.c || '').length }],
    idea: 'Echoes of Eternity hace que Ulalek se dispare dos veces. Cada disparo de Ulalek copia al otro junto con los de Fleshraker, y los Eldrazi Spawn que salen pagan el {C}{C} de la copia siguiente.',
    ojo: 'El truco es el orden: las copias entran juntas a la pila y tú decides cómo quedan (CR 405.3). La copia de Ulalek va debajo de las demás.',
    inicio: [
      { t: 'Lanza Matter Reshaper por {2}{C}: se disparan Ulalek, Glaring Fleshraker y Echoes of Eternity.', h: j => { j.lanza('Matter Reshaper'); ulalekArriba(); } }],
    vuelta: [
      { t: 'Resuelve un disparo de Ulalek y paga {C}{C}: copia el hechizo y todo lo demás de la pila. Deja la copia de Ulalek debajo de las otras.', h: j => {
        const n = S.stack.length - 1; if (!/^Ulalek/.test((S.stack[n] || {}).name)) throw new Error('arriba de la pila no está Ulalek');
        if ((S.pool.you.match(/C/g) || []).length < 2) throw new Error('faltan {C}{C} para pagar Ulalek');
        const ya = new Set(S.stack.map(o => o.id)); j.resuelve(); copiasEnOrden(S.stack.findIndex(o => !ya.has(o.id))); } },
      { t: 'Resuelve las demás copias: entran Eldrazi Spawn y una copia de Matter Reshaper, y cada criatura incolora hace daño.', h: j => {
        const u = [...S.stack].reverse().find(o => /^Ulalek/.test(o.name)); if (!u) throw new Error('no queda ningún disparo de Ulalek');
        for (let k = 0; S.stack.length && S.stack[S.stack.length - 1].id !== u.id; k++) { if (k > 200) throw new Error('son demasiadas copias para un solo paso'); j.resuelve(); } } },
      { t: 'Sacrifica dos Eldrazi Spawn: {C}{C} para pagar la copia de Ulalek que quedó esperando.', h: j => j.sacrifica('Eldrazi Spawn', 2) }] },
  { id: 'exquisite-sanguine', nombre: 'Exquisite Blood + Sanguine Bond', familia: 'Vida', gana: 'Los oponentes pierden todas sus vidas y tú las ganas',
    cartas: [['Exquisite Blood', 'bf'], ['Sanguine Bond', 'bf'], ['Radiant Fountain', 'hand']], mana: '',
    ayuda: [{ de: ['Radiant Fountain'], siempre: true, pide: 'algo que lo eche a andar: ganar vidas o quitarle vidas a un oponente, hasta con un ataque' }],
    idea: 'Cuando un oponente pierde vidas, Exquisite Blood te hace ganar las mismas. Cuando ganas vidas, Sanguine Bond hace que un oponente las pierda. Una enciende a la otra.',
    ojo: 'Basta ganar una vida, o que un oponente pierda una, para empezar. Aquí se usa Radiant Fountain. Nada es opcional: sigue solo hasta que no queden oponentes. En cada vuelta eliges a cuál.',
    inicio: [{ t: 'Juega Radiant Fountain y resuelve su disparo: ganas 2 vidas y se dispara Sanguine Bond.', h: j => { j.lanza('Radiant Fountain'); j.resuelve(); } }],
    vuelta: [
      { t: 'Sanguine Bond apunta a un oponente: pierde las vidas que ganaste, y se dispara Exquisite Blood.', h: j => { j.apunta('rival'); j.resuelve(); } },
      { t: 'Se resuelve Exquisite Blood: ganas las mismas vidas y vuelve a dispararse Sanguine Bond.', h: j => j.resuelve() }] },
  { id: 'conqueror-vito', nombre: 'Bloodthirsty Conqueror + Vito', familia: 'Vida', gana: 'Los oponentes pierden todas sus vidas y tú las ganas',
    cartas: [['Bloodthirsty Conqueror', 'bf'], ['Vito, Thorn of the Dusk Rose', 'bf'], ['Radiant Fountain', 'hand']], mana: '',
    ayuda: [{ de: ['Radiant Fountain'], siempre: true, pide: 'algo que lo eche a andar: ganar vidas o quitarle vidas a un oponente, hasta con un ataque' }],
    idea: 'Es el mismo combo de Exquisite Blood y Sanguine Bond, pero con criaturas: Conqueror te hace ganar lo que el rival pierde, y Vito le quita lo que tú ganas.',
    ojo: 'Las cuatro cartas se mezclan entre sí: sirve cualquiera de las dos que te hacen ganar con cualquiera de las dos que quitan. Un golpe de Conqueror también lo enciende.',
    inicio: [{ t: 'Juega Radiant Fountain y resuelve su disparo: ganas 2 vidas y se dispara Vito.', h: j => { j.lanza('Radiant Fountain'); j.resuelve(); } }],
    vuelta: [
      { t: 'Vito apunta a un oponente: pierde las vidas que ganaste, y se dispara Bloodthirsty Conqueror.', h: j => { j.apunta('rival'); j.resuelve(); } },
      { t: 'Se resuelve Conqueror: ganas las mismas vidas y vuelve a dispararse Vito.', h: j => j.resuelve() }] },
  { id: 'exquisite-priest', nombre: 'Exquisite Blood + Marauding Blight-Priest', familia: 'Vida', gana: 'Todos los oponentes pierden sus vidas a la vez',
    cartas: [['Exquisite Blood', 'bf'], ['Marauding Blight-Priest', 'bf'], ['Radiant Fountain', 'hand']], mana: '',
    ayuda: [{ de: ['Radiant Fountain'], siempre: true, pide: 'algo que lo eche a andar: ganar vidas o quitarle vidas a un oponente, hasta con un ataque' }],
    idea: 'Cada vez que ganas vidas, Marauding Blight-Priest le quita 1 a cada oponente. Exquisite Blood se dispara una vez por cada oponente que perdió, y cada disparo te hace ganar otra vez.',
    ojo: 'No elige a nadie: les quita a todos, así que no importa si un oponente no puede ser objetivo. Con varios oponentes la pila crece en cada vuelta.',
    inicio: [{ t: 'Juega Radiant Fountain y resuelve su disparo: ganas 2 vidas y se dispara Marauding Blight-Priest.', h: j => { j.lanza('Radiant Fountain'); j.resuelve(); } }],
    vuelta: [
      { t: 'Se resuelve Marauding Blight-Priest: cada oponente pierde 1 vida y Exquisite Blood se dispara por cada uno.', h: j => j.resuelve() },
      { t: 'Se resuelve un disparo de Exquisite Blood: ganas 1 vida y Marauding Blight-Priest vuelve a dispararse.', h: j => j.resuelve() }] },
  { id: 'heliod-ballista', nombre: 'Heliod, Sun-Crowned + Walking Ballista', familia: 'Vida', gana: 'Daño a cualquier objetivo y vidas sin límite',
    cartas: [['Heliod, Sun-Crowned', 'bf'], ['Walking Ballista', 'bf', '', 2]], mana: 'WW',
    ayuda: [{ de: [], siempre: true, pide: 'lanzar Walking Ballista con X igual a 2 o más' }],
    idea: 'Heliod le da vínculo vital a Walking Ballista. Cada contador que quitas hace 1 de daño, el daño te da 1 vida, y al ganar vida Heliod le devuelve el contador.',
    ojo: 'Ballista necesita 2 contadores para partir: con uno solo quedaría 0/0 al quitárselo y moriría antes de recuperarlo. Heliod funciona aunque no sea criatura por falta de devoción.',
    inicio: [{ t: 'Paga {1}{W} de Heliod y apunta a Walking Ballista: gana vínculo vital hasta el fin del turno.', h: j => { j.activa('Heliod, Sun-Crowned', 'lifelink'); j.apunta('Walking Ballista'); j.resuelve(); } }],
    vuelta: [
      { t: 'Quita un contador de Walking Ballista y apunta a un oponente.', h: j => { j.activa('Walking Ballista', 'any target'); j.apunta('rival'); } },
      { t: 'Resuelve: 1 de daño, ganas 1 vida por el vínculo vital y se dispara Heliod.', h: j => j.resuelve() },
      { t: 'Heliod apunta a Walking Ballista: recupera su contador.', h: j => { j.apunta('Walking Ballista'); j.resuelve(); } }] },
  { id: 'archangel-feeder', nombre: 'Archangel of Thune + Spike Feeder', familia: 'Vida', gana: 'Vidas sin límite y tus otras criaturas enormes',
    cartas: [['Archangel of Thune', 'bf'], ['Spike Feeder', 'bf']], mana: '',
    idea: 'Spike Feeder cambia un contador +1/+1 por 2 vidas. Al ganar vidas, Archangel of Thune pone un contador en cada criatura tuya, también en Spike Feeder.',
    ojo: 'No quites los dos contadores de Spike Feeder a la vez: es 0/0 y moriría antes de recuperar uno. Archangel of Thune vuela, así que ese mismo turno puede atacar enorme.',
    vuelta: [
      { t: 'Quita un contador de Spike Feeder y resuelve: ganas 2 vidas y se dispara Archangel of Thune.', h: j => { j.activa('Spike Feeder', 'gain'); j.resuelve(); } },
      { t: 'Se resuelve Archangel of Thune: un contador +1/+1 a cada criatura tuya. Spike Feeder queda como partió.', h: j => j.resuelve() }] },
  { id: 'paladin-mentor', nombre: 'Famished Paladin + Resplendent Mentor', familia: 'Vida', gana: 'Vidas sin límite',
    cartas: [['Famished Paladin', 'bf'], ['Resplendent Mentor', 'bf']], mana: '',
    idea: 'Resplendent Mentor deja que tus criaturas blancas se giren para ganar 1 vida. Famished Paladin se endereza cada vez que ganas vidas.',
    ojo: 'Por sí solo no gana la partida: junta vidas. Con Marauding Blight-Priest o Sanguine Bond en el campo, cada vuelta también le quita vidas a los oponentes.',
    vuelta: [
      { t: 'Gira Famished Paladin y resuelve: ganas 1 vida y se dispara.', h: j => { j.activa('Famished Paladin', 'gain 1 life'); j.resuelve(); } },
      { t: 'Se resuelve su disparo: Famished Paladin se endereza.', h: j => j.resuelve() }] },
  { id: 'reservoir-exquisite', nombre: 'Aetherflux Reservoir + Exquisite Blood', familia: 'Vida', gana: '50 de daño, las veces que quieras',
    cartas: [['Aetherflux Reservoir', 'bf'], ['Exquisite Blood', 'bf']], mana: '', vida: 60,
    ayuda: [{ de: [], siempre: true, pide: 'llegar a más de 50 vidas' }],
    idea: 'Aetherflux Reservoir cobra 50 vidas por hacer 50 de daño. Exquisite Blood te devuelve las 50 que perdió el oponente, y puedes pagar otra vez.',
    ojo: 'Necesitas más de 50 vidas para empezar: con 50 justas quedas en 0 al pagar y pierdes antes de recuperarlas. Aquí partes con 60.',
    vuelta: [
      { t: 'Paga 50 vidas y apunta a un oponente.', h: j => { j.activa('Aetherflux Reservoir', '50 damage'); j.apunta('rival'); } },
      { t: 'Resuelve: 50 de daño, y Exquisite Blood se dispara.', h: j => j.resuelve() },
      { t: 'Se resuelve Exquisite Blood: ganas 50 vidas y estás como al principio.', h: j => j.resuelve() }] },
  { id: 'kiki-conscripts', nombre: 'Kiki-Jiki, Mirror Breaker + Zealous Conscripts', familia: 'Copiar', gana: 'Criaturas 3/3 con prisa, sin límite',
    cartas: [['Kiki-Jiki, Mirror Breaker', 'bf'], ['Zealous Conscripts', 'bf']], mana: '',
    idea: 'Kiki-Jiki se gira para copiar a Zealous Conscripts. La copia, al entrar, toma el control de un permanente y lo endereza: eliges a Kiki-Jiki, que ya es tuyo, y puede copiar otra vez.',
    ojo: 'Las copias se sacrifican al empezar el paso final: hay que atacar este mismo turno. Si un rival mata a Kiki-Jiki en respuesta, la última copia no tiene a quién enderezar y se acaba.',
    vuelta: [
      { t: 'Gira Kiki-Jiki apuntando a Zealous Conscripts y resuelve: entra una copia con prisa y se dispara.', h: j => { j.activa('Kiki-Jiki, Mirror Breaker', 'Create'); j.apunta('Zealous Conscripts'); j.resuelve(); } },
      { t: 'El disparo de la copia apunta a Kiki-Jiki: se endereza y todo queda como al principio, con una criatura más.', h: j => { j.apunta('Kiki-Jiki, Mirror Breaker'); j.resuelve(); } }] },
  { id: 'kiki-pestermite', nombre: 'Kiki-Jiki, Mirror Breaker + Pestermite', familia: 'Copiar', gana: 'Criaturas voladoras 2/1 con prisa, sin límite',
    cartas: [['Kiki-Jiki, Mirror Breaker', 'bf'], ['Pestermite', 'bf']], mana: '',
    idea: 'Cada copia de Pestermite gira o endereza un permanente al entrar. Si endereza a Kiki-Jiki, hay otra copia.',
    ojo: 'Las copias vuelan y tienen prisa, pero se sacrifican al empezar el paso final. Kiki-Jiki no puede copiar criaturas legendarias.',
    vuelta: [
      { t: 'Gira Kiki-Jiki apuntando a Pestermite y resuelve: entra la copia y se dispara.', h: j => { j.activa('Kiki-Jiki, Mirror Breaker', 'Create'); j.apunta('Pestermite'); j.resuelve(); } },
      { t: 'La copia endereza a Kiki-Jiki.', h: j => { j.apunta('Kiki-Jiki, Mirror Breaker'); j.resuelve(); } }] },
  { id: 'twin-exarch', nombre: 'Splinter Twin + Deceiver Exarch', familia: 'Copiar', gana: 'Criaturas 1/4 con prisa, sin límite',
    cartas: [['Deceiver Exarch', 'bf'], ['Splinter Twin', 'bf', 'Deceiver Exarch']], mana: '',
    idea: 'Splinter Twin le da a Deceiver Exarch la habilidad de copiarse a sí mismo. Cada copia, al entrar, endereza al original.',
    ojo: 'Las copias se exilian al empezar el paso final. El Exarch original no puede tener mareo de invocación: por eso se suele jugar al final del turno del rival y encantarlo en el tuyo.',
    vuelta: [
      { t: 'Gira Deceiver Exarch con la habilidad de Splinter Twin y resuelve: entra una copia con prisa.', h: j => { j.activa('Deceiver Exarch', 'Create a token'); j.resuelve(); } },
      { t: 'La copia se dispara: eliges el modo «enderezar» y apuntas al original.', h: j => { j.modo('Untap'); j.apunta('Deceiver Exarch'); j.resuelve(); } }] },
  { id: 'saheeli-felidar', nombre: 'Saheeli Rai + Felidar Guardian', familia: 'Copiar', gana: 'Criaturas 1/4 con prisa, sin límite',
    cartas: [['Saheeli Rai', 'bf'], ['Felidar Guardian', 'bf']], mana: '', noUsa: { 'Saheeli Rai': 'Search your library' },
    idea: 'Saheeli copia a Felidar Guardian con su −2. La copia, al entrar, parpadea a Saheeli: vuelve como un planeswalker nuevo, con 3 de lealtad y sin haber usado su habilidad este turno.',
    ojo: 'Se hace en tu fase principal con la pila vacía. Las copias se exilian al empezar el paso final. El −7 de Saheeli no se usa aquí, y Playmat no lo hace solo.',
    vuelta: [
      { t: 'Usa el −2 de Saheeli apuntando a Felidar Guardian y resuelve: entra una copia con prisa.', h: j => { j.activa('Saheeli Rai', 'Create a token'); j.apunta('Felidar Guardian'); j.resuelve(); } },
      { t: 'La copia exilia a Saheeli y la devuelve: es un objeto nuevo, con toda su lealtad.', h: j => { j.apunta('Saheeli Rai'); j.resuelve(); } }] },
  { id: 'dualcaster-twinflame', nombre: 'Dualcaster Mage + Twinflame', familia: 'Copiar', gana: 'Criaturas 2/2 con prisa, sin límite',
    cartas: [['Memnite', 'bf'], ['Twinflame', 'hand'], ['Dualcaster Mage', 'hand']], mana: 'RRRRR',
    ayuda: [{ de: ['Memnite'], pide: 'otra criatura', sirve: k => isType(k, 'creature') }],
    idea: 'Con Twinflame esperando en la pila, Dualcaster Mage lo copia y la copia apunta al propio Dualcaster. Entra otro Dualcaster, que vuelve a copiar el Twinflame original.',
    ojo: 'Necesitas otra criatura (aquí Memnite, sirve cualquiera) para lanzar Twinflame con un objetivo. También funciona con Heat Shimmer o Molten Duplication. Si contrarrestan el Twinflame original, ya no hay qué copiar.',
    inicio: [
      { t: 'Lanza Twinflame apuntando a Memnite, y no lo resuelvas todavía.', h: j => { j.lanza('Twinflame'); j.apunta('Memnite'); } },
      { t: 'En respuesta lanza Dualcaster Mage, que tiene destello. Al entrar se dispara y apunta a Twinflame.', h: j => { j.lanza('Dualcaster Mage'); j.resuelve(); j.apunta('Twinflame'); } }],
    vuelta: [
      { t: 'Se resuelve el disparo: hay una copia de Twinflame, y le cambias el objetivo a Dualcaster Mage.', h: j => { j.resuelve(); j.apunta('Dualcaster Mage'); } },
      { t: 'Se resuelve la copia: entra otro Dualcaster Mage con prisa. Su disparo apunta de nuevo al Twinflame original.', h: j => { j.resuelve(); j.apunta('Twinflame'); } }] },
  { id: 'kiki-angel', nombre: 'Kiki-Jiki, Mirror Breaker + Restoration Angel', familia: 'Parpadear', gana: 'Criaturas voladoras 3/4 con prisa, sin límite',
    cartas: [['Kiki-Jiki, Mirror Breaker', 'bf'], ['Restoration Angel', 'bf']], mana: '',
    idea: 'La copia de Restoration Angel exilia a Kiki-Jiki y lo devuelve al campo. Vuelve como una carta nueva: enderezado, y con prisa puede copiar de inmediato.',
    ojo: 'Restoration Angel no puede parpadear a otro ángel, pero Kiki-Jiki es un trasgo. Las copias se sacrifican al empezar el paso final.',
    vuelta: [
      { t: 'Gira Kiki-Jiki apuntando a Restoration Angel y resuelve: entra la copia y se dispara.', h: j => { j.activa('Kiki-Jiki, Mirror Breaker', 'Create'); j.apunta('Restoration Angel'); j.resuelve(); } },
      { t: 'La copia parpadea a Kiki-Jiki: vuelve enderezado y con prisa.', h: j => { j.apunta('Kiki-Jiki, Mirror Breaker'); j.resuelve(); } }] },
  { id: 'deadeye-drake', nombre: 'Deadeye Navigator + Peregrine Drake', familia: 'Parpadear', gana: 'Maná sin límite',
    cartas: [['Deadeye Navigator', 'bf'], ['Peregrine Drake', 'hand'], ...Array.from({ length: 5 }, () => ['Island', 'bf'])], mana: '',
    ayuda: [{ de: ['Island'], siempre: true, pide: 'cinco tierras en el campo, alguna que dé {U}' }],
    idea: 'Al emparejarse, Deadeye Navigator le da a Peregrine Drake la habilidad de parpadearse por {1}{U}. Cada vez que el Drake entra, endereza cinco tierras: gastas 2 y recuperas 5.',
    ojo: 'Con cinco tierras que den 1 sobran 3 por vuelta; con tres ya sobra 1. Al volver, el Drake es una carta nueva: hay que emparejarlo otra vez, y Playmat pone ese disparo solo.',
    inicio: [
      { t: 'Gira las cinco Island y lanza Peregrine Drake. Al entrar pasan dos cosas: se empareja con Deadeye Navigator y endereza las cinco tierras.', h: j => { j.gira('Island', 5); j.lanza('Peregrine Drake'); j.resuelve(3); } }],
    vuelta: [
      { t: 'Gira las cinco Island: {U}{U}{U}{U}{U}.', h: j => j.gira('Island', 5) },
      { t: 'Paga {1}{U} y parpadea a Peregrine Drake: sale y vuelve al campo.', h: j => { j.activa('Peregrine Drake', 'Exile this creature'); j.resuelve(); } },
      { t: 'Se resuelven los dos disparos: quedan emparejados y se enderezan las tierras.', h: j => j.resuelve(2) }] },
  { id: 'flicker-mago', nombre: 'Ghostly Flicker + Archaeomancer + Peregrine Drake', familia: 'Parpadear', gana: 'Maná y hechizos lanzados sin límite',
    cartas: [['Archaeomancer', 'bf', null, 0, true], ['Peregrine Drake', 'bf', null, 0, true], ['Ghostly Flicker', 'hand'], ...Array.from({ length: 5 }, () => ['Island', 'bf'])], mana: '',
    ayuda: [{ de: ['Island'], siempre: true, pide: 'cinco tierras en el campo, alguna que dé {U}' }],
    idea: 'Ghostly Flicker parpadea a las dos criaturas a la vez: Archaeomancer te devuelve Ghostly Flicker a la mano y Peregrine Drake endereza cinco tierras. Gastas 3 y recuperas 5.',
    ojo: 'Ghostly Flicker va al cementerio antes de que Archaeomancer se dispare, por eso lo puede recuperar. Si te exilian el cementerio en respuesta, se corta. Mnemonic Wall cumple el papel de Archaeomancer.',
    vuelta: [
      { t: 'Gira las cinco Island: {U}{U}{U}{U}{U}.', h: j => j.gira('Island', 5) },
      { t: 'Lanza Ghostly Flicker por {2}{U} apuntando a las dos criaturas y resuelve: salen juntas y vuelven juntas.', h: j => { j.lanza('Ghostly Flicker'); j.apunta('Archaeomancer', 'Peregrine Drake'); j.resuelve(); } },
      { t: 'Archaeomancer devuelve Ghostly Flicker a tu mano y Peregrine Drake endereza las tierras.', h: j => { j.apunta('Ghostly Flicker'); j.resuelve(2); } }] },
  { id: 'displacer-brood', nombre: 'Eldrazi Displacer + Brood Monitor + Impact Tremors', familia: 'Parpadear', gana: 'Daño a cada oponente, sin límite',
    cartas: [['Eldrazi Displacer', 'bf'], ['Brood Monitor', 'bf'], ['Impact Tremors', 'bf']], mana: 'CCC',
    idea: 'Parpadear a Brood Monitor cuesta {2}{C}, y al entrar deja tres Eldrazi Scion que dan {C} cada uno: el siguiente parpadeo se paga solo. Impact Tremors hace 1 de daño por cada criatura que entra: cuatro por vuelta.',
    ojo: 'Necesitas {2}{C} para el primer parpadeo. Sin Impact Tremors el combo igual da vueltas, pero no gana nada: hace falta algo que mire a las criaturas entrar o morir.',
    inicio: [{ t: 'Con el maná que tienes, Eldrazi Displacer parpadea a Brood Monitor. Entra girado y deja tres Eldrazi Scion: 4 de daño.', h: j => { j.activa('Eldrazi Displacer', 'Exile another'); j.apunta('Brood Monitor'); j.resuelve(6); } }],
    vuelta: [
      { t: 'Sacrifica los tres Eldrazi Scion: {C}{C}{C}.', h: j => j.sacrifica('Eldrazi Scion', 3) },
      { t: 'Paga {2}{C} y parpadea otra vez a Brood Monitor.', h: j => { j.activa('Eldrazi Displacer', 'Exile another'); j.apunta('Brood Monitor'); j.resuelve(); } },
      { t: 'Se resuelve todo: tres Scion nuevos y 4 de daño a cada oponente.', h: j => j.resuelve(5) }] },
  { id: 'crawler-altar', nombre: 'Gravecrawler + Phyrexian Altar + Blood Artist', familia: 'Cementerio', gana: 'Les quitas todas las vidas a los oponentes, una por una',
    cartas: [['Gravecrawler', 'bf', null, 0, true], ['Phyrexian Altar', 'bf'], ['Blood Artist', 'bf'], ['Carrion Feeder', 'bf']], mana: '',
    ayuda: [{ de: ['Carrion Feeder'], pide: 'otro Zombie, que se quede en el campo', sirve: k => isType(k, 'creature') && isType(k, 'zombie') }],
    idea: 'Gravecrawler se puede lanzar desde el cementerio por {B} mientras controles otro Zombi. Phyrexian Altar lo sacrifica por ese mismo {B}, y cada muerte dispara a Blood Artist.',
    ojo: 'Hace falta otro Zombi en el campo: aquí es Carrion Feeder, pero sirve cualquiera. Es un hechizo de criatura, así que solo funciona en tu fase principal, y si te exilian a Gravecrawler del cementerio se corta.',
    vuelta: [
      { t: 'Sacrifica Gravecrawler con Phyrexian Altar: {B}. Se dispara Blood Artist.', h: j => j.activa('Phyrexian Altar', 'Sacrifice a creature', 'B', 'Gravecrawler') },
      { t: 'Blood Artist apunta a un oponente y se resuelve: pierde 1 vida y tú ganas 1.', h: j => { j.apunta('rival'); j.resuelve(); } },
      { t: 'Lanza Gravecrawler desde el cementerio con ese {B} y resuelve: vuelve al campo.', h: j => { j.lanzaDelCementerio('Gravecrawler'); j.resuelve(); } }] },
  { id: 'crawler-soultrader', nombre: 'Gravecrawler + Warren Soultrader + Blood Artist', familia: 'Cementerio', gana: 'Les quitas todas las vidas a los oponentes, una por una',
    cartas: [['Gravecrawler', 'bf', null, 0, true], ['Warren Soultrader', 'bf'], ['Blood Artist', 'bf']], mana: '',
    idea: 'Warren Soultrader paga 1 vida y sacrifica a Gravecrawler para crear un Treasure. Blood Artist te devuelve la vida, y el Treasure paga el {B} para lanzar otra vez a Gravecrawler.',
    ojo: 'Warren Soultrader ya es Zombi, así que no hace falta otro. No puede sacrificarse a sí mismo. Resuelve a Blood Artist antes de seguir: es lo que te devuelve la vida que pagaste.',
    vuelta: [
      { t: 'Paga 1 vida y sacrifica a Gravecrawler con Warren Soultrader. Se dispara Blood Artist.', h: j => j.activa('Warren Soultrader', 'Treasure', null, 'Gravecrawler') },
      { t: 'Blood Artist apunta a un oponente: pierde 1 vida y tú recuperas la tuya. Después entra el Treasure.', h: j => { j.apunta('rival'); j.resuelve(2); } },
      { t: 'Sacrifica el Treasure por {B} y lanza a Gravecrawler desde el cementerio.', h: j => { j.gira('Treasure', 1, 'B'); j.lanzaDelCementerio('Gravecrawler'); j.resuelve(); } }] },
  { id: 'mikaeus-triskelion', nombre: 'Mikaeus, the Unhallowed + Triskelion', familia: 'Cementerio', gana: 'Daño a cualquier objetivo, sin límite',
    cartas: [['Mikaeus, the Unhallowed', 'bf'], ['Triskelion', 'bf']], mana: '', noUsa: { 'Mikaeus, the Unhallowed': 'Whenever a Human' },
    idea: 'Mikaeus les da inmortal a tus criaturas que no son Humano. Triskelion usa todos sus contadores: con unos hace daño y con los otros se mata. Como murió sin contadores, vuelve con cuatro.',
    ojo: 'Al morir no puede tener ningún contador +1/+1, así que hay que gastarlos todos. Mikaeus le da +1/+1: sin contadores es 2/2 y tiene que hacerse exactamente 2 de daño. Playmat no aplica la parte de Mikaeus sobre los Humanos que te hacen daño: aquí no se usa.',
    inicio: [
      { t: 'La primera vez tiene tres contadores. Quita uno y apunta a un oponente: 1 de daño.', h: j => { j.activa('Triskelion', 'any target'); j.apunta('rival'); j.resuelve(); } },
      { t: 'Quita los otros dos apuntando a Triskelion: queda 2/2 con 2 de daño, muere y se dispara inmortal. Vuelve con sus tres contadores y uno más.', h: j => { for (let i = 0; i < 2; i++) { j.activa('Triskelion', 'any target'); j.apunta('Triskelion'); j.resuelve(); } j.resuelve(); } }],
    vuelta: [
      { t: 'Quita dos contadores apuntando a un oponente: 2 de daño.', h: j => { for (let i = 0; i < 2; i++) { j.activa('Triskelion', 'any target'); j.apunta('rival'); j.resuelve(); } } },
      { t: 'Quita los otros dos apuntando a Triskelion: queda 2/2 con 2 de daño y muere.', h: j => { for (let i = 0; i < 2; i++) { j.activa('Triskelion', 'any target'); j.apunta('Triskelion'); j.resuelve(); } } },
      { t: 'Se resuelve inmortal: vuelve otra vez con cuatro contadores.', h: j => j.resuelve() }] },
  { id: 'mikaeus-finks', nombre: "Mikaeus, the Unhallowed + Kitchen Finks + Ashnod's Altar", familia: 'Cementerio', gana: 'Maná incoloro y vidas sin límite',
    cartas: [['Mikaeus, the Unhallowed', 'bf'], ['Kitchen Finks', 'bf'], ["Ashnod's Altar", 'bf']], mana: '', noUsa: { 'Mikaeus, the Unhallowed': 'Whenever a Human' },
    idea: 'Kitchen Finks tiene persistir y Mikaeus le da inmortal. Cuando muere con un +1/+1 la devuelve persistir, y cuando muere con un -1/-1 la devuelve inmortal: siempre hay una que funciona.',
    ojo: 'La primera vez no tiene contadores y se disparan las dos: vuelve con la que se resuelva primero, y la otra no hace nada. Sirve cualquier criatura con persistir que no sea Humano. Playmat no aplica la parte de Mikaeus sobre los Humanos que te hacen daño: aquí no se usa.',
    inicio: [{ t: "Sacrifica Kitchen Finks con Ashnod's Altar: {C}{C}. Se disparan persistir e inmortal; resuelve inmortal primero y vuelve con un +1/+1.", h: j => { j.activa("Ashnod's Altar", 'Sacrifice', null, 'Kitchen Finks'); j.resuelve(3); } }],
    vuelta: [
      { t: 'Sacrifícala: {C}{C}. Tenía un +1/+1, así que solo se dispara persistir. Vuelve con un -1/-1 y ganas 2 vidas.', h: j => { j.activa("Ashnod's Altar", 'Sacrifice', null, 'Kitchen Finks'); j.resuelve(2); } },
      { t: 'Sacrifícala otra vez: {C}{C}. Tenía un -1/-1, así que solo se dispara inmortal. Vuelve con un +1/+1 y ganas 2 vidas.', h: j => { j.activa("Ashnod's Altar", 'Sacrifice', null, 'Kitchen Finks'); j.resuelve(2); } }] },
  { id: 'finks-vizier', nombre: 'Kitchen Finks + Vizier of Remedies + Viscera Seer', familia: 'Cementerio', gana: 'Vidas sin límite, y ordenas tu biblioteca',
    cartas: [['Kitchen Finks', 'bf', null, 0, true], ['Vizier of Remedies', 'bf'], ['Viscera Seer', 'bf']], mana: '',
    idea: 'Persistir devuelve a Kitchen Finks con un contador -1/-1, pero Vizier of Remedies hace que se ponga uno menos: ninguno. Como nunca tiene contadores, siempre vuelve, y cada vez ganas 2 vidas.',
    ojo: 'Viscera Seer sacrifica gratis y además adivina 1: con suficientes vueltas dejas arriba la carta que quieras. En esta mesa no hay biblioteca, así que esa parte no se ve. Melira, Sylvok Outcast cumple el papel de Vizier.',
    vuelta: [
      { t: 'Sacrifica a Kitchen Finks con Viscera Seer: se dispara persistir.', h: j => j.activa('Viscera Seer', 'Scry', null, 'Kitchen Finks') },
      { t: 'Se resuelve persistir: vuelve sin ningún contador, gracias a Vizier of Remedies.', h: j => j.resuelve() },
      { t: 'Se resuelve lo demás: ganas 2 vidas y adivinas 1.', h: j => j.resuelve(2) }] },
  { id: 'redcap-melira', nombre: 'Murderous Redcap + Melira + Goblin Bombardment', familia: 'Cementerio', gana: 'Daño a cualquier objetivo, sin límite',
    cartas: [['Murderous Redcap', 'bf', null, 0, true], ['Melira, Sylvok Outcast', 'bf'], ['Goblin Bombardment', 'bf']], mana: '', noUsa: { 'Melira, Sylvok Outcast': ['poison counters', 'lose infect'] },
    idea: 'Melira no deja que tus criaturas reciban contadores -1/-1, así que persistir devuelve a Murderous Redcap las veces que quieras. Cada vez que entra hace daño igual a su fuerza, y Goblin Bombardment suma 1 más.',
    ojo: 'Son 3 de daño por vuelta, y cada disparo elige su objetivo. Sirve cualquier carta que sacrifique criaturas gratis. Playmat no aplica lo que Melira dice sobre veneno e infectar: aquí no se usa.',
    vuelta: [
      { t: 'Sacrifica a Murderous Redcap con Goblin Bombardment y apunta a un oponente. Se dispara persistir.', h: j => { j.activa('Goblin Bombardment', 'Sacrifice', null, 'Murderous Redcap'); j.apunta('rival'); } },
      { t: 'Se resuelve persistir: Redcap vuelve sin contadores y su disparo apunta a un oponente.', h: j => { j.resuelve(); j.apunta('rival'); } },
      { t: 'Se resuelven los dos: 2 de daño de Redcap y 1 de Goblin Bombardment.', h: j => j.resuelve(2) }] },
  { id: 'skeleton-altar', nombre: "Reassembling Skeleton + Ashnod's Altar + Pitiless Plunderer", familia: 'Cementerio', gana: 'Maná incoloro y criaturas que mueren, sin límite',
    cartas: [['Reassembling Skeleton', 'gy'], ["Ashnod's Altar", 'bf'], ['Pitiless Plunderer', 'bf']], mana: 'CB',
    idea: "Reassembling Skeleton vuelve del cementerio por {1}{B}. Sacrificarlo con Ashnod's Altar da {C}{C} y Pitiless Plunderer deja un Treasure para el {B}: gastas 2 y recibes 3.",
    ojo: 'Vuelve girado, pero no importa: para sacrificarlo no hace falta girarlo. Se puede hacer en cualquier momento en que tengas prioridad. Con Blood Artist en el campo, cada vuelta también le quita 1 vida a un oponente.',
    vuelta: [
      { t: 'Paga {1}{B} y devuelve a Reassembling Skeleton del cementerio al campo.', h: j => { j.activaDelCementerio('Reassembling Skeleton'); j.resuelve(); } },
      { t: "Sacrifica a Reassembling Skeleton con Ashnod's Altar: {C}{C}. Se dispara Pitiless Plunderer.", h: j => j.activa("Ashnod's Altar", 'Sacrifice', null, 'Reassembling Skeleton') },
      { t: 'Se resuelve: entra un Treasure. Sacrifícalo por {B}: tienes otra vez {1}{B}, y {C} de ganancia.', h: j => { j.resuelve(); j.gira('Treasure', 1, 'B'); } }] },
  { id: 'guide-lark', nombre: 'Karmic Guide + Reveillark + Goblin Bombardment', familia: 'Cementerio', gana: 'Daño a cualquier objetivo, sin límite',
    cartas: [['Karmic Guide', 'bf', null, 0, true], ['Reveillark', 'bf', null, 0, true], ['Goblin Bombardment', 'bf']], mana: '', noUsa: { 'Karmic Guide': 'Echo' }, soloExilio: ['Karmic Guide', 'Reveillark'],
    idea: 'Cuando Reveillark deja el campo devuelve a Karmic Guide, que tiene fuerza 2. Cuando Karmic Guide entra, devuelve a Reveillark. Cada una trae de vuelta a la otra.',
    ojo: 'El orden importa: Karmic Guide tiene que estar en el cementerio antes de sacrificar a Reveillark, porque el objetivo se elige al dispararse. Reveillark puede traer a otra criatura más de fuerza 2 o menos. Playmat no cobra el eco de Karmic Guide: se paga en tu próximo mantenimiento.',
    vuelta: [
      { t: 'Sacrifica a Karmic Guide con Goblin Bombardment: 1 de daño a un oponente.', h: j => { j.activa('Goblin Bombardment', 'Sacrifice', null, 'Karmic Guide'); j.apunta('rival'); j.resuelve(); } },
      { t: 'Sacrifica a Reveillark: su disparo apunta a Karmic Guide, y Goblin Bombardment a un oponente.', h: j => { j.activa('Goblin Bombardment', 'Sacrifice', null, 'Reveillark'); j.apunta('Karmic Guide'); j.apunta('rival'); } },
      { t: 'Karmic Guide vuelve y apunta a Reveillark, que también vuelve. Después, 1 de daño más.', h: j => { j.resuelve(); j.apunta('Reveillark'); j.resuelve(2); } }] },

  /* ---- biblioteca: moler, robar y ganar sin dar vueltas ---- */
  { id: 'oraculo-consulta', nombre: "Thassa's Oracle + Demonic Consultation", familia: 'Biblioteca', gana: 'Ganas la partida en el acto', final: 'ganas', biblioteca: {},
    cartas: [["Thassa's Oracle", 'hand'], ['Demonic Consultation', 'hand']], mana: 'UUB',
    idea: "Thassa's Oracle gana si tu devoción al azul alcanza a las cartas que te quedan en la biblioteca. Demonic Consultation la exilia entera por {B}: basta con nombrar una carta que no esté.",
    ojo: 'Son 3 manás y dos cartas. Lo importante es el orden: la biblioteca se vacía con el disparo de Oracle ya en la pila. Si alguien contrarresta ese disparo, te quedas sin biblioteca y pierdes al robar. Aunque eliminen a Oracle en respuesta ganas igual: tu devoción sería 0, y 0 alcanza a 0 cartas.',
    inicio: [
      { t: "Lanza Thassa's Oracle con {U}{U}. Al entrar se dispara: queda en la pila, sin resolver.", h: j => { j.lanza("Thassa's Oracle"); j.resuelve(); } },
      { t: 'En respuesta, lanza Demonic Consultation con {B} y nombra una carta que no está en tu mazo: se exilia toda tu biblioteca.', h: j => { j.lanza('Demonic Consultation'); j.resuelve(); j.nombra(); } },
      { t: 'Se resuelve el disparo: tu devoción al azul es 2 y te quedan 0 cartas. Ganas.', h: j => j.resuelve() }] },
  { id: 'oraculo-pacto', nombre: "Thassa's Oracle + Tainted Pact", familia: 'Biblioteca', gana: 'Ganas la partida en el acto', final: 'ganas', biblioteca: {},
    cartas: [["Thassa's Oracle", 'hand'], ['Tainted Pact', 'hand']], mana: 'UUCB',
    ayuda: [{ de: [], siempre: true, pide: 'ningún nombre repetido en tu biblioteca, tampoco entre las tierras básicas' }],
    idea: 'Tainted Pact exilia tu biblioteca de a una carta, hasta que te quedes con una o salga un nombre repetido. Si no repites ningún nombre, puedes seguir hasta vaciarla.',
    ojo: 'Commander permite una sola copia de cada carta, menos las tierras básicas: con dos Island, el proceso se corta en la segunda. Por eso estos mazos llevan una sola básica de cada nombre. La de esta mesa no repite ninguno.',
    inicio: [
      { t: "Lanza Thassa's Oracle con {U}{U}. Su disparo queda en la pila.", h: j => { j.lanza("Thassa's Oracle"); j.resuelve(); } },
      { t: 'En respuesta, lanza Tainted Pact con {1}{B}: se exilia la primera carta. ¿Te la quedas o sigues?', h: j => { j.lanza('Tainted Pact'); j.resuelve(); } },
      { t: 'Sigue hasta el final: como no sale ningún nombre repetido, se exilia la biblioteca entera.', h: j => j.pacto('todo') },
      { t: 'Se resuelve el disparo de Oracle: devoción 2 y 0 cartas. Ganas.', h: j => j.resuelve() }] },
  { id: 'jace-consulta', nombre: 'Jace, Wielder of Mysteries + Demonic Consultation', familia: 'Biblioteca', gana: 'Ganas la partida en el acto', final: 'ganas', biblioteca: {},
    cartas: [['Jace, Wielder of Mysteries', 'bf'], ['Demonic Consultation', 'hand']], mana: 'B',
    idea: 'Con Jace en el campo, robar de una biblioteca vacía te hace ganar en vez de perder. Demonic Consultation la vacía y el +1 de Jace roba.',
    ojo: 'Jace tiene que seguir en el campo cuando robes: si lo eliminan con el +1 en la pila, ese mismo robo te hace perder. Laboratory Maniac dice lo mismo, pero necesita otra carta que robe.',
    inicio: [
      { t: 'Lanza Demonic Consultation con {B} y nombra una carta que no está en tu mazo: te quedas sin biblioteca.', h: j => { j.lanza('Demonic Consultation'); j.resuelve(); j.nombra(); } },
      { t: 'Usa el +1 de Jace y apunta a un oponente: molerá dos cartas, y tú robarás una.', h: j => { j.activa('Jace, Wielder of Mysteries', 'mills two'); j.apunta('rival'); } },
      { t: 'Se resuelve: ibas a robar de una biblioteca vacía. Con Jace, ganas.', h: j => j.resuelve() }] },
  { id: 'pintor-piedra', nombre: "Painter's Servant + Grindstone", familia: 'Biblioteca', gana: 'Deja a un oponente sin biblioteca', final: 'uno', biblioteca: {},
    cartas: [["Painter's Servant", 'hand'], ['Grindstone', 'bf']], mana: 'CCCCC',
    idea: "Grindstone muele dos cartas y repite mientras compartan un color. Painter's Servant hace que todas las cartas sean del color que elijas, también las tierras: siempre comparten, así que no para hasta el final.",
    ojo: "Es un oponente por activación: para los demás hay que enderezar Grindstone. Moler no hace perder en el momento: ese jugador pierde cuando le toque robar. Hay cartas que devuelven el cementerio a la biblioteca cuando las muelen (el Eldrazi Ulamog, the Infinite Gyre es una): con ellas no se vacía.",
    inicio: [
      { t: "Lanza Painter's Servant con {2} y elige un color al entrar: desde ahora todas las cartas son azules.", h: j => { j.lanza("Painter's Servant"); j.resuelve(); j.color("Painter's Servant", 'U'); } },
      { t: 'Paga {3} y gira Grindstone, apuntando a un oponente.', h: j => { j.activa('Grindstone', 'mills'); j.apunta('rival'); } },
      { t: 'Se resuelve: las dos primeras comparten color, y las siguientes, y las siguientes… hasta que no queda ninguna.', h: j => j.resuelve() }] },
  { id: 'bruvac-cacofonia', nombre: 'Bruvac the Grandiloquent + Maddening Cacophony', familia: 'Biblioteca', gana: 'Deja a todos los oponentes sin biblioteca', final: 'sinBiblioteca', biblioteca: {},
    cartas: [['Bruvac the Grandiloquent', 'bf'], ['Maddening Cacophony', 'hand']], mana: 'CUCCCU',
    idea: 'Con kicker, Maddening Cacophony hace que cada oponente muela la mitad de su biblioteca, hacia arriba. Bruvac lo duplica: dos mitades son la biblioteca entera.',
    ojo: 'Son 6 manás en total y no usa la pila más de una vez. Cada oponente pierde cuando le toque robar, así que uno que juegue antes con cartas instantáneas todavía puede responder. Traumatize con Bruvac hace lo mismo con un solo jugador, pero redondea hacia abajo.',
    inicio: [
      { t: 'Lanza Maddening Cacophony con kicker: {1}{U} más {3}{U}.', h: j => j.bien(lanzarDesdeMano('you', 'Maddening Cacophony', { kicker: ['{3}{U}'] })) },
      { t: 'Se resuelve: la mitad de cada biblioteca, por dos con Bruvac. No queda ninguna carta.', h: j => j.resuelve() }] },
  { id: 'guardia-altar', nombre: 'Midnight Guard + Presence of Gond + Altar of the Brood', familia: 'Biblioteca', gana: 'Elfos sin límite y todos los oponentes sin biblioteca', biblioteca: {},
    cartas: [['Midnight Guard', 'bf'], ['Presence of Gond', 'bf', 'Midnight Guard'], ['Altar of the Brood', 'bf']], mana: '',
    idea: 'Midnight Guard se gira para crear un Elf Warrior y se endereza cada vez que entra otra criatura. Con Altar of the Brood, cada Elf que entra hace que cada oponente muela una carta.',
    ojo: 'Altar of the Brood cuesta {1} y sirve con cualquier combo que haga entrar permanentes sin límite. Los oponentes pierden cuando les toque robar; mientras tanto ya tienes un ejército.',
    vuelta: [
      { t: 'Gira a Midnight Guard: crea un Elf Warrior.', h: j => { j.activa('Midnight Guard', 'Create'); j.resuelve(); } },
      { t: 'Se disparan Midnight Guard y Altar of the Brood: se endereza y cada oponente muele una carta.', h: j => j.resuelve(2) }] },
  { id: 'monolito-orbe', nombre: 'Basalt Monolith + Mesmeric Orb', familia: 'Biblioteca', gana: 'Mueles tu biblioteca entera, si quieres', biblioteca: {},
    cartas: [['Basalt Monolith', 'bf'], ['Mesmeric Orb', 'bf']], mana: '',
    idea: 'Basalt Monolith da {C}{C}{C} y se endereza por {3}: solo, no gana nada. Con Mesmeric Orb, cada vez que se endereza mueles una carta: tu mazo pasa al cementerio, carta por carta.',
    ojo: "No gana solo: es la mitad de un plan. Sirve para llenar el cementerio y seguir desde ahí, o para vaciar tu biblioteca con Thassa's Oracle. Tú decides cuándo parar. No le hace nada a los oponentes: Mesmeric Orb solo muele a quien endereza.",
    vuelta: [
      { t: 'Gira Basalt Monolith: {C}{C}{C}.', h: j => j.activa('Basalt Monolith', 'Add') },
      { t: 'Paga {3} para enderezarlo. Se dispara Mesmeric Orb.', h: j => { j.activa('Basalt Monolith', 'Untap'); j.resuelve(); } },
      { t: 'Se resuelve: mueles una carta.', h: j => j.resuelve() }] },
  { id: 'niv-curiosidad', nombre: 'Niv-Mizzet, the Firemind + Curiosity', familia: 'Biblioteca', gana: 'Un punto de daño por cada carta de tu biblioteca', biblioteca: {},
    cartas: [['Niv-Mizzet, the Firemind', 'bf'], ['Curiosity', 'bf', 'Niv-Mizzet, the Firemind']], mana: '',
    idea: 'Cada vez que robas, Niv-Mizzet hace 1 de daño. Cada vez que le hace daño a un oponente, Curiosity te deja robar. Una cosa lleva a la otra.',
    ojo: 'Gasta tu biblioteca: una carta por punto de daño. En Commander, contra tres oponentes de 40 vidas no alcanza para todos, así que conviene que ya vengan golpeados. Curiosity dice «puedes»: detente antes de robar la última más una. Ophidian Eye hace lo mismo.',
    inicio: [{ t: 'Gira a Niv-Mizzet para robar una carta. Su disparo apunta a un oponente.', h: j => { j.activa('Niv-Mizzet, the Firemind', 'Draw'); j.resuelve(); j.apunta('rival'); } }],
    vuelta: [
      { t: 'Se resuelve: 1 de daño. Se dispara Curiosity.', h: j => j.resuelve() },
      { t: 'Robas una carta y Niv-Mizzet se dispara otra vez: apunta a un oponente.', h: j => { j.resuelve(); j.apunta('rival'); } }] },
  { id: 'mindcrank-ascension', nombre: 'Mindcrank + Bloodchief Ascension', familia: 'Biblioteca', gana: 'Un punto de daño elimina a un oponente', biblioteca: {},
    cartas: [['Mindcrank', 'bf'], ['Bloodchief Ascension', 'bf', null, { quest: 3 }], ['Goblin Fireslinger', 'bf']], mana: '',
    ayuda: [{ de: ['Goblin Fireslinger'], siempre: true, pide: 'tres contadores en Bloodchief Ascension y un primer daño a un oponente, hasta con un ataque' }],
    idea: 'Con Mindcrank, el oponente que pierde vidas muele esa misma cantidad. Con tres contadores, Bloodchief Ascension le quita 2 vidas por cada carta que va a su cementerio. Cada una alimenta a la otra.',
    ojo: 'Cualquier pérdida de vidas lo empieza; aquí la da Goblin Fireslinger. Afecta al oponente que la recibió: para los demás hay que empezar de nuevo. Bloodchief Ascension necesita antes sus tres contadores: uno por cada turno en que un oponente perdió 2 o más vidas.',
    inicio: [
      { t: 'Gira a Goblin Fireslinger: 1 de daño a un oponente. Se dispara Mindcrank.', h: j => { j.activa('Goblin Fireslinger', 'deals 1'); j.apunta('rival'); j.resuelve(); } },
      { t: 'Muele una carta, y Bloodchief Ascension le quita 2 vidas. Se dispara Mindcrank, ahora por 2.', h: j => j.resuelve(2) }],
    vuelta: [
      { t: 'Muele dos cartas: Bloodchief Ascension se dispara dos veces.', h: j => j.resuelve() },
      { t: 'Se resuelve una: pierde 2 vidas y tú ganas 2. Mindcrank se dispara otra vez, con la otra todavía esperando.', h: j => j.resuelve() }] },
  { id: 'brecha-congelar', nombre: "Underworld Breach + Brain Freeze + Lion's Eye Diamond", familia: 'Biblioteca', gana: 'Todos los oponentes sin biblioteca', biblioteca: { gy: 6 },
    cartas: [['Underworld Breach', 'bf'], ["Lion's Eye Diamond", 'gy'], ['Brain Freeze', 'gy']], mana: '',
    ayuda: [{ de: [], siempre: true, pide: 'otras seis cartas en tu cementerio' }],
    idea: "Underworld Breach deja lanzar desde el cementerio exiliando otras tres cartas. Lion's Eye Diamond cuesta {0} y da el maná para Brain Freeze, que tiene tormenta: con cada hechizo se copia más veces. Dos de ellas te muelen a ti y pagan los próximos escapes; las demás van a los oponentes.",
    ojo: 'La primera vuelta solo te repone el cementerio; desde la segunda sobran copias, y cada vez dos más. Con bibliotecas de 90 cartas son diez vueltas. Todo pasa en un turno: Underworld Breach se sacrifica al empezar el paso final. Para partir necesitas seis cartas de más en el cementerio.',
    alRepetir: 'Cada vuelta tiene dos copias más que la anterior: en la décima los tres oponentes quedan sin biblioteca, y a ti te quedan 30 cartas.',
    vuelta: [
      { t: "Lanza Lion's Eye Diamond desde el cementerio: exilias otras tres cartas.", h: j => { j.escapa("Lion's Eye Diamond"); j.resuelve(); } },
      { t: "Sacrifícalo por {U}{U}{U} (descartas la mano, que está vacía) y lanza Brain Freeze desde el cementerio, exiliando otras tres. El original te apunta a ti.", h: j => { j.activa("Lion's Eye Diamond", 'Add', 'UUU'); j.escapa('Brain Freeze'); j.apunta('Tú'); } },
      { t: 'Se resuelve la tormenta: una copia por cada hechizo de antes. Una más te apunta a ti; las demás, a los oponentes.', h: j => { j.resuelve(); j.reparte(1, 3); } },
      { t: 'Se resuelven todas: tu cementerio vuelve a tener con qué pagar otra vuelta.', h: j => j.resuelve(S.stack.length) }] },
];
/** Para la mesa de combos: cartas conocidas y todas distintas (Tainted Pact mira los nombres). No es el mazo de nadie. */
const BIBLIOTECA_DE_BANCO = ['Island', 'Swamp', 'Forest', 'Mountain', 'Plains', 'Command Tower', 'Exotic Orchard', 'Evolving Wilds', 'Terramorphic Expanse', 'Reliquary Tower', 'Rogue\'s Passage', 'Myriad Landscape', 'Temple of the False God', 'Path of Ancestry',
  'Breeding Pool', 'Watery Grave', 'Steam Vents', 'Hallowed Fountain', 'Overgrown Tomb', 'Blood Crypt', 'Godless Shrine', 'Temple Garden', 'Stomping Ground', 'Sacred Foundry', 'Polluted Delta', 'Misty Rainforest', 'Flooded Strand', 'Arid Mesa',
  'Sol Ring', 'Arcane Signet', 'Mind Stone', 'Fellwar Stone', 'Commander\'s Sphere', 'Thought Vessel', 'Wayfarer\'s Bauble', 'Solemn Simulacrum', 'Burnished Hart', 'Lightning Greaves', 'Swiftfoot Boots', 'Skullclamp',
  'Counterspell', 'Negate', 'Brainstorm', 'Ponder', 'Preordain', 'Opt', 'Divination', 'Mulldrifter', 'Cyclonic Rift', 'Pongify', 'Rapid Hybridization', 'Swan Song',
  'Doom Blade', 'Go for the Throat', 'Murder', 'Damnation', 'Phyrexian Arena', 'Sign in Blood', 'Night\'s Whisper', 'Gray Merchant of Asphodel',
  'Cultivate', 'Kodama\'s Reach', 'Rampant Growth', 'Farseek', 'Beast Within', 'Eternal Witness', 'Harmonize', 'Llanowar Elves',
  'Lightning Bolt', 'Chaos Warp', 'Blasphemous Act', 'Vandalblast', 'Faithless Looting', 'Shivan Dragon', 'Guttersnipe', 'Abrade',
  'Swords to Plowshares', 'Path to Exile', 'Wrath of God', 'Disenchant', 'Serra Angel', 'Sun Titan', 'Ghostly Prison', 'Mentor of the Meek', 'Austere Command', 'Return to Dust',
  'Putrefy', 'Terminate', 'Mortify', 'Growth Spiral', 'Izzet Charm', 'Lightning Helix', 'Azorius Charm', 'Dreadbore', 'Vindicate', 'Coiling Oracle'];
/** Lo que lleva la mesa: { gy } si el combo de la lista usa bibliotecas; en los tuyos, si alguna carta muele, roba o las nombra (ficha.js). */
const bibliotecasDe = c => c.biblioteca || (!COMBOS.includes(c) && c.cartas.some(([n]) => { const k = cardByName(n); return k && fichaDe(k).usaBiblioteca; }) ? {} : null);
/** Los disparos simultáneos se ordenan como quieras (CR 603.3b): Ulalek arriba. */
function ulalekArriba() { const u = o => (/^Ulalek/.test(o.name) ? 1 : 0); S.stack.sort((a, b) => u(a) - u(b)); }
/** Las copias que entraron desde esa altura: la de Ulalek, debajo de las demás (CR 405.3). */
function copiasEnOrden(desde) { if (desde < 0) throw new Error('no quedó ninguna copia'); const u = o => (/^Ulalek/.test(o.name) ? 0 : 1); S.stack.splice(desde, Infinity, ...S.stack.slice(desde).sort((a, b) => u(a) - u(b))); }

/* ---------- lo tuyo ---------- */
const CLAVE_COMBOS = 'mdj.combos.v1';
const MIS_COMBOS = { lista: [] };
function cargarMisCombos() { try { MIS_COMBOS.lista = JSON.parse(localStorage.getItem(CLAVE_COMBOS)) || []; } catch (e) { MIS_COMBOS.lista = []; } }
function guardarMisCombos() { try { localStorage.setItem(CLAVE_COMBOS, JSON.stringify(MIS_COMBOS.lista)); } catch (e) { /* sin guardado */ } }
const comboPorId = id => COMBOS.find(c => c.id === id) || MIS_COMBOS.lista.find(c => c.id === id) || null;
const pasosDelCombo = c => [...((c && c.inicio) || []), ...((c && c.vuelta) || [])];
/** Lo que Playmat no hace solo de las cartas de un combo: [{ nombre, habs }]. Lo que pasa al entrar no cuenta si la carta ya parte en el campo. */
const RE_AL_ENTRAR = /^when (?:this|.+?) \w+ enters\b|^(?:this|.+?) \w+ enters (?:tapped|with)\b/i;
const faltaDeCombo = c => [...new Set(c.cartas.map(x => x[0]))].map(n => {
  const card = cardByName(n), yaEsta = c.cartas.every(x => x[0] !== n || x[1] === 'bf');
  if (!card) return { nombre: n, habs: [{ motivo: 'No está en la base de cartas' }] };
  return { nombre: n, habs: coberturaCarta(card).filter(h => h.estado !== 'si' && !(c.noUsa && [].concat(c.noUsa[n] || []).some(t => h.texto.includes(t))) && !(yaEsta && RE_AL_ENTRAR.test(h.texto))) };
}).filter(x => x.habs.length);

/* ---------- la mesa aparte ---------- */
const COMBO = { guardada: null, fotos: [], lote: 0, vistos: 0, vuelta: null };
/** Deja la mesa con las cartas del combo, como si ya estuvieran ahí: enderezadas y sin mareo. */
function montarCombo(c) {
  S.fmt = 'commander'; mesaNueva(); S.autoTriggers = true;
  const puestas = [];
  for (const [n, zona, une, mas, mareo] of c.cartas) {
    const card = cardByName(n), nombre = card ? card.n : n;
    if (zona === 'hand') anotarEnLaMano('you', nombre);
    else if (zona === 'gy') moverCarta('you', 'pila', nombre, 'gy');
    else {
      const q = agregarAlCampo('you', nombre), ct = typeof mas === 'object' ? mas : { '+1/+1': mas };   // un número son contadores +1/+1; { quest: 3 }, de otro tipo
      q.tapped = false; q.sick = !!mareo; for (const t in ct || {}) if (ct[t]) cambiarContadores(q, contadorDe(t), ct[t], { aMano: true });
      puestas.push([q, une]);
    }
  }
  for (const [q, une] of puestas) { const t = une && puestas.find(x => x[0] !== q && x[0].name === une); if (t) unirA(q.id, t[0].id, { manual: true }); }
  S.pool.you = c.mana || '';
  if (c.vida) corregirVida('you', c.vida);
  const bib = bibliotecasDe(c);
  if (bib) {
    const lista = BIBLIOTECA_DE_BANCO.filter(n => cardByName(n) && !c.cartas.some(x => x[0] === n)).slice(0, 90 + (bib.gy || 0));
    seatList().forEach((s, i) => { const l = lista.slice(0, 90), k = i * 23; S.lib[s] = [...l.slice(k), ...l.slice(0, k)]; });
    lista.slice(90).forEach(n => moverCarta('you', 'pila', n, 'gy'));
  }
  S.stack = []; S.log = []; S.pend = []; S.espera = []; S.vidaTurno = null; S.robosTurno = null;
  S.combo = { id: c.id, nombre: c.nombre, paso: 0, piezas: c.cartas.map(x => x[0]), ...(bib ? { biblioteca: true } : {}) };
  Object.assign(COMBO, { fotos: [], lote: 0, vistos: 0, vuelta: null });
  mirarCombo();
}
/** Lo mismo desde el principio, sin perder el historial de deshacer. */
function reiniciarCombo(c) { const g = COMBO.guardada; montarCombo(c); COMBO.guardada = g; }
function entrarACombo(c) {
  if (!COMBO.guardada) COMBO.guardada = { txt: serializar(), deshacer: MESA.deshacer, rehacer: MESA.rehacer, preguntada: MESA.preguntada };
  MESA.deshacer = []; MESA.rehacer = []; MESA.preguntada = new Set();
  montarCombo(c);
}
/** Vuelve a la partida que estaba abierta, con su historial de deshacer. */
function salirDeCombo() {
  const g = COMBO.guardada;
  COMBO.guardada = null; COMBO.fotos = []; COMBO.vuelta = null;
  if (!g) { mesaNueva(); return; }
  restaurar(g.txt); S.combo = null;
  MESA.deshacer = g.deshacer; MESA.rehacer = g.rehacer; MESA.preguntada = g.preguntada;
  MESA.atacantes.clear(); MESA.atacaA.clear(); MESA.bloqueos = [];
}
/** Si desde la mesa de combos empiezas otra partida, esa queda como tu mesa; «Deshacer» recupera la anterior. */
function comboTerminado() {
  if (S.combo || !COMBO.guardada) return false;
  MESA.deshacer = [...COMBO.guardada.deshacer, COMBO.guardada.txt]; MESA.rehacer = [];
  COMBO.guardada = null; COMBO.fotos = []; COMBO.vuelta = null;
  return true;
}
/** Hace el paso que sigue (después del último, vuelve al primero de la vuelta). Devuelve lo que dice el paso. */
function pasoDeCombo(c = comboPorId(S.combo.id)) {
  const l = pasosDelCombo(c), i = S.combo.paso;
  const p = l[i];
  if (!p) throw new Error('el combo ya terminó');
  p.h(JUGAR);
  S.combo.paso = i + 1 < l.length ? i + 1 : (c.inicio || []).length;
  return p.t;
}

/* ---------- el detector ---------- */
const CONTADOR_MALO = /^(?:-\d\/-\d|stun|aturdimiento)$/;
/** La foto: `fijo` tiene que ser igual; `hay` es todo lo que tienes, contado; `pila`, de abajo hacia arriba. */
function fotoDeCombo() {
  const hay = new Map(), sumar = (k, n = 1) => hay.set(k, (hay.get(k) || 0) + n);
  const nombreDe = id => { const q = buscarPerm(id); return q ? q.name : ''; };
  const mios = new Set(S.bf.you.map(q => q.id)), soloClaves = x => !x.dp && !x.dt && x.claves, crece = x => !x.claves && (x.dp || 0) >= 0 && (x.dt || 0) >= 0;   // crece: +N/+N hasta el fin del turno (Umbral Mantle)
  // «gana prisa hasta el fin del turno»: cuenta una vez, y nada si ya la tenía impresa (CR 702.10c)
  const deTurno = q => [...new Set((S.hastaFin || []).filter(x => x.id === q.id && soloClaves(x)).flatMap(x => x.claves.map(c => c.join(' '))))].filter(k => !fichaDe(q.card).claves.some(c => `${c.nombre} ${c.valor}` === k)).sort();
  const estado = q => { const { id, card, name, cont, token, ctrl, adj, tuvoMas, par, volvio, ...x } = q, claves = deTurno(q);
    if (claves.length) x.deTurno = claves;
    if (!q.token && VUELVEN.some(v => tieneClave(q, v.clave))) x.vuelve = VUELVEN.map(v => { const n = contadoresDe(q)[v.contador] || 0; return n && !volvio ? '+' : n; });   // con persistir o inmortal, un contador de más no siempre es mejor: la que ya murió y volvió tiene que quedar con los mismos (cementerio.js)
    if (parejaDe(q)) x.pareja = nombreBase(parejaDe(q).name);
    if (S.loyalty[q.id] === S.turn) x.lealtadUsada = true;   // cada planeswalker, no su número: el que volvió es otro (CR 400.7)
    if (!tipoVivo(q, 'creature') || tieneClave(q, 'haste')) delete x.sick;   // el mareo solo les importa a las criaturas sin prisa (CR 302.6, 702.10)
    return JSON.stringify([adj ? nombreDe(adj) : '', Object.entries(x).filter(e => e[1] && e[0] !== 'dueno').sort()]); };
  for (const q of S.bf.you) {
    sumar(`${q.token ? 'ficha' : 'campo'}|${nombreBase(q.name)}|${estado(q)}`);
    for (const [t, n] of Object.entries(contadoresDe(q))) if (n) sumar(`${CONTADOR_MALO.test(t) ? 'malo' : 'contador'}|${q.token ? 'fichas' : q.name}|${t}`, n);
  }
  for (const x of S.hastaFin || []) { const q = mios.has(x.id) && crece(x) && buscarPerm(x.id); if (q) for (const [k, n] of [['fuerza', x.dp], ['resistencia', x.dt]]) if (n) sumar(`turno|${q.token ? 'tus fichas' : q.name}|${k}`, n); }
  for (const m of S.pool.you) sumar('mana|' + m);
  for (const r of (S.poolR && S.poolR.you) || []) sumar(`mana|${r.m}|${r.fuente}`);
  const delCombo = S.combo.biblioteca && new Set(S.combo.piezas);   // las del cementerio que no son del combo son todas iguales: sirven para pagar o para nada
  for (const [z, l] of [['mano', S.hand.you], ['gy', S.gy.you], ['ex', S.ex.you]]) for (const n of l) sumar(z === 'gy' && delCombo && !delCombo.has(n) ? 'gy|otras' : `${z}|${n}`);
  if (S.combo.biblioteca) for (const s of seatList().slice(1)) sumar('molida|' + s, -zonaDe('lib', s).length);
  sumar('vida', S.life.you);
  for (const s of seatList().slice(1)) sumar('rival|' + s, -S.life[s]);
  sumar('biblioteca', S.lib.you.length);
  sumar('lanzados', (S.lanzados || []).length);
  const porTurno = [...S.bf.you, ...S.bf.opp].some(q => triggerClauses(q.card).some(cl => /for the first time/i.test(cl.cond)));   // la primera vez del turno no se repite
  const fijo = JSON.stringify([porTurno && S.vidaTurno ? S.vidaTurno.ya : 0, S.turn, S.active, S.step, S.lands, (S.pend || []).map(d => d.tipo), S.bf.opp.map(q => [q.name, estado(q), q.cont]), (S.hastaFin || []).filter(x => buscarPerm(x.id) && !(mios.has(x.id) && (soloClaves(x) || crece(x)))), S.gratis, S.rebajaSig, S.marcas]);
  return { fijo, hay, pila: S.stack.map(o => `${o.name.replace(/ \((?:copia|ficha)\)/g, '')}|${o.targets || ''}|${o.pay === false ? 'no' : ''}|${o.kind === 'trigger' ? o.effect : ''}`) };
}
/** Avisos que no ponen en duda la vuelta: decisiones que se toman al resolver, vidas en 0, prioridad, multikicker sin pagar. */
const AVISO_NORMAL = /^(?:603\.3|201\.4|614\.12|704\.5a|117\.|903\.10a|702\.33d|707\.12$)/;
/** Un aviso al entrar que solo nombra lo que el combo no usa («Echo…») tampoco. */
function avisoDeLoQueNoUsa(msg) {
  const c = comboPorId(S.combo.id), no = Object.values((c && c.noUsa) || {}).flat(), partes = /^Playmat no aplica solo: /.test(msg) ? msg.match(/«[^»]*»/g) || [] : [];
  return partes.length > 0 && partes.every(p => no.some(t => p.includes(t)));
}
/** De la foto a a la b: { gana, gasta } si b tiene todo lo de a; null si no se puede repetir. */
function compararFotos(a, b) {
  if (a.fijo !== b.fijo) return null;
  const k = b.pila.length - a.pila.length;
  if (k < 0 || (k > 0 && !a.pila.length) || a.pila.some((x, i) => x !== b.pila[k + i])) return null;   // lo de abajo no se toca
  const gana = {}, gasta = {};
  for (const c of new Set([...a.hay.keys(), ...b.hay.keys()])) {
    const d = (b.hay.get(c) || 0) - (a.hay.get(c) || 0), tipo = c.split('|')[0];
    if (!d) continue;
    if (tipo === 'malo') { if (d > 0) return null; continue; }
    if (tipo === 'rival' || tipo === 'molida') { gana[c] = d; continue; }   // negativo: el rival gana vida
    if (d > 0) gana[c] = d;
    else if (c === 'vida' || c === 'biblioteca' || c === 'gy|otras') gasta[c] = -d;   // se puede, mientras alcance
    else return null;
  }
  return Object.entries(gana).some(([c, d]) => d > 0 && !c.startsWith('ex|')) ? { gana, gasta } : null;   // exiliar cartas tuyas, solo, no es ganar algo
}
/** Mira la mesa después de una jugada. COMBO.lote (una por cada cosa que se deshace junta) lo sube la interfaz. */
function mirarCombo() {
  if (!S.combo) return null;
  const F = COMBO.fotos, nuevas = S.log.slice(COMBO.vistos).filter(e => e.lvl !== 'err');
  const foto = fotoDeCombo(), ultima = F[F.length - 1];
  const cartas = f => [...f.hay].filter(([c]) => /^(?:campo|mano|gy|ex)\|/.test(c)).reduce((n, x) => n + x[1], 0) + S.stack.length;
  const cambio = !ultima || ultima.fijo !== foto.fijo || JSON.stringify([...ultima.hay]) !== JSON.stringify([...foto.hay]) || ultima.pila.join() !== foto.pila.join();
  foto.lote = COMBO.lote; foto.elige = nuevas.some(e => e.eligeJugador);
  foto.dudas = [...new Set(nuevas.flatMap(e => e.findings).filter(f => f.lvl === 'warn' && !AVISO_NORMAL.test(f.rule || '') && !avisoDeLoQueNoUsa(f.msg)).map(f => f.msg))];
  if (cambio && ultima && S.log.length === COMBO.vistos) {   // cambió sin que el motor hiciera nada: ajuste a mano
    if (cartas(foto) !== cartas(ultima)) F.length = 0;   // agregaste o sacaste cartas: se empieza a mirar de nuevo
    else foto.dudas.push('Cambiaste algo a mano entre medio');
  }
  COMBO.vistos = S.log.length;
  if (cambio || foto.dudas.length || !F.length) F.push(foto);
  if (F.length > 400) F.shift();
  return (COMBO.vuelta = buscarVuelta());
}
/** La vuelta más corta que termina en la última foto, o null. */
function buscarVuelta() {
  const F = COMBO.fotos, i = F.length - 1;
  for (let j = i - 1; j >= 0; j--) {
    const r = compararFotos(F[j], F[i]);
    if (!r) continue;
    const dudas = [...new Set(F.slice(j + 1, i + 1).flatMap(f => f.dudas))], largo = i - j;
    const antes = j - largo >= 0 ? compararFotos(F[j - largo], F[j]) : null;
    const crece = !!antes && Object.keys(r.gana).some(c => r.gana[c] > (antes.gana[c] || 0)) && Object.keys(antes.gana).every(c => (r.gana[c] || 0) >= antes.gana[c]);
    const topes = [r.gasta.vida ? Math.ceil(S.life.you / r.gasta.vida) - 1 : Infinity, r.gasta.biblioteca ? Math.floor(S.lib.you.length / r.gasta.biblioteca) : Infinity, r.gasta['gy|otras'] ? Math.floor((F[i].hay.get('gy|otras') || 0) / r.gasta['gy|otras']) : Infinity];
    return { ...r, dudas, pasos: largo, crece, elige: F.slice(j + 1, i + 1).some(f => f.elige), tope: Math.min(...topes) };
  }
  return null;
}
/** Deshacer una jugada quita también sus fotos. */
function deshacerEnCombo() {
  if (!S.combo) return;
  const F = COMBO.fotos, l = COMBO.lote;
  while (F.length && F[F.length - 1].lote === l) F.pop();
  COMBO.lote = Math.max(0, l - 1); COMBO.vistos = S.log.length;
  if (!F.length) { mirarCombo(); return; }
  COMBO.vuelta = buscarVuelta();
}

/* ---------- contarlo ---------- */
/** Junta lo que gana una vuelta: [{ k, n, texto }], con n para multiplicar. texto(total) arma la frase. */
function resumenVuelta(v) {
  const g = new Map(), sumar = (k, n, texto) => { const x = g.get(k) || { k, n: 0, texto }; x.n += n; g.set(k, x); };
  const pl = (n, uno, varios) => `${n.toLocaleString('es')} ${n === 1 ? uno : varios}`;
  const riv = {}, mol = {};
  for (const [c, d] of Object.entries(v.gana)) {
    const [tipo, a, b] = c.split('|');
    if (tipo === 'mana') sumar('mana' + a, d * a.length, n => `${n.toLocaleString('es')} de maná {${a[0]}}`);
    else if (tipo === 'ficha') sumar('ficha' + a, d, n => `${pl(n, 'ficha', 'fichas')} de ${a}`);
    else if (tipo === 'campo') sumar('campo' + a, d, n => `${n.toLocaleString('es')} ${a} en el campo`);
    else if (tipo === 'contador') sumar('cont' + b + a, d, n => `${pl(n, 'contador', 'contadores')} ${b} en ${a === 'fichas' ? 'tus fichas' : a}`);
    else if (tipo === 'turno') sumar('cont' + b + a, d, n => `+${n.toLocaleString('es')} de ${b} para ${a} este turno`);
    else if (tipo === 'vida') sumar('vida', d, n => `${pl(n, 'vida', 'vidas')} para ti`);
    else if (tipo === 'rival') riv[a] = d;
    else if (tipo === 'molida') mol[a] = d;
    else if (tipo === 'mano') sumar('mano', d, n => pl(n, 'carta más en la mano', 'cartas más en la mano'));
    else if (tipo === 'gy') sumar('gy', d, n => pl(n, 'carta más en tu cementerio', 'cartas más en tu cementerio'));
    else if (tipo === 'lanzados') sumar('lanz', d, n => pl(n, 'hechizo lanzado', 'hechizos lanzados'));
  }
  const rs = seatList().slice(1), ds = rs.map(s => riv[s] || 0);
  if (unoPorVuelta(v)) sumar('rival', Math.max(...ds), n => `${pl(n, 'vida', 'vidas')} menos para el oponente que elijas`);
  else if (ds.some(Boolean)) {
    if (ds.every(d => d === ds[0])) sumar('rival', ds[0], n => (n > 0 ? `cada oponente pierde ${pl(n, 'vida', 'vidas')}` : `cada oponente gana ${pl(-n, 'vida', 'vidas')}`));
    else rs.forEach((s, i) => { if (ds[i]) sumar('rival' + s, ds[i], n => `${pname(s)} ${n > 0 ? 'pierde' : 'gana'} ${pl(Math.abs(n), 'vida', 'vidas')}`); });
  }
  const ms = rs.map(s => mol[s] || 0), carta = n => pl(n, 'carta', 'cartas');
  if (ms.some(Boolean)) {
    if (ms.every(d => d === ms[0])) sumar('molida', ms[0], n => `cada oponente muele ${carta(n)}`);
    else rs.forEach((s, i) => { if (ms[i]) sumar('molida' + s, ms[i], n => `${pname(s)} muele ${carta(n)}`); });
  }
  const orden = k => ['rival', 'molida', 'mana', 'ficha', 'campo', 'vida', 'cont', 'mano', 'gy', 'lanz'].findIndex(x => k.startsWith(x));
  return [...g.values()].sort((a, b) => orden(a.k) - orden(b.k));
}
/** La vuelta le quita vidas a un solo oponente, el que elijas como objetivo: cada vez puede ser otro. */
const unoPorVuelta = v => { const ds = seatList().slice(1).map(s => v.gana['rival|' + s] || 0); return !!v.elige && ds.length > 1 && ds.filter(Boolean).length === 1 && Math.max(...ds) > 0; };
/** Lo que cuesta cada vuelta y se va a acabar: «1 carta de tu biblioteca». '' si nada. */
const costoVuelta = (v, n = 1) => [['vida', 'vida', 'vidas'], ['biblioteca', 'carta de tu biblioteca', 'cartas de tu biblioteca'], ['gy|otras', 'carta de tu cementerio', 'cartas de tu cementerio']]
  .filter(x => v.gasta[x[0]]).map(([k, uno, varios]) => { const t = v.gasta[k] * n; return `${t.toLocaleString('es')} ${t === 1 ? uno : varios}`; }).join(' y ');
/** Cómo terminó: { gano, texto } o null si se sigue jugando. */
function finDeCombo() {
  if (S.fin) return S.fin.gana === 'you' ? { gano: true, texto: `Fue por ${S.fin.porque}: las vidas de los demás no importan.` } : null;
  if (rivalesFuera()) return { gano: true, texto: 'Todos los oponentes quedaron fuera de la partida.' };
  if (!S.combo || !S.combo.biblioteca) return null;
  const rs = seatList().slice(1), sin = rs.filter(s => !zonaDe('lib', s).length);
  if (!sin.length) return null;
  return sin.length === rs.length ? { gano: true, texto: 'Ningún oponente tiene biblioteca: cada uno pierde cuando le toque robar.' } : { gano: false, texto: `${sin.map(pname).join(' y ')} ${sin.length === 1 ? 'se quedó' : 'se quedaron'} sin biblioteca: pierde${sin.length === 1 ? '' : 'n'} cuando le${sin.length === 1 ? '' : 's'} toque robar.` };
}
/** Cuántas vueltas faltan para dejar sin biblioteca a todos los oponentes (null si no muele a todos). */
function vueltasParaMoler(v) {
  const rs = seatList().slice(1), ds = rs.map(s => v.gana['molida|' + s] || 0);
  return ds.every(d => d > 0) ? Math.max(...rs.map((s, i) => Math.ceil(zonaDe('lib', s).length / ds[i]))) : null;
}
/** Cuántas vueltas faltan para dejar en 0 a todos los oponentes (null si no les quita vida a todos). */
function vueltasParaGanar(v) {
  const rs = seatList().slice(1), ds = rs.map(s => v.gana['rival|' + s] || 0);
  if (unoPorVuelta(v)) return rs.reduce((n, s) => n + Math.ceil(Math.max(0, S.life[s]) / Math.max(...ds)), 0);   // uno por uno, eligiendo a quién
  return ds.every(d => d > 0) ? Math.max(0, ...rs.map((s, i) => Math.ceil(S.life[s] / ds[i]))) : null;
}
