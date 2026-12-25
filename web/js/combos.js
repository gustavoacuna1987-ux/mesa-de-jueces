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
  /** Activa la habilidad de n cuyo texto contiene «trozo». */
  activa(n, trozo, color = null) {
    const q = this.perm(n), h = habilidadesDePerm(q).find(x => `${x.coste}: ${x.efecto}`.includes(trozo));
    if (!h) throw new Error(`${n} no tiene esa habilidad ahora`);
    return this.bien(activarHabilidad('you', q.id, h, color));
  },
  lanza(n) {
    if (!S.hand.you.includes(n)) throw new Error(`${n} no está en tu mano`);
    return this.bien(lanzarDesdeMano('you', n));
  },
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
  sacrifica(n, veces) { while (veces-- > 0) this.activa(n, 'Add'); },
};

/* ---------- la lista: cartas públicas, explicadas con palabras propias ----------
   cartas: [nombre, zona, une, contadores] (bf campo, hand mano, gy cementerio; une = va unida a esa carta;
   contadores = con cuántos +1/+1 parte). vida: con cuánta partes, si no es la normal.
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
    idea: 'Cada hechizo que lanzas devuelve un permanente a la mano. Sol Ring y un artefacto que cueste 0 se devuelven uno al otro; Sol Ring da 2 y cuesta 1.',
    ojo: 'Sirve cualquier permanente que puedas lanzar por 0. Aquí se usa Everflowing Chalice sin pagar su multikicker. También puedes devolver permanentes del rival.',
    vuelta: [
      { t: 'Gira Sol Ring: {C}{C}.', h: j => j.activa('Sol Ring', 'Add') },
      { t: 'Lanza Everflowing Chalice por 0. Se dispara Tidespout Tyrant: devuelve Sol Ring a tu mano.', h: j => { j.lanza('Everflowing Chalice'); j.apunta('Sol Ring'); j.resuelve(2); } },
      { t: 'Lanza Sol Ring por {1}. El disparo devuelve Everflowing Chalice, y Sol Ring entra enderezado.', h: j => { j.lanza('Sol Ring'); j.apunta('Everflowing Chalice'); j.resuelve(2); } }] },
  { id: 'elder-lodge', nombre: 'Argothian Elder + Wirewood Lodge', familia: 'Maná', gana: 'Maná sin límite',
    cartas: [['Argothian Elder', 'bf'], ['Wirewood Lodge', 'bf'], ['Gruul Turf', 'bf']], mana: '',
    idea: 'El Elder endereza dos tierras y Wirewood Lodge endereza al Elder. Si la otra tierra da 2 o más, sobra maná en cada vuelta.',
    ojo: 'Todo pasa en respuesta: Wirewood Lodge se activa mientras la habilidad del Elder espera en la pila. El Elder no puede tener mareo de invocación.',
    vuelta: [
      { t: 'Gira Gruul Turf: {R}{G}.', h: j => j.activa('Gruul Turf', 'Add') },
      { t: 'Gira Argothian Elder y apunta a Gruul Turf y Wirewood Lodge. No la resuelvas todavía.', h: j => { j.activa('Argothian Elder', 'Untap'); j.apunta('Gruul Turf', 'Wirewood Lodge'); } },
      { t: 'En respuesta, paga {G} y gira Wirewood Lodge: endereza al Elder.', h: j => { j.activa('Wirewood Lodge', 'Untap'); j.apunta('Argothian Elder'); j.resuelve(); } },
      { t: 'Ahora sí se resuelve la del Elder: se enderezan las dos tierras.', h: j => j.resuelve() }] },
  { id: 'gond-guard', nombre: 'Presence of Gond + Midnight Guard', familia: 'Criaturas', gana: 'Elfos sin límite, y con Impact Tremors, daño sin límite',
    cartas: [['Midnight Guard', 'bf'], ['Presence of Gond', 'bf', 'Midnight Guard'], ['Impact Tremors', 'bf']], mana: '',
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
    idea: 'Un contador en Herd Baloth crea una Bestia verde 4/4. Cuando entra otra criatura verde, Ivy Lane Denizen pone un contador: siempre en Herd Baloth.',
    ojo: 'Para empezar basta cualquier criatura verde o cualquier contador +1/+1 en Herd Baloth. Crear la Bestia es opcional: paras cuando quieras.',
    inicio: [{ t: 'Lanza Llanowar Elves por {G}. Al entrar se dispara Ivy Lane Denizen.', h: j => { j.lanza('Llanowar Elves'); j.resuelve(); } }],
    vuelta: [
      { t: 'Ivy Lane Denizen apunta a Herd Baloth: recibe un contador +1/+1 y se dispara.', h: j => { j.apunta('Herd Baloth'); j.resuelve(); } },
      { t: 'Se resuelve Herd Baloth: entra una Bestia verde 4/4 y vuelve a dispararse Ivy Lane Denizen.', h: j => j.resuelve() }] },
  { id: 'ulalek-fleshraker', nombre: 'Ulalek + Glaring Fleshraker + Echoes of Eternity', familia: 'Daño', gana: 'Daño, fichas y copias sin límite',
    cartas: [['Ulalek, Fused Atrocity', 'bf'], ['Glaring Fleshraker', 'bf'], ['Echoes of Eternity', 'bf'], ['Matter Reshaper', 'hand']], mana: 'CCCCC',
    idea: 'Echoes of Eternity hace que Ulalek se dispare dos veces. Cada disparo de Ulalek copia al otro junto con los de Fleshraker, y los Eldrazi Spawn que salen pagan el {C}{C} de la copia siguiente.',
    ojo: 'El truco es el orden: las copias entran juntas a la pila y tú decides cómo quedan (CR 405.3). La copia de Ulalek va debajo de las demás.',
    inicio: [
      { t: 'Lanza Matter Reshaper por {2}{C}: se disparan Ulalek, Glaring Fleshraker y Echoes of Eternity.', h: j => { j.lanza('Matter Reshaper'); ulalekArriba(); } }],
    vuelta: [
      { t: 'Resuelve un disparo de Ulalek y paga {C}{C}: copia el hechizo y todo lo demás de la pila. Deja la copia de Ulalek debajo de las otras.', h: j => {
        const n = S.stack.length - 1; if (!/^Ulalek/.test((S.stack[n] || {}).name)) throw new Error('arriba de la pila no está Ulalek');
        if ((S.pool.you.match(/C/g) || []).length < 2) throw new Error('faltan {C}{C} para pagar Ulalek');
        j.resuelve(); copiasEnOrden(n); } },
      { t: 'Resuelve las demás copias: entran Eldrazi Spawn y una copia de Matter Reshaper, y cada criatura incolora hace daño.', h: j => {
        const piso = S.stack.map(o => o.name).lastIndexOf([...S.stack].reverse().find(o => /^Ulalek/.test(o.name)).name);
        for (let k = 0; S.stack.length > piso + 1; k++) { if (k > 200) throw new Error('son demasiadas copias para un solo paso'); j.resuelve(); } } },
      { t: 'Sacrifica dos Eldrazi Spawn: {C}{C} para pagar la copia de Ulalek que quedó esperando.', h: j => j.sacrifica('Eldrazi Spawn', 2) }] },
  { id: 'exquisite-sanguine', nombre: 'Exquisite Blood + Sanguine Bond', familia: 'Vida', gana: 'Los oponentes pierden todas sus vidas y tú las ganas',
    cartas: [['Exquisite Blood', 'bf'], ['Sanguine Bond', 'bf'], ['Radiant Fountain', 'hand']], mana: '',
    idea: 'Cuando un oponente pierde vidas, Exquisite Blood te hace ganar las mismas. Cuando ganas vidas, Sanguine Bond hace que un oponente las pierda. Una enciende a la otra.',
    ojo: 'Basta ganar una vida, o que un oponente pierda una, para empezar. Aquí se usa Radiant Fountain. Nada es opcional: sigue solo hasta que no queden oponentes. En cada vuelta eliges a cuál.',
    inicio: [{ t: 'Juega Radiant Fountain y resuelve su disparo: ganas 2 vidas y se dispara Sanguine Bond.', h: j => { j.lanza('Radiant Fountain'); j.resuelve(); } }],
    vuelta: [
      { t: 'Sanguine Bond apunta a un oponente: pierde las vidas que ganaste, y se dispara Exquisite Blood.', h: j => { j.apunta('rival'); j.resuelve(); } },
      { t: 'Se resuelve Exquisite Blood: ganas las mismas vidas y vuelve a dispararse Sanguine Bond.', h: j => j.resuelve() }] },
  { id: 'conqueror-vito', nombre: 'Bloodthirsty Conqueror + Vito', familia: 'Vida', gana: 'Los oponentes pierden todas sus vidas y tú las ganas',
    cartas: [['Bloodthirsty Conqueror', 'bf'], ['Vito, Thorn of the Dusk Rose', 'bf'], ['Radiant Fountain', 'hand']], mana: '',
    idea: 'Es el mismo combo de Exquisite Blood y Sanguine Bond, pero con criaturas: Conqueror te hace ganar lo que el rival pierde, y Vito le quita lo que tú ganas.',
    ojo: 'Las cuatro cartas se mezclan entre sí: sirve cualquiera de las dos que te hacen ganar con cualquiera de las dos que quitan. Un golpe de Conqueror también lo enciende.',
    inicio: [{ t: 'Juega Radiant Fountain y resuelve su disparo: ganas 2 vidas y se dispara Vito.', h: j => { j.lanza('Radiant Fountain'); j.resuelve(); } }],
    vuelta: [
      { t: 'Vito apunta a un oponente: pierde las vidas que ganaste, y se dispara Bloodthirsty Conqueror.', h: j => { j.apunta('rival'); j.resuelve(); } },
      { t: 'Se resuelve Conqueror: ganas las mismas vidas y vuelve a dispararse Vito.', h: j => j.resuelve() }] },
  { id: 'exquisite-priest', nombre: 'Exquisite Blood + Marauding Blight-Priest', familia: 'Vida', gana: 'Todos los oponentes pierden sus vidas a la vez',
    cartas: [['Exquisite Blood', 'bf'], ['Marauding Blight-Priest', 'bf'], ['Radiant Fountain', 'hand']], mana: '',
    idea: 'Cada vez que ganas vidas, Marauding Blight-Priest le quita 1 a cada oponente. Exquisite Blood se dispara una vez por cada oponente que perdió, y cada disparo te hace ganar otra vez.',
    ojo: 'No elige a nadie: les quita a todos, así que no importa si un oponente no puede ser objetivo. Con varios oponentes la pila crece en cada vuelta.',
    inicio: [{ t: 'Juega Radiant Fountain y resuelve su disparo: ganas 2 vidas y se dispara Marauding Blight-Priest.', h: j => { j.lanza('Radiant Fountain'); j.resuelve(); } }],
    vuelta: [
      { t: 'Se resuelve Marauding Blight-Priest: cada oponente pierde 1 vida y Exquisite Blood se dispara por cada uno.', h: j => j.resuelve() },
      { t: 'Se resuelve un disparo de Exquisite Blood: ganas 1 vida y Marauding Blight-Priest vuelve a dispararse.', h: j => j.resuelve() }] },
  { id: 'heliod-ballista', nombre: 'Heliod, Sun-Crowned + Walking Ballista', familia: 'Vida', gana: 'Daño a cualquier objetivo y vidas sin límite',
    cartas: [['Heliod, Sun-Crowned', 'bf'], ['Walking Ballista', 'bf', '', 2]], mana: 'WW',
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
    idea: 'Aetherflux Reservoir cobra 50 vidas por hacer 50 de daño. Exquisite Blood te devuelve las 50 que perdió el oponente, y puedes pagar otra vez.',
    ojo: 'Necesitas más de 50 vidas para empezar: con 50 justas quedas en 0 al pagar y pierdes antes de recuperarlas. Aquí partes con 60.',
    vuelta: [
      { t: 'Paga 50 vidas y apunta a un oponente.', h: j => { j.activa('Aetherflux Reservoir', '50 damage'); j.apunta('rival'); } },
      { t: 'Resuelve: 50 de daño, y Exquisite Blood se dispara.', h: j => j.resuelve() },
      { t: 'Se resuelve Exquisite Blood: ganas 50 vidas y estás como al principio.', h: j => j.resuelve() }] },
];
/** Los disparos simultáneos se ordenan como quieras (CR 603.3b): Ulalek arriba. */
function ulalekArriba() { const u = o => (/^Ulalek/.test(o.name) ? 1 : 0); S.stack.sort((a, b) => u(a) - u(b)); }
/** Las copias que entraron desde esa altura: la de Ulalek, debajo de las demás (CR 405.3). */
function copiasEnOrden(desde) { const u = o => (/^Ulalek/.test(o.name) ? 0 : 1); S.stack.splice(desde, Infinity, ...S.stack.slice(desde).sort((a, b) => u(a) - u(b))); }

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
  return { nombre: n, habs: coberturaCarta(card).filter(h => h.estado !== 'si' && !(yaEsta && RE_AL_ENTRAR.test(h.texto))) };
}).filter(x => x.habs.length);

/* ---------- la mesa aparte ---------- */
const COMBO = { guardada: null, fotos: [], lote: 0, vistos: 0, vuelta: null };
/** Deja la mesa con las cartas del combo, como si ya estuvieran ahí: enderezadas y sin mareo. */
function montarCombo(c) {
  S.fmt = 'commander'; mesaNueva(); S.autoTriggers = true;
  const puestas = [];
  for (const [n, zona, une, mas] of c.cartas) {
    const card = cardByName(n), nombre = card ? card.n : n;
    if (zona === 'hand') anotarEnLaMano('you', nombre);
    else if (zona === 'gy') moverCarta('you', 'pila', nombre, 'gy');
    else { const q = agregarAlCampo('you', nombre); q.tapped = false; if (mas) cambiarContadores(q, '+1/+1', mas); puestas.push([q, une]); }
  }
  for (const [q, une] of puestas) { const t = une && puestas.find(x => x[0] !== q && x[0].name === une); if (t) unirA(q.id, t[0].id, { manual: true }); }
  S.pool.you = c.mana || '';
  if (c.vida) corregirVida('you', c.vida);
  S.stack = []; S.log = []; S.pend = [];
  S.combo = { id: c.id, nombre: c.nombre, paso: 0 };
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
  const estado = q => { const { id, card, name, cont, token, ctrl, adj, tuvoMas, ...x } = q; if (!tipoVivo(q, 'creature')) delete x.sick;   // el mareo solo les importa a las criaturas (CR 302.6)
    return JSON.stringify([adj ? nombreDe(adj) : '', Object.entries(x).filter(e => e[1] && e[0] !== 'dueno').sort()]); };
  for (const q of S.bf.you) {
    sumar(`${q.token ? 'ficha' : 'campo'}|${nombreBase(q.name)}|${estado(q)}`);
    for (const [t, n] of Object.entries(contadoresDe(q))) if (n) sumar(`${CONTADOR_MALO.test(t) ? 'malo' : 'contador'}|${q.token ? 'fichas' : q.name}|${t}`, n);
  }
  for (const m of S.pool.you) sumar('mana|' + m);
  for (const r of (S.poolR && S.poolR.you) || []) sumar(`mana|${r.m}|${r.fuente}`);
  for (const [z, l] of [['mano', S.hand.you], ['gy', S.gy.you], ['ex', S.ex.you]]) for (const n of l) sumar(`${z}|${n}`);
  sumar('vida', S.life.you);
  for (const s of seatList().slice(1)) sumar('rival|' + s, -S.life[s]);
  sumar('biblioteca', S.lib.you.length);
  sumar('lanzados', (S.lanzados || []).length);
  const porTurno = [...S.bf.you, ...S.bf.opp].some(q => triggerClauses(q.card).some(cl => /for the first time/i.test(cl.cond)));   // la primera vez del turno no se repite
  const fijo = JSON.stringify([porTurno && S.vidaTurno ? S.vidaTurno.ya : 0, S.turn, S.active, S.step, S.lands, S.loyalty, (S.pend || []).map(d => d.tipo), S.bf.opp.map(q => [q.name, estado(q), q.cont]), S.hastaFin, S.gratis, S.rebajaSig, S.marcas]);
  return { fijo, hay, pila: S.stack.map(o => `${o.name.replace(/(?: \(copia\))+$/, '')}|${o.targets || ''}|${o.pay === false ? 'no' : ''}`) };
}
/** Avisos que no ponen en duda la vuelta: decisiones que se toman al resolver, vidas en 0, prioridad, multikicker sin pagar. */
const AVISO_NORMAL = /^(?:603\.3|704\.5a|117\.|903\.10a|702\.33d)/;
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
    if (tipo === 'rival') { gana[c] = d; continue; }   // negativo: el rival gana vida
    if (d > 0) gana[c] = d;
    else if (c === 'vida' || c === 'biblioteca') gasta[c] = -d;   // se puede, mientras alcance
    else return null;
  }
  return Object.entries(gana).some(([c, d]) => d > 0) ? { gana, gasta } : null;
}
/** Mira la mesa después de una jugada. COMBO.lote (una por cada cosa que se deshace junta) lo sube la interfaz. */
function mirarCombo() {
  if (!S.combo) return null;
  const F = COMBO.fotos, nuevas = S.log.slice(COMBO.vistos).filter(e => e.lvl !== 'err');
  const foto = fotoDeCombo(), ultima = F[F.length - 1];
  const cartas = f => [...f.hay].filter(([c]) => /^(?:campo|mano|gy|ex)\|/.test(c)).reduce((n, x) => n + x[1], 0) + S.stack.length;
  const cambio = !ultima || ultima.fijo !== foto.fijo || JSON.stringify([...ultima.hay]) !== JSON.stringify([...foto.hay]) || ultima.pila.join() !== foto.pila.join();
  foto.lote = COMBO.lote; foto.elige = nuevas.some(e => e.eligeJugador);
  foto.dudas = [...new Set(nuevas.flatMap(e => e.findings).filter(f => f.lvl === 'warn' && !AVISO_NORMAL.test(f.rule || '')).map(f => f.msg))];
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
    const topes = [r.gasta.vida ? Math.ceil(S.life.you / r.gasta.vida) - 1 : Infinity, r.gasta.biblioteca ? Math.floor(S.lib.you.length / r.gasta.biblioteca) : Infinity];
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
  const riv = {};
  for (const [c, d] of Object.entries(v.gana)) {
    const [tipo, a, b] = c.split('|');
    if (tipo === 'mana') sumar('mana' + a, d * a.length, n => `${n.toLocaleString('es')} de maná {${a[0]}}`);
    else if (tipo === 'ficha') sumar('ficha' + a, d, n => `${pl(n, 'ficha', 'fichas')} de ${a}`);
    else if (tipo === 'campo') sumar('campo' + a, d, n => `${n.toLocaleString('es')} ${a} en el campo`);
    else if (tipo === 'contador') sumar('cont' + b + a, d, n => `${pl(n, 'contador', 'contadores')} ${b} en ${a === 'fichas' ? 'tus fichas' : a}`);
    else if (tipo === 'vida') sumar('vida', d, n => `${pl(n, 'vida', 'vidas')} para ti`);
    else if (tipo === 'rival') riv[a] = d;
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
  const orden = k => ['rival', 'mana', 'ficha', 'campo', 'vida', 'cont', 'mano', 'gy', 'lanz'].findIndex(x => k.startsWith(x));
  return [...g.values()].sort((a, b) => orden(a.k) - orden(b.k));
}
/** La vuelta le quita vidas a un solo oponente, el que elijas como objetivo: cada vez puede ser otro. */
const unoPorVuelta = v => { const ds = seatList().slice(1).map(s => v.gana['rival|' + s] || 0); return !!v.elige && ds.length > 1 && ds.filter(Boolean).length === 1 && Math.max(...ds) > 0; };
/** Cuántas vueltas faltan para dejar en 0 a todos los oponentes (null si no les quita vida a todos). */
function vueltasParaGanar(v) {
  const rs = seatList().slice(1), ds = rs.map(s => v.gana['rival|' + s] || 0);
  if (unoPorVuelta(v)) return rs.reduce((n, s) => n + Math.ceil(Math.max(0, S.life[s]) / Math.max(...ds)), 0);   // uno por uno, eligiendo a quién
  return ds.every(d => d > 0) ? Math.max(0, ...rs.map((s, i) => Math.ceil(S.life[s] / ds[i]))) : null;
}
