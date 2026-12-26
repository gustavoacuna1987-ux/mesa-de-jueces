/* Pruebas de Playmat. Corren en el navegador (y en GitHub Actions con Chrome sin ventana).
   Al terminar, el título de la página pasa a «CI:OK …» o «CI:FALLA …» (lo lee pruebas/correr-chrome.py). */
'use strict';
const RESULTADOS = [];
function prueba(nombre, fn) { RESULTADOS.push({ nombre, fn }); }
function igual(a, b, msg) { if (JSON.stringify(a) !== JSON.stringify(b)) throw new Error(`${msg || 'distintos'}: esperaba ${JSON.stringify(b)} y obtuve ${JSON.stringify(a)}`); }
function cierto(v, msg) { if (!v) throw new Error(msg || 'esperaba verdadero'); }
const espera = ms => new Promise(r => setTimeout(r, ms));
async function hasta(cond, ms = 20000, msg = 'tiempo agotado') { const t0 = Date.now(); while (!cond()) { if (Date.now() - t0 > ms) throw new Error(msg); await espera(50); } }

/* ---------- ayudas ---------- */
function mesaUlalek() {
  S.fmt = 'commander'; mesaNueva();
  for (const n of ['Ulalek, Fused Atrocity', 'Echoes of Eternity', 'Echoes of Eternity']) agregarAlCampo('you', n);
  agregarAMano('you', 'Glaring Fleshraker');
}
const peor = e => e.lvl;

/* =========================================================================
   DATOS
   ========================================================================= */
prueba('Los datos cargan: cartas, reglas y búsqueda por nombre', () => {
  cierto(DB.cards.length > 30000, 'pocas cartas: ' + DB.cards.length);
  cierto(DB.rules.length > 3000, 'pocas reglas');
  igual(cardByName('ulalek, fused atrocity').n, 'Ulalek, Fused Atrocity');
  igual(cardByName('Fire // Ice').n.split(' // ')[0], 'Fire');
  cierto(DB.ruleByN.has('603.3b'), 'falta la regla 603.3b');
});

/* =========================================================================
   SIMULADOR DE PILA (comportamiento de la v5)
   ========================================================================= */
prueba('Simulador: Ulalek + 2× Echoes → Glaring Fleshraker con 2 de maná: 7 disparos, 35 órdenes, peor 45 y mejor 135', () => {
  // Números comprobados con un modelo aparte que prueba todos los órdenes y todas las decisiones de pago (05-12-2026)
  Object.assign(PZ, { perms: ['Ulalek, Fused Atrocity', 'Echoes of Eternity', 'Echoes of Eternity'], spell: 'Glaring Fleshraker', seats: 4, life: 40, mana: 2 });
  const r = construirPila();
  igual(r.pila.length, 7, 'disparos');
  igual(r.pila.filter(x => x.optional).length, 3, 'opcionales (Ulalek)');
  const res = simular(r.pila, 2);
  igual([res.dmg, res.pagos, res.mana], [45, 1, 2], 'orden de partida (Ulalek abajo): un solo pago');
  igual(permutacionesDistintas(r.pila).length, 35, 'órdenes distintos');
  const rango = mana => { const d = permutacionesDistintas(r.pila).map(p => simular(p, mana).dmg); return [Math.min(...d), Math.max(...d)]; };
  igual(rango(2), [45, 135], 'con 2 de maná (el caso del dueño)');
  igual(rango(4), [84, 570], 'con 4 de maná');
  igual(simular(r.pila, 0).dmg, 30, 'sin maná no se paga ningún Ulalek');
  const ulalekArriba = [...r.pila.filter(x => x.optional), ...r.pila.filter(x => !x.optional)];
  igual(simular(ulalekArriba, 6, 20000).dmg, 2340, 'con 6 de maná, el mejor orden');
});

/* =========================================================================
   MOTOR EN LA MESA
   ========================================================================= */
prueba('Mesa: con {C}{C} en la reserva se paga un solo Ulalek: 45 de daño en el orden de partida, 135 con Ulalek arriba (CR 603.5)', () => {
  mesaUlalek();
  S.pool.you = 'CCCCC';
  const e = lanzarDesdeMano('you', 'Glaring Fleshraker');
  cierto(e.lvl !== 'err', 'el lanzamiento no debía ser ilegal');
  igual(S.pool.you, 'CC', 'Fleshraker cuesta 3');
  igual(S.stack.length, 8, 'objetos en la pila');
  igual(S.stack[0].kind, 'spell', 'el hechizo queda al fondo');
  actResolveAll(5000);
  igual(S.stack.length, 0, 'pila vacía');
  igual(S.tally.dmg.opp, 45, 'daño a cada oponente');
  igual(S.life.opp, 40 - 45, 'vidas del oponente');
  igual(S.pool.you, '', 'se cobró el {C}{C}');
  cierto(S.log.some(x => x.findings.some(y => y.rule === '605.3a')), 'avisa que los otros Ulalek no se pudieron pagar');
  mesaUlalek(); S.pool.you = 'CCCCC';
  lanzarDesdeMano('you', 'Glaring Fleshraker');
  const trig = S.stack.filter(o => o.kind === 'trigger');
  S.stack = [S.stack[0], ...trig.filter(o => !o.optional), ...trig.filter(o => o.optional)];   // Ulalek arriba
  actResolveAll(20000);
  igual(S.tally.dmg.opp, 135, 'Ulalek arriba copia los 4 disparos de Echoes que esperan');
  igual(S.bf.you.filter(q => /Glaring/.test(q.name)).length, 10, '10 Fleshrakers');
});
prueba('Mesa: sin maná en la reserva, Ulalek no se paga aunque esté marcado «pagar»', () => {
  mesaUlalek();
  actCast('you', 'Glaring Fleshraker');
  actResolveAll(5000);
  igual(S.tally.dmg.opp, 30, 'solo las 4 copias de Echoes: 5 Fleshrakers');
});
prueba('Timing: criatura fuera de la fase principal es ilegal (CR 117.1a)', () => {
  mesaUlalek(); S.step = 4;   // inicio del combate
  const e = actCast('you', 'Glaring Fleshraker');
  igual(e.lvl, 'err');
  cierto(e.findings.some(f => f.rule === '117.1a'), 'debía citar 117.1a');
  igual(S.stack.length, 0, 'no debe quedar en la pila');
});
prueba('Tierras: la segunda tierra del turno es ilegal (CR 305.2)', () => {
  S.fmt = 'modern'; mesaNueva();
  agregarAMano('you', 'Wastes'); agregarAMano('you', 'Wastes');
  igual(actLand('you', 'Wastes').lvl === 'err', false, 'la primera era legal');
  const e = actLand('you', 'Wastes');
  igual(e.lvl, 'err');
  cierto(e.findings.some(f => f.rule === '305.2'));
});
prueba('Instantáneo en combate con prioridad: legal', () => {
  S.fmt = 'modern'; mesaNueva(); S.step = 5;
  agregarAMano('you', 'Lightning Bolt');
  cierto(actCast('you', 'Lightning Bolt').lvl !== 'err');
});
prueba('probar() no cambia nada y anticipa el veredicto', () => {
  mesaUlalek(); S.step = 4;
  const antes = serializar();
  const v = probar(() => actCast('you', 'Glaring Fleshraker'));
  igual(v.lvl, 'err'); igual(v.regla, '117.1a');
  igual(serializar(), antes, 'el estado cambió');
});
prueba('Muere: el permanente va al cementerio; una ficha deja de existir (CR 111.7)', () => {
  S.fmt = 'modern'; mesaNueva();
  const q = agregarAlCampo('you', 'Glaring Fleshraker');
  moverPermanente(q.id, 'gy');
  igual(S.gy.you, ['Glaring Fleshraker']);
  const t = agregarAlCampo('you', 'Eldrazi Spawn'); t.token = true;
  const e = moverPermanente(t.id, 'gy');
  igual(S.gy.you.length, 1, 'la ficha no queda en el cementerio');
  cierto(e.findings.some(f => f.rule === '111.7'));
});
prueba('Habilidades activadas: maná de Sol Ring y de Wastes', () => {
  const h = habilidadesActivadas(cardByName('Sol Ring'));
  igual(h.length, 1); igual(h[0].tipo, 'mana'); igual(manaQueAgrega(h[0].efecto), 'CC');
  igual(manaQueAgrega(habilidadesActivadas(cardByName('Wastes'))[0].efecto), 'C');
  S.fmt = 'modern'; mesaNueva();
  const w = agregarAlCampo('you', 'Wastes');
  activarHabilidad('you', w.id, habilidadesActivadas(w.card)[0]);
  igual(S.pool.you, 'C'); igual(w.tapped, true);
  igual(S.stack.length, 0, 'el maná no usa la pila');
});
prueba('Contrarrestar: el hechizo sale de la pila y va al cementerio (CR 701.6a)', () => {
  S.fmt = 'modern'; mesaNueva();
  agregarAMano('you', 'Lightning Bolt');
  actCast('you', 'Lightning Bolt');
  quitarDeLaPila(S.stack[0].id);
  igual(S.stack.length, 0); igual(S.gy.you, ['Lightning Bolt']);
});

/* =========================================================================
   GUARDAR Y DESHACER
   ========================================================================= */
prueba('Guardar y restaurar la mesa conserva cartas, pila y vidas', () => {
  mesaUlalek(); actCast('you', 'Glaring Fleshraker'); S.life.opp = 33;
  const txt = serializar();
  mesaNueva();
  restaurar(txt);
  igual(S.stack.length, 8); igual(S.life.opp, 33);
  igual(S.bf.you[0].card.n, 'Ulalek, Fused Atrocity');
  cierto(S.stack[0].card === cardByName('Glaring Fleshraker'), 'la carta del hechizo se recupera de la base');
});
prueba('Deshacer vuelve al estado anterior y rehacer lo repite', () => {
  mesaUlalek(); MESA.deshacer = []; MESA.rehacer = [];
  marcarDeshacer(); actCast('you', 'Glaring Fleshraker');
  igual(S.stack.length, 8);
  cierto(deshacer()); igual(S.stack.length, 0); igual(S.hand.you, ['Glaring Fleshraker']);
  cierto(rehacer()); igual(S.stack.length, 8);
});

/* =========================================================================
   MAZOS: ManaBox, Moxfield, Arena, CSV
   ========================================================================= */
const MANABOX_TXT = `Commander
1 Ulalek, Fused Atrocity (MH3) 208 *F*

Deck
1 Echoes of Eternity (MH3) 4
1 Sol Ring (C21) 263
30 Wastes (OGW) 184

Sideboard
1 Glaring Fleshraker (MH3) 7

Maybeboard
1 Kozilek, the Great Distortion (OGW) 4`;
prueba('ManaBox (texto): comandante, mazo, banquillo; ignora el maybeboard y las marcas de foil', () => {
  const m = leerMazo(MANABOX_TXT);
  igual(m.formato, 'texto');
  igual(m.cmd.map(c => c.n), ['Ulalek, Fused Atrocity']);
  igual(m.main.map(x => [x.qty, x.card.n]), [[1, 'Echoes of Eternity'], [1, 'Sol Ring'], [30, 'Wastes']]);
  igual(m.side.map(x => x.card.n), ['Glaring Fleshraker']);
  igual(m.bad, []);
  igual(formatoSugerido(m), 'commander');
});
prueba('ManaBox (texto, «// COMMANDER»): la línea en blanco cierra el comandante y lo que sigue es el mazo', () => {
  const m = leerMazo(`// COMMANDER\n1 Ulalek, Fused Atrocity (M3C) 143 *F*\n\n1 Desolation Twin (PBFZ) 6s *F*\n1 Timeless Lotus (PDMU) 239p\n1 Snow-Covered Island (KHM) 278 *F*\n1 Sol Ring (M3C) 305\n \n`);
  igual(m.cmd.map(c => c.n), ['Ulalek, Fused Atrocity']);
  igual(m.main.map(x => x.card.n), ['Desolation Twin', 'Timeless Lotus', 'Snow-Covered Island', 'Sol Ring']);
  igual(m.side, []); igual(m.bad, []);
});
prueba('ManaBox (CSV): columnas Name y Quantity, comillas y foil', () => {
  const csv = `Name,Set code,Set name,Collector number,Foil,Rarity,Quantity,ManaBox ID,Scryfall ID,Purchase price
"Ulalek, Fused Atrocity",MH3,Modern Horizons 3,208,foil,mythic,1,101,aaa,12.5
Sol Ring,C21,Commander 2021,263,normal,uncommon,1,102,bbb,1
Wastes,OGW,Oath of the Gatewatch,184,normal,common,30,103,ccc,0.1`;
  const m = leerMazo(csv);
  igual(m.formato, 'csv');
  igual(m.main.map(x => [x.qty, x.card.n]), [[1, 'Ulalek, Fused Atrocity'], [1, 'Sol Ring'], [30, 'Wastes']]);
  igual(m.bad, []);
});
prueba('CSV con columna de sección: el comandante se reconoce', () => {
  const m = leerMazo(`Count,Name,Board\n1,"Ulalek, Fused Atrocity",Commander\n1,Sol Ring,Mainboard\n2,Island,Sideboard`);
  igual(m.cmd.map(c => c.n), ['Ulalek, Fused Atrocity']);
  igual(m.main.length, 1); igual(m.side[0].qty, 2);
});
prueba('Arena: la línea en blanco separa el banquillo', () => {
  const m = leerMazo(`Deck\n4 Lightning Bolt (2X2) 117\n20 Mountain\n\nSideboard\n2 Pyroblast`);
  igual(m.main.map(x => x.qty), [4, 20]); igual(m.side.map(x => x.card.n), ['Pyroblast']);
  const m2 = leerMazo(`4 Lightning Bolt\n20 Mountain\n\n2 Pyroblast`);
  igual(m2.side.map(x => x.card.n), ['Pyroblast']);
});
prueba('Texto plano con líneas en blanco entre grupos grandes: todo es mazo', () => {
  const m = leerMazo(`1 Sol Ring\n1 Arcane Signet\n\n20 Wastes\n10 Island`);
  igual(m.side.length, 0); igual(m.main.reduce((s, x) => s + x.qty, 0), 32);
});
prueba('Moxfield: «1x», etiquetas y nombres de doble cara', () => {
  const m = leerMazo(`1x Sol Ring (C21) 263 #ramp\n1 Fire // Ice\n1 Delver of Secrets // Insectile Aberration\n1 Carta Que No Existe`);
  igual(m.main.length, 3); igual(m.bad.map(b => b.name), ['Carta Que No Existe']);
});
prueba('Análisis de Commander: identidad de color y singleton', () => {
  const m = leerMazo(`Commander\n1 Ulalek, Fused Atrocity\nDeck\n2 Sol Ring\n10 Wastes\n1 Lightning Bolt`);
  const a = analizarMazo(m, 'commander');
  cierto(a.problemas.some(p => p[1] === '903.5b'), 'singleton');
  cierto(!a.problemas.some(p => p[1] === '903.4'), 'Ulalek tiene los cinco colores: Lightning Bolt cabe');
  const m2 = leerMazo(`Commander\n1 Kozilek, the Great Distortion\nDeck\n1 Lightning Bolt`);
  cierto(analizarMazo(m2, 'commander').problemas.some(p => p[1] === '903.4'), 'Kozilek es incoloro: Bolt no cabe');
});

/* =========================================================================
   PARTIDA DE PRUEBA: biblioteca, mulligan, robo, mirar, buscar, maná
   ========================================================================= */
const MAZO_99 = `// COMMANDER\n1 Ulalek, Fused Atrocity (M3C) 143 *F*\n\n1 Sol Ring (M3C) 305\n1 Command Tower (M3C) 331\n1 Glaring Fleshraker (MH3) 7\n1 Echoes of Eternity (MH3) 4\n1 Ancient Stirrings (M3C) 219\n1 Brushland (M3C) 324\n93 Wastes (M3C) 408\n`;
/** Corre fn con un mazo guardado de prueba y deja la lista de mazos como estaba. */
function conMazo(txt, formato, fn) {
  const bak = { lista: MAZOS.lista.slice(), usados: { ...MAZOS.usados } };
  try { return fn(nuevoMazo('Prueba', txt, formato).id); }
  finally { MAZOS.lista = bak.lista; MAZOS.usados = bak.usados; guardarMazos(); }
}
const contar = l => l.reduce((m, n) => (m[n] = (m[n] || 0) + 1, m), {});

prueba('Partida: el comandante va a la zona de mando, se baraja el resto y se roban 7 (CR 903.6, 103.5)', () => conMazo(MAZO_99, 'commander', id => {
  nuevaPartida({ yo: id });
  igual(S.commander.you, 'Ulalek, Fused Atrocity');
  igual(S.hand.you.length, 7); igual(S.lib.you.length, 92);
  igual(contar([...S.hand.you, ...S.lib.you]).Wastes, 93, 'las 93 Wastes siguen entre mano y biblioteca');
  cierto(!S.lib.you.includes('Ulalek, Fused Atrocity'), 'el comandante no está en la biblioteca');
  cierto(enMulligan(), 'queda en la fase de mulligan');
  igual(S.life.you, 40);
}));
prueba('Barajar: los órdenes salen al azar y no se pierden cartas', () => {
  const base = Array.from({ length: 20 }, (_, i) => 'c' + i);
  const vistos = new Set();
  for (let i = 0; i < 30; i++) { const l = barajarLista(base.slice()); igual(l.slice().sort(), base.slice().sort()); vistos.add(l.join()); }
  cierto(vistos.size > 25, 'casi todos los órdenes distintos');
});
prueba('Mulligan de Londres en Commander: el primero es gratis, el segundo pone 1 al fondo (CR 103.5c)', () => conMazo(MAZO_99, 'commander', id => {
  nuevaPartida({ yo: id });
  tomarMulligan('you'); igual(S.hand.you.length, 7); igual(cartasAlFondo('you'), 0);
  tomarMulligan('you'); igual(cartasAlFondo('you'), 1);
  igual(quedarseConMano('you', []).lvl, 'err', 'hay que elegir 1 para el fondo');
  const elegida = S.hand.you[2];
  igual(quedarseConMano('you', [2]).lvl, 'ok');
  igual(S.hand.you.length, 6); igual(S.lib.you[S.lib.you.length - 1], elegida, 'la elegida queda al fondo');
  igual(S.lib.you.length + S.hand.you.length, 99);
  igual(step().k, 'upkeep', 'empieza en el mantenimiento del turno 1');
}));
prueba('Commander: nadie se salta el robo del primer turno (CR 103.8c); el robo no usa la pila (CR 504.1)', () => conMazo(MAZO_99, 'commander', id => {
  nuevaPartida({ yo: id }); quedarseConMano('you', []);
  const arriba = S.lib.you[0];
  actNoResponse();
  igual(step().k, 'draw'); igual(S.hand.you.length, 8); igual(S.hand.you[7], arriba, 'roba la de arriba');
  igual(S.stack.length, 0);
}));
prueba('1 contra 1: quien empieza no roba en su primer turno (CR 103.8a); saltar el turno del rival y robar en el tuyo', () => conMazo(MAZO_99, 'any', id => {
  nuevaPartida({ yo: id }); quedarseConMano('you', []);
  igual(S.seats, 2);
  actNoResponse(); igual(step().k, 'draw'); igual(S.hand.you.length, 7, 'no roba en el turno 1');
  S.step = STEPS.length - 1; actNoResponse();
  igual(S.active, 'opp'); igual(S.turn, 2);
  igual(saltarTurnoRival().lvl, 'ok');
  igual(S.active, 'you'); igual(S.turn, 3); igual(step().k, 'upkeep'); igual(S.partida.turnos.you, 2, 'tu segundo turno');
  actNoResponse(); igual(S.hand.you.length, 8, 'en el turno 3 sí roba');
}));
prueba('Saltar el turno del rival también sin partida (mesa libre)', () => {
  S.fmt = 'commander'; mesaNueva(); S.active = 'opp'; S.turn = 2; S.step = 4;
  igual(saltarTurnoRival().lvl, 'ok');
  igual(S.active, 'you'); igual(S.turn, 3); igual(step().k, 'upkeep');
  igual(saltarTurnoRival().lvl, 'err', 'en tu turno no se puede');
});
prueba('Robar de una biblioteca vacía avisa que se pierde (CR 704.5b)', () => conMazo(MAZO_99, 'commander', id => {
  nuevaPartida({ yo: id }); quedarseConMano('you', []);
  S.lib.you = [];
  const e = robar('you', 1);
  igual(e.lvl, 'err'); cierto(e.findings.some(f => f.rule === '704.5b'));
  cierto(S.partida.vacia.you);
}));
prueba('Mirar las de arriba (arriba, fondo, cementerio) y buscar una carta baraja el resto', () => conMazo(MAZO_99, 'commander', id => {
  nuevaPartida({ yo: id }); quedarseConMano('you', []);
  S.lib.you = ['Sol Ring', 'Command Tower', 'Brushland', 'Wastes', 'Wastes'];
  igual(decidirArriba('you', [{ nombre: 'Wastes', destino: 'arriba' }], 'adivinar').lvl, 'err', 'Wastes no es la de arriba');
  decidirArriba('you', [{ nombre: 'Brushland', destino: 'arriba' }, { nombre: 'Sol Ring', destino: 'fondo' }, { nombre: 'Command Tower', destino: 'gy' }], 'mirar');
  igual(S.lib.you, ['Brushland', 'Wastes', 'Wastes', 'Sol Ring']);
  cierto(S.gy.you.includes('Command Tower'));
  buscarEnBiblioteca('you', S.lib.you.indexOf('Sol Ring'), 'hand');
  cierto(S.hand.you.includes('Sol Ring')); igual(S.lib.you.length, 3);
  buscarEnBiblioteca('you', S.lib.you.indexOf('Brushland'), 'arriba');
  igual(S.lib.you[0], 'Brushland', 'la encontrada queda arriba, fuera del barajado (CR 701.24b)');
}));
prueba('Maná: opciones de color (Command Tower usa la identidad de Ulalek) y pago con la reserva', () => {
  S.commander.you = 'Ulalek, Fused Atrocity';
  igual(opcionesDeMana("Add one mana of any color in your commander's color identity.", 'you').join(''), 'WUBRG');
  igual(opcionesDeMana('Add {G} or {W}. Brushland deals 1 damage to you.', 'you'), ['G', 'W']);
  igual(opcionesDeMana('Add {R}, {G}, or {W}.', 'you'), ['R', 'G', 'W']);
  igual(opcionesDeMana('Add {C}{C}. Spend this mana only to cast colorless Eldrazi spells.', 'you'), ['CC']);
  igual(pagarConReserva('CCCCC', '{C/W}{C/U}{C/B}{C/R}{C/G}'), '', 'Ulalek con cinco incoloros');
  igual(pagarConReserva('GGC', '{1}{G}'), 'G', 'lo genérico se paga primero con incoloro');
  igual(pagarConReserva('W', '{2}'), null);
  igual(pagarConReserva('CCCC', '{X}{C}'), null, 'con X se descuenta a mano');
});
prueba('Partida: girar Wastes da {C} y lanzar Sol Ring lo paga; la reserva se vacía al cambiar de paso (CR 601.2h, 106.4)', () => conMazo(MAZO_99, 'commander', id => {
  nuevaPartida({ yo: id }); quedarseConMano('you', []);
  S.step = 3; S.hand.you.push('Sol Ring');
  const w = agregarAlCampo('you', 'Wastes');
  activarHabilidad('you', w.id, habilidadesActivadas(w.card)[0]);
  igual(S.pool.you, 'C'); cierto(w.tapped);
  const e = lanzarDesdeMano('you', 'Sol Ring');
  cierto(e.findings.some(f => f.rule === '601.2h'), 'anota el pago'); igual(S.pool.you, '');
  S.pool.you = 'CC';
  actNoResponse(); actNoResponse();                // resuelve Sol Ring y avanza de paso
  igual(S.pool.you, '', 'la reserva se vacía');
}));
prueba('probar() no roba ni cambia la biblioteca', () => conMazo(MAZO_99, 'commander', id => {
  nuevaPartida({ yo: id }); quedarseConMano('you', []);
  const lib = S.lib.you.slice(), mano = S.hand.you.slice();
  probar(() => actNoResponse());
  igual(S.lib.you, lib); igual(S.hand.you, mano);
}));
prueba('Una carta y una ficha con el mismo nombre: el nombre lleva a la carta (Llanowar Elves cuesta {G})', () => {
  igual(cardByName('Llanowar Elves').mc, '{G}');
});
prueba('Lanzar una de dos cartas iguales deja la otra en la mano', () => {
  S.fmt = 'any'; mesaNueva(); S.step = 3;
  S.hand.you = ['Wastes', 'Wastes'];
  actLand('you', 'Wastes');
  igual(S.hand.you, ['Wastes']);
});

/* =========================================================================
   CARTAS CON DECISIONES: impronta, maná condicional y rebajas de coste
   ========================================================================= */
function mesaLaberinto() {
  S.fmt = 'commander'; mesaNueva(); S.step = 3;
  S.hand.you = ["Ugin's Labyrinth", 'Ulamog, the Defiler', 'Matter Reshaper', 'Cultivate'];
  actLand('you', "Ugin's Labyrinth");
  S.passes = passesNeeded(); actResolve();
  return S.bf.you.find(q => q.name === "Ugin's Labyrinth");
}
prueba("Ugin's Labyrinth: al resolverse pregunta qué exiliar; solo sirven incoloras de valor 7+ (CR 603.5, 607.2a)", () => {
  const lab = mesaLaberinto();
  cierto(lab.imprintPend, 'queda esperando la decisión');
  igual(candidatosImpronta(lab), ['Ulamog, the Defiler'], 'Matter Reshaper (3) y Cultivate (verde) no sirven');
  igual(imprimir(lab.id, 'Matter Reshaper').lvl, 'err', 'una carta que no cumple se rechaza');
  const e = imprimir(lab.id, 'Ulamog, the Defiler');
  igual(e.lvl, 'ok'); igual(lab.imprint, 'Ulamog, the Defiler');
  igual(S.ex.you, ['Ulamog, the Defiler']); cierto(!S.hand.you.includes('Ulamog, the Defiler'));
  cierto(!lab.imprintPend, 'ya no pregunta');
});
prueba("Ugin's Labyrinth: con carta exiliada da {C}{C}; sin ella, {C}; devolverla a la mano vuelve a {C}", () => {
  const lab = mesaLaberinto();
  const [mana, devolver] = habilidadesActivadas(lab.card);
  imprimir(lab.id, 'Ulamog, the Defiler');
  activarHabilidad('you', lab.id, mana);
  igual(S.pool.you, 'CC', 'con Ulamog exiliado');
  lab.tapped = false; S.pool.you = '';
  activarHabilidad('you', lab.id, devolver);
  S.passes = passesNeeded(); actResolve();
  cierto(S.hand.you.includes('Ulamog, the Defiler'), 'Ulamog vuelve a la mano'); igual(S.ex.you, []);
  lab.tapped = false;
  activarHabilidad('you', lab.id, mana);
  igual(S.pool.you, 'C', 'sin carta exiliada');
  const otro = mesaLaberinto();
  imprimir(otro.id, '');
  cierto(!otro.imprintPend && !otro.imprint, '«No exiliar nada» también cierra la decisión');
});
prueba("Ugin's Labyrinth: sin cartas que sirvan no pregunta; la carta exiliada se guarda con la mesa", () => {
  S.fmt = 'commander'; mesaNueva(); S.step = 3;
  S.hand.you = ["Ugin's Labyrinth", 'Cultivate'];
  actLand('you', "Ugin's Labyrinth"); S.passes = passesNeeded(); actResolve();
  cierto(!S.bf.you[0].imprintPend, 'nada que elegir');
  const lab = mesaLaberinto(); imprimir(lab.id, 'Ulamog, the Defiler');
  const txt = serializar(); mesaNueva(); restaurar(txt);
  igual(S.bf.you.find(q => q.name === "Ugin's Labyrinth").imprint, 'Ulamog, the Defiler');
});
prueba('Ugin, the Ineffable: los hechizos incoloros cuestan {2} menos; los de color no (CR 601.2f)', () => {
  S.fmt = 'commander'; mesaNueva(); S.step = 3;
  agregarAlCampo('you', 'Ugin, the Ineffable');
  igual(rebajasDeCoste('you', cardByName('Matter Reshaper')).map(r => r.n), [2]);
  igual(rebajasDeCoste('you', cardByName('Cultivate')), [], 'Cultivate es verde');
  igual(rebajasDeCoste('you', cardByName('Wastes')), [], 'las tierras no se lanzan');
  igual(costeRebajado('{2}{C}', 2), '{C}'); igual(costeRebajado('{1}{C}', 2), '{C}', 'no toca {C}'); igual(costeRebajado('{2}', 5), '{0}');
  S.hand.you = ['Matter Reshaper', 'Cultivate']; S.pool.you = 'C';
  const e = lanzarDesdeMano('you', 'Matter Reshaper');
  cierto(e.lvl !== 'err' && e.lvl !== 'warn', 'con {C} alcanza para Matter Reshaper rebajado: ' + e.findings.map(f => f.msg).join(' | '));
  cierto(e.findings.some(f => f.rule === '601.2f' && /Ugin/.test(f.msg)), 'explica la rebaja');
  igual(S.pool.you, '', 'pagó {C}');
  S.stack = []; S.pool.you = 'CCG';
  lanzarDesdeMano('you', 'Cultivate');
  igual(S.pool.you, '', 'Cultivate paga {2}{G} completo');
  S.stack = []; S.pool.you = 'CCCCCCCCCC'; S.hand.you = ['Ulamog, the Defiler'];
  lanzarDesdeMano('you', 'Ulamog, the Defiler');
  igual(S.pool.you, 'CC', 'Ulamog (10) cuesta 8');
});
function mesaConBiblioteca(lib) {
  S.fmt = 'commander'; mesaNueva(); S.step = 3; S.commander.you = 'Ulalek, Fused Atrocity';
  S.partida = { mazo: { you: 'prueba' } }; S.lib.you = lib.slice();
}
prueba('Temples: entran girados y al resolverse piden adivinar 1; «al fondo» deja la carta abajo (CR 614.1c, 701.22a)', () => {
  mesaConBiblioteca(['Matter Reshaper', 'Wastes', 'Swamp']);
  S.hand.you = ['Temple of Malady'];
  actLand('you', 'Temple of Malady');
  cierto(S.bf.you[0].tapped, 'entra girado');
  S.passes = passesNeeded(); actResolve();
  igual((S.pend || []).map(d => d.tipo), ['adivinar']);
  igual(siguienteDecision().tipo, 'adivinar', 'la mesa abre la decisión');
  cumplirAdivinar(S.pend[0].id, [{ nombre: 'Matter Reshaper', destino: 'fondo' }]);
  igual(S.lib.you, ['Wastes', 'Swamp', 'Matter Reshaper']); igual(S.pend, []);
  agregarAlCampo('you', 'Temple of Silence');
  cierto(S.bf.you[1].tapped, 'también al ponerlo directo en el campo');
});
prueba('Solemn Simulacrum: busca una tierra básica, entra girada y se baraja; «No buscar» no baraja (CR 701.23a, 603.5)', () => {
  mesaConBiblioteca(['Matter Reshaper', 'Wastes', 'Swamp', 'Glaring Fleshraker']);
  const s = agregarAlCampo('you', 'Solemn Simulacrum'); fireTriggers({ type: 'etb', perm: s, ctrl: 'you' }, null);
  S.passes = passesNeeded(); actResolve();
  const d = S.pend[0];
  igual([d.tipo, d.filtro, d.destino, d.puedes], ['buscar', 'basic land', 'bfg', true]);
  igual(candidatosBusqueda(d).map(x => x.n), ['Swamp', 'Wastes'], 'solo tierras básicas');
  igual(cumplirBusqueda(d.id, 'Matter Reshaper').lvl, 'err', 'una carta que no cumple se rechaza');
  cumplirBusqueda(d.id, 'Swamp');
  const sw = S.bf.you.find(q => q.name === 'Swamp');
  cierto(sw && sw.tapped, 'Swamp en el campo, girada'); igual(S.lib.you.length, 3); igual(S.pend, []);
  mesaConBiblioteca(['Matter Reshaper', 'Wastes', 'Swamp']);
  const s2 = agregarAlCampo('you', 'Solemn Simulacrum'); fireTriggers({ type: 'etb', perm: s2, ctrl: 'you' }, null);
  S.passes = passesNeeded(); actResolve();
  cumplirBusqueda(S.pend[0].id, null);
  igual(S.lib.you, ['Matter Reshaper', 'Wastes', 'Swamp'], 'sin buscar, la biblioteca queda igual');
});
prueba("Herald's Horn y compañía: al entrar se elige un tipo de criatura; se sugiere Eldrazi y se rechaza lo que no es tipo (CR 614.12)", () => {
  mesaConBiblioteca(['Matter Reshaper', 'Glaring Fleshraker', 'Wastes']);
  const h = agregarAlCampo('you', "Herald's Horn");
  cierto(faltaTipo(h)); igual(siguienteDecision().tipo, 'tipo');
  igual(tiposSugeridos('you')[0].tipo, 'Eldrazi');
  cierto(tiposDeCriatura().length > 250 && tiposDeCriatura().includes('Time Lord'), 'lista oficial completa');
  igual(elegirTipo(h.id, 'Banana').lvl, 'err');
  elegirTipo(h.id, 'eldrazi');
  igual(h.tipo, 'Eldrazi'); cierto(!faltaTipo(h)); igual(siguienteDecision(), null);
  for (const n of ["Urza's Incubator", 'Roaming Throne', 'Secluded Courtyard', 'Unclaimed Territory']) cierto(pideTipo(cardByName(n)), n + ' pide tipo');
});
prueba('Roaming Throne duplica solo los disparos de otras criaturas del tipo elegido (CR 603.2d)', () => {
  const cuenta = tipo => {
    S.fmt = 'commander'; mesaNueva(); S.step = 3;
    const th = agregarAlCampo('you', 'Roaming Throne'); if (tipo) th.tipo = tipo;
    const s = agregarAlCampo('you', 'Solemn Simulacrum'); fireTriggers({ type: 'etb', perm: s, ctrl: 'you' }, null);
    return S.stack.length;
  };
  igual(cuenta('Golem'), 2, 'Solemn es Golem'); igual(cuenta('Eldrazi'), 1); igual(cuenta(null), 1, 'sin tipo elegido no duplica');
});
prueba("Herald's Horn (−{1}, solo tus hechizos) y Urza's Incubator (−{2}, los de todos) rebajan las criaturas del tipo elegido", () => {
  mesaConBiblioteca([]);
  const h = agregarAlCampo('you', "Herald's Horn");
  igual(rebajasDeCoste('you', cardByName('Matter Reshaper')), [], 'sin tipo elegido no rebaja');
  h.tipo = 'Eldrazi';
  igual(rebajasDeCoste('you', cardByName('Matter Reshaper')).map(r => r.n), [1]);
  igual(rebajasDeCoste('you', cardByName('Cultivate')), [], 'Cultivate no es criatura Eldrazi');
  igual(rebajasDeCoste('opp', cardByName('Matter Reshaper')), [], 'el Horn no ayuda al rival');
  const inc = agregarAlCampo('opp', "Urza's Incubator"); inc.tipo = 'Eldrazi';
  igual(rebajasDeCoste('you', cardByName('Matter Reshaper')).map(r => r.n), [1, 2], 'el Incubator del rival también te rebaja');
});
prueba('It That Heralds the End rebaja {1} solo a incoloros de valor 7+; Emrakul cuenta los tipos del cementerio', () => {
  mesaConBiblioteca([]);
  agregarAlCampo('you', 'It That Heralds the End');
  igual(rebajasDeCoste('you', cardByName('Ulamog, the Defiler')).map(r => r.n), [1]);
  igual(rebajasDeCoste('you', cardByName('Matter Reshaper')), [], 'Matter Reshaper vale 3');
  mesaConBiblioteca([]);
  S.gy.you = ['Sol Ring', 'Cultivate', 'Wastes', 'Matter Reshaper', 'Swords to Plowshares', 'Wastes'];
  igual(rebajasDeCoste('you', cardByName('Emrakul, the Promised End')).map(r => r.n), [5], 'artefacto, conjuro, tierra, criatura, instantáneo');
});
prueba('Conduit of Ruin: solo la primera criatura del turno cuesta {2} menos; al lanzarlo busca un incoloro 7+ y lo deja arriba', () => {
  mesaConBiblioteca(['Wastes', 'Ulamog, the Defiler', 'Matter Reshaper', 'Swamp']);
  agregarAlCampo('you', 'Conduit of Ruin');
  S.hand.you = ['Matter Reshaper', 'Matter Reshaper']; S.pool.you = 'C';
  lanzarDesdeMano('you', 'Matter Reshaper');
  igual(S.pool.you, '', 'la primera cuesta {C}');
  igual(rebajasDeCoste('you', cardByName('Matter Reshaper')), [], 'la segunda ya no');
  mesaConBiblioteca(['Wastes', 'Ulamog, the Defiler', 'Matter Reshaper', 'Swamp']);
  S.hand.you = ['Conduit of Ruin']; S.pool.you = 'CCCCCC';
  lanzarDesdeMano('you', 'Conduit of Ruin');
  igual(S.stack.map(o => o.kind), ['spell', 'trigger'], 'el disparo «al lanzarlo» queda encima del hechizo');
  S.passes = passesNeeded(); actResolve();
  igual(candidatosBusqueda(S.pend[0]).map(x => x.n), ['Ulamog, the Defiler']);
  cumplirBusqueda(S.pend[0].id, 'Ulamog, the Defiler');
  igual(S.lib.you[0], 'Ulamog, the Defiler', 'queda arriba después de barajar'); igual(S.lib.you.length, 4);
});
prueba('«When you cast this spell»: Kozilek roba 4 al lanzarlo; Mutated Cultist rebaja el próximo hechizo del turno', () => {
  mesaConBiblioteca(['Wastes', 'Swamp', 'Forest', 'Island', 'Plains']);
  S.hand.you = ['Kozilek, Butcher of Truth']; S.pool.you = 'CCCCCCCCCC';
  lanzarDesdeMano('you', 'Kozilek, Butcher of Truth');
  S.passes = passesNeeded(); actResolve();
  igual(S.hand.you.length, 4, 'robó 4 aunque Kozilek sigue en la pila'); igual(S.stack.length, 1);
  mesaConBiblioteca([]);
  S.hand.you = ['Mutated Cultist', 'Matter Reshaper', 'Sol Ring']; S.pool.you = 'CCB';
  lanzarDesdeMano('you', 'Mutated Cultist');
  S.passes = passesNeeded(); actResolve();
  igual(S.pend.map(d => d.tipo), ['contadores']);
  cumplirContadores(S.pend[0].id, 2);
  S.stack = []; S.pool.you = 'C';
  lanzarDesdeMano('you', 'Matter Reshaper');
  igual(S.pool.you, '', 'Matter Reshaper cuesta {C}');
  igual(rebajasDeCoste('you', cardByName('Sol Ring')), [], 'la rebaja era solo para el próximo hechizo');
});

/* ---------- contadores, lealtad (CR 306.5b, 606) y doblar contadores (CR 701.10e) ---------- */
const habDe = (q, f) => habilidadesActivadas(q.card).find(f);
prueba('Ugin, Eye of the Storms entra con 7 de lealtad; −11 no se puede con 7 (CR 306.5b, 606.6)', () => {
  mesaConBiblioteca([]);
  const u = agregarAlCampo('you', 'Ugin, Eye of the Storms');
  igual(lealtadDe(u), 7);
  const e = activarHabilidad('you', u.id, habDe(u, h => /11/.test(h.coste)));
  igual(e.lvl, 'err'); igual(e.findings[0].rule, '606.6');
  igual(lealtadDe(u), 7, 'no paga nada'); igual(S.stack.length, 0);
});
prueba('Aetheric Amplifier dobla la lealtad de Ugin (7 → 14) y ahí sí se puede −11: queda con 3 (CR 701.10e, 606.4)', () => {
  mesaConBiblioteca([]);
  const u = agregarAlCampo('you', 'Ugin, Eye of the Storms'), a = agregarAlCampo('you', 'Aetheric Amplifier');
  const h = habDe(a, x => x.modos);
  igual(h.modos.length, 2, 'dos modos');
  const doblar = { ...h, efecto: h.modos[0], objetivoId: u.id };
  activarHabilidad('you', a.id, doblar);
  cierto(a.tapped, 'se gira'); igual(S.stack.length, 1); igual(S.stack[0].targets, 'Ugin, Eye of the Storms');
  S.passes = passesNeeded(); const r = actResolve();
  igual(lealtadDe(u), 14); cierto(r.findings.some(x => x.rule === '701.10e'));
  const e = activarHabilidad('you', u.id, habDe(u, x => /11/.test(x.coste)));
  cierto(e.lvl !== 'err', 'ahora alcanza'); igual(lealtadDe(u), 3, 'paga 11 al activar');
  igual(S.stack.length, 1, 'la habilidad queda en la pila');
});
prueba('El 0 de Ugin agrega {C}{C}{C} al resolverse y gasta la habilidad de lealtad del turno (CR 605.1a, 606.3)', () => {
  mesaConBiblioteca([]);
  const u = agregarAlCampo('you', 'Ugin, Eye of the Storms');
  const e = activarHabilidad('you', u.id, habDe(u, h => h.coste === '0'));
  cierto(e.findings.some(x => x.rule === '605.1a'), 'avisa que no es de maná');
  igual(S.pool.you, '', 'todavía no hay maná'); igual(S.stack.length, 1, 'usa la pila');
  S.passes = passesNeeded(); actResolve();
  igual(S.pool.you, 'CCC');
  fijarContador(u, LEALTAD, 14);
  igual(activarHabilidad('you', u.id, habDe(u, h => /11/.test(h.coste))).lvl, 'err', 'ya usó su habilidad de lealtad este turno');
});
prueba('Con 0 de lealtad el planeswalker va al cementerio; doblar también sirve para +1/+1 (CR 704.5i, 701.10e)', () => {
  mesaConBiblioteca([]);
  const u = agregarAlCampo('you', 'Ugin, Eye of the Storms');
  fijarContador(u, LEALTAD, 11);
  activarHabilidad('you', u.id, habDe(u, h => /11/.test(h.coste)));
  igual(S.bf.you.length, 0, 'sale del campo'); igual(S.gy.you, ['Ugin, Eye of the Storms']); igual(S.stack.length, 1, 'la habilidad se resuelve igual');
  mesaConBiblioteca([]);
  const m = agregarAlCampo('you', 'Matter Reshaper'), a = agregarAlCampo('you', 'Aetheric Amplifier');
  ajustarContador(m.id, '+1/+1', 1); ajustarContador(m.id, '+1/+1', 1);
  const h = habDe(a, x => x.modos);
  activarHabilidad('you', a.id, { ...h, efecto: h.modos[0], objetivoId: m.id });
  S.passes = passesNeeded(); actResolve();
  igual(contadoresDe(m)['+1/+1'], 4);
  const u2 = agregarAlCampo('you', 'Ugin, Eye of the Storms');
  ajustarContador(u2.id, LEALTAD, -7);
  cierto(!S.bf.you.includes(u2), 'el ajuste a mano a 0 también lo manda al cementerio');
});

/* ---------- el −11 de Ugin: buscar varias, exiliarlas y lanzarlas gratis (CR 701.23a, 118.9, 117.1a, 514.2) ---------- */
function ugin11(lib) {
  mesaConBiblioteca(lib);
  const u = agregarAlCampo('you', 'Ugin, Eye of the Storms');
  fijarContador(u, LEALTAD, 14);
  activarHabilidad('you', u.id, habDe(u, h => /11/.test(h.coste)));
  S.passes = passesNeeded(); actResolve();
  return u;
}
prueba('Ugin −11: lista solo las incoloras que no son tierra, las exilia juntas y baraja (CR 701.23a)', () => {
  ugin11(['Wastes', 'Matter Reshaper', 'Swamp', 'Sol Ring', 'Kozilek, Butcher of Truth', 'Cultivate']);
  igual(S.pend.map(d => d.tipo), ['buscarVarias']);
  igual(candidatosBusqueda(S.pend[0]).map(x => x.n).sort(), ['Kozilek, Butcher of Truth', 'Matter Reshaper', 'Sol Ring']);
  igual(cumplirBuscarVarias(S.pend[0].id, ['Cultivate']).lvl, 'err', 'Cultivate es verde');
  igual(S.pend.length, 1, 'sigue pendiente');
  const e = cumplirBuscarVarias(S.pend[0].id, ['Matter Reshaper', 'Kozilek, Butcher of Truth']);
  igual(e.lvl, 'ok'); igual(S.pend.length, 0);
  igual(S.ex.you, ['Matter Reshaper', 'Kozilek, Butcher of Truth']); igual(S.lib.you.length, 4);
  igual(gratisDisponibles('you').map(g => g.n), ['Matter Reshaper', 'Kozilek, Butcher of Truth']);
  S.turn++;
  igual(gratisDisponibles('you'), [], 'el permiso es solo de este turno');
});
prueba('Sin elegir ninguna igual se baraja (CR 701.23b)', () => {
  ugin11(['Wastes', 'Sol Ring']);
  const e = cumplirBuscarVarias(S.pend[0].id, []);
  igual(e.lvl, 'ok'); cierto(e.findings.some(x => x.rule === '701.24a')); igual(S.ex.you, []); igual(S.lib.you.length, 2);
});
prueba('Lanzar gratis: no paga maná, dispara «al lanzar» y la siguiente espera a que se vacíe la pila (CR 118.9, 117.1a)', () => {
  ugin11(['Wastes', 'Matter Reshaper', 'Swamp', 'Sol Ring', 'Kozilek, Butcher of Truth', 'Forest', 'Island', 'Plains']);
  cumplirBuscarVarias(S.pend[0].id, ['Matter Reshaper', 'Kozilek, Butcher of Truth']);
  S.pool.you = ''; S.hand.you = ['Matter Reshaper'];
  igual(lanzarGratis('you', 'Sol Ring').lvl, 'err', 'Sol Ring sigue en la biblioteca: sin permiso (CR 601.3)');
  const e = lanzarGratis('you', 'Matter Reshaper');
  cierto(e.lvl !== 'err', e.findings.map(x => x.msg).join(' | ')); cierto(e.findings.some(x => x.rule === '118.9'));
  cierto(!e.findings.some(x => x.rule === '601.2f'), 'no reclama maná');
  igual(S.ex.you, ['Kozilek, Butcher of Truth']); igual(S.hand.you, ['Matter Reshaper'], 'la de la mano no se toca');
  cierto(S.stack.length >= 2, 'el hechizo y el disparo de Ugin («whenever you cast a colorless spell»)');
  const e2 = lanzarGratis('you', 'Kozilek, Butcher of Truth');
  igual(e2.lvl, 'err', 'Kozilek es criatura: con la pila llena no se puede'); igual(S.ex.you, ['Kozilek, Butcher of Truth']);
  igual(gratisDisponibles('you').length, 1, 'el permiso sigue');
  actResolveAll(500);
  const e3 = lanzarGratis('you', 'Kozilek, Butcher of Truth');
  cierto(e3.lvl !== 'err', e3.findings.map(x => x.msg).join(' | ')); igual(S.ex.you, []); igual(gratisDisponibles('you'), []);
});
prueba('En la limpieza termina el permiso y las cartas quedan en el exilio (CR 514.2)', () => {
  ugin11(['Wastes', 'Matter Reshaper', 'Sol Ring']);
  cumplirBuscarVarias(S.pend[0].id, ['Matter Reshaper', 'Sol Ring']);
  S.partida = { mazo: { you: 'prueba' }, fase: 'jugando', turnos: { you: 1, opp: 0 }, mull: { you: 0, opp: 0 }, vacia: { you: false, opp: false } };
  S.step = STEPS.findIndex(x => x.k === 'cleanup');
  const f = []; alEmpezarPaso(f);
  cierto(f.some(x => x.rule === '514.2'), 'avisa'); igual(gratisDisponibles('you'), []); igual(S.ex.you, ['Matter Reshaper', 'Sol Ring']);
  igual(lanzarGratis('you', 'Sol Ring').lvl, 'err');
});

/* ---------- «con poder 4 o más» en disparos y condiciones (Garruk's Uprising, CR 603.4) ---------- */
prueba("Garruk's Uprising: con criaturas de poder 2 no roba al entrar; con una de poder 4 o más sí (CR 603.4)", () => {
  mesaConBiblioteca(['Wastes', 'Swamp', 'Forest']);
  agregarAlCampo('you', 'Ulalek, Fused Atrocity'); agregarAlCampo('you', 'Solemn Simulacrum');
  const g = agregarAlCampo('you', "Garruk's Uprising");
  igual(fireTriggers({ type: 'etb', perm: g, ctrl: 'you' }, null), 0, 'Ulalek 2/5 y Solemn 2/2 no tienen poder 4');
  igual(S.stack.length, 0);
  cierto(S.log.slice(-1)[0].findings.some(x => x.rule === '603.4'), 'avisa por qué no se dispara');
  mesaConBiblioteca(['Wastes', 'Swamp', 'Forest']);
  const k = agregarAlCampo('you', 'Kozilek, Butcher of Truth');
  const g2 = agregarAlCampo('you', "Garruk's Uprising");
  igual(fireTriggers({ type: 'etb', perm: g2, ctrl: 'you' }, null), 1, 'con Kozilek 12/12 sí');
  moverPermanente(k.id, 'gy');
  S.passes = passesNeeded(); actResolve();
  igual(S.hand.you.length, 0, 'al resolverse Kozilek ya no está: no roba');
});
prueba("Garruk's Uprising: roba cuando entra una criatura tuya de poder 4 o más, no con poder 3 ni las del rival", () => {
  mesaConBiblioteca(['Wastes', 'Swamp', 'Forest']);
  agregarAlCampo('you', "Garruk's Uprising"); S.stack = [];
  const k = agregarAlCampo('you', 'Kozilek, Butcher of Truth');
  igual(fireTriggers({ type: 'etb', perm: k, ctrl: 'you' }, null), 1, 'Kozilek 12/12');
  S.stack = [];
  const m = agregarAlCampo('you', 'Matter Reshaper');
  igual(fireTriggers({ type: 'etb', perm: m, ctrl: 'you' }, null), 0, 'Matter Reshaper 3/2');
  const o = agregarAlCampo('opp', 'Ulamog, the Ceaseless Hunger');
  igual(fireTriggers({ type: 'etb', perm: o, ctrl: 'opp' }, null), 0, 'la del rival no cuenta');
  fijarContador(m, '+1/+1', 1);
  igual(valorDePerm(m, 'power'), 4, 'los contadores +1/+1 suben el poder');
});

/* ---------- nunca en silencio: qué entiende Playmat de cada carta (cobertura.js) ---------- */
const estados = n => coberturaCarta(cardByName(n)).map(h => h.tipo[0] + ':' + h.estado);
prueba('Qué entiende: Titans\' Vanguard pone contadores y arrolla; Garruk\'s Uprising roba y da arrolladora', () => {
  const tv = coberturaCarta(cardByName("Titans' Vanguard"));
  const d = tv.find(h => h.tipo === 'disparo');
  igual(d.estado, 'si', 'desde el paso 3 la lee la gramática');
  igual(tv.find(h => h.texto === 'Trample').estado, 'si', 'desde el paso 4 la arrolladora la aplica el daño de combate');
  igual(estados("Garruk's Uprising"), ['d:si', 'e:si', 'd:si'], 'la arrolladora la calcula caracteristicas.js');
  igual(estados('Sol Ring'), ['a:si']);
  igual(estados('Ugin, Eye of the Storms').slice(2), ['a:si', 'a:si', 'a:si'], '+2, 0 y −11');
});
prueba('Qué entiende: palabras clave separadas, momentos que no detecta y restos que no cuentan', () => {
  igual(coberturaCarta(cardByName('Sire of Seven Deaths')).filter(h => h.tipo === 'clave').length, 7, 'reach, first strike, vigilance, menace, trample, lifelink, ward');
  const tw = coberturaCarta(cardByName('Twins of Discord')).find(h => h.tipo === 'disparo');
  igual(tw.estado, 'si', 'desde el paso 4 pregunta par o impar y lo aplica al bloquear');
  igual(estados('Mutated Cultist'), ['c:si', 'd:si', 'c:si'], 'sin el resto «this way.»; el toque mortal lo aplica el combate');
  igual(estados('Awakening Zone'), ['d:si'], 'lo que tiene la ficha no es una instrucción');
  igual(coberturaCarta(cardByName('Emrakul, the Promised End')).find(h => /protection/.test(h.texto)).estado, 'si', 'desde el paso 16 la protección se aplica entera');
});
prueba('Qué entiende: una muestra fija de cartas no baja de lo que hoy hace solo', () => {
  const muestra = ["Titans' Vanguard", "Garruk's Uprising", 'Sol Ring', 'Ugin, Eye of the Storms', 'Mutated Cultist', 'Sire of Seven Deaths', 'Twins of Discord',
    'Emrakul, the Promised End', 'Awakening Zone', 'Ulalek, Fused Atrocity', 'Echoes of Eternity', 'Glaring Fleshraker', 'Kozilek, Butcher of Truth',
    'Eldrazi Temple', 'Temple of Malady', 'Matter Reshaper', 'Ugin, the Ineffable', 'All Is Dust'];
  const r = coberturaMazo({ cmd: [], main: muestra.map(n => ({ qty: 1, card: cardByName(n) })) });
  igual(r.total, 49, 'habilidades en la muestra');
  cierto(r.si >= 28, `lo hace solo: ${r.si} (antes 28)`);
});
prueba('Nunca en silencio: al resolver avisa lo que no sabe hacer, y al entrar lo que no aplica solo (CR 608.2)', () => {
  mesaConBiblioteca(['Wastes', 'Swamp', 'Forest']);
  S.hand.you = ["Titans' Vanguard"]; S.pool.you = 'CCCRG';
  lanzarDesdeMano('you', "Titans' Vanguard"); S.passes = passesNeeded();
  actResolve(); S.passes = passesNeeded();   // primero su disparo al lanzarla
  const entra = actResolve();
  cierto(!entra.findings.some(x => /no aplica solo: «Trample»/.test(x.msg)), 'la arrolladora ya la aplica el combate: no avisa');
  const swift = agregarAlCampo('you', 'Monastery Swiftspear');
  cierto(avisoAlEntrar(swift).some(x => /no aplica solo: «Prowess»/.test(x.msg)), 'avisa al entrar lo que no aplica solo (Prowess)');
  S.stack.push({ id: uid++, kind: 'trigger', name: 'Sire of Stagnation — prueba', card: cardByName('Sire of Stagnation'), ctrl: 'you', targets: '', effect: 'Target opponent reveals their hand.' });
  S.passes = passesNeeded(); const r = actResolve();
  const w = r.findings.find(x => x.rule === '608.2');
  cierto(w && w.lvl === 'warn' && /Target opponent reveals their hand/.test(w.msg), r.findings.map(x => x.msg).join(' | '));
  mesaConBiblioteca(['Wastes', 'Swamp']);
  agregarAlCampo('you', 'Kozilek, Butcher of Truth');
  const g = agregarAlCampo('you', "Garruk's Uprising"); fireTriggers({ type: 'etb', perm: g, ctrl: 'you' }, null);
  S.passes = passesNeeded(); const r2 = actResolve();
  cierto(!r2.findings.some(x => x.rule === '608.2'), 'lo que sí sabe hacer no avisa');
  igual(S.hand.you.length, 1);
});

/* ---------- características vivas: capas 4 a 7 (CR 613), auras y equipos (caracteristicas.js) ---------- */
prueba('Forsaken Monument: Ulalek pasa a 4/7 y entonces Garruk\'s Uprising sí roba al entrar (CR 613.4c, 603.4)', () => {
  mesaConBiblioteca(['Wastes', 'Swamp', 'Forest']);
  const u = agregarAlCampo('you', 'Ulalek, Fused Atrocity');
  agregarAlCampo('you', 'Forsaken Monument');
  igual(ptVivo(u), '4/7'); igual(valorDePerm(u, 'power'), 4);
  cierto(/Forsaken Monument/.test(textoCaracteristicas(u)), textoCaracteristicas(u));
  const g = agregarAlCampo('you', "Garruk's Uprising");
  igual(fireTriggers({ type: 'etb', perm: g, ctrl: 'you' }, null), 1, 'ahora sí hay una criatura de poder 4');
  const o = agregarAlCampo('opp', 'Matter Reshaper');
  igual(ptVivo(o), '3/2', 'el Monument no mejora las del rival');
});
prueba('It That Heralds the End mejora a las otras incoloras, no a sí misma; Garruk\'s Uprising da arrolladora (CR 613.1f)', () => {
  mesaConBiblioteca(['Wastes']);
  const it = agregarAlCampo('you', 'It That Heralds the End'), m = agregarAlCampo('you', 'Matter Reshaper');
  igual(ptVivo(it), '2/2'); igual(ptVivo(m), '4/3');
  cierto(!tieneClave(m, 'trample'));
  agregarAlCampo('you', "Garruk's Uprising");
  cierto(tieneClave(m, 'trample') && tieneClave(it, 'trample'), 'todas las criaturas tuyas');
  cierto(!tieneClave(agregarAlCampo('opp', 'Matter Reshaper'), 'trample'), 'las del rival no');
});
prueba('Path of Annihilation y Chromatic Lantern dan habilidades de maná; la hoja de la carta las muestra', () => {
  mesaConBiblioteca(['Wastes']);
  const m = agregarAlCampo('you', 'Matter Reshaper');
  igual(habilidadesDePerm(m).length, 0);
  agregarAlCampo('you', 'Path of Annihilation');
  const h = habilidadesDePerm(m);
  igual(h.length, 1); igual(h[0].tipo, 'mana'); cierto(h[0].dada);
  const w = agregarAlCampo('you', 'Wastes'), antes = habilidadesDePerm(w).length;
  agregarAlCampo('you', 'Chromatic Lantern');
  igual(habilidadesDePerm(w).length, antes + 1, 'las tierras ganan «agrega maná de cualquier color»');
});
prueba('Imprisoned in the Moon: It That Heralds the End pasa a ser tierra incolora, pierde su mejora y solo da {C} (CR 613.1d, 613.1f)', () => {
  mesaConBiblioteca(['Wastes']);
  const m = agregarAlCampo('you', 'Matter Reshaper'), it = agregarAlCampo('you', 'It That Heralds the End'), mon = agregarAlCampo('you', 'Forsaken Monument');
  igual(ptVivo(m), '6/5', 'It +1/+1 y Monument +2/+2');
  const imp = agregarAlCampo('opp', 'Imprisoned in the Moon');
  igual(siguienteDecision().tipo, 'unir', 'el aura pide a qué se une');
  igual(unirA(imp.id, mon.id).lvl, 'err', 'un artefacto que no es criatura no se puede encantar');
  igual(unirA(imp.id, it.id).lvl, 'ok');
  igual(ptVivo(m), '5/4', 'It ya no mejora; el Monument sí');
  cierto(tipoVivo(it, 'land') && !tipoVivo(it, 'creature'), 'ahora es tierra, no criatura');
  igual(ptVivo(it), null);
  const h = habilidadesDePerm(it);
  igual(h.length, 1); igual(manaQueAgrega(h[0].efecto), 'C');
  const k = agregarAlCampo('you', 'Kozilek, Butcher of Truth'), imp2 = agregarAlCampo('opp', 'Imprisoned in the Moon');
  unirA(imp2.id, k.id);
  cierto(tipoVivo(k, 'land') && !tipoVivo(k, 'creature'), 'Kozilek pasa a ser tierra');
  S.step = STEPS.findIndex(x => x.k === 'attack');
  igual(actAttack([k.id]).lvl, 'err', 'ya no es criatura');
  igual(unirA(imp.id, imp2.id).lvl, 'err', 'no encanta encantamientos');
});
prueba('Eldrazi Conscription: Matter Reshaper 13/12 con arrolladora y aniquilador 2; si muere, el aura va al cementerio (CR 704.5m)', () => {
  mesaConBiblioteca(['Wastes']);
  S.hand.you = ['Eldrazi Conscription']; S.pool.you = 'CCCCCCCC';
  const m = agregarAlCampo('you', 'Matter Reshaper');
  lanzarDesdeMano('you', 'Eldrazi Conscription'); S.passes = passesNeeded();
  const e = actResolve();
  cierto(e.findings.some(x => x.rule === '303.4a'), 'avisa que hay que unirla');
  const ec = S.bf.you.find(q => q.name === 'Eldrazi Conscription');
  igual(siguienteDecision().tipo, 'unir');
  unirA(ec.id, m.id);
  igual(siguienteDecision(), null);
  igual(ptVivo(m), '13/12'); cierto(tieneClave(m, 'trample')); igual(caracteristicas(m).claves.get('annihilator'), [2]);
  const f = moverPermanente(m.id, 'gy').findings;
  cierto(f.some(x => x.rule === '704.5m'), 'explica por qué se va el aura');
  cierto(S.gy.you.includes('Eldrazi Conscription') && !S.bf.you.includes(ec));
});
prueba('Lightning Greaves: equipar usa la pila a velocidad de conjuro, da prisa y manto, y queda suelta si la criatura se va (CR 702.6a, 704.5n)', () => {
  mesaConBiblioteca(['Wastes']);
  const k = agregarAlCampo('you', 'Kozilek, Butcher of Truth', { sick: true }), lg = agregarAlCampo('you', 'Lightning Greaves');
  const o = agregarAlCampo('opp', 'Matter Reshaper');
  igual(equipar('you', lg.id, o.id).lvl, 'err', 'no a una criatura del rival');
  S.stack = [{ id: 999, kind: 'spell', name: 'X', ctrl: 'you' }];
  igual(equipar('you', lg.id, k.id).lvl, 'err', 'no con la pila ocupada');
  S.stack = [];
  equipar('you', lg.id, k.id);
  igual(S.stack.length, 1); igual(lg.adj, undefined, 'todavía no: falta resolver');
  S.passes = passesNeeded(); actResolve();
  igual(lg.adj, k.id);
  cierto(tieneClave(k, 'haste') && tieneClave(k, 'shroud'));
  S.step = STEPS.findIndex(x => x.k === 'attack');
  const at = actAttack([k.id]);
  cierto(!at.findings.some(x => x.rule === '302.6'), 'con prisa ataca con mareo');
  cierto(at.findings.some(x => x.rule === '702.10b' && /Lightning Greaves/.test(x.msg)), 'dice quién le dio la prisa');
  moverPermanente(k.id, 'ex');
  igual(lg.adj, null); cierto(S.bf.you.includes(lg), 'el equipo sigue en el campo');
});
prueba('Roaming Throne tiene el tipo elegido; Ulamog, the Defiler tiene aniquilador igual a sus contadores (CR 613.1d, 613.1f)', () => {
  mesaConBiblioteca(['Wastes']);
  const t = agregarAlCampo('you', 'Roaming Throne'); t.tipo = 'Dragon';
  cierto(descriptorVivo(t, 'Dragon') && tipoVivo(t, 'golem'));
  const u = agregarAlCampo('you', 'Ulamog, the Defiler'); fijarContador(u, '+1/+1', 5);
  igual(caracteristicas(u).claves.get('annihilator'), [5]); igual(ptVivo(u), '12/12');
  cierto(tieneClave(u, 'ward'));
});
prueba('Pathrazer of Ulamog: un bloqueador no basta, tres sí (CR 509.1b)', () => {
  mesaConBiblioteca(['Wastes']);
  S.active = 'opp'; S.step = STEPS.findIndex(x => x.k === 'block');
  const pr = agregarAlCampo('opp', 'Pathrazer of Ulamog'); pr.attacking = true;
  const b = [1, 2, 3].map(() => agregarAlCampo('you', 'Matter Reshaper'));
  cierto(actBlock([[b[0].id, pr.id]]).findings.some(x => x.lvl === 'err' && x.rule === '509.1b'));
  cierto(!actBlock(b.map(x => [x.id, pr.id])).findings.some(x => x.lvl === 'err'), 'con tres es legal');
});
prueba('Contadores −1/−1 hasta resistencia 0: acción basada en estado (CR 704.5f)', () => {
  mesaConBiblioteca(['Wastes']);
  const m = agregarAlCampo('you', 'Matter Reshaper');
  cierto(!actSBA().findings.some(x => x.rule === '704.5f'));
  fijarContador(m, '-1/-1', 2);
  igual(ptVivo(m), '1/0');
  cierto(actSBA().findings.some(x => x.rule === '704.5f' && /resistencia 0/.test(x.msg)));
});

/* ---------- lector por gramática: verbos y objetivos (gramatica.js, CR 115, 601.2c, 608.2b) ---------- */
const oId = q => ({ zona: 'bf', id: q.id, nombre: q.name });
prueba('Gramática: lee verbo, cuántos y filtro; no lee viñetas ni lo que no sabe', () => {
  const g = leerOracion('Exile target permanent that\'s one or more colors.');
  igual(g.verbo, 'exiliar'); igual(g.objetivo.n, 1); igual(g.objetivo.filtro.alternativas, [['permanent', 'colored']]);
  const u = leerOracion('exile two target permanents.'); igual(u.objetivo.n, 2);
  const w = leerOracion('Exile target artifact, enchantment, or land.'); igual(w.objetivo.filtro.alternativas, [['artifact'], ['enchantment'], ['land']]);
  const b = leerOracion("Return target nonland permanent you don't control to its owner's hand."); igual(b.verbo, 'aMano'); igual(b.objetivo.filtro.quien, 'rival');
  const r = leerOracion('return up to one target Eldrazi creature card from your graveyard to your hand.'); igual(r.verbo, 'revivir'); cierto(r.objetivo.hasta); igual(r.objetivo.filtro.zona, 'gy');
  const c = leerOracion('counter target spell an opponent controls unless they pay {1}.'); igual(c.salvo, '{1}'); igual(c.objetivo.filtro.zona, 'pila');
  igual(leerOracion('• Target creature gets +3/-3 until end of turn.'), null, 'los modos se eligen a mano');
  igual(leerOracion('reveal the top card of your library.'), null);
  igual(filtroAlEspanol(b.objetivo.filtro), 'permanente que no es tierra que no controlas');
});
prueba('Devourer of Destiny: al lanzarla pide objetivo con color, respeta el manto y exilia (CR 601.2c, 702.18a)', () => {
  mesaConBiblioteca(['Wastes']);
  const verde = agregarAlCampo('opp', "Garruk's Uprising"), incolora = agregarAlCampo('opp', 'Sol Ring'), mio = agregarAlCampo('you', 'Forsaken Monument');
  const k = agregarAlCampo('opp', 'Kozilek, Butcher of Truth'), ec = agregarAlCampo('opp', 'Eldrazi Conscription'); unirA(ec.id, k.id);
  S.hand.you = ['Devourer of Destiny']; S.pool.you = 'CCCCCCC';
  lanzarDesdeMano('you', 'Devourer of Destiny');
  const t = S.stack.find(o => /al lanzarlo/.test(o.name));
  cierto(t && faltanObjetivos(t), 'el disparo pide objetivo');
  igual(siguienteDecision().tipo, 'objetivos');
  const cands = candidatosObjetivo(t, objetivosPedidos(t)[0]).map(c => c.nombre);
  igual(cands, ["Garruk's Uprising"], 'solo permanentes con color: no el Sol Ring ni el Monument incoloro');
  igual(elegirObjetivos(t.id, [[oId(incolora)]]).lvl, 'err', 'el Sol Ring no es legal');
  igual(elegirObjetivos(t.id, [[oId(verde)]]).lvl, 'ok');
  igual(siguienteDecision(), null);
  S.passes = passesNeeded(); actResolve();
  cierto(S.ex.opp.includes("Garruk's Uprising") && !S.bf.opp.includes(verde));
  cierto(S.bf.you.includes(mio) && S.bf.opp.includes(incolora));
});
prueba('Objetivo que deja de ser legal: no hace nada (CR 608.2b); sin objetivos legales el disparo sale de la pila (CR 603.3d)', () => {
  mesaConBiblioteca(['Wastes']);
  const verde = agregarAlCampo('opp', "Garruk's Uprising");
  S.hand.you = ['Devourer of Destiny', 'Devourer of Destiny']; S.pool.you = 'CCCCCCCCCCCCCC';
  lanzarDesdeMano('you', 'Devourer of Destiny');
  const t = S.stack.find(o => o.kind === 'trigger');
  elegirObjetivos(t.id, [[oId(verde)]]);
  moverPermanente(verde.id, 'hand');
  S.passes = passesNeeded(); const r = actResolve();
  cierto(r.findings.some(x => x.rule === '608.2b'), 'avisa que ya no es legal');
  S.stack = [];
  lanzarDesdeMano('you', 'Devourer of Destiny');
  const t2 = S.stack.find(o => o.kind === 'trigger');
  igual(candidatosObjetivo(t2, objetivosPedidos(t2)[0]).length, 0);
  sinObjetivosLegales(t2.id);
  cierto(!S.stack.includes(t2), 'el disparo se va');
});
prueba('Ugin, the Ineffable −3 destruye, pero no a un indestructible; Tectonic Edge destruye una no básica (CR 701.8a, 702.12b)', () => {
  mesaConBiblioteca(['Wastes']);
  const ug = agregarAlCampo('you', 'Ugin, the Ineffable');
  const v = agregarAlCampo('opp', "Garruk's Uprising");
  activarHabilidad('you', ug.id, habDe(ug, h => /^Destroy/.test(h.efecto)));
  const a = S.stack[S.stack.length - 1];
  elegirObjetivos(a.id, [[oId(v)]]);
  S.passes = passesNeeded(); actResolve();
  cierto(S.gy.opp.includes("Garruk's Uprising"));
  const d = agregarAlCampo('opp', 'Darksteel Myr');   // indestructible, pero incoloro: no es objetivo
  igual(candidatosObjetivo({ ctrl: 'you' }, leerOracion('Destroy target creature.').objetivo).map(c => c.nombre), ['Darksteel Myr']);
  const o = { id: 77, kind: 'ability', name: 'Prueba', ctrl: 'you', effect: 'Destroy target creature.', objetivos: [[oId(d)]] };
  const f = applyEffects(o);
  cierto(f.some(x => x.rule === '702.12b') && S.bf.opp.includes(d), 'sigue en el campo');
});
prueba("Ugin's Binding devuelve a la mano; Spawnbed Protector revive del cementerio a la mano; Artisan, al campo", () => {
  mesaConBiblioteca(['Wastes']);
  const v = agregarAlCampo('opp', "Garruk's Uprising"), mio = agregarAlCampo('you', 'Sol Ring');
  S.hand.you = ["Ugin's Binding"]; S.pool.you = 'CCU';
  lanzarDesdeMano('you', "Ugin's Binding");
  const sp = S.stack[S.stack.length - 1];
  igual(candidatosObjetivo(sp, objetivosPedidos(sp)[0]).map(c => c.nombre), ["Garruk's Uprising"], 'no los tuyos');
  elegirObjetivos(sp.id, [[oId(v)]]);
  S.passes = passesNeeded(); actResolve();
  cierto(S.hand.opp.includes("Garruk's Uprising") && S.gy.you.includes("Ugin's Binding"));
  S.gy.you = ['Matter Reshaper', 'Wastes', 'Kozilek, Butcher of Truth'];
  const o = { id: 78, kind: 'trigger', name: 'Spawnbed Protector — prueba', ctrl: 'you', effect: 'return up to one target Eldrazi creature card from your graveyard to your hand.' };
  igual(candidatosObjetivo(o, objetivosPedidos(o)[0]).map(c => c.nombre), ['Matter Reshaper', 'Kozilek, Butcher of Truth']);
  o.objetivos = [[{ zona: 'gy', p: 'you', nombre: 'Matter Reshaper' }]];
  applyEffects(o);
  cierto(S.hand.you.includes('Matter Reshaper') && !S.gy.you.includes('Matter Reshaper'));
  const a = { id: 79, kind: 'trigger', name: 'Artisan — prueba', ctrl: 'you', effect: 'you may return target creature card from your graveyard to the battlefield.', objetivos: [[{ zona: 'gy', p: 'you', nombre: 'Kozilek, Butcher of Truth' }]] };
  applyEffects(a);
  cierto(S.bf.you.some(q => q.name === 'Kozilek, Butcher of Truth'));
});
prueba('Hope-Ender Coatl contrarresta salvo que paguen {1}: pregunta y respeta la respuesta (CR 701.6a)', () => {
  mesaConBiblioteca(['Wastes']);
  S.stack = [{ id: 500, kind: 'spell', name: 'Cultivate', card: cardByName('Cultivate'), ctrl: 'opp' }];
  const o = { id: 501, kind: 'trigger', name: 'Hope-Ender Coatl — al lanzarlo', ctrl: 'you', effect: 'counter target spell an opponent controls unless they pay {1}.' };
  S.stack.push(o);
  igual(candidatosObjetivo(o, objetivosPedidos(o)[0]).map(c => c.nombre), ['Cultivate']);
  elegirObjetivos(o.id, [[{ zona: 'pila', id: 500, nombre: 'Cultivate' }]]);
  S.passes = passesNeeded(); actResolve();
  const d = S.pend.find(x => x.tipo === 'pagaOno');
  cierto(d, 'pregunta si pagó');
  cumplirPagaOno(d.id, false);
  cierto(!S.stack.length && S.gy.opp.includes('Cultivate'));
});
prueba("Titans' Vanguard: al lanzarla y al atacar pone un +1/+1 en cada criatura incolora tuya", () => {
  mesaConBiblioteca(['Wastes']);
  const u = agregarAlCampo('you', 'Matter Reshaper'), g = agregarAlCampo('you', 'Solemn Simulacrum'), o = agregarAlCampo('opp', 'Matter Reshaper');
  S.hand.you = ["Titans' Vanguard"]; S.pool.you = 'CCCRG';
  lanzarDesdeMano('you', "Titans' Vanguard");
  const t = S.stack.find(x => x.kind === 'trigger');
  cierto(t, 'se dispara al lanzarla');
  S.passes = passesNeeded(); const r = actResolve();
  cierto(!r.findings.some(x => x.rule === '608.2'), 'ya no dice «hazlo a mano»');
  igual(contadoresDe(u)['+1/+1'], 1); igual(contadoresDe(g)['+1/+1'], 1); igual(contadoresDe(o)['+1/+1'], undefined, 'las del rival no');
  S.passes = passesNeeded(); actResolve();   // entra la Vanguard
  const v = S.bf.you.find(q => q.name === "Titans' Vanguard"); v.sick = false;
  S.step = STEPS.findIndex(x => x.k === 'attack'); actAttack([v.id]);
  S.passes = passesNeeded(); actResolve();
  igual(contadoresDe(u)['+1/+1'], 2); igual(contadoresDe(v)['+1/+1'], 1, 'ella también es incolora (devoid)');
  igual(ptVivo(u), '5/4');
});
prueba('Momentos: «cuando atacas» (Twins of Discord), «cuando le ponen contadores» (Basking Broodscale), Forsaken Monument da {C} de más', () => {
  mesaConBiblioteca(['Wastes']);
  const tw = agregarAlCampo('you', 'Twins of Discord'), m = agregarAlCampo('you', 'Matter Reshaper'); m.sick = false;
  S.step = STEPS.findIndex(x => x.k === 'attack');
  actAttack([m.id]);
  cierto(S.stack.some(o => /Twins of Discord/.test(o.name)), 'se dispara aunque ella no ataque');
  mesaConBiblioteca(['Wastes']);
  const b = agregarAlCampo('you', 'Basking Broodscale');
  activarHabilidad('you', b.id, habDe(b, h => /adapt/i.test(h.efecto)));
  S.passes = passesNeeded(); actResolve();
  igual(contadoresDe(b)['+1/+1'], 1, 'adaptar 1');
  cierto(S.stack.some(o => /Basking Broodscale/.test(o.name)), 'disparo de contadores');
  igual(coberturaCarta(cardByName('Basking Broodscale')).filter(h => h.tipo !== 'clave').map(h => h.estado), ['si', 'si']);
  mesaConBiblioteca(['Wastes']);
  agregarAlCampo('you', 'Forsaken Monument');
  const w = agregarAlCampo('you', 'Wastes'), sr = agregarAlCampo('you', 'Sol Ring');
  activarHabilidad('you', w.id, habDe(w, h => h.tipo === 'mana'));
  igual(S.pool.you, 'CC');
  activarHabilidad('you', sr.id, habDe(sr, h => h.tipo === 'mana'));
  igual(S.pool.you, 'CCCCC', 'Sol Ring da {C}{C} y el Monument uno más');
});
prueba('Basalt Monolith no se endereza en tu paso de enderezar y «Untap this artifact» sí lo endereza; Timeless Lotus entra girado', () => {
  mesaConBiblioteca(['Wastes']);
  const b = agregarAlCampo('you', 'Basalt Monolith'); b.tapped = true;
  S.step = STEPS.length - 1; S.active = 'opp';
  advance([]);
  igual(S.active, 'you'); cierto(b.tapped, 'sigue girado');
  S.step = 3; S.pool.you = 'CCC';
  activarHabilidad('you', b.id, habDe(b, h => /untap/i.test(h.efecto)));
  S.passes = passesNeeded(); actResolve();
  cierto(!b.tapped);
  cierto(agregarAlCampo('you', 'Timeless Lotus').tapped);
});
prueba('All Is Dust: cada jugador sacrifica sus permanentes con color, a la vez (CR 701.21a)', () => {
  mesaConBiblioteca(['Wastes']);
  agregarAlCampo('you', "Garruk's Uprising"); agregarAlCampo('you', 'Sol Ring'); agregarAlCampo('opp', 'Llanowar Elves'); agregarAlCampo('opp', 'Matter Reshaper');
  S.hand.you = ['All Is Dust']; S.pool.you = 'CCCCCCC';
  lanzarDesdeMano('you', 'All Is Dust'); S.passes = passesNeeded(); actResolve();
  igual(S.bf.you.map(q => q.name), ['Sol Ring']); igual(S.bf.opp.map(q => q.name), ['Matter Reshaper']);
});

/* ---------- buscar con «o»: fetchlands y Landscapes (CR 701.23a) ---------- */
prueba('Bloodstained Mire encuentra un pantano o una montaña; Tranquil Landscape, un Bosque, Llanura o Isla básicos', () => {
  mesaConBiblioteca(['Swamp', 'Mountain', 'Forest', 'Snow-Covered Island', 'Wastes', 'Plains']);
  const q = agregarAlCampo('you', 'Bloodstained Mire');
  activarHabilidad('you', q.id, habDe(q, h => /search/i.test(h.efecto)));
  S.passes = passesNeeded(); actResolve();
  const d = S.pend[0];
  igual(d.tipo, 'buscar');
  igual(candidatosBusqueda(d).map(x => x.n), ['Mountain', 'Swamp']);
  igual(filtroEnEspanol(d.filtro), 'Pantano o Montaña');
  mesaConBiblioteca(['Swamp', 'Mountain', 'Forest', 'Snow-Covered Island', 'Wastes', 'Plains']);
  const t = agregarAlCampo('you', 'Tranquil Landscape');
  activarHabilidad('you', t.id, habDe(t, h => /search/i.test(h.efecto)));
  S.passes = passesNeeded(); actResolve();
  const d2 = S.pend[0];
  igual(d2 && d2.destino, 'bfg', 'entra girada');
  igual(candidatosBusqueda(d2).map(x => x.n), ['Forest', 'Plains', 'Snow-Covered Island']);
  igual(filtroEnEspanol(d2.filtro), 'básica Bosque, Llanura o Isla');
  cierto(cumpleFiltro(cardByName('Wastes'), 'basic land') && !cumpleFiltro(cardByName('Wastes'), 'Swamp or Mountain'));
});

/* ---------- combate completo (paso 4: combate.js, CR 506–511) ---------- */
const PASO_DE = k => STEPS.findIndex(x => x.k === k);
/** Mesa en «Declarar atacantes» del jugador `quien`, con criaturas sin mareo. */
function mesaCombate(quien = 'you') {
  mesaConBiblioteca(['Wastes', 'Wastes', 'Wastes']);
  S.active = quien; S.priority = quien; S.step = PASO_DE('attack');
}
const conCriatura = (p, n) => { const q = agregarAlCampo(p, n); q.sick = false; S.stack = []; return q; };
/** Pasa con la pila vacía hasta llegar al paso `k` (descarta disparos para aislar el combate). */
function pasarHasta(k) {
  let n = 0;
  const desde = S.log.length;
  while (step().k !== k && n++ < 15) { S.stack = []; S.pend = []; actNoResponse(); }
  return (k === 'damage' && S.log.slice(desde).find(x => x.text === 'Daño de combate')) || S.log[S.log.length - 1];
}

prueba('Combate: las atacantes siguen atacando hasta el fin del combate; sin bloqueo dañan al jugador y suman daño de comandante (CR 506.4, 510.1a, 903.10a)', () => {
  mesaCombate();
  const u = conCriatura('you', 'Ulalek, Fused Atrocity');
  const vida = S.life.opp, poder = poderDe(u);
  actAttack([u.id]); S.stack = [];
  pasarHasta('block');
  cierto(u.attacking, 'sigue atacando en el paso de bloqueo (antes se borraba al avanzar)');
  const e = pasarHasta('damage');
  igual(e.text, 'Daño de combate', 'el daño queda como entrada propia, después del avance');
  igual(S.life.opp, vida - poder);
  igual(S.cmdDmg.opp, poder, 'Ulalek es tu comandante');
  cierto(e.findings.some(x => x.rule === '903.10a'));
  pasarHasta('endcbt'); cierto(u.attacking, 'en el fin del combate todavía está en combate');
  pasarHasta('main2'); cierto(!u.attacking, 'en la segunda fase principal ya no');
});
prueba('Combate: arrolladora pasa el sobrante al jugador; la bloqueadora con daño letal muere; el daño se borra en la limpieza (CR 702.19b, 704.5g, 514.2)', () => {
  mesaCombate();
  const tv = conCriatura('you', "Titans' Vanguard");
  const r = conCriatura('opp', 'Matter Reshaper');
  const vida = S.life.opp;
  actAttack([tv.id]); S.stack = [];
  pasarHasta('block');
  igual(actBlock([[r.id, tv.id]]).lvl === 'err', false, 'bloqueo legal');
  cierto(tv.bloqueada);
  const poder = poderDe(tv), e = pasarHasta('damage');
  igual(S.life.opp, vida - (poder - resistenciaDe(r)), 'solo lo letal para la bloqueadora; el resto, al jugador');
  cierto(S.gy.opp.includes('Matter Reshaper'), 'la bloqueadora muere');
  igual(tv.dano, poderDe(r) || 3, 'la atacante recibió el daño de la bloqueadora');
  cierto(e.findings.some(x => x.rule === '702.19b') && e.findings.some(x => x.rule === '704.5g'));
  const i = S.log.indexOf(e);
  cierto(S.log.slice(i + 1).some(x => /Matter Reshaper muere/.test(x.text)), 'en la bitácora, primero el daño y después la muerte');
  pasarHasta('cleanup');
  cierto(!tv.dano, 'en la limpieza se borra el daño marcado');
});
prueba('Combate: sin arrolladora, una atacante bloqueada no daña al jugador aunque la bloqueadora ya no esté (CR 509.1h, 510.1a)', () => {
  mesaCombate();
  const c = conCriatura('you', "Ulamog's Crusher");
  const r = conCriatura('opp', 'Matter Reshaper');
  const vida = S.life.opp;
  actAttack([c.id]); S.stack = [];
  pasarHasta('block'); actBlock([[r.id, c.id]]);
  moverPermanente(r.id, 'gy'); S.stack = [];   // la bloqueadora se va antes del daño
  pasarHasta('damage');
  igual(S.life.opp, vida, 'sigue bloqueada: no hace daño');
});
prueba('Combate: toque mortal mata con cualquier daño; indestructible sobrevive al daño letal (CR 702.2c, 704.5h, 702.12b)', () => {
  mesaCombate('opp');
  const c = conCriatura('opp', "Ulamog's Crusher");
  const m = conCriatura('you', 'Mutated Cultist');
  actAttack([c.id]); S.stack = [];
  pasarHasta('block'); actBlock([[m.id, c.id]]);
  const e = pasarHasta('damage');
  cierto(S.gy.opp.includes("Ulamog's Crusher"), 'el Crusher muere por toque mortal');
  cierto(S.gy.you.includes('Mutated Cultist'), 'y el Cultist por daño letal');
  cierto(e.findings.some(x => x.rule === '704.5h'));
  mesaCombate('opp');
  const u = conCriatura('opp', 'Ulamog, the Ceaseless Hunger');
  const m2 = conCriatura('you', 'Mutated Cultist');
  actAttack([u.id]); S.stack = [];
  pasarHasta('block'); actBlock([[m2.id, u.id]]);
  const e2 = pasarHasta('damage');
  cierto(buscarPerm(u.id), 'Ulamog es indestructible: no muere');
  cierto(e2.findings.some(x => x.rule === '702.12b'));
});
prueba('Combate: «daña primero» mata antes de que la otra dañe; vínculo vital da vidas (CR 510.4, 702.15b)', () => {
  mesaCombate('opp');
  const r = conCriatura('opp', 'Matter Reshaper');
  const s = conCriatura('you', 'Sire of Seven Deaths');
  const vida = S.life.you;
  actAttack([r.id]); S.stack = [];
  pasarHasta('block'); actBlock([[s.id, r.id]]);
  const e = pasarHasta('damage');
  cierto(S.gy.opp.includes('Matter Reshaper'), 'muere en el primer paso de daño');
  cierto(!s.dano, 'no alcanzó a dañar a Sire');
  igual(S.life.you, vida + poderDe(s), 'vínculo vital');
  cierto(e.findings.some(x => x.rule === '510.4') && e.findings.some(x => x.rule === '702.15b'));
});
prueba('Aniquilador: un disparo al atacar; el defensor elige qué sacrificar, y si tiene menos sacrifica todo (CR 702.86a, 701.21a)', () => {
  mesaCombate();
  const c = conCriatura('you', "Ulamog's Crusher");
  const t = [1, 2, 3].map(() => agregarAlCampo('opp', 'Wastes'));
  actAttack([c.id]);
  const an = S.stack.filter(o => /aniquilador/.test(o.name));
  igual(an.length, 1, 'un solo disparo (el texto recordatorio no cuenta otra vez)');
  igual(an[0].name, "Ulamog's Crusher — aniquilador 2");
  S.stack = an; S.passes = passesNeeded(); actResolve();
  const d = S.pend.find(x => x.tipo === 'sacrificar');
  cierto(d && d.p === 'opp' && d.n === 2, 'queda la decisión del defensor');
  igual(cumplirSacrificar(d.id, [t[0].id]).lvl, 'err', 'hay que elegir dos');
  cumplirSacrificar(d.id, [t[0].id, t[1].id]);
  igual(S.bf.opp.length, 1); igual(S.pend.length, 0);
  mesaCombate();
  const c2 = conCriatura('you', "Ulamog's Crusher");
  agregarAlCampo('opp', 'Wastes');
  actAttack([c2.id]); S.stack = S.stack.filter(o => /aniquilador/.test(o.name));
  S.passes = passesNeeded(); actResolve();
  igual(S.bf.opp.length, 0, 'con un solo permanente lo sacrifica sin preguntar');
});
prueba('Ulamog\'s Crusher ataca cada combate si puede (CR 508.1d)', () => {
  mesaCombate();
  const c = conCriatura('you', "Ulamog's Crusher");
  const r = conCriatura('you', 'Matter Reshaper');
  cierto(actAttack([r.id]).findings.some(x => x.lvl === 'err' && x.rule === '508.1d'), 'falta el Crusher');
  mesaCombate();
  const c2 = conCriatura('you', "Ulamog's Crusher"); c2.tapped = true;
  cierto(!actAttack([]).findings.some(x => x.rule === '508.1d'), 'girado no puede atacar: no es obligación');
  mesaCombate();
  const c3 = conCriatura('you', "Ulamog's Crusher");
  cierto(!actAttack([c3.id]).findings.some(x => x.rule === '508.1d'));
});
prueba('Twins of Discord: al atacar eliges par o impar y esas criaturas no bloquean este turno (CR 509.1b)', () => {
  mesaCombate();
  const tw = conCriatura('you', 'Twins of Discord');
  const par = conCriatura('opp', "Ulamog's Crusher");   // valor de maná 8
  const impar = conCriatura('opp', 'Matter Reshaper');   // valor de maná 3
  actAttack([tw.id]);
  const dis = S.stack.find(o => o.kind === 'trigger' && o.srcPerm === tw.id);
  cierto(dis, 'se dispara «cuando atacas»');
  S.stack = [dis]; S.passes = passesNeeded(); actResolve();
  const d = S.pend.find(x => x.tipo === 'paridad');
  cierto(d, 'pregunta par o impar');
  cumplirParidad(d.id, true);
  S.step = PASO_DE('block');
  cierto(actBlock([[par.id, tw.id]]).findings.some(x => x.lvl === 'err' && /par/.test(x.msg)), 'la de valor 8 no puede bloquear');
  cierto(!actBlock([[impar.id, tw.id]]).findings.some(x => x.lvl === 'err'), 'la de valor 3 sí');
  S.turn++;
  cierto(!noPuedeBloquear(par), 'dura solo este turno');
});
prueba('Dos Twins of Discord: dos disparos por ataque, cuatro con Roaming Throne; par e impar se suman y nadie bloquea (CR 508.3a, 603.2)', () => {
  for (const [trono, n] of [[false, 2], [true, 4]]) {
    mesaCombate();
    const a = conCriatura('you', 'Twins of Discord'), b = conCriatura('you', 'Twins of Discord'), par = conCriatura('opp', "Ulamog's Crusher"), impar = conCriatura('opp', 'Matter Reshaper'); b.token = true;   // la copia de Ulalek
    if (trono) { const t = conCriatura('you', 'Roaming Throne'); elegirTipo(t.id, 'Eldrazi'); }
    S.stack = []; MESA.atacantes.add(a.id); MESA.atacantes.add(b.id);
    igual(marcadas(), { que: 'atacantes', n: 2 }); cierto(declararMarcadas().lvl !== 'err');
    igual([S.stack.filter(o => /Twins/.test(o.name)).length, a.tapped, b.tapped, marcadas()], [n, true, true, null]);
    const elegir = v => { S.passes = passesNeeded(); actResolve(); const d = (S.pend || []).find(x => x.tipo === 'paridad'); cierto(d, 'pregunta'); return cumplirParidad(d.id, v); };
    elegir(false); igual([!!noPuedeBloquear(par), !!noPuedeBloquear(impar)], [false, true]);
    cierto(elegir(true).findings.some(x => /ninguna criatura/.test(x.msg))); igual([!!noPuedeBloquear(par), !!noPuedeBloquear(impar)], [true, true], 'la segunda elección no borra la primera');
    for (let i = S.stack.length; i > 0; i--) { S.passes = passesNeeded(); actResolve(); igual((S.pend || []).length, 0, 'con par e impar elegidos ya no pregunta'); }
    S.step = PASO_DE('block'); for (const q of [par, impar]) cierto(actBlock([[q.id, a.id]]).findings.some(x => x.rule === '509.1b' && x.lvl === 'err'), q.name);
    S.turn++; igual([!!noPuedeBloquear(par), !!noPuedeBloquear(impar)], [false, false], 'solo este turno');
  }
});
prueba('Tocar «Daño» en la barra de fases hace el daño de combate, una vez y con la pila vacía (CR 500.2, 510.1)', () => {
  const D = PASO_DE('damage');
  mesaCombate(); let a = conCriatura('you', 'Matter Reshaper'); const v = S.life.opp;   // 3/2
  actAttack([a.id]); S.stack = []; irAPaso(D); igual([step().k, S.life.opp], ['damage', v - 3], 'desde Atacantes');
  irAPaso(D); igual(S.life.opp, v - 3, 'tocarlo de nuevo no repite el daño');
  mesaCombate(); a = conCriatura('you', 'Matter Reshaper'); const b = conCriatura('opp', 'Grizzly Bears');
  actAttack([a.id]); S.stack = []; irAPaso(PASO_DE('block')); MESA.bloqueos.push([b.id, a.id]); irAPaso(D);
  igual([S.life.opp, !!buscarPerm(a.id), !!buscarPerm(b.id)], [v, false, false], 'declara el bloqueo marcado y las dos mueren');
  mesaCombate(); a = conCriatura('you', 'Matter Reshaper'); MESA.atacantes.add(a.id); irAPaso(D); igual([step().k, S.life.opp], ['damage', v - 3], 'marcada y sin disparos: ataca y pega');
  mesaCombate(); a = conCriatura('you', 'Twins of Discord'); actAttack([a.id]); cierto(S.stack.length > 0);
  igual([irAPaso(D).lvl, step().k, S.life.opp], ['err', 'attack', v], 'con el disparo en la pila, espera');
  mesaCombate(); conCriatura('you', 'Matter Reshaper'); irAPaso(D); igual([step().k, S.life.opp], ['damage', v], 'si nadie ataca, solo cambia de paso');
});
prueba('Una partida guardada con una sola elección de par o impar se abre igual', () => {
  mesaCombate(); const o = JSON.parse(serializar()); o.S.noBloquean = { par: true, k: claveTurno(), fuente: 'Twins of Discord' }; restaurar(JSON.stringify(o));
  igual([!!noPuedeBloquear(conCriatura('opp', 'Grizzly Bears')), !!noPuedeBloquear(conCriatura('opp', 'Matter Reshaper'))], [true, false]);
});
prueba('Lo marcado para bloquear también se declara, y olvidar las marcas no ataca', () => {
  mesaCombate(); const a = conCriatura('you', 'Matter Reshaper'), b = conCriatura('opp', 'Grizzly Bears');
  MESA.atacantes.add(a.id); olvidarMarcas(); igual([marcadas(), declararMarcadas(), !!a.attacking], [null, null, false]);
  actAttack([a.id]); S.stack = []; S.step = PASO_DE('block'); MESA.bloqueos.push([b.id, a.id]); igual(marcadas(), { que: 'bloqueos', n: 1 });
  declararMarcadas(); igual([b.blocking, marcadas()], [a.id, null]);
});
prueba('Combate en mesa de 4: cada atacante elige a quién ataca y el daño va a ese jugador (CR 506.2)', () => {
  mesaCombate();
  S.seats = 4; S.life.opp2 = 40;
  const a = conCriatura('you', 'Matter Reshaper'), b = conCriatura('you', 'Mutated Cultist');
  const v1 = S.life.opp, v2 = S.life.opp2;
  actAttack([a.id, b.id], { [b.id]: 'opp2' }); S.stack = [];
  pasarHasta('damage');
  igual(S.life.opp, v1 - poderDe(a)); igual(S.life.opp2, v2 - poderDe(b));
});

/* ---------- modos y kicker al lanzar (paso 5: lanzar.js, CR 601.2b, 700.2, 702.33) ---------- */
prueba('Eldrazi Confluence: al lanzarla se eligen tres modos (se pueden repetir), luego los objetivos de cada uno, y se hacen en orden (CR 601.2b, 700.2d)', () => {
  mesaConBiblioteca(['Wastes']);
  const crusher = agregarAlCampo('opp', "Ulamog's Crusher");
  S.hand.you = ['Eldrazi Confluence']; S.pool.you = 'CCCC';
  const e = lanzarDesdeMano('you', 'Eldrazi Confluence');
  cierto(e.lvl !== 'err', e.findings.map(x => x.msg).join(' | '));
  const o = S.stack[S.stack.length - 1];
  cierto(faltanModos(o), 'faltan los modos');
  igual(siguienteDecision().tipo, 'modos', 'primero los modos, después los objetivos');
  cierto(!faltanObjetivos(o), 'los objetivos esperan a los modos');
  igual(elegirModos(o.id, [0, 2]).lvl, 'err', 'son tres');
  elegirModos(o.id, [0, 2, 0]);
  igual(o.modos, [0, 2, 0]);
  const specs = objetivosPedidos(o);
  igual(specs.length, 2, 'el +3/−3 elegido dos veces pide dos objetivos');
  igual(siguienteDecision().tipo, 'objetivos');
  const c = candidatosObjetivo(o, specs[0]).find(x => x.id === crusher.id);
  elegirObjetivos(o.id, [[c], [c]]);
  S.passes = passesNeeded(); const res = actResolve();
  cierto(!res.findings.some(x => x.rule === '608.2' && x.lvl === 'warn'), 'no avisa «no sabe hacer» por los modos que no elegiste: ' + res.findings.map(x => x.msg).join(' | '));
  igual(ptVivo(crusher), '14/2', '+3/−3 dos veces');
  cierto(S.bf.you.some(q => /Scion/.test(q.name)), 'crea la ficha de Eldrazi Scion');
  cierto(S.gy.you.includes('Eldrazi Confluence'));
});
prueba('Modos a mano: «Los elijo en la mesa» deja el hechizo como antes', () => {
  mesaConBiblioteca(['Wastes']);
  S.hand.you = ['Eldrazi Confluence']; S.pool.you = 'CCCC';
  lanzarDesdeMano('you', 'Eldrazi Confluence');
  const o = S.stack[S.stack.length - 1];
  modosAMano(o.id);
  cierto(!faltanModos(o) && !siguienteDecision(), 'no vuelve a preguntar');
});
prueba('Sowing Mycospawn: sin kicker solo busca la tierra; con kicker {1}{C} también exilia una tierra y cobra el kicker (CR 702.33a, 603.4)', () => {
  mesaConBiblioteca(['Wastes', 'Forest']);
  S.hand.you = ['Sowing Mycospawn']; S.pool.you = 'CCCG';
  const e = lanzarDesdeMano('you', 'Sowing Mycospawn');
  igual(S.stack.filter(o => o.kind === 'trigger').length, 1, 'solo el de buscar');
  cierto(e.findings.some(x => x.rule === '603.4' && /kicker/.test(x.msg)), 'avisa que el de exiliar no se dispara');
  mesaConBiblioteca(['Wastes', 'Forest']);
  S.hand.you = ['Sowing Mycospawn']; S.pool.you = 'CCCGCC';
  const e2 = lanzarDesdeMano('you', 'Sowing Mycospawn', { kicker: ['{1}{C}'] });
  cierto(e2.findings.some(x => x.rule === '702.33a' && x.lvl === 'ok'));
  igual(S.pool.you, '', 'pagó {3}{G} y {1}{C}');
  const disp = S.stack.filter(o => o.kind === 'trigger');
  igual(disp.length, 2);
  cierto(disp.some(o => o.effect === 'Exile target land.'), 'el disparo con kicker queda sin la condición');
  igual(S.stack.find(o => o.kind === 'spell').kicker, ['{1}{C}']);
});
prueba('Wastescape Battlemage: kicker {G} y/o {1}{U}, cada disparo con su kicker; un kicker que no tiene es error', () => {
  mesaConBiblioteca(['Wastes']);
  S.hand.you = ['Wastescape Battlemage']; S.pool.you = 'CCG';
  lanzarDesdeMano('you', 'Wastescape Battlemage', { kicker: ['{G}'] });
  igual(S.stack.filter(o => o.kind === 'trigger').map(o => o.effect), ['Exile target artifact or enchantment an opponent controls.']);
  mesaConBiblioteca(['Wastes']);
  S.hand.you = ['Wastescape Battlemage']; S.pool.you = 'CCGCU';
  lanzarDesdeMano('you', 'Wastescape Battlemage', { kicker: ['{G}', '{1}{U}'] });
  igual(S.stack.filter(o => o.kind === 'trigger').length, 2, 'con los dos kickers, los dos disparos');
  igual(costesKicker(cardByName('Wastescape Battlemage')), ['{G}', '{1}{U}']);
  igual(costesKicker(cardByName('Everflowing Chalice')), [], 'multikicker queda a mano');
  mesaConBiblioteca(['Wastes']);
  S.hand.you = ['Wastescape Battlemage']; S.pool.you = 'CCR';
  igual(actCast('you', 'Wastescape Battlemage', { kicker: ['{R}'] }).lvl, 'err');
});
prueba('Qué entiende: modos de Eldrazi Confluence y los disparos con kicker', () => {
  igual(estados('Eldrazi Confluence'), ['h:si'], 'una sola habilidad con sus tres modos');
  igual(estados('Wastescape Battlemage'), ['c:si', 'd:si', 'd:si']);
  igual(estados('Sowing Mycospawn'), ['c:si', 'c:si', 'd:si', 'd:si']);
});

/* ---------- mirar las de arriba y tomar una (paso 6: mirar.js) ---------- */
const decisionTomar = () => (S.pend || []).find(x => x.tipo === 'tomarArriba');
prueba('Ancient Stirrings: miras 5, puedes tomar una incolora (también tierras) y el resto va al fondo (CR 401.4)', () => {
  mesaConBiblioteca(['Llanowar Elves', 'Matter Reshaper', "Garruk's Uprising", 'Wastes', 'Forest', 'Sol Ring']);
  S.hand.you = ['Ancient Stirrings']; S.pool.you = 'G';
  lanzarDesdeMano('you', 'Ancient Stirrings');
  S.passes = passesNeeded(); actResolve();
  const d = decisionTomar();
  cierto(d, 'queda la decisión');
  igual(d.cartas, ['Llanowar Elves', 'Matter Reshaper', "Garruk's Uprising", 'Wastes', 'Forest']);
  igual(d.elegibles, [1, 3, 4], 'Matter Reshaper, Wastes y Forest son incoloras (las tierras no tienen color, CR 105.2c); las verdes no');
  igual(cumplirTomarArriba(d.id, 0, 'hand').lvl, 'err', 'Llanowar Elves es verde');
  cumplirTomarArriba(d.id, 1, 'hand');
  cierto(S.hand.you.includes('Matter Reshaper'));
  igual(S.lib.you[0], 'Sol Ring', 'la sexta queda arriba');
  igual(S.lib.you.slice(-4), ['Llanowar Elves', "Garruk's Uprising", 'Wastes', 'Forest'], 'las otras cuatro al fondo');
});
prueba("Herald's Horn: en tu mantenimiento, si la de arriba es del tipo elegido puedes tomarla; si no, queda arriba", () => {
  mesaConBiblioteca(['Matter Reshaper', 'Wastes']);
  const h = agregarAlCampo('you', "Herald's Horn"); h.tipo = 'Eldrazi'; S.stack = []; S.pend = [];
  fireTriggers({ type: 'step', step: 'upkeep', player: 'you' }, null);
  igual(S.stack.length, 1, 'se dispara en el mantenimiento');
  S.passes = passesNeeded(); actResolve();
  const d = decisionTomar();
  cierto(d && d.elegibles[0] === 0, 'Matter Reshaper es Eldrazi');
  cumplirTomarArriba(d.id, 0, 'hand');
  igual(S.hand.you.slice(-1), ['Matter Reshaper']); igual(S.lib.you, ['Wastes']);
  mesaConBiblioteca(['Llanowar Elves', 'Wastes']);
  const h2 = agregarAlCampo('you', "Herald's Horn"); h2.tipo = 'Eldrazi'; S.stack = []; S.pend = [];
  fireTriggers({ type: 'step', step: 'upkeep', player: 'you' }, null);
  S.passes = passesNeeded(); const r = actResolve();
  cierto(!decisionTomar(), 'no es Eldrazi: no pregunta');
  igual(S.lib.you[0], 'Llanowar Elves', 'queda arriba');
  cierto(r.findings.some(x => /ninguna es criatura Eldrazi/.test(x.msg)), r.findings.map(x => x.msg).join(' | '));
});
prueba('Matter Reshaper al morir: un permanente de valor 3 o menos puede ir al campo; si no, va a la mano', () => {
  mesaConBiblioteca(['Sol Ring', 'Wastes']);
  const m = agregarAlCampo('you', 'Matter Reshaper'); S.stack = [];
  moverPermanente(m.id, 'gy');
  S.passes = passesNeeded(); actResolve();
  const d = decisionTomar();
  cierto(d && !d.puedes && d.destinos.includes('bf'), 'pregunta campo o mano');
  igual(cumplirTomarArriba(d.id, null).lvl, 'err', 'no es opcional');
  cumplirTomarArriba(d.id, 0, 'bf');
  cierto(S.bf.you.some(q => q.name === 'Sol Ring'), 'Sol Ring entra al campo');
  igual(S.lib.you, ['Wastes']);
  for (const [arriba, motivo] of [["Ulamog's Crusher", 'vale 8'], ['Eldrazi Confluence', 'no es un permanente']]) {
    mesaConBiblioteca([arriba, 'Wastes']);
    const m2 = agregarAlCampo('you', 'Matter Reshaper'); S.stack = [];
    moverPermanente(m2.id, 'gy');
    S.passes = passesNeeded(); const r = actResolve();
    cierto(!decisionTomar(), `${arriba}: no pregunta`);
    cierto(S.hand.you.includes(arriba) && r.findings.some(x => x.msg.includes(motivo)), `${arriba} va a la mano: ` + r.findings.map(x => x.msg).join(' | '));
  }
});
prueba('Qué entiende: mirar las de arriba (Ancient Stirrings, Herald\'s Horn, Matter Reshaper)', () => {
  igual(estados('Ancient Stirrings'), ['h:si']);
  igual(estados('Matter Reshaper'), ['d:si']);
  igual(estados("Herald's Horn").slice(-1), ['d:si']);
});

/* ---------- ganar el control (paso 7: control.js, CR 613.1b, 722, 500.7) ---------- */
prueba('Hideous Taskmaster: tomas una criatura del rival hasta el fin del turno, se endereza y gana arrolladora, prisa y aniquilador 1; en la limpieza vuelve', () => {
  mesaConBiblioteca(['Wastes']);
  const cr = agregarAlCampo('opp', "Ulamog's Crusher"); cr.tapped = true; S.stack = [];
  S.hand.you = ['Hideous Taskmaster']; S.pool.you = 'CCCCCCCCCC';
  lanzarDesdeMano('you', 'Hideous Taskmaster');
  const t = S.stack.find(o => o.kind === 'trigger' && /al lanzarlo/.test(o.name));
  cierto(t, 'se dispara al lanzarlo');
  const sp = objetivosPedidos(t);
  igual(sp.length, 1);
  cierto(candidatosObjetivo(t, sp[0]).every(c => buscarPerm(c.id).ctrl === 'opp'), 'solo criaturas del rival');
  elegirObjetivos(t.id, [[candidatosObjetivo(t, sp[0]).find(c => c.id === cr.id)]]);
  S.stack = S.stack.filter(o => o === t); S.passes = passesNeeded(); const r = actResolve();
  igual(cr.ctrl, 'you'); cierto(S.bf.you.includes(cr) && !S.bf.opp.includes(cr), 'cambió de lado');
  igual(cr.dueno, 'opp'); cierto(!cr.tapped, 'se endereza');
  cierto(tieneClave(cr, 'haste') && tieneClave(cr, 'trample'), 'prisa y arrolladora');
  igual(caracteristicas(cr).claves.get('annihilator'), [2, 1], 'su aniquilador 2 y el 1 prestado');
  cierto(r.findings.some(x => x.rule === '613.1b'));
  S.step = PASO_DE('attack'); S.stack = [];
  cierto(!actAttack([cr.id]).findings.some(x => x.lvl === 'err'), 'puede atacar: tiene prisa');
  S.stack = []; S.step = PASO_DE('cleanup') - 1;
  const e = actNoResponse();
  igual(cr.ctrl, 'opp'); cierto(S.bf.opp.includes(cr) && !cr.dueno, 'vuelve al rival en la limpieza');
  cierto(e.findings.some(x => x.rule === '514.2' && /vuelve/.test(x.msg)));
});
prueba('Una criatura prestada que muere va al cementerio de su dueño (CR 400.3, 108.3)', () => {
  mesaConBiblioteca(['Wastes']);
  const q = agregarAlCampo('opp', 'Matter Reshaper'); S.stack = [];
  ganarControl(q, 'you', { hastaFin: true, fuente: 'prueba' });
  moverPermanente(q.id, 'gy');
  cierto(S.gy.opp.includes('Matter Reshaper') && !S.gy.you.includes('Matter Reshaper'));
});
prueba('Emrakul, the Promised End: controlas el próximo turno del rival y después él juega un turno extra (CR 724.1, 500.7)', () => {
  mesaConBiblioteca(['Wastes']);
  S.stack.push({ id: uid++, kind: 'trigger', name: 'Emrakul, the Promised End — al lanzarlo', card: cardByName('Emrakul, the Promised End'), ctrl: 'you', targets: '',
    effect: "you gain control of target opponent during that player's next turn. After that turn, that player takes an extra turn." });
  S.passes = passesNeeded(); const r = actResolve();
  cierto(r.findings.some(x => x.rule === '724.1'), r.findings.map(x => x.msg).join(' | '));
  igual(S.controlJugador.estado, 'esperando');
  const fin = () => { S.stack = []; S.step = STEPS.length - 1; return actNoResponse(); };
  const e1 = fin();
  igual(S.active, 'opp'); igual(S.controlJugador.estado, 'activo');
  cierto(e1.findings.some(x => x.rule === '724.1'), 'lo anuncia al empezar su turno');
  const e2 = fin();
  igual(S.active, 'opp', 'turno extra del rival'); igual(S.controlJugador, null);
  cierto(e2.findings.some(x => x.rule === '500.7'));
  fin(); igual(S.active, 'you', 'después vuelve a ti');
});
prueba('Qué entiende: Hideous Taskmaster y Emrakul ganan el control', () => {
  igual(estados('Hideous Taskmaster').filter(e => e.startsWith('d')), ['d:si']);
  igual(coberturaCarta(cardByName('Emrakul, the Promised End')).find(h => h.tipo === 'disparo').estado, 'si');
});

/* ---------- multikicker (paso 8: lanzar.js, CR 702.33c, 614.1c) ---------- */
prueba('Everflowing Chalice con multikicker ×2: paga {4}, entra con 2 contadores de carga y al girarla agrega {C}{C}', () => {
  mesaConBiblioteca(['Wastes']);
  S.hand.you = ['Everflowing Chalice']; S.pool.you = 'CCCCC';
  igual(vecesMultikickerPosibles('you', cardByName('Everflowing Chalice'), '{0}'), 2, 'con 5 alcanza para dos veces');
  const e = lanzarDesdeMano('you', 'Everflowing Chalice', { multikicker: 2 });
  cierto(e.findings.some(x => x.rule === '702.33c' && x.lvl === 'ok'), e.findings.map(x => x.msg).join(' | '));
  igual(S.pool.you, 'C', 'pagó {2}{2}');
  igual(S.stack[S.stack.length - 1].multikicker, 2);
  S.passes = passesNeeded(); const r = actResolve();
  const q = S.bf.you.find(x => x.name === 'Everflowing Chalice');
  igual(contadoresDe(q).carga, 2);
  cierto(r.findings.some(x => x.rule === '614.1c' && /2 contadores de carga/.test(x.msg)));
  S.pool.you = ''; q.sick = true;
  activarHabilidad('you', q.id, habilidadesActivadas(q.card).find(h => h.tipo === 'mana'));
  igual(S.pool.you, 'CC'); cierto(q.tapped);
});
prueba('Everflowing Chalice sin pagar el multikicker: entra sin contadores y avisa que no agrega maná', () => {
  mesaConBiblioteca(['Wastes']);
  S.hand.you = ['Everflowing Chalice'];
  lanzarDesdeMano('you', 'Everflowing Chalice');
  S.passes = passesNeeded(); const r = actResolve();
  const q = S.bf.you.find(x => x.name === 'Everflowing Chalice');
  cierto(!contadoresDe(q).carga && r.findings.some(x => x.rule === '702.33d' && x.lvl === 'warn'));
  const e = activarHabilidad('you', q.id, habilidadesActivadas(q.card).find(h => h.tipo === 'mana'));
  igual(S.pool.you || '', ''); cierto(e.findings.some(x => /no agrega maná/.test(x.msg)));
});
prueba('Multikicker en una carta que no lo tiene: el juez dice que no', () => {
  mesaConBiblioteca(['Wastes']);
  S.hand.you = ['Matter Reshaper']; S.pool.you = 'CCCCCCC';
  igual(actCast('you', 'Matter Reshaper', { multikicker: 1 }).lvl, 'err');
});
prueba('Qué entiende: Everflowing Chalice (multikicker, contadores al entrar y maná por contador)', () => {
  igual(estados('Everflowing Chalice'), ['c:si', 'e:si', 'a:si']);
});

/* ---------- revelar desde la mano inicial (paso 9: mirar.js, CR 103.6b) ---------- */
function manoInicialCon(mano, lib, empieza = 'you') {
  S.fmt = 'commander'; mesaNueva(); S.commander.you = 'Ulalek, Fused Atrocity';
  S.partida = { mazo: { you: 'prueba' }, empieza, fase: 'mulligan', mull: { you: 0, opp: 0 }, turnos: { you: 0, opp: 0 }, vacia: { you: false, opp: false } };
  S.active = S.priority = empieza; S.turn = 1; S.step = 0;
  S.hand.you = mano.slice(); S.lib.you = lib.slice();
}
prueba('Devourer of Destiny revelada: en tu primer mantenimiento miras 4, dejas una arriba y el resto se exilia (CR 103.6b, 406.3)', () => {
  manoInicialCon(['Devourer of Destiny', 'Wastes', 'Wastes', 'Wastes', 'Wastes', 'Wastes', 'Wastes'], ['Matter Reshaper', 'Ugin, Eye of the Storms', 'Ulamog\'s Crusher', 'Hideous Taskmaster', 'Swamp']);
  igual(revelablesIniciales('you'), ['Devourer of Destiny']);
  const e = quedarseConMano('you', [], { revelar: ['Devourer of Destiny'] });
  cierto(e.findings.some(x => x.rule === '103.6b'), e.findings.map(x => x.msg).join(' | '));
  igual(step().k, 'upkeep');
  cierto(S.hand.you.includes('Devourer of Destiny'), 'sigue en la mano');
  const t = S.stack.find(o => /revelada en la mano inicial/.test(o.name));
  cierto(t, 'se disparó en el mantenimiento');
  S.passes = passesNeeded(); actResolve();
  const d = S.pend.find(x => x.tipo === 'tomarArriba');
  igual(d.cartas.length, 4); igual(d.elegibles, [0, 1, 2, 3]); igual(d.destinos, ['arriba']);
  cumplirTomarArriba(d.id, 1, 'arriba');
  igual(S.lib.you, ['Ugin, Eye of the Storms', 'Swamp']);
  igual(S.ex.you, ['Matter Reshaper', 'Ulamog\'s Crusher', 'Hideous Taskmaster']);
});
prueba('Devourer of Destiny sin revelar no dispara; si empieza el rival, se dispara en tu primer mantenimiento', () => {
  manoInicialCon(['Devourer of Destiny', 'Wastes', 'Wastes', 'Wastes', 'Wastes', 'Wastes', 'Wastes'], ['Swamp', 'Swamp', 'Swamp', 'Swamp', 'Swamp']);
  quedarseConMano('you', []);
  igual(S.stack.length, 0, 'no la revelaste');
  manoInicialCon(['Devourer of Destiny', 'Wastes', 'Wastes', 'Wastes', 'Wastes', 'Wastes', 'Wastes'], ['Swamp', 'Swamp', 'Swamp', 'Swamp', 'Swamp'], 'opp');
  quedarseConMano('you', [], { revelar: ['Devourer of Destiny'] });
  igual(S.stack.length, 0, 'en el mantenimiento del rival no');
  S.step = STEPS.length - 1; S.stack = []; actNoResponse();
  igual(S.active, 'you');
  let n = 0; while (step().k !== 'upkeep' && n++ < 5) advance([]);
  cierto(S.stack.some(o => /revelada/.test(o.name)), 'en tu primer mantenimiento sí');
  S.passes = passesNeeded(); actResolve();
  const d = S.pend.find(x => x.tipo === 'tomarArriba');
  cumplirTomarArriba(d.id, null);
  igual(S.ex.you.length, 4, 'sin dejar ninguna, se exilian las 4');
});
prueba('Qué entiende: Devourer of Destiny (mano inicial y al lanzarla)', () => {
  igual(estados('Devourer of Destiny'), ['e:si', 'd:si']);
});

/* ---------- cascada y +1 de Ugin, the Ineffable (paso 10: cascada.js, CR 702.85, 608.2g, 406.3) ---------- */
const lanzarEngine = lib => {
  mesaConBiblioteca(lib);
  S.hand.you = ['Ingenuity Engine']; S.pool.you = 'CCCCCCC';
  return lanzarDesdeMano('you', 'Ingenuity Engine');
};
prueba('Cascada (Ingenuity Engine): exilia hasta una que no sea tierra de valor menor que 7 y la lanzas gratis aunque sea criatura; el resto va al fondo', () => {
  lanzarEngine(['Swamp', 'Ugin, Eye of the Storms', 'Matter Reshaper', 'Wastes']);
  const t = S.stack[S.stack.length - 1];
  igual(t.cascadaMV, 7); cierto(/cascada/.test(t.name));
  S.passes = passesNeeded(); actResolve();
  const d = S.pend.find(x => x.tipo === 'cascada');
  igual(d.carta, 'Matter Reshaper', 'Ugin vale 7: no es menor, sigue exiliando');
  igual(d.exiliadas, ['Swamp', 'Ugin, Eye of the Storms', 'Matter Reshaper']);
  const e = cumplirCascada(d.id, true);
  cierto(e.lvl !== 'err', e.findings.map(x => x.msg).join(' | '));
  cierto(e.findings.some(x => x.rule === '608.2g'), 'no importan los tiempos');
  igual(S.stack.filter(o => o.kind === 'spell').map(o => o.name), ['Ingenuity Engine', 'Matter Reshaper'], 'queda arriba del Engine');
  igual(S.lib.you[0], 'Wastes'); igual(S.lib.you.slice(1).sort(), ['Swamp', 'Ugin, Eye of the Storms']);
  igual(S.ex.you, [], 'nada queda en el exilio');
});
prueba('Cascada con Ulalek: la carta gratis es Eldrazi, dispara a Ulalek y su copia también copia el Engine (que entra como ficha)', () => {
  lanzarEngine(['Matter Reshaper', 'Wastes']);
  agregarAlCampo('you', 'Ulalek, Fused Atrocity');
  S.passes = passesNeeded(); actResolve();
  cumplirCascada(S.pend[0].id, true);
  const u = S.stack[S.stack.length - 1];
  cierto(u.kind === 'trigger' && u.copy, 'Ulalek se dispara: la carta se lanzó');
  S.pool.you = 'CC'; S.passes = passesNeeded(); actResolve();
  const copias = S.stack.filter(o => o.isCopy).map(o => o.name);
  cierto(copias.includes('Ingenuity Engine (copia)') && copias.includes('Matter Reshaper (copia)'), copias.join(', '));
  cierto(!S.stack.some(o => o.cascadaMV != null), 'las copias no se lanzan: no hacen Cascada');
});
prueba('Si Ulalek copia la Cascada en la pila, la copia busca con el mismo valor (7)', () => {
  lanzarEngine(['Swamp', 'Hideous Taskmaster', 'Wastes', 'Matter Reshaper']);
  S.stack.push({ id: uid++, kind: 'trigger', name: 'Ulalek — prueba', card: cardByName('Ulalek, Fused Atrocity'), ctrl: 'you', targets: '', effect: 'copy all spells you control, then copy all other activated and triggered abilities you control.', copy: 'allYourSpells', copyAbil: true });
  S.passes = passesNeeded(); actResolve();
  const c = S.stack.find(o => o.isCopy && o.cascadaMV != null);
  cierto(c, 'hay una copia de la Cascada'); igual(c.cascadaMV, 7);
  S.stack = S.stack.filter(o => o === c); S.passes = passesNeeded(); actResolve();
  igual(S.pend[0].carta, 'Matter Reshaper', 'Hideous Taskmaster vale 7: no es menor que 7');
  cierto(S.pend[0].exiliadas.includes('Hideous Taskmaster'));
});
prueba('Cascada sin ninguna carta que sirva: todas al fondo; sin partida, avisa que se hace en la mesa', () => {
  lanzarEngine(['Swamp', 'Wastes']);
  S.passes = passesNeeded(); const r = actResolve();
  igual((S.pend || []).length, 0); igual(S.lib.you.slice().sort(), ['Swamp', 'Wastes']);
  cierto(r.findings.some(x => /No apareció ninguna/.test(x.msg)));
  mesaNueva(); S.step = 3;
  S.stack.push({ id: uid++, kind: 'trigger', name: 'Ingenuity Engine — cascada', card: cardByName('Ingenuity Engine'), ctrl: 'you', targets: '', effect: 'Cascade.', cascadaMV: 7 });
  S.passes = passesNeeded();
  cierto(actResolve().findings.some(x => /en la mesa/.test(x.msg)));
});
prueba('Ugin, the Ineffable +1: exilia la de arriba boca abajo y crea un Espíritu 2/2; cuando la ficha deja el campo, la carta va a tu mano', () => {
  mesaConBiblioteca(['Matter Reshaper', 'Wastes']);
  const u = agregarAlCampo('you', 'Ugin, the Ineffable'); S.stack = [];
  activarHabilidad('you', u.id, habilidadesActivadas(u.card).find(h => h.tipo === 'loyalty' && /^\+1/.test(h.coste)));
  S.passes = passesNeeded(); const r = actResolve();
  cierto(r.findings.some(x => x.rule === '406.3'), r.findings.map(x => x.msg).join(' | '));
  igual(S.ex.you, ['Matter Reshaper']); igual(S.lib.you, ['Wastes']);
  const ficha = S.bf.you.find(q => q.token && q.name === 'Spirit');
  cierto(ficha && ptVivo(ficha) === '2/2', 'Espíritu 2/2');
  cierto(estaBocaAbajo('you', 'Matter Reshaper'));
  moverPermanente(ficha.id, 'gy');
  const t = S.stack[S.stack.length - 1];
  cierto(t && t.devolverExiliada, 'se dispara al dejar el campo');
  S.passes = passesNeeded(); actResolve();
  cierto(S.hand.you.includes('Matter Reshaper') && !S.ex.you.length, 'vuelve a la mano');
});
prueba('Qué entiende: Ingenuity Engine (Cascada) y Ugin, the Ineffable (+1)', () => {
  igual(estados('Ingenuity Engine'), ['c:si', 'a:si']);
  igual(estados('Ugin, the Ineffable'), ['e:si', 'a:si', 'a:si']);
});

/* ---------- ciclo desde la mano (paso 11: lanzar.js, CR 702.29) ---------- */
prueba('Ciclo (Tranquil Landscape): pagas {G}{W}{U}, la descartas al activarlo y al resolverse robas una', () => {
  mesaConBiblioteca(['Wastes', 'Swamp']);
  S.hand.you = ['Tranquil Landscape']; S.pool.you = 'GWU';
  const e = actCiclo('you', 'Tranquil Landscape');
  cierto(e.lvl !== 'err' && e.findings.some(x => x.rule === '702.29a'), e.findings.map(x => x.msg).join(' | '));
  igual(S.hand.you, []); igual(S.gy.you, ['Tranquil Landscape']); igual(S.pool.you, '');
  igual(S.stack[S.stack.length - 1].effect, 'Draw a card.');
  S.passes = passesNeeded(); actResolve();
  igual(S.hand.you, ['Wastes']);
});
prueba('Ciclo de tierra básica (Ash Barrens): buscas una tierra básica para tu mano (CR 702.29e)', () => {
  mesaConBiblioteca(['Matter Reshaper', 'Swamp', 'Wastes']);
  S.hand.you = ['Ash Barrens']; S.pool.you = 'C';
  actCiclo('you', 'Ash Barrens');
  igual(S.gy.you, ['Ash Barrens']);
  S.passes = passesNeeded(); actResolve();
  const d = S.pend.find(x => x.tipo === 'buscar');
  cierto(d && d.destino === 'hand', JSON.stringify(S.pend));
  igual(cumplirBusqueda(d.id, 'Matter Reshaper').lvl, 'err', 'no es tierra básica');
  cumplirBusqueda(d.id, 'Swamp');
  cierto(S.hand.you.includes('Swamp') && !S.lib.you.includes('Swamp'));
});
prueba('Ciclo: solo desde la mano y con prioridad (en Enderezar no)', () => {
  mesaConBiblioteca(['Wastes']);
  S.hand.you = ['Twisted Landscape']; S.pool.you = 'BRG';
  S.step = 0;
  igual(actCiclo('you', 'Twisted Landscape').lvl, 'err');
  igual(S.hand.you, ['Twisted Landscape'], 'no se descartó');
  S.step = 3; S.hand.you = [];
  igual(actCiclo('you', 'Twisted Landscape').lvl, 'err', 'no está en la mano');
});
prueba('Qué entiende: Ciclo y ciclo de tierra básica', () => {
  igual(estados('Ash Barrens'), ['a:si', 'c:si']);
  igual(estados('Tranquil Landscape'), ['a:si', 'a:si', 'c:si']);
});

/* ---------- paso 12: Timeless Lotus, Tendo Ice Bridge, Nulldrifter y Pathrazer (lanzar.js) ---------- */
prueba('Timeless Lotus entra girada al resolverse (CR 614.1c)', () => {
  mesaConBiblioteca(['Wastes']);
  S.hand.you = ['Timeless Lotus']; S.pool.you = 'CCCCC';
  lanzarDesdeMano('you', 'Timeless Lotus');
  S.passes = passesNeeded(); actResolve();
  const q = S.bf.you.find(x => x.name === 'Timeless Lotus');
  cierto(q && q.tapped, 'entra girada');
});
prueba('Tendo Ice Bridge entra con un contador de carga y su maná de color lo quita (CR 614.1c, 602.2b)', () => {
  mesaConBiblioteca(['Wastes']);
  S.hand.you = ['Tendo Ice Bridge'];
  actLand('you', 'Tendo Ice Bridge');
  const q = S.bf.you.find(x => x.name === 'Tendo Ice Bridge');
  igual(contadoresDe(q).carga, 1);
  const h = habilidadesActivadas(q.card).find(x => /remove/i.test(x.coste));
  const e = activarHabilidad('you', q.id, h, 'G');
  cierto(e.lvl !== 'err', e.findings.map(x => x.msg).join(' | '));
  igual(contadoresDe(q).carga || 0, 0); igual(S.pool.you, 'G');
  q.tapped = false;
  igual(activarHabilidad('you', q.id, h, 'G').lvl, 'err', 'sin contador no se puede');
  igual(S.pool.you, 'G', 'no se agregó maná');
  igual(agregarAlCampo('you', 'Tendo Ice Bridge').cont.carga, 1, 'también al ponerla a mano');
});
prueba('Nulldrifter por evocar: pagas {2}{U}, robas dos al lanzarla y al entrar se sacrifica (CR 702.74a)', () => {
  mesaConBiblioteca(['Wastes', 'Swamp', 'Forest']);
  S.hand.you = ['Nulldrifter']; S.pool.you = 'CCU';
  const e = lanzarDesdeMano('you', 'Nulldrifter', { evocar: true });
  cierto(e.lvl !== 'err' && e.findings.some(x => x.rule === '702.74a'), e.findings.map(x => x.msg).join(' | '));
  igual(S.pool.you, '');
  cierto(S.stack.some(o => o.kind === 'spell' && o.evocado), 'el hechizo queda evocado');
  S.passes = passesNeeded(); actResolve();   // roba dos
  igual(S.hand.you.length, 2);
  S.passes = passesNeeded(); actResolve();   // entra
  const top = S.stack[S.stack.length - 1];
  cierto(top && top.evocar, 'se dispara evocar');
  S.passes = passesNeeded(); actResolve();
  cierto(!S.bf.you.some(x => x.name === 'Nulldrifter') && S.gy.you.includes('Nulldrifter'));
});
prueba('Evocar: no se combina con lanzarla gratis (CR 118.9a) y sin evocar no se sacrifica', () => {
  mesaConBiblioteca(['Wastes', 'Swamp']);
  S.hand.you = ['Nulldrifter'];
  igual(actCast('you', 'Nulldrifter', { evocar: true, gratis: true }).lvl, 'err');
  S.pool.you = 'CCCCCCC';
  lanzarDesdeMano('you', 'Nulldrifter');
  S.passes = passesNeeded(); actResolve(); S.passes = passesNeeded(); actResolve();
  cierto(S.bf.you.some(x => x.name === 'Nulldrifter') && !S.stack.some(o => o.evocar));
});
prueba('Qué entiende: Timeless Lotus, Tendo Ice Bridge, Nulldrifter y Pathrazer', () => {
  igual(estados('Timeless Lotus'), ['e:si', 'a:si']);
  igual(estados('Tendo Ice Bridge'), ['e:si', 'a:si', 'a:si']);
  cierto(estados('Nulldrifter').every(x => x.endsWith(':si')), estados('Nulldrifter').join(' '));
  cierto(estados('Pathrazer of Ulamog').every(x => x.endsWith(':si')), estados('Pathrazer of Ulamog').join(' '));
});

/* ---------- paso 13: los dos Ulamog (cascada.js) ---------- */
prueba('Ulamog, the Defiler: el rival exilia la mitad (redondeada hacia arriba) y entra con contadores por el mayor valor de maná del exilio', () => {
  mesaConBiblioteca(['Wastes', 'Swamp']);
  S.hand.you = ['Ulamog, the Defiler']; S.pool.you = 'CCCCCCCCCC';
  lanzarDesdeMano('you', 'Ulamog, the Defiler');
  S.passes = passesNeeded(); actResolve();   // el disparo al lanzarlo
  const d = S.pend.find(x => x.tipo === 'exilioRival');
  cierto(d && d.mitad && d.def === 'opp', JSON.stringify(S.pend));
  const e = cumplirExilioRival(d.id, { biblioteca: 61, carta: 'Emrakul, the Aeons Torn' });
  cierto(e.findings.some(x => /exilia 31 cartas de 61 y le quedan 30/.test(x.msg)), e.findings.map(x => x.msg).join(' | '));
  igual(S.ex.opp, ['Emrakul, the Aeons Torn']); igual(S.pend.length, 0);
  S.passes = passesNeeded(); actResolve();   // entra Ulamog
  const q = S.bf.you.find(x => x.name === 'Ulamog, the Defiler');
  igual(contadoresDe(q)['+1/+1'], 15);
  igual(caracteristicas(q).claves.get('annihilator'), [15], 'aniquilador X = sus contadores');
});
prueba('Ulamog, the Defiler: las cartas boca abajo no cuentan (CR 406.3a) y con el exilio vacío entra sin contadores', () => {
  mesaConBiblioteca(['Wastes']);
  S.ex.you = ['Emrakul, the Aeons Torn', 'Matter Reshaper'];
  S.bocaAbajo = [{ p: 'you', nombre: 'Emrakul, the Aeons Torn', ficha: 0, fuente: 'Ugin, the Ineffable' }];
  igual(contadoresDe(agregarAlCampo('you', 'Ulamog, the Defiler'))['+1/+1'], 3, 'Matter Reshaper, no Emrakul');
  S.ex.you = []; S.bocaAbajo = [];
  const q = agregarAlCampo('you', 'Ulamog, the Defiler');
  igual(contadoresDe(q)['+1/+1'], undefined);
  igual(caracteristicas(q).claves.get('annihilator') || [], [0]);
});
prueba('Ulamog, the Ceaseless Hunger: al atacar, el defensor exilia las 20 de arriba (si tiene menos, todas)', () => {
  mesaConBiblioteca(['Wastes']);
  const u = agregarAlCampo('you', 'Ulamog, the Ceaseless Hunger'); u.sick = false;
  S.step = STEPS.findIndex(x => x.k === 'attack'); actAttack([u.id]);
  cierto(S.stack.some(o => RE_EXILIA_RIVAL.test(o.effect || '')), S.stack.map(o => o.name).join());
  S.passes = passesNeeded(); actResolve();
  const d = S.pend.find(x => x.tipo === 'exilioRival');
  cierto(d && !d.mitad && d.n === 20);
  const e = cumplirExilioRival(d.id, { biblioteca: 12 });
  cierto(e.findings.some(x => /exilia 12 cartas de 12 y le quedan 0/.test(x.msg)) && e.findings.some(x => x.rule === '704.5b'), e.findings.map(x => x.msg).join(' | '));
});
prueba('Si el que exilia eres tú, sale de verdad de tu biblioteca', () => {
  mesaConBiblioteca(['Wastes', 'Swamp', 'Forest', 'Island', 'Mountain']);
  const f = applyEffects({ kind: 'trigger', ctrl: 'opp', name: 'Ulamog, the Defiler — al lanzarlo', effect: 'target opponent exiles the top half of their library, rounded up.' });
  igual(S.ex.you, ['Wastes', 'Swamp', 'Forest']); igual(S.lib.you, ['Island', 'Mountain']);
  cierto(f[0].rule === '107.1a');
});
prueba('Qué entiende: los dos Ulamog', () => {
  igual(estados('Ulamog, the Defiler'), ['d:si', 'c:si', 'e:si', 'e:si']);   // la custodia, desde el paso 14
  igual(estados('Ulamog, the Ceaseless Hunger'), ['d:si', 'c:si', 'd:si']);
});

/* ---------- paso 14: Custodia (Ward, custodia.js, CR 702.21a) ---------- */
/** Un jugador lanza Swords to Plowshares apuntando a q; devuelve el hechizo en la pila. */
function apuntarCon(p, q) {
  S.hand[p] = ['Swords to Plowshares']; S.priority = p;
  actCast(p, 'Swords to Plowshares');   // actCast no cobra: la reserva queda como estaba
  const sp = S.stack.find(o => o.name === 'Swords to Plowshares');
  elegirObjetivos(sp.id, [[candidatosObjetivo(sp, objetivosPedidos(sp)[0]).find(c => c.id === q.id)]]);
  return sp;
}
prueba('Custodia (Sire of Seven Deaths): un rival la apunta, se dispara encima; si paga 7 vidas sigue, si no se contrarresta', () => {
  mesaConBiblioteca(['Wastes']);
  const sire = agregarAlCampo('you', 'Sire of Seven Deaths');
  const sp = apuntarCon('opp', sire);
  const top = S.stack[S.stack.length - 1];
  cierto(top.custodia && top.ctrl === 'you', S.stack.map(o => o.name).join());
  S.passes = passesNeeded(); actResolve();
  const d = S.pend.find(x => x.tipo === 'pagaOno' && x.custodia);
  cierto(d && d.quien === 'opp' && d.stackId === sp.id);
  cumplirPagaOno(d.id, true);
  igual(S.life.opp, 33); cierto(S.stack.some(o => o.id === sp.id), 'sigue en la pila');
  mesaConBiblioteca(['Wastes']);
  const s2 = agregarAlCampo('you', 'Sire of Seven Deaths'), sp2 = apuntarCon('opp', s2);
  S.passes = passesNeeded(); actResolve();
  cumplirPagaOno(S.pend[0].id, false);
  cierto(!S.stack.some(o => o.id === sp2.id) && S.gy.opp.includes('Swords to Plowshares'), 'contrarrestado');
});
prueba('Custodia {2} (Roaming Throne): pagar descuenta el maná de su reserva', () => {
  mesaConBiblioteca(['Wastes']);
  const rt = agregarAlCampo('you', 'Roaming Throne');
  S.pool.opp = 'CC';
  apuntarCon('opp', rt);
  S.passes = passesNeeded(); actResolve();
  cumplirPagaOno(S.pend[0].id, true);
  igual(S.pool.opp, '');
});
prueba('Custodia de Ulamog, the Defiler: sacrificar dos; con un solo permanente no puede pagar (CR 118.3)', () => {
  mesaConBiblioteca(['Wastes']);
  const u = agregarAlCampo('you', 'Ulamog, the Defiler');
  agregarAlCampo('opp', 'Wastes');
  const sp = apuntarCon('opp', u);
  S.passes = passesNeeded(); actResolve();
  const e = cumplirPagaOno(S.pend[0].id, true);
  cierto(e.findings.some(x => x.rule === '118.3') && !S.stack.some(o => o.id === sp.id), e.findings.map(x => x.msg).join(' | '));
  mesaConBiblioteca(['Wastes']);
  const u2 = agregarAlCampo('you', 'Ulamog, the Defiler');
  ['Wastes', 'Island', 'Swamp'].forEach(n => agregarAlCampo('opp', n));
  const sp2 = apuntarCon('opp', u2);
  S.passes = passesNeeded(); actResolve();
  cumplirPagaOno(S.pend[0].id, true);
  const d = S.pend.find(x => x.tipo === 'sacrificar');
  cierto(d && d.motivo === 'custodia' && d.p === 'opp' && d.n === 2);
  cumplirSacrificar(d.id, S.bf.opp.slice(0, 2).map(q => q.id));
  igual(S.bf.opp.map(q => q.name), ['Swamp']); cierto(S.stack.some(o => o.id === sp2.id));
});
prueba('Custodia: no se dispara si la apunta su propio controlador; sí si tú apuntas a la de un rival', () => {
  mesaConBiblioteca(['Wastes']);
  const sire = agregarAlCampo('you', 'Sire of Seven Deaths');
  apuntarCon('you', sire);
  cierto(!S.stack.some(o => o.custodia), 'la tuya, apuntada por ti');
  mesaConBiblioteca(['Wastes']);
  const suya = agregarAlCampo('opp', 'Sire of Seven Deaths');
  apuntarCon('you', suya);
  const top = S.stack[S.stack.length - 1];
  cierto(top.custodia && top.ctrl === 'opp' && top.custodia.de === 'you');
});
prueba('Qué entiende: Custodia en las tres cartas', () => {
  for (const n of ['Sire of Seven Deaths', 'Roaming Throne', 'Ulamog, the Defiler'])
    cierto(estados(n).every(x => x.endsWith(':si')), n + ': ' + estados(n).join(' '));
});

/* ---------- paso 15: desde el cementerio (cementerio.js, CR 113.6m) ---------- */
prueba('World Breaker: desde el cementerio, pagas {2}{C} y sacrificas una tierra; al resolverse vuelve a tu mano', () => {
  mesaConBiblioteca(['Wastes']);
  const w = agregarAlCampo('you', 'Wastes'), isla = agregarAlCampo('you', 'Island');
  S.gy.you = ['World Breaker']; S.pool.you = 'CCC';
  igual(activarDesdeCementerio('you', 'World Breaker', 0, []).lvl, 'err', 'sin tierra sacrificada no se puede');
  const e = activarDesdeCementerio('you', 'World Breaker', 0, [w.id]);
  cierto(e.lvl !== 'err' && e.findings.some(x => x.rule === '602.2b'), e.findings.map(x => x.msg).join(' | '));
  igual(S.pool.you, ''); igual(S.bf.you.map(q => q.name), ['Island']); cierto(S.gy.you.includes('Wastes'));
  S.passes = passesNeeded(); actResolve();
  igual(S.hand.you, ['World Breaker']); cierto(!S.gy.you.includes('World Breaker'));
  igual(activarDesdeCementerio('you', 'World Breaker', 0, [isla.id]).lvl, 'err', 'ya no está en el cementerio');
});
prueba('World Breaker: si sale del cementerio antes de resolverse, no vuelve; en el campo no ofrece esa habilidad', () => {
  mesaConBiblioteca(['Wastes']);
  const w = agregarAlCampo('you', 'Wastes');
  S.gy.you = ['World Breaker']; S.pool.you = 'CCC';
  activarDesdeCementerio('you', 'World Breaker', 0, [w.id]);
  S.gy.you = S.gy.you.filter(n => n !== 'World Breaker'); S.ex.you.push('World Breaker');
  S.passes = passesNeeded(); const r = actResolve();
  cierto(r.findings.some(x => x.rule === '400.7') && !S.hand.you.includes('World Breaker'));
  igual(habilidadesDePerm(agregarAlCampo('you', 'World Breaker')).length, 0);
});
prueba("Ugin's Binding: al lanzar un incoloro de valor 7 o más se dispara desde el cementerio; si la exilias, devuelve lo que no controlas", () => {
  mesaConBiblioteca(['Wastes']);
  S.gy.you = ["Ugin's Binding"];
  agregarAlCampo('opp', 'Sol Ring'); agregarAlCampo('opp', 'Forest'); agregarAlCampo('you', 'Matter Reshaper');
  S.hand.you = ['Matter Reshaper', 'Ulamog, the Ceaseless Hunger']; S.pool.you = 'CCC';
  lanzarDesdeMano('you', 'Matter Reshaper');
  cierto(!S.stack.some(o => o.exiliarDelCementerio), 'Matter Reshaper vale 3: no se dispara');
  S.stack = []; S.pool.you = 'CCCCCCCCCC';
  lanzarDesdeMano('you', 'Ulamog, the Ceaseless Hunger');
  const t = S.stack[S.stack.length - 1];
  cierto(t.exiliarDelCementerio, S.stack.map(o => o.name).join());
  S.passes = passesNeeded(); actResolve();
  const d = S.pend.find(x => x.tipo === 'exiliarCementerio');
  cierto(d);
  cumplirExiliarCementerio(d.id, true);
  igual(S.ex.you, ["Ugin's Binding"]); igual(S.gy.you, []);
  S.passes = passesNeeded(); actResolve();   // «cuando lo haces» (CR 603.12)
  igual(S.bf.opp.map(q => q.name), ['Forest']); igual(S.hand.opp, ['Sol Ring']);
  cierto(S.bf.you.some(q => q.name === 'Matter Reshaper'), 'lo tuyo se queda');
});
prueba("Ugin's Binding: si no la exilias, se queda y no pasa nada", () => {
  mesaConBiblioteca(['Wastes']);
  S.gy.you = ["Ugin's Binding"]; agregarAlCampo('opp', 'Sol Ring');
  S.hand.you = ['Ulamog, the Ceaseless Hunger']; S.pool.you = 'CCCCCCCCCC';
  lanzarDesdeMano('you', 'Ulamog, the Ceaseless Hunger');
  S.passes = passesNeeded(); actResolve();
  cumplirExiliarCementerio(S.pend.find(x => x.tipo === 'exiliarCementerio').id, false);
  igual(S.gy.you, ["Ugin's Binding"]); cierto(!S.stack.some(o => /cuando lo haces/.test(o.name)));
  igual(S.bf.opp.map(q => q.name), ['Sol Ring']);
});
prueba("Qué entiende: World Breaker y Ugin's Binding", () => {
  for (const n of ['World Breaker', "Ugin's Binding"]) cierto(estados(n).every(x => x.endsWith(':si')), n + ': ' + estados(n).join(' '));
});

/* ---------- paso 16: las cuatro últimas ---------- */
prueba('Cascading Cataracts: cinco manás en cualquier combinación de colores; sin elegir o con incoloro, error (CR 106.1a)', () => {
  mesaConBiblioteca(['Wastes']);
  const q = agregarAlCampo('you', 'Cascading Cataracts');
  const h = habilidadesActivadas(q.card).find(x => /combination/.test(x.efecto));
  S.pool.you = 'CCCCC';
  igual(activarHabilidad('you', q.id, h).lvl, 'err');
  igual(activarHabilidad('you', q.id, h, 'WUBCC').lvl, 'err', 'el incoloro no es un color');
  igual(activarHabilidad('you', q.id, h, 'WWUU').lvl, 'err', 'tienen que ser cinco');
  const e = activarHabilidad('you', q.id, h, 'WWUBG');
  cierto(e.lvl !== 'err', e.findings.map(x => x.msg).join(' | '));
  igual(S.pool.you, 'WWUBG'); cierto(q.tapped);
});
prueba('Twins of Discord: tus otras incoloras entran con 2 contadores si un rival recibió daño este turno (CR 702.54a)', () => {
  mesaConBiblioteca(['Wastes']);
  const tw = agregarAlCampo('you', 'Twins of Discord');
  const sin = agregarAlCampo('you', 'Matter Reshaper');
  igual(contadoresDe(sin)['+1/+1'] || 0, 0, 'sin daño, nada');
  anotarDano('opp', 2);
  const con = agregarAlCampo('you', 'Matter Reshaper'), elfo = agregarAlCampo('you', 'Llanowar Elves');
  igual(contadoresDe(con)['+1/+1'], 2); igual(contadoresDe(elfo)['+1/+1'] || 0, 0, 'no es incolora');
  igual(contadoresDe(tw)['+1/+1'] || 0, 0, '«each other»: ella no');
  agregarAlCampo('you', 'Twins of Discord');
  igual(contadoresDe(agregarAlCampo('you', 'Matter Reshaper'))['+1/+1'], 4, 'dos copias: cada sed de sangre por separado (CR 702.54c)');
  S.turn++;
  igual(contadoresDe(agregarAlCampo('you', 'Matter Reshaper'))['+1/+1'] || 0, 0, 'el daño era del turno anterior');
});
prueba('Twins of Discord: el daño de combate cuenta para la sed de sangre al lanzar', () => {
  mesaConBiblioteca(['Wastes']);
  agregarAlCampo('you', 'Twins of Discord');
  const a = agregarAlCampo('you', 'Llanowar Elves'); a.attacking = true;
  S.step = STEPS.findIndex(x => x.k === 'damage'); danoDeCombate();
  igual(danoEsteTurno('opp'), 1);
  S.step = 3; S.stack = []; S.hand.you = ['Matter Reshaper']; S.pool.you = 'CCC';
  lanzarDesdeMano('you', 'Matter Reshaper'); S.passes = passesNeeded(); const r = actResolve();
  const q = S.bf.you.find(x => x.name === 'Matter Reshaper');
  igual(contadoresDe(q)['+1/+1'], 2); cierto(r.findings.some(x => x.rule === '702.54a'), r.findings.map(x => x.msg).join(' | '));
});
prueba('Emrakul, the Promised End: protección contra instantáneos: no es objetivo de instantáneos, sí de conjuros (CR 702.16b)', () => {
  mesaConBiblioteca(['Wastes']);
  const em = agregarAlCampo('opp', 'Emrakul, the Promised End'); agregarAlCampo('opp', 'Matter Reshaper');
  igual(calidadesProteccion(em), ['instants']);
  const spec = leerOracion('Destroy target creature.').objetivo;
  igual(candidatosObjetivo({ ctrl: 'you', kind: 'spell', card: cardByName('Path to Exile') }, spec).map(c => c.nombre), ['Matter Reshaper']);
  igual(candidatosObjetivo({ ctrl: 'you', kind: 'spell', card: cardByName('Damnation') }, spec).map(c => c.nombre), ['Emrakul, the Promised End', 'Matter Reshaper']);
  igual(estados('Emrakul, the Promised End').filter(x => !x.endsWith(':si')), []);
});
prueba('Protección de colores: no la bloquean ni la dañan criaturas de ese color (CR 702.16e y f)', () => {
  mesaConBiblioteca(['Wastes']);
  S.active = 'opp'; S.step = STEPS.findIndex(x => x.k === 'block');
  const pr = agregarAlCampo('opp', 'White Knight'); pr.attacking = true;
  const negra = agregarAlCampo('you', 'Vampire Nighthawk');
  igual(calidadesProteccion(pr), ['black']);
  const b1 = actBlock([[negra.id, pr.id]]).findings;
  cierto(b1.some(x => x.lvl === 'err' && x.rule === '702.16f'));
  cierto(!b1.some(x => x.rule === '509.1b'), 'el texto de ayuda de la protección no la vuelve imbloqueable');
  negra.blocking = null;
  const verde = agregarAlCampo('you', 'Llanowar Elves');
  cierto(!actBlock([[verde.id, pr.id]]).findings.some(x => x.lvl === 'err'));
  // daño: la criatura negra que la bloquea no le hace daño
  mesaConBiblioteca(['Wastes']);
  const ata = agregarAlCampo('you', 'Vampire Nighthawk'), cab = agregarAlCampo('opp', 'White Knight');
  ata.attacking = true; ata.bloqueada = true; cab.blocking = ata.id;
  S.step = STEPS.findIndex(x => x.k === 'damage');
  const r = danoDeCombate();
  cierto(r.findings.some(x => x.rule === '702.16e'), r.findings.map(x => x.msg).join(' | ')); igual(cab.dano || 0, 0);
  cierto((ata.dano || 0) >= 2 || !S.bf.you.includes(ata), 'el caballero sí le hace daño');
});
prueba('Aetheric Amplifier: dobla los contadores de los jugadores; con 10 de veneno se pierde (CR 701.10e, 704.5c)', () => {
  mesaConBiblioteca(['Wastes']);
  cambiarContJug('you', 'energy', 3); cambiarContJug('you', 'poison', 5);
  const q = agregarAlCampo('you', 'Aetheric Amplifier');
  const h = habilidadesActivadas(q.card).find(x => x.modos);
  S.pool.you = 'CCCC';
  activarHabilidad('you', q.id, { ...h, efecto: h.modos[1], texto: `${h.coste}: ${h.modos[1]}`, modos: undefined });
  S.passes = passesNeeded(); const r = actResolve();
  igual(contJug('you'), { energy: 6, poison: 10 });
  cierto(r.findings.some(x => x.rule === '704.5c'), r.findings.map(x => x.msg).join(' | '));
  igual(estados('Aetheric Amplifier').filter(x => !x.endsWith(':si')), []);
  mesaNueva(); igual(contJug('you'), {}, 'mesa nueva: sin contadores');
});

/* ---------- Conduit of Ruin copiado por Ulalek: solo una carta queda arriba (CR 701.24a) ---------- */
prueba('Conduit of Ruin + Ulalek: la copia deja su carta arriba; la búsqueda original baraja, la mezcla y lo avisa', () => {
  mesaConBiblioteca(['Wastes', 'Island', 'Ulamog, the Ceaseless Hunger', 'Forest', 'Kozilek, Butcher of Truth', 'Plains']);
  agregarAlCampo('you', 'Ulalek, Fused Atrocity');
  S.hand.you = ['Conduit of Ruin']; S.pool.you = 'CCCCCCCCC';
  lanzarDesdeMano('you', 'Conduit of Ruin');
  const ul = S.stack.find(o => /Ulalek/.test(o.name));
  moverEnPila(ul.id, 1);   // Ulalek arriba: copia el hechizo y el disparo de Conduit
  S.passes = passesNeeded(); const r1 = actResolve();
  cierto(!r1.findings.some(x => /coste opcional/.test(x.msg)), 'el disparo de Conduit no tiene coste que pagar');
  S.passes = passesNeeded(); actResolve();   // la copia del disparo
  cumplirBusqueda(S.pend.find(d => d.tipo === 'buscar').id, 'Ulamog, the Ceaseless Hunger');
  igual(S.lib.you[0], 'Ulamog, the Ceaseless Hunger'); igual(arribaConocida('you'), 'Ulamog, the Ceaseless Hunger');
  S.passes = passesNeeded(); actResolve();   // la copia del hechizo
  S.passes = passesNeeded(); actResolve();   // el disparo original
  const e = cumplirBusqueda(S.pend.find(d => d.tipo === 'buscar').id, 'Kozilek, Butcher of Truth');
  igual(S.lib.you[0], 'Kozilek, Butcher of Truth');
  cierto(e.findings.some(x => x.rule === '701.24a' && /Ulamog/.test(x.msg)), e.findings.map(x => x.msg).join(' | '));
});
prueba('Conduit of Ruin + Ulalek: si la segunda vez no buscas, la primera carta se queda arriba (CR 603.5)', () => {
  mesaConBiblioteca(['Wastes', 'Ulamog, the Ceaseless Hunger', 'Kozilek, Butcher of Truth', 'Plains']);
  agregarAlCampo('you', 'Ulalek, Fused Atrocity');
  S.hand.you = ['Conduit of Ruin']; S.pool.you = 'CCCCCCCCC';
  lanzarDesdeMano('you', 'Conduit of Ruin');
  moverEnPila(S.stack.find(o => /Ulalek/.test(o.name)).id, 1);
  S.passes = passesNeeded(); actResolve();
  S.passes = passesNeeded(); actResolve();
  cumplirBusqueda(S.pend.find(d => d.tipo === 'buscar').id, 'Ulamog, the Ceaseless Hunger');
  S.passes = passesNeeded(); actResolve(); S.passes = passesNeeded(); actResolve();
  cumplirBusqueda(S.pend.find(d => d.tipo === 'buscar').id, null);
  igual(S.lib.you[0], 'Ulamog, the Ceaseless Hunger');
});
prueba("Ugin's Labyrinth sin carta de 7+ en la mano: el disparo no exilia nada y da {C}", () => {
  mesaConBiblioteca(['Wastes']);
  S.hand.you = ["Ugin's Labyrinth", 'Matter Reshaper'];
  lanzarDesdeMano('you', "Ugin's Labyrinth");
  igual(S.stack.length, 1, 'el disparo de impronta va a la pila');
  S.passes = passesNeeded(); const r = actResolve();
  cierto(r.findings.some(x => /no se exilia nada/.test(x.msg)), r.findings.map(x => x.msg).join(' | '));
  const q = S.bf.you.find(x => x.name === "Ugin's Labyrinth");
  activarHabilidad('you', q.id, habilidadesDePerm(q)[0]);
  igual(S.pool.you, 'C'); igual(S.hand.you, ['Matter Reshaper']);
});

prueba('Tierras básicas: dan su color por el tipo, aunque el texto vaya entre paréntesis (CR 305.6)', () => {
  const mana = n => habilidadesActivadas(cardByName(n)).filter(h => h.tipo === 'mana').map(h => manaQueAgrega(h.efecto)).join('');
  igual(['Plains', 'Island', 'Swamp', 'Mountain', 'Forest', 'Snow-Covered Island', 'Wastes', 'Bayou', 'Dryad Arbor'].map(mana),
    ['W', 'U', 'B', 'R', 'G', 'U', 'C', 'BG', 'G']);
  igual(mana('Bloodstained Mire'), '', 'nombrar Swamp en el texto no la hace Pantano');
});
prueba("Mountain + Ugin's Labyrinth con carta exiliada + Battlefield Forge = 4 de maná: Everflowing Chalice con dos multikickers", () => {
  mesaConBiblioteca(['Wastes']);
  S.hand.you = ["Ugin's Labyrinth", 'World Breaker', 'Everflowing Chalice'];
  lanzarDesdeMano('you', "Ugin's Labyrinth");
  S.passes = passesNeeded(); actResolve();
  const lab = S.bf.you.find(q => q.name === "Ugin's Labyrinth");
  imprimir(lab.id, 'World Breaker');
  const girarPor = q => activarHabilidad('you', q.id, habilidadesDePerm(q).find(h => h.tipo === 'mana'));
  girarPor(lab); igual(S.pool.you, 'CC', 'el Laberinto da dos');
  girarPor(agregarAlCampo('you', 'Battlefield Forge')); girarPor(agregarAlCampo('you', 'Mountain'));
  igual(S.pool.you.split('').sort().join(''), 'CCCR');
  const e = lanzarDesdeMano('you', 'Everflowing Chalice', { multikicker: 2 });
  igual([e.lvl, S.pool.you], ['ok', ''], e.findings.map(x => x.msg).join(' | '));
});
prueba('Tierras de dolor y Talismanes: los dos colores hacen 1 de daño, y el aviso coincide con lo que pasa (CR 120.3)', () => {
  for (const n of ['Llanowar Wastes', 'Adarkar Wastes', 'Shivan Reef', 'Talisman of Dominance', 'Corrupted Crossroads']) {
    const h = habilidadesActivadas(cardByName(n)).find(x => opcionesDeMana(x.efecto, 'you').length > 1);
    for (const m of opcionesDeMana(h.efecto, 'you')) {
      mesaConBiblioteca([]);
      const q = agregarAlCampo('you', n);
      const aviso = consecuenciasDeMana('you', h).join(' · ');
      cierto(/: 40 → 39$/.test(aviso), `${n}: ${aviso}`);
      activarHabilidad('you', q.id, h, m);
      igual(S.life.you, 39, `${n} por ${m}`);
    }
  }
  mesaConBiblioteca([]);
  igual(consecuenciasDeMana('you', habilidadesActivadas(cardByName('Llanowar Wastes'))[0]), [], '{C} no duele');
  igual(consecuenciasDeMana('you', habilidadesActivadas(cardByName('Command Tower'))[0]), [], 'Command Tower no duele');
  igual(consecuenciasDeMana('you', habilidadesActivadas(cardByName('Ancient Tomb'))[0], 2), ['Recibes 4 de daño: 40 → 36'], 'dos a la vez');
});

/* ---------- maná con condición (CR 106.6) y requisitos para activar (CR 602.5b) ---------- */
const hab = (nombre, k) => habilidadesActivadas(cardByName(nombre))[k];
prueba('Eldrazi Temple: {C}{C} va aparte y solo paga hechizos Eldrazi incoloros (CR 106.6)', () => {
  mesaConBiblioteca([]);
  const t = agregarAlCampo('you', 'Eldrazi Temple');
  activarHabilidad('you', t.id, hab('Eldrazi Temple', 1));
  igual(S.pool.you, '', 'no va a la reserva normal');
  igual(S.poolR.you.map(r => [r.m, r.fuente]), [['CC', 'Eldrazi Temple']]);
  S.pool.you = 'G'; S.hand.you = ['Cultivate', 'Matter Reshaper'];
  const e1 = lanzarDesdeMano('you', 'Cultivate');
  cierto(e1.findings.some(x => x.rule === '106.6' && /solo sirve/.test(x.msg)), 'avisa que ese maná no sirve para Cultivate');
  igual(S.pool.you, 'G'); igual(S.poolR.you.length, 1, 'no se descontó nada');
  S.stack = []; S.pool.you = 'C';
  const e2 = lanzarDesdeMano('you', 'Matter Reshaper');
  igual(S.poolR.you, [], 'usó el maná del Temple'); igual(S.pool.you, '', 'y la C normal');
  cierto(e2.findings.some(x => /Usas CC de Eldrazi Temple/.test(x.msg)));
  cierto(!e2.findings.some(x => x.lvl === 'warn' && x.rule === '601.2f'), 'no dice que falte maná');
});
prueba('Shrine of the Forsaken Gods: {C}{C} solo con 7 tierras (CR 602.5b) y solo para hechizos incoloros', () => {
  mesaConBiblioteca([]);
  const sh = agregarAlCampo('you', 'Shrine of the Forsaken Gods');
  for (let i = 0; i < 5; i++) agregarAlCampo('you', 'Wastes');
  const e = activarHabilidad('you', sh.id, hab('Shrine of the Forsaken Gods', 1));
  igual(e.lvl, 'err'); igual(e.findings[0].rule, '602.5b'); cierto(!sh.tapped, 'no se gira'); igual(S.poolR.you, []);
  agregarAlCampo('you', 'Wastes');
  activarHabilidad('you', sh.id, hab('Shrine of the Forsaken Gods', 1));
  igual(S.poolR.you.map(r => r.m), ['CC']);
  cierto(manaSirve(S.poolR.you[0], cardByName('Ulamog, the Ceaseless Hunger')), 'sirve para Ulamog');
  cierto(manaSirve(S.poolR.you[0], cardByName('Sol Ring')), 'sirve para cualquier hechizo incoloro');
  igual(manaSirve(S.poolR.you[0], cardByName('Cultivate')), false);
});
prueba('Corrupted Crossroads: pagas 1 vida y el maná de color solo sirve para hechizos con vacío', () => {
  mesaConBiblioteca([]);
  const x = agregarAlCampo('you', 'Corrupted Crossroads');
  activarHabilidad('you', x.id, hab('Corrupted Crossroads', 1), 'B');
  igual(S.life.you, 39, 'pagó 1 vida'); igual(S.poolR.you.map(r => r.m), ['B']);
  S.pool.you = 'C'; S.hand.you = ['Slaughter Drone'];
  lanzarDesdeMano('you', 'Slaughter Drone');
  igual(S.poolR.you, []); igual(S.pool.you, '');
});
prueba('Secluded Courtyard y Unclaimed Territory: el maná sirve para criaturas del tipo elegido', () => {
  mesaConBiblioteca([]);
  const c = agregarAlCampo('you', 'Secluded Courtyard'), u = agregarAlCampo('you', 'Unclaimed Territory');
  elegirTipo(c.id, 'Eldrazi'); elegirTipo(u.id, 'Eldrazi');
  activarHabilidad('you', c.id, hab('Secluded Courtyard', 1), 'G');
  activarHabilidad('you', u.id, hab('Unclaimed Territory', 1), 'W');
  const [rc, ru] = S.poolR.you;
  igual([rc.tipo, ru.tipo], ['Eldrazi', 'Eldrazi']);
  cierto(manaSirve(rc, cardByName('Matter Reshaper')), 'criatura Eldrazi');
  igual(manaSirve(rc, cardByName('Cultivate')), false, 'no es criatura');
  igual(manaSirve(rc, cardByName('Llanowar Elves')), false, 'no es Eldrazi');
  cierto(manaSirve(rc, cardByName('Matter Reshaper'), 'habilidad'), 'Courtyard también paga habilidades');
  igual(manaSirve(ru, cardByName('Matter Reshaper'), 'habilidad'), false, 'Unclaimed solo hechizos');
});
prueba('El maná con condición se vacía al cambiar de paso (CR 106.4)', () => {
  mesaConBiblioteca([]);
  S.partida = { mazo: { you: 'prueba' }, fase: 'jugando', turnos: { you: 1, opp: 0 }, mull: { you: 0, opp: 0 }, vacia: { you: false, opp: false } };
  const t = agregarAlCampo('you', 'Eldrazi Temple');
  activarHabilidad('you', t.id, hab('Eldrazi Temple', 1));
  const f = []; advance(f);
  igual(S.poolR.you, []); cierto(f.some(x => /maná con condición/.test(x.msg)));
});
prueba("Inventors' Fair: el disparo pide 3 artefactos al dispararse y al resolverse (CR 603.4); buscar también (CR 602.5b)", () => {
  mesaConBiblioteca(['Wastes', 'Coalition Relic', 'Swamp']);
  const fair = agregarAlCampo('you', "Inventors' Fair");
  agregarAlCampo('you', 'Sol Ring'); agregarAlCampo('you', 'Static Orb');
  igual(fireTriggers({ type: 'step', step: 'upkeep', player: 'you' }, null), 0, 'con 2 artefactos no se dispara');
  igual(activarHabilidad('you', fair.id, hab("Inventors' Fair", 1)).lvl, 'err', 'con 2 artefactos no se puede buscar');
  const relic = agregarAlCampo('you', 'Talisman of Progress');
  igual(fireTriggers({ type: 'step', step: 'upkeep', player: 'you' }, null), 1, 'con 3 sí');
  moverPermanente(relic.id, 'gy');
  S.passes = passesNeeded(); const e = actResolve();
  igual(S.life.you, 40, 'al resolverse ya no hay 3: no gana vida');
  cierto(e.findings.some(x => x.rule === '603.4'));
  agregarAlCampo('you', 'Talisman of Progress');
  S.stack = []; S.step = 3; S.priority = 'you';
  activarHabilidad('you', fair.id, hab("Inventors' Fair", 1));
  igual(S.stack[S.stack.length - 1].effect.includes('Activate only'), false, 'el efecto queda sin la restricción');
  S.passes = passesNeeded(); actResolve();
  igual((S.pend || []).map(d => [d.tipo, d.filtro]), [['buscar', 'artifact']]);
});

/* =========================================================================
   LA PÁGINA COMPLETA (en un marco): cargar, ejemplo, lanzar, analizar, aplicar
   ========================================================================= */
/* =========================================================================
   ESTADÍSTICAS (etapa 3)
   ========================================================================= */
const cerca = (a, b, tol, msg) => cierto(Math.abs(a - b) <= tol, `${msg}: esperaba ~${b} y obtuve ${a}`);
prueba('Exacto: tierras en la mano inicial (hipergeométrica) y ver una carta', () => {
  const d = distribucionTierras(99, 38, 7);
  cerca(d.reduce((s, x) => s + x, 0), 1, 1e-9, 'la distribución suma 1');
  cerca(d[0], combinaciones(61, 7) / combinaciones(99, 7), 1e-12, 'cero tierras');
  cerca(d[3], 0.2957, 0.0005, 'tres tierras (≈30 %)');
  cerca(probVer(99, 1, 7), 7 / 99, 1e-12, 'una carta entre las 7 primeras');
  igual(cartasVistas(1, true), 8); igual(cartasVistas(1, false), 7); igual(cartasVistas(4, false), 10);
});
prueba('Perfil de cartas: tierras, giradas, búsqueda y aceleradores', () => {
  const pf = n => perfilCarta(cardByName(n), 'WUBRGC');
  const sol = pf('Sol Ring'); cierto(sol.acelerador && sol.mana === 2, 'Sol Ring da 2');
  cierto(pf('Arcane Signet').acelerador && pf('Arcane Signet').mana === 1, 'Arcane Signet da 1');
  cierto(pf('Thran Dynamo').mana === 3, 'Thran Dynamo da 3');
  cierto(!pf('Basalt Monolith').acelerador, 'Basalt Monolith no se endereza: no cuenta como fuente estable');
  const elfo = pf('Llanowar Elves'); cierto(elfo.acelerador && elfo.criatura, 'Llanowar Elves es criatura de maná');
  cierto(pf('Temple of Malady').girada, 'Temple of Malady entra girada');
  cierto(!pf('Shivan Reef').girada && pf('Shivan Reef').colores.includes('U'), 'Shivan Reef entra sin girar y da U');
  const mire = pf('Bloodstained Mire'); igual([mire.tierra, mire.mana, mire.colores], [true, 1, 'BR'], 'Bloodstained Mire busca Swamp o Mountain');
  igual(pf('Wastes').colores, 'C');
  igual([pf('Forest').mana, pf('Forest').colores], [1, 'G'], 'Forest (texto vacío) da G');
  igual(pf('Snow-Covered Island').colores, 'U', 'Snow-Covered Island da U');
  igual(pf('Everflowing Chalice').cmc, 2, 'Everflowing Chalice cuesta 2 con un multikicker');
});
const mazoDe = txt => perfilMazo(leerMazo(txt));
prueba('Simulación: un mazo de puras tierras tiene exactamente T maná en el turno T', () => {
  const r = simularPartidas(mazoDe('99 Wastes'), { partidas: 300, turnos: 8, regla: { min: 0, max: 7 }, multijugador: false, semilla: 7 });
  for (let T = 1; T <= 8; T++) { igual(probManaAlMenos(r, T, T), 1, `al menos ${T} en el turno ${T}`); igual(probManaAlMenos(r, T, T + 1), 0, `no más de ${T}`); }
  igual(r.tamMano[7], 300, 'nadie hace mulligan');
  igual(r.colores.C[1], 300, 'incoloro desde el turno 1');
});
prueba('Simulación: Sol Ring sube el maná; la misma semilla da lo mismo; mulligan con la regla', () => {
  const sin = simularPartidas(mazoDe('99 Wastes'), { partidas: 2000, turnos: 6, regla: { min: 0, max: 7 }, semilla: 3 });
  const con = simularPartidas(mazoDe('4 Sol Ring\n95 Wastes'), { partidas: 2000, turnos: 6, regla: { min: 0, max: 7 }, semilla: 3 });
  cierto(manaPromedio(con, 4) > manaPromedio(sin, 4) + 0.2, `Sol Ring debía subir el promedio: ${manaPromedio(sin, 4)} → ${manaPromedio(con, 4)}`);
  igual(JSON.stringify(simularPartidas(mazoDe('4 Sol Ring\n95 Wastes'), { partidas: 300, semilla: 9 })), JSON.stringify(simularPartidas(mazoDe('4 Sol Ring\n95 Wastes'), { partidas: 300, semilla: 9 })), 'misma semilla, mismo resultado');
  // con 99 tierras y la regla «2 a 5 tierras», toda mano de 7 es mulligan: se baja hasta 5 (primero gratis en Commander)
  const m = simularPartidas(mazoDe('99 Wastes'), { partidas: 200, regla: { min: 2, max: 5 }, semilla: 5 });
  igual(m.tamMano[5], 200, 'se queda con 5');
});
prueba('Simulación: el comandante y las cartas clave se pueden lanzar cuando alcanza el maná', () => {
  const pm = mazoDe(MAZO_99);
  igual(pm.total, 99); igual(pm.comandante.n, 'Ulalek, Fused Atrocity');
  const r = simularPartidas(pm, { partidas: 1000, turnos: 10, claves: ['Glaring Fleshraker'], semilla: 11 });
  igual(pm.comandante.cmc, 5, 'Ulalek cuesta 5 (cinco híbridos {C/W}…)');
  igual(probLanzarHasta(r, '__cmd', 2), 0, 'ni con Sol Ring en el turno 1 se llega a 5 en el turno 2');
  cierto(probLanzarHasta(r, '__cmd', 3) > 0, 'con Sol Ring, en el turno 3 a veces sí');
  cierto(probLanzarHasta(r, '__cmd', 5) > 0.95, 'con 95 tierras, Ulalek sale a más tardar en el turno 5');
  igual(turnoConProb(r, '__cmd', 0.5), 5, 'mediana del comandante');
  const ver = probVer(99, 1, cartasVistas(10, true));
  cierto(probLanzarHasta(r, 'Glaring Fleshraker', 10) <= ver + 0.03, 'no se puede lanzar más seguido de lo que se ve');
});

/* ---------- auditoría del 24-12-2026: errores encontrados jugando las cartas del mazo ---------- */
const conPool = (pool, lib = ['Wastes', 'Wastes', 'Wastes', 'Forest']) => { mesaConBiblioteca(lib); S.pool.you = pool; };
const ficha = nombre => { const c = tokenCard({ name: nombre, pt: '0/1', colorless: true }), q = { id: uid++, name: c.n, card: c, ctrl: 'you', tapped: false, sick: true, token: true }; S.bf.you.push(q); return q; };
const usar = (q, k = 0, mas = {}) => activarHabilidad('you', q.id, { ...habilidadesDePerm(q)[k], ...mas }, mas.color || null);
const mensajes = e => e.findings.map(f => f.msg).join(' | ');
const lanza = (n, o) => { S.hand.you.push(n); return lanzarDesdeMano('you', n, o); };
const resolver1 = () => { S.passes = passesNeeded(); return actResolve(); };

prueba('Sacrificar es parte del coste: la carta se va al activarla, no al resolverse (CR 602.2b)', () => {
  for (const [n, k, pool] of [['Bloodstained Mire', 0, ''], ['Tranquil Landscape', 1, ''], ['Hedron Archive', 1, 'CC'], ['Dreamstone Hedron', 1, 'CCC'], ['World Map', 0, 'C'], ['World Map', 1, 'CCC'], ['Tectonic Edge', 1, 'C'], ['Spawning Bed', 1, 'CCCCCC']]) {
    conPool(pool);
    const q = agregarAlCampo('you', n); q.tapped = false;
    const e = usar(q, k);
    cierto(e.lvl !== 'err', `${n}: ${mensajes(e)}`);
    igual(S.bf.you.length, 0, `${n} sale del campo`); igual(S.gy.you, [n]);
    igual(S.stack.length, 1, `${n}: su habilidad sigue en la pila`); igual(S.pool.you, '');
  }
});
prueba('Eldrazi Spawn: da {C} sacrificándose, aunque tenga mareo, y solo una vez (CR 605.1a, 302.6)', () => {
  conPool('');
  const s = ficha('Eldrazi Spawn');
  igual(usar(s).lvl, 'ok'); igual(S.pool.you, 'C'); igual(S.bf.you.length, 0);
});
prueba('Ingenuity Engine: hay que elegir un artefacto; puede ser ella misma', () => {
  conPool('CC');
  const q = agregarAlCampo('you', 'Ingenuity Engine'), sol = agregarAlCampo('you', 'Sol Ring'), w = agregarAlCampo('you', 'Wastes');
  igual(usar(q).lvl, 'err', 'sin elegir'); igual(usar(q, 0, { sacrificados: [w.id] }).lvl, 'err', 'una tierra no es artefacto');
  cierto(!q.tapped && S.bf.you.length === 3 && S.pool.you === 'CC', 'el intento ilegal no cambia nada');
  igual(candidatosSacrificio('you', { n: 1, tipo: 'artifact' }).map(x => x.name), ['Ingenuity Engine', 'Sol Ring']);
  cierto(usar(q, 0, { sacrificados: [sol.id] }).lvl !== 'err');
  igual(S.gy.you, ['Sol Ring']); igual(S.pool.you, 'C'); cierto(q.tapped);
});
prueba('Mareo y girada: solo impiden los costes con {T}, también los de maná (CR 302.6, 107.5)', () => {
  conPool('CCCCCCG');
  const v = agregarAlCampo('you', 'Snapping Voidcraw', { sick: true });
  igual(usar(v).lvl, 'err', 'maná con mareo'); cierto(!v.tapped, 'no queda girada'); igual(usar(v, 1).lvl, 'err');
  v.sick = false; igual(usar(v).lvl, 'ok'); igual(usar(v, 1).lvl, 'err', 'ya girada');
  const b = agregarAlCampo('you', 'Basking Broodscale', { sick: true }), e = usar(b);
  cierto(e.lvl !== 'err' && !/mareo/.test(mensajes(e)), 'Adaptar no gira: sirve con mareo');
  const m = agregarAlCampo('you', 'Basalt Monolith'); m.tapped = true;
  cierto(!/girado/.test(mensajes(usar(m, 1))), 'enderezar el Monolith girado es legal');
  conPool('');
  const g = agregarAlCampo('you', 'Lightning Greaves'), v2 = agregarAlCampo('you', 'Snapping Voidcraw', { sick: true });
  unirA(g.id, v2.id); igual(usar(v2).lvl, 'ok', 'con prisa sí');
});
prueba('Tomb of the Spirit Dragon: 1 vida por cada criatura incolora tuya', () => {
  for (const n of [0, 3]) {
    conPool('CC');
    const t = agregarAlCampo('you', 'Tomb of the Spirit Dragon');
    for (let i = 0; i < n; i++) agregarAlCampo('you', 'Matter Reshaper');
    agregarAlCampo('you', 'Grizzly Bears'); agregarAlCampo('opp', 'Matter Reshaper');
    usar(t, 1); resolver1();
    igual(S.life.you, 40 + n);
  }
  igual(parseEffects('You gain 2 life for each card in your hand.'), [], 'lo que no sabe contar no lo inventa');
});
prueba("Kozilek's Unsealing: 4, 5 o 6 crea dos Spawn; 7 o más roba tres; 3 no hace nada", () => {
  for (const [n, espera] of [['Matter Reshaper', []], ['Solemn Simulacrum', ['spawn']], ['Conduit of Ruin', ['spawn']], ['Sire of Seven Deaths', ['roba']]]) {
    conPool('CCCCCCCCCC'); agregarAlCampo('you', "Kozilek's Unsealing"); lanza(n);
    igual(S.stack.filter(o => /Unsealing/.test(o.name)).map(o => (/draw/.test(o.effect) ? 'roba' : 'spawn')), espera, n);
  }
  igual(splitClause('Whenever you cast an artifact, instant, or sorcery spell, draw a card.'), { cond: 'Whenever you cast an artifact, instant, or sorcery spell', effect: 'draw a card.', raw: 'Whenever you cast an artifact, instant, or sorcery spell, draw a card.' });
  igual(['Sol Ring', 'Ancient Stirrings', 'Grizzly Bears'].map(n => spellMatchesFilter(cardByName(n), 'an artifact, instant, or sorcery spell').ok), [true, true, false]);
});
prueba('Exotic Orchard: avisa los colores que ninguna tierra del rival en la mesa puede dar (CR 106.7)', () => {
  conPool('');
  const o = agregarAlCampo('you', 'Exotic Orchard');
  agregarAlCampo('opp', 'Island'); agregarAlCampo('opp', 'Llanowar Wastes');
  igual([...coloresDelRival('you')].sort(), ['B', 'G', 'U']);
  igual(usar(o, 0, { color: 'U' }).lvl, 'ok'); o.tapped = false; igual(usar(o, 0, { color: 'R' }).lvl, 'warn');
});
prueba('Híbridos: Ulalek se paga con CCCC y un color, sea cual sea (CR 107.4e)', () => {
  const mc = cardByName('Ulalek, Fused Atrocity').mc;
  for (const c of 'WUBRG') { cierto(canPay(mc, 'CCCC' + c), c); igual(pagarConReserva('CCCC' + c, mc), '', c); }
  igual(canPay(mc, 'CCCUU'), false, 'dos azules no sirven'); igual(canPay('{2/W}{2/W}', 'WCC'), true); igual(canPay('{2/W}{2/W}', 'WC'), false);
});
prueba('Con Ulalek en la mesa, lo genérico se paga dejando {C}{C} para su disparo; sin él, como siempre', () => {
  conPool('CCCGG'); agregarAlCampo('you', 'Ulalek, Fused Atrocity');
  const e = lanza('Matter Reshaper');   // {2}{C}
  igual(S.pool.you, 'CC'); cierto(/para Ulalek/.test(mensajes(e)));
  conPool('CCCGG'); lanza('Matter Reshaper'); igual(S.pool.you, 'GG');
  conPool('CCCCC'); agregarAlCampo('you', 'Ulalek, Fused Atrocity'); lanza('Matter Reshaper'); igual(S.pool.you, 'CC');
  conPool('CCG'); agregarAlCampo('you', 'Ulalek, Fused Atrocity'); lanza('Matter Reshaper'); igual(S.pool.you, '', 'si no sobra, igual paga');
});
prueba('Ulalek con Eldrazi Temple: el maná con condición se gasta antes que los colores', () => {
  conPool('CCGG'); agregarAlCampo('you', 'Ulalek, Fused Atrocity');
  usar(agregarAlCampo('you', 'Eldrazi Temple'), 1);
  lanza('Matter Reshaper');
  igual(S.pool.you, 'GCC'); igual(S.poolR.you, []);
});
prueba('La rebaja también baja el kicker y el multikicker (CR 601.2f)', () => {
  conPool('CCCC'); agregarAlCampo('you', 'Ugin, the Ineffable');
  igual(vecesMultikickerPosibles('you', cardByName('Everflowing Chalice'), '{0}'), 3);
  lanza('Everflowing Chalice', { multikicker: 2 }); igual(S.pool.you, 'CC');
  conPool('CCCU'); agregarAlCampo('you', 'Ugin, the Ineffable');
  const e = lanza('Wastescape Battlemage', { kicker: ['{1}{U}'] }); cierto(e.lvl !== 'err'); igual(S.pool.you, 'CC');
});
prueba('Path of Ancestry: gastar su maná en una criatura que comparte tipo con el comandante adivina 1', () => {
  for (const [n, si] of [['Matter Reshaper', true], ['Grizzly Bears', false], ['Sol Ring', false]]) {
    conPool('CCG'); const t = agregarAlCampo('you', 'Path of Ancestry'); t.tapped = false;
    usar(t, 0, { color: 'U' }); lanza(n);
    igual(S.stack.some(o => /Path of Ancestry/.test(o.name)), si, n);
  }
  conPool('CCG'); const t = agregarAlCampo('you', 'Path of Ancestry'); t.tapped = false; usar(t, 0, { color: 'U' }); lanza('Matter Reshaper');
  resolver1(); igual(S.pend.map(d => d.tipo), ['adivinar']);
});
prueba('Opal Palace: el comandante entra con un +1/+1 por cada vez que se lanzó desde la zona de mando', () => {
  conPool('CCCCCCC'); S.cmdCast.you = 1;
  usar(agregarAlCampo('you', 'Opal Palace'), 1, { color: 'U' });
  lanzarComandante('you'); while (S.stack.length) resolver1();
  const u = S.bf.you.find(q => /Ulalek/.test(q.name)); igual(contadoresDe(u)['+1/+1'], 2);
  conPool('CCCCC'); lanzarComandante('you'); while (S.stack.length) resolver1();
  igual(contadoresDe(S.bf.you[0])['+1/+1'], undefined, 'sin ese maná, sin contadores');
});
prueba('Objetivos al lanzar: solo los del hechizo, no los de sus disparos o habilidades (CR 601.2c, 603.3d)', () => {
  for (const n of ['Ulamog, the Defiler', 'Emrakul, the Promised End', 'World Breaker', 'Lightning Greaves', 'Ugin, Eye of the Storms', 'Ingenuity Engine', 'All Is Dust']) cierto(!needsTarget(cardByName(n)), n);
  for (const n of ['Eldrazi Conscription', 'Imprisoned in the Moon', 'Lightning Bolt', "Titan's Presence"].filter(cardByName)) cierto(needsTarget(cardByName(n)), n);
});
prueba('Regla de leyendas: con dos iguales eliges una y la otra va al cementerio (CR 704.5j)', () => {
  conPool('CCCCC'); agregarAlCampo('you', 'Echoes of Eternity'); lanza('Forsaken Monument');
  while (S.stack.length) resolver1();
  const d = siguienteDecision(); igual(d.tipo, 'leyenda'); igual(d.qs.length, 2);
  cumplirLeyenda(d.qs.find(q => !q.token).id);
  igual(S.bf.you.map(q => q.name), ['Echoes of Eternity', 'Forsaken Monument']); igual(S.gy.you, [], 'la ficha deja de existir');
  igual(leyendasRepetidas(), null);
  agregarAlCampo('opp', 'Forsaken Monument'); igual(leyendasRepetidas(), null, 'una de cada jugador está bien');
});
prueba('Twins of Discord: las fichas también entran con sed de sangre; con manto no se puede equipar', () => {
  conPool(''); agregarAlCampo('you', 'Twins of Discord'); anotarDano('opp', 1);
  S.stack.push({ id: uid++, kind: 'trigger', name: 't', ctrl: 'you', effect: 'Create two 0/1 colorless Eldrazi Spawn creature tokens.' }); resolver1();
  igual(S.bf.you.slice(1).map(q => contadoresDe(q)['+1/+1']), [2, 2]);
  conPool(''); const r = agregarAlCampo('you', 'Matter Reshaper'), a = agregarAlCampo('you', 'Lightning Greaves'), b = agregarAlCampo('you', 'Lightning Greaves');
  unirA(a.id, r.id); igual(equipar('you', b.id, r.id).lvl, 'err');
});
prueba('Avisos: Sire of Stagnation dice qué exilia el rival; Labyrinth sin carta no devuelve nada; Tectonic Edge pide 4 tierras rivales; 0 vidas', () => {
  conPool(''); agregarAlCampo('you', 'Sire of Stagnation'); S.active = 'opp'; S.priority = 'opp'; S.hand.opp = ['Forest']; actLand('opp', 'Forest');
  cierto(/exilia 2 cartas/.test(mensajes(resolver1()))); igual(S.hand.you.length, 2);
  conPool('C'); cierto(/no devuelve nada/.test(mensajes(usar(agregarAlCampo('you', "Ugin's Labyrinth"), 1))));
  const t = agregarAlCampo('you', 'Tectonic Edge'); cierto(/4 o más tierras/.test(mensajes(usar(t, 1))));
  conPool(''); S.life.you = 1; const s = agregarAlCampo('you', 'Shivan Reef'); cierto(/pierdes la partida/.test(mensajes(usar(s, 1, { color: 'U' }))));
  conPool(''); S.life.you = 0; igual(usar(agregarAlCampo('you', 'Bloodstained Mire')).lvl, 'err', 'no se paga vida que no se tiene (CR 119.4)');
});

/* =========================================================================
   COSTES (costes.js, etapa 1 de «Ordenar el motor»): un solo lugar calcula, revisa y cobra
   ========================================================================= */
const clases = (n, k = 0) => { const card = cardByName(n); return partesDeCoste({ name: card.n, card }, habilidadesActivadas(card)[k]).map(c => c.clase); };
function mesaCostes(pool = '') { S.fmt = 'commander'; mesaNueva(); S.pool.you = pool; }
function ponerLista(n) { const q = agregarAlCampo('you', n); q.sick = false; return q; }

prueba('Costes: lo que se muestra, lo que se revisa y lo que se cobra es el mismo número', () => {
  const cartas = ['Ulalek, Fused Atrocity', 'Glaring Fleshraker', 'Everflowing Chalice', 'Matter Reshaper', 'Eldrazi Confluence', 'Sowing Mycospawn', 'Cultivate', 'Forsaken Monument'];
  for (const mesa of [[], ['Ugin, the Ineffable'], ["Herald's Horn", 'Ugin, the Ineffable']]) for (const n of cartas) for (const opts of [{}, { multikicker: 2 }, { kicker: ['x'] }]) {
    const c = cardByName(n);
    if (opts.multikicker && !costeMultikicker(c)) continue;
    if (opts.kicker && !(opts.kicker = costesKicker(c).slice(0, 1)).length) continue;
    mesaCostes('WWWUUUBBBRRRGGGCCCCCCCCC');
    mesa.forEach(x => { const q = ponerLista(x); if (x === "Herald's Horn") q.tipo = 'Eldrazi'; });
    agregarAMano('you', n);
    const dice = costeDeLanzar('you', c, opts).coste, antes = poolTotal(parsePool(S.pool.you));
    const e = lanzarDesdeMano('you', n, opts), gastado = antes - poolTotal(parsePool(S.pool.you)), req = parseCost(dice);
    igual(gastado, req.gen + req.W + req.U + req.B + req.R + req.G + req.C + req.hybrid.length, `${n} dice ${dice}: ` + e.findings.map(f => f.msg).join(' | '));
  }
});
prueba('Costes: cada parte de un coste tiene su clase y se paga en orden', () => {
  igual(clases('Hedron Archive', 1), ['mana', 'girar', 'sacrificar']);
  igual(clases('Tendo Ice Bridge', 1), ['contador', 'girar']);
  igual(clases('Corrupted Crossroads', 1), ['vida', 'girar']);
  igual(clases('Ugin, the Ineffable'), ['lealtad']);
  igual(clases('Quest for the Holy Relic'), ['contador', 'sacrificar'], '«remove … and sacrifice it»');
  igual(clases('Patchwork Gnomes'), ['otro']);
});
prueba('Costes: ninguna clase de coste se queda en silencio, en todas las cartas', () => {
  let partes = 0, otras = 0;
  for (const card of DB.cards) for (const h of habilidadesActivadas(card)) for (const c of partesDeCoste({ name: card.n, card }, h)) {
    partes++; if (c.clase === 'otro') { otras++; cierto(c.texto, card.n); }
  }
  cierto(partes > 14000, 'pocas partes: ' + partes);
  cierto(otras / partes < 0.08, `las que se avisan «a mano» subieron a ${otras} de ${partes}`);
});
prueba('Costes: lo que Playmat no sabe cobrar se avisa y el mapa lo dice', () => {
  mesaCostes();
  const e = activarHabilidad('you', ponerLista('Patchwork Gnomes').id, habilidadesActivadas(cardByName('Patchwork Gnomes'))[0]);
  igual(e.lvl, 'warn'); cierto(e.findings.some(f => /Discard a card.*a mano/.test(f.msg)));
  cierto(coberturaCarta(cardByName('Skirge Familiar')).some(h => h.estado === 'parcial' && /Discard a card/.test(h.motivo)), 'el mapa');
});
prueba('Mapa: Command Tower y Arcane Signet se entienden aunque no haya comandante designado', () => {
  mesaCostes(); S.commander.you = '';
  for (const n of ['Command Tower', 'Arcane Signet', 'Path of Ancestry', 'Opal Palace']) { COBERTURA.delete(n); cierto(coberturaCarta(cardByName(n)).every(h => h.estado === 'si'), n); }
});
prueba('Costes: World Breaker vuelve del cementerio con el maná de Eldrazi Temple, sin avisos falsos (CR 106.6)', () => {
  mesaCostes('C');
  const t = ponerLista('Eldrazi Temple'), w = ponerLista('Wastes');
  activarHabilidad('you', t.id, habilidadesActivadas(t.card)[1]);
  igual(S.poolR.you.map(r => r.m), ['CC'], 'maná con condición');
  S.gy.you = ['World Breaker'];
  const e = activarDesdeCementerio('you', 'World Breaker', 0, [w.id]);
  cierto(e.lvl !== 'warn' && e.lvl !== 'err', e.findings.map(f => f.msg).join(' | '));
  igual([S.pool.you, S.poolR.you.length], ['', 0], 'se gastó todo');
});
prueba('Costes: exiliarse, volver a la mano, {Q}, energía y sacrificar «otra» se cobran', () => {
  const activa = (q, k, extra = {}) => activarHabilidad('you', q.id, { ...habilidadesActivadas(q.card)[k], ...extra });
  mesaCostes(); let q = ponerLista('Relic of Progenitus');
  activa(q, 1); igual(S.ex.you, ['Relic of Progenitus']);
  mesaCostes('RRR'); q = ponerLista('Rootha, Mercurial Artist');
  activa(q, 0); igual([S.bf.you.length, S.hand.you], [0, ['Rootha, Mercurial Artist']]);
  mesaCostes('WW'); q = ponerLista('Puresight Merrow');
  igual(activa(q, 0).lvl, 'err', '{Q} enderezada'); q.tapped = true; cierto(activa(q, 0).lvl !== 'err'); igual(q.tapped, false);
  mesaCostes(); q = ponerLista('Solstice Zealot');
  igual(activa(q, 0).lvl, 'err', 'sin energía'); igual(q.tapped, false, 'si falta algo, no se cobra nada');
  contJug('you').energy = 3; activa(q, 0); igual(contJug('you').energy, 2);
  mesaCostes('CCC'); q = ponerLista('Thraxodemon'); const r = ponerLista('Matter Reshaper');
  igual(activa(q, 0, { sacrificados: [q.id] }).lvl, 'err', 'pide otra'); cierto(activa(q, 0, { sacrificados: [r.id] }).lvl !== 'err'); igual(S.gy.you, ['Matter Reshaper']);
});
prueba('Costes: el maná pirexiano se paga con color o con 2 vidas, si las hay (CR 107.4f)', () => {
  igual(calcularPago('U', '{U/P}', { vida: 40 }), { resto: '', vidas: 0 });
  igual(calcularPago('', '{U/P}', { vida: 40 }), { resto: '', vidas: 2 });
  igual(calcularPago('', '{U/P}', { vida: 1 }), null, 'con 1 vida no se puede');
  mesaCostes('CCC'); agregarAMano('you', 'Dismember');
  lanzarDesdeMano('you', 'Dismember'); igual([S.pool.you, S.life.you], ['CC', 36], '{1}{B/P}{B/P}');
});
prueba('Costes: con X se cobra lo conocido y se pide el resto a mano', () => {
  mesaCostes('RCCC'); agregarAMano('you', 'Fireball');
  const e = lanzarDesdeMano('you', 'Fireball');
  igual(S.pool.you, 'CCC'); cierto(e.findings.some(f => /tiene X/.test(f.msg))); cierto(!e.findings.some(f => /no alcanza/.test(f.msg)));
});
prueba('Costes: el impuesto de comandante entra en el coste y solo sube si se lanza (CR 903.8)', () => {
  mesaCostes('WUBRGC'); S.commander.you = 'Ulalek, Fused Atrocity'; S.cmdCast.you = 1;
  let e = lanzarComandante('you');
  igual(e.lvl, 'warn', 'con 6 no alcanza: 5 + 2'); igual(S.pool.you, 'WUBRGC', 'no se descontó nada');
  mesaCostes('WUBRGCC'); S.cmdCast.you = 1;
  e = lanzarComandante('you'); igual([S.pool.you, S.cmdCast.you], ['', 2], e.findings.map(f => f.msg).join(' | '));
  mesaCostes('WUBRGCC'); S.cmdCast.you = 1; S.step = 0;
  igual(lanzarComandante('you').lvl, 'err', 'en Enderezar no se lanza'); igual(S.cmdCast.you, 1, 'el impuesto no sube');
});
prueba('Costes: la custodia no se paga con vida que no se tiene (CR 119.4)', () => {
  mesaCostes(); S.life.opp = 5; S.stack.push({ id: 9001, kind: 'spell', name: 'Bolt', card: cardByName('Lightning Bolt'), ctrl: 'opp', targets: '' });
  const e = pagarCustodia({ costeEn: 'Pay 7 life', quien: 'opp', nombre: 'Bolt', stackId: 9001, fuente: 'Sire of Seven Deaths' });
  igual([S.life.opp, S.stack.length], [5, 0], e && e.text);
});

/* =========================================================================
   FICHA DE CADA CARTA (ficha.js, etapa 2 de «Ordenar el motor»): el texto se lee una vez y en un solo lugar
   ========================================================================= */
const plan = (t, kind = 'trigger', lealtad = false) => leerEfecto(t, { kind, lealtad });
const pasosDe = p => p.pasos.map(x => (x.frase ? x.frase.id : x.g ? x.g.verbo : x.acts.map(a => a.k).join('+')));
function resolverTexto(effect, kind = 'trigger', extra = {}) { const o = { id: uid++, kind, name: 'Prueba — x', card: cardByName('Sol Ring'), ctrl: 'you', targets: '', effect, ...extra }; return applyEffects(o); }

prueba('Ficha: cada dato se lee una sola vez y todos reciben el mismo', () => {
  const c = cardByName('World Breaker');
  cierto(fichaDe(c) === fichaDe(c) && habilidadesActivadas(c) === habilidadesActivadas(c) && triggerClauses(c) === triggerClauses(c));
  cierto(leerEfecto('Draw a card.') === leerEfecto('Draw a card.'));
  igual(fichaDe(null).parrafos, []); igual(costesKicker(null), []); igual(needsTarget(null), false);
});
prueba('Ficha: un efecto se convierte en pasos, en el orden escrito (CR 608.2c)', () => {
  igual(pasosDe(plan('Exile target creature. You gain 3 life. Scry 2.')), ['exiliar', 'gain', 'adivinar']);
  igual(pasosDe(plan('Return target creature to its owner\'s hand. Draw a card.', 'spell')), ['aMano', 'draw']);
  igual(plan('Exile target creature. You gain 3 life.').objetivos.length, 1);
});
prueba('Ficha: lo que sigue a una frase especial también se hace', () => {
  mesaConBiblioteca(['Wastes', 'Swamp', 'Forest']);
  resolverTexto('Scry 1. You gain 2 life.');
  igual(S.life.you, 42); igual(S.pend.map(d => d.tipo), ['adivinar']);
  igual(plan('Scry 1, then draw a card.').faltan, ['draw a card.'], 'robar depende de lo que decidas: se avisa, no se adelanta');
  igual(pasosDe(plan('Draw a card, then scry 1.')), ['adivinar', 'draw'].reverse());
});
prueba('Ficha: lo que no se entiende de una oración se avisa, aunque el resto sí se haga', () => {
  mesaConBiblioteca(['Wastes', 'Swamp']);
  const f = resolverTexto('Draw a card, then discard a card.');
  igual(S.hand.you, ['Wastes']); cierto(f.some(x => x.lvl === 'warn' && /discard a card/.test(x.msg)), f.map(x => x.msg).join('|'));
  for (const t of ['Investigate.', 'Proliferate.', 'It connives.', 'Add {C}{C}{C}.']) igual(plan(t).faltan, [t], t);
});
prueba('Ficha: no aplica a ti lo que es de otro, ni ahora lo que pasa después, ni lo que va entre comillas', () => {
  for (const t of ['Target player discards two cards.', 'Each opponent discards their hand, then draw seven cards.', 'Its controller creates a 3/3 green Ox creature token.',
    'Draw a card at the beginning of the next turn\'s upkeep.', 'You get an emblem with "At the beginning of your upkeep, draw a card."', 'It gains flying until end of turn.'])
    igual(plan(t).pasos.length, 0, t), igual(plan(t).faltan.length, 1, t);
  igual(pasosDe(plan('Each opponent loses 2 life and you gain 2 life.')), ['dmgOpp+gain']);
  igual(plan('Target player draws two cards.').pasos.map(p => p.g && p.g.verbo), ['robaOtro'], 'roba el que apuntas, no tú');
});
prueba('Ficha: «Activate only…» que no sabe revisar se avisa, y no pasa por combo sin fin (CR 602.5b)', () => {
  const r = t => restriccionSinRevisar(`Draw a card. Activate only ${t}.`);
  igual(['as a sorcery', 'as an instant', 'during your turn', 'if you control three or more artifacts', 'if an opponent controls four or more lands'].map(r), ['', '', '', '', '']);
  igual(['once each turn', 'as a sorcery and only once each turn', 'if you have no cards in hand'].map(r), ['once each turn', 'only once each turn', 'if you have no cards in hand']);
  mesaNueva(); S.step = 3; const k = agregarAlCampo('you', 'Kitsa, Otterball Elite'); k.sick = false; S.pool.you = 'CC';
  const e = activarHabilidad('you', k.id, habilidadesDePerm(k).find(h => /Copy target/.test(h.efecto))); igual(e.lvl, 'warn'); cierto(e.findings.some(f => /power is 3/.test(f.msg)));
  igual(coberturaCarta(k.card).find(h => /Copy target/.test(h.texto)).estado, 'parcial');
  igual(coberturaCarta(cardByName('See Double')).filter(h => /instead/.test(h.texto)).map(h => h.estado), ['parcial'], 'no revisa si puedes elegir los dos modos');
  igual(coberturaCarta(cardByName('Tarelily, Lovestruck Archer')).find(h => /lifelink/.test(h.texto)).estado, 'no', 'no aplica la mitad que depende de si es Enano');
});
prueba('Ficha: las condiciones que no sabe revisar no se dan por cumplidas (CR 608.2c)', () => {
  igual(plan('If you attacked this turn, draw a card.').faltan.length, 1);
  mesaConBiblioteca(['Wastes', 'Swamp']);
  resolverTexto('You gain 1 life. If you control three or more lands, draw a card.');
  igual([S.life.you, S.hand.you.length], [41, 0], 'sin tres tierras no roba');
  ['Wastes', 'Wastes', 'Wastes'].forEach(n => agregarAlCampo('you', n));
  resolverTexto('You gain 1 life. If you control three or more lands, draw a card.');
  igual([S.life.you, S.hand.you.length], [42, 1]);
});
prueba('Ficha: «puedes pagar… Si lo haces» y las copias con algo más se resuelven completas', () => {
  igual(plan('you may pay {2}. If you do, draw a card.').faltan, []);
  igual(plan('you may sacrifice this land. If you do, draw a card.').faltan, []);
  cierto(plan('you may collect evidence 4. If you do, draw a card.').faltan.length === 2, 'si no sabe la primera, tampoco hace la segunda');
  igual(plan('copy that spell. You may choose new targets for the copy. You gain 1 life.').faltan, []);
  igual(pasosDe(plan('Copy target instant or sorcery spell.', 'ability')), ['copiarHechizo']);
  igual(plan('Copy target activated or triggered ability you control.', 'ability').faltan.length, 1, 'copiar una habilidad elegida no se da por hecho');
});
prueba('Ficha: lo que no sabe revisar no lo adivina: filtros raros, dependencias y hechizos de dos mitades', () => {
  for (const t of ['Destroy target creature with flying.', 'Gain control of target creature until end of turn, untap that creature, and it gains haste until end of turn.', 'Shuffle your graveyard into your library, then draw seven cards.', 'You gain 1 life for each modified creature you control.'])
    igual(plan(t).pasos.length, 0, t), igual(plan(t).faltan.length, 1, t);
  igual(pasosDe(plan('Destroy target nonland permanent. Exile target Eldrazi. Destroy target creature with power 4 or greater.')), ['destruir', 'exiliar', 'destruir']);
  const w = cardByName('Wax // Wane'), o = { kind: 'spell', card: w, ctrl: 'you', name: w.n };
  igual(objetivosPedidos(o), []); igual(planDe(o).faltan.length, 2); cierto(coberturaCarta(w).every(h => h.estado === 'no'));
});
prueba('Ficha: una copia con una condición que no sabe revisar no se hace y se avisa', () => {
  const copia = t => analyseEffect(t).copy || null;
  igual([copia('copy it if you gained life this turn.'), copia('copy it.'), copia('you may pay {1}. If you do, copy that spell.')], [null, 'cause', 'cause']);
  igual(plan('copy it if you gained life this turn. You may choose new targets for the copy.').faltan[0], 'copy it if you gained life this turn.');
  const u = analyseEffect(triggerClauses(cardByName('Ulalek, Fused Atrocity'))[0].effect);
  igual([u.copy, u.copyAbil, u.optional], ['allYourSpells', true, true], 'Ulalek sigue igual');
});
prueba('Ficha: «that creature» y «untap it» son el objetivo de la oración anterior', () => {
  mesaCostes();
  const src = ponerLista('Sol Ring'), v = agregarAlCampo('opp', 'Matter Reshaper'); v.tapped = true; src.tapped = true;
  resolverTexto('Gain control of target creature until end of turn. Untap it. It gains haste until end of turn.', 'ability', { srcPerm: src.id, objetivos: [[oId(v)]] });
  igual([v.ctrl, v.tapped, src.tapped, tieneClave(v, 'haste')], ['you', false, true, true]);
});
prueba('Ficha: una línea vale si habla de la propia carta y mientras conserve sus habilidades (CR 201.5, 613.1f)', () => {
  cierto(entraGirada(cardByName('Timeless Lotus')) && entraGirada(cardByName('Temple of Malady')));
  mesaCostes();
  const h = ponerLista("Herald's Horn"); h.tipo = 'Eldrazi';
  igual(rebajasDeCoste('you', cardByName('Matter Reshaper')).length, 1);
  const luna = agregarAlCampo('opp', 'Imprisoned in the Moon'); luna.adj = h.id;
  igual(rebajasDeCoste('you', cardByName('Matter Reshaper')).length, 0, 'convertido en tierra ya no rebaja');
  igual(vecesCascada(cardByName('Maelstrom Wanderer')), 2, '«Cascade, cascade» son dos');
});
prueba('Ficha: toda instrucción que se lee tiene quien la haga, en todas las cartas', () => {
  for (const O of ORACIONES) cierto(typeof VERBOS[O.verbo] === 'function', O.verbo);
  let pasos = 0;
  for (const card of DB.cards) for (const p of [...triggerClauses(card).map(t => plan(t.effect)), ...habilidadesActivadas(card).filter(h => h.tipo !== 'mana').map(h => plan(h.efecto, 'ability', h.tipo === 'loyalty'))])
    for (const x of p.pasos) { pasos++; cierto(x.frase ? typeof x.frase.hacer === 'function' : x.g ? typeof VERBOS[x.g.verbo] === 'function' : x.acts.length, card.n); }
  cierto(pasos > 7000, 'pocos pasos: ' + pasos);
});
/** Solo ficha.js lee el texto de las cartas: si otro archivo lo hace por su cuenta, el mapa y el motor se separan de nuevo. */
prueba('Ficha: ningún otro archivo lee el texto de las cartas por su cuenta', async () => {
  const permitidos = ['ficha.js', 'nucleo.js'];   // nucleo.js lo muestra y lo busca
  const archivos = [...document.querySelectorAll('script[src*="web/js/"]')].map(s => s.src).concat(...['interfaz', 'vista-combos'].map(a => new URL(`../web/js/${a}.js`, location.href).href));
  const malos = [];
  await Promise.all(archivos.map(async u => {
    const n = u.split('/').pop().split('?')[0];
    if (permitidos.includes(n)) return;
    (await (await fetch(u)).text()).split('\n').forEach((l, i) => { if (/\.ot\b|fullText\(|\bparagraphs\(/.test(l) && !(n === 'interfaz.js' && /esc\(fullText\(c\)\)/.test(l))) malos.push(`${n}:${i + 1}`); });
  }));
  igual(malos, [], 'leen el texto por su cuenta');
});

/* =========================================================================
   LA PIZARRA (pizarra.js, etapa 3 de «Ordenar el motor»): un solo camino para lo que cambia la mesa
   ========================================================================= */
/** Resuelve de verdad una habilidad con ese texto (con lo que pasa después de resolverse). */
function resolverTextoEnPila(effect, q = null) { S.stack = [{ id: uid++, kind: 'ability', name: 'Prueba', ctrl: 'you', targets: '', effect, ...(q ? { objetivos: [[oId(q)]] } : {}) }]; S.passes = passesNeeded(); return actResolve(); }
/** Registra algo solo mientras dura fn. */
function conEntrada(tabla, entrada, fn) { tabla.push(entrada); try { fn(); } finally { tabla.splice(tabla.indexOf(entrada), 1); } }

prueba('Pizarra: un reemplazo cambia el suceso antes de que ocurra, una vez por cada fuente (CR 614.5, 616.1f)', () => {
  mesaCostes();
  const linea = 'incoloroExtra';   // Forsaken Monument hace de «Doubling Season»
  ponerLista('Forsaken Monument'); ponerLista('Forsaken Monument');
  const q = ponerLista('Matter Reshaper');
  conEntrada(REEMPLAZOS, { tipo: 'contadores', linea, si: (ev, src) => ev.d > 0 && ev.q.ctrl === src.ctrl, cambia: ev => { ev.d *= 2; } }, () => { ponerContadores(q, '+1/+1', 1, []); });
  igual(q.cont['+1/+1'], 4, 'dos fuentes: 1 → 2 → 4');
  conEntrada(REEMPLAZOS, { tipo: 'zona', si: ev => ev.a === 'gy', cambia: ev => { ev.a = 'ex'; } }, () => {   // «Rest in Peace»
    moverPermanente(q.id, 'gy'); moverCarta('you', 'pila', 'Wastes', 'gy');
  });
  igual([S.gy.you, S.ex.you], [[], ['Matter Reshaper', 'Wastes']]);
  conEntrada(REEMPLAZOS, { tipo: 'vida', si: ev => ev.d > 0, cambia: ev => { ev.nulo = true; return [F('ok', 'no puedes ganar vidas', '119.7')]; } }, () => {
    const f = resolverTexto('You gain 3 life.'); igual(S.life.you, 40); cierto(f.some(x => /no puedes ganar/.test(x.msg)));
  });
});
prueba('Pizarra: el daño de cualquier fuente cuenta para vínculo vital y sed de sangre (CR 120.3f, 702.54a)', () => {
  mesaCostes();
  const v = agregarAlCampo('you', 'Vampire Nighthawk');
  resolverTexto('This creature deals 2 damage to each opponent.', 'trigger', { srcPerm: v.id });
  igual([S.life.opp, S.life.you], [38, 40 + 2 * (S.seats - 1)]); igual(danoEsteTurno('opp'), 2);
  resolverTexto('Each opponent loses 2 life.', 'trigger', { srcPerm: v.id });
  igual([S.life.opp, S.life.you], [36, 40 + 2 * (S.seats - 1)], 'perder vida no es daño');
  igual(danoEsteTurno('opp'), 2);
});
prueba('Pizarra: si un efecto deja a alguien sin vidas, se avisa (CR 704.5a)', () => {
  mesaCostes(); S.life.opp = 1;
  const f = resolverTexto('This creature deals 1 damage to each opponent.');
  cierto(f.some(x => x.lvl === 'warn' && x.rule === '704.5a'), f.map(x => x.msg).join('|'));
});
prueba('Pizarra: la copia de un conjuro no va al cementerio; el original sí (CR 707.10a, 608.2n)', () => {
  mesaCostes();
  const c = cardByName('Divination');
  S.stack = [{ id: uid++, kind: 'spell', name: c.n, card: c, ctrl: 'you', targets: '' }, { id: uid++, kind: 'spell', name: c.n + ' (copia)', card: c, ctrl: 'you', isCopy: true, targets: '' }];
  S.passes = passesNeeded(); actResolve(); igual(S.gy.you, []);
  S.passes = passesNeeded(); actResolve(); igual(S.gy.you, ['Divination']);
});
prueba('Pizarra: lo robado siempre va a las zonas de su dueño (CR 400.3)', () => {
  mesaCostes();
  const pw = agregarAlCampo('opp', 'Ugin, the Ineffable'); ganarControl(pw, 'you'); ajustarContador(pw.id, LEALTAD, -20);
  igual([S.gy.you, S.gy.opp], [[], ['Ugin, the Ineffable']]);
  const r = agregarAlCampo('opp', 'Matter Reshaper'); ganarControl(r, 'you'); S.ex.you = ['Kozilek, Butcher of Truth'];
  resolverTexto("Exile target creature, then return it to the battlefield under its owner's control.", 'ability', { objetivos: [[oId(r)]] });
  igual([S.ex.you, S.ex.opp], [['Kozilek, Butcher of Truth'], []]);
  igual([S.bf.you.some(q => q.name === 'Matter Reshaper'), S.bf.opp.some(q => q.name === 'Matter Reshaper')], [false, true]);
});
prueba('Pizarra: entrar con contadores dispara «cuando le ponen contadores» (CR 122.6)', () => {
  mesaCostes(); agregarAlCampo('you', 'Twins of Discord'); anotarDano('opp', 1);
  S.hand.you = ['Basking Broodscale']; moverDeMano('you', 'Basking Broodscale', 'bf');
  const q = S.bf.you.find(x => x.name === 'Basking Broodscale');
  igual(q.cont, { '+1/+1': 2 }); igual(S.stack.filter(o => o.srcPerm === q.id).length, 1);
});
prueba('Pizarra: al irse lo encantado, el aura va al cementerio y se anota; un artefacto no «muere» como criatura', () => {
  mesaCostes();
  const q = agregarAlCampo('you', 'Matter Reshaper'), a = agregarAlCampo('opp', 'Pacifism'); a.adj = q.id;
  moverPermanente(q.id, 'hand');
  igual([S.hand.you.includes('Matter Reshaper'), S.gy.opp, S.bf.opp.length], [true, ['Pacifism'], 0]);
  const v = agregarAlCampo('you', 'Demonic Vigor'), b = agregarAlCampo('you', 'Grizzly Bears'), otra = agregarAlCampo('you', 'Grizzly Bears'); v.adj = b.id;
  S.stack = []; moverPermanente(otra.id, 'gy'); igual(S.stack.length, 0, 'murió otra, no la encantada');
  moverPermanente(b.id, 'gy'); igual(S.stack.length, 1, 'murió la encantada');
  mesaCostes(); agregarAlCampo('you', 'Vengeful Dead');   // «this creature or another Zombie dies»
  S.stack = []; moverPermanente(agregarAlCampo('you', 'Grizzly Bears').id, 'gy'); igual(S.stack.length, 0, 'un oso no es Zombie');
  moverPermanente(agregarAlCampo('you', 'Walking Corpse').id, 'gy'); igual(S.stack.length, 1, 'un Zombie sí');
  agregarAlCampo('you', 'Blood Artist'); const s = agregarAlCampo('you', 'Sol Ring');
  S.stack = []; moverPermanente(s.id, 'gy'); igual(S.stack.length, 0);
  moverPermanente(agregarAlCampo('you', 'Grizzly Bears').id, 'gy'); igual(S.stack.length, 1);
});
prueba('Estado: al resolverse algo, muere lo que queda sin resistencia o con daño letal, y se repite si al irse una cae otra (CR 704.3, 704.5f-g)', () => {
  mesaCostes();
  const oso = agregarAlCampo('opp', 'Grizzly Bears'), col = agregarAlCampo('opp', 'Darksteel Colossus');
  resolverTextoEnPila('Target creature gets +3/-3 until end of turn.', oso); igual(S.gy.opp, ['Grizzly Bears']);
  col.dano = 20; resolverTextoEnPila('Target creature gets +3/-3 until end of turn.', col); cierto(S.bf.opp.includes(col), 'indestructible con daño letal');
  fijarContador(col, '-1/-1', 8); resolverTextoEnPila('You gain 1 life.'); igual(S.bf.opp, [], 'con resistencia 0, ni indestructible la salva');
  const it = agregarAlCampo('you', 'It That Heralds the End'), r = agregarAlCampo('you', 'Matter Reshaper'); r.dano = 2; it.dano = 2;   // Reshaper 4/3 aguanta mientras It esté
  resolverTextoEnPila('You gain 1 life.'); igual(S.gy.you.slice().sort(), ['It That Heralds the End', 'Matter Reshaper']);
  agregarAlCampo('you', 'Walking Ballista'); resolverTextoEnPila('You gain 1 life.'); igual(S.bf.you.length, 1, 'resistencia impresa 0: solo se avisa, puede faltar anotar sus contadores');
  S.bf.you[0].dano = 1; resolverTextoEnPila('You gain 1 life.'); igual(S.bf.you.length, 0, 'con daño sí muere');
});
prueba('Exilio de biblioteca: si Playmat lleva la del rival, sale de verdad; en mesa de 4, la del que atacas (CR 508.5)', () => {
  mesaConBiblioteca(['Wastes']); S.partida.mazo.opp = 'x'; S.lib.opp = Array(30).fill('Wastes');
  const u = agregarAlCampo('you', 'Ulamog, the Ceaseless Hunger'); u.sick = false; S.step = PASO_DE('attack');
  actAttack([u.id]); S.passes = passesNeeded(); actResolve(); igual([S.ex.opp.length, S.lib.opp.length, (S.pend || []).length], [20, 10, 0]);
  S.stack = []; u.tapped = false; u.attacking = false; actAttack([u.id], { [u.id]: 'opp3' }); u.atacaA = 'opp3'; S.passes = passesNeeded(); actResolve();
  igual([S.lib.opp.length, S.pend.find(d => d.tipo === 'exilioRival').def], [10, 'opp3']);
  S.pend = []; S.seats = 4; S.lib.opp = Array(9).fill('Wastes'); S.ex.opp = [];
  resolverTextoEnPila('Target opponent exiles the top half of their library, rounded up.'); igual(S.lib.opp.length, 9, 'con varios rivales primero eliges');
  cumplirExilioRival(S.pend[0].id, { def: 'opp' }); igual([S.ex.opp.length, S.lib.opp.length, S.pend.length], [5, 4, 0]);
});
prueba('Pizarra: ningún otro archivo cambia vidas, campo, mano, cementerio ni exilio', async () => {
  const permitidos = ['pizarra.js', 'simulador-pila.js'];   // el simulador arma su propia mesa
  const re = /S\.(?:gy|ex|hand|bf)\b(?:\.\w+|\[[^\]]+\])*(?:\.(?:push|splice|unshift|shift|pop)\(| = )|S\.life\[[^\]]+\] *[-+]?= |S\.(?:lib)\b(?:\.\w+|\[[^\]]+\])\.(?:shift|pop)\(\)[^;]*[).]/;
  const archivos = [...document.querySelectorAll('script[src*="web/js/"]')].map(s => s.src).concat(...['interfaz', 'vista-combos'].map(a => new URL(`../web/js/${a}.js`, location.href).href)), malos = [];
  await Promise.all(archivos.map(async u => {
    const n = u.split('/').pop().split('?')[0];
    if (permitidos.includes(n)) return;
    (await (await fetch(u)).text()).split('\n').forEach((l, i) => { if (re.test(l) && !/^\s*S\.(bf|stack) = listas/.test(l)) malos.push(`${n}:${i + 1}`); });
  }));
  igual(malos, [], 'cambian la mesa por su cuenta');
});
prueba('Reglamento: toda regla que Playmat cita existe, y cada palabra clave cita la suya', async () => {
  const archivos = [...document.querySelectorAll('script[src*="web/js/"]')].map(s => s.src).concat(...['interfaz', 'vista-combos'].map(a => new URL(`../web/js/${a}.js`, location.href).href)), malas = [];
  await Promise.all(archivos.map(async u => {
    for (const m of (await (await fetch(u)).text()).matchAll(/(?<![\d.])([1-9]\d{2}\.\d+[a-z]?)(?!\d)/g)) if (!DB.ruleByN.has(m[1])) malas.push(`${u.split('/').pop()}: ${m[1]}`);
  }));
  igual(malas, [], 'no existen');
  igual(KEYWORD_RULES.filter(k => norm(DB.ruleByN.get(k.r.replace(/[a-z]$/, '')).t) !== norm(k.kw)).map(k => `${k.kw} ${k.r}`), [], 'citan la regla de otra');
  const dice = (n, re) => cierto(re.test(DB.ruleByN.get(n).t), `la ${n} ya no habla de eso: ${DB.ruleByN.get(n).t.slice(0, 90)}`);
  dice('601.2c', /target/); dice('502.3', /untap/); dice('508.1c', /restrictions/); dice('510.1c', /blocked creature assigns/); dice('704.5f', /toughness 0/);
  dice('103.4', /life total/); dice('810.4', /shared life/); dice('903.10a', /21 or more/); dice('707.10', /copy a spell/); dice('608.2b', /targets/);
  dice('733.1b', /loop/); dice('733.2a', /suggest a shortcut/); dice('733.2b', /shorten it/); dice('733.4', /only mandatory actions/); dice('405.3', /relative order/);
});

/* =========================================================================
   COMBOS (combos.js): la lista, el detector y la mesa aparte
   ========================================================================= */
/** Lo que suma cada vuelta, calculado a mano desde las cartas (no copiado del motor). */
const SUMA_VUELTA = {
  'basalt-monument': ['1 de maná {C}'],                                             // 3 + 1 − 3
  'tidespout-anillo': ['1 de maná {C}', '2 hechizos lanzados'],                     // 2 − 1 − 0
  'elder-lodge': ['1 de maná {R}'],                                                 // {R}{G} − {G}
  'basalt-rings': ['1 de maná {C}'],                                                // 3 + 3 − 3 − 2
  'grim-power': ['1 de maná {C}'],                                                  // 3 − (4 − 2)
  'zirda-basalt': ['2 de maná {C}'],                                                // 3 − (3 − 2)
  'scepter-reversal': ['1 de maná {C}', '1 hechizo lanzado'],                       // 2 + 1 − 2
  'priest-mantle': ['1 de maná {G}', '+2 de fuerza para Priest of Titania este turno', '+2 de resistencia para Priest of Titania este turno'],   // 4 − 3
  'archdruid-staff': ['1 de maná {G}'],                                             // 5 − 3 − 1
  'tender-freed': ['1 de maná {G}'],                                                // {G}{U} − {U}
  'devoted-vizier': ['1 de maná {G}'],                                              // 1 − 0
  'earthcraft-nest': ['1 ficha de Squirrel'],
  'gond-guard': ['cada oponente pierde 1 vida', '1 ficha de Elf Warrior'],
  'broodscale-crusade': ['1 ficha de Eldrazi Spawn', '1 contador +1/+1 en Basking Broodscale', '1 contador +1/+1 en tus fichas'],   // la primera: un contador en la única ficha
  'baloth-denizen': ['1 ficha de Beast', '1 contador +1/+1 en Herd Baloth'],
  // dos copias de Matter Reshaper (la de Ulalek y la de Echoes) y dos Spawn: 4 entradas × 2 disparos de Fleshraker = 8; los Spawn pagan {C}{C}
  'ulalek-fleshraker': ['cada oponente pierde 8 vidas', '2 fichas de Matter Reshaper'],
  'exquisite-sanguine': ['2 vidas menos para el oponente que elijas', '2 vidas para ti'],   // las 2 de Radiant Fountain, ida y vuelta
  'conqueror-vito': ['2 vidas menos para el oponente que elijas', '2 vidas para ti'],
  'exquisite-priest': ['cada oponente pierde 1 vida', '1 vida para ti'],            // de los tres disparos de Exquisite Blood se resolvió uno
  'heliod-ballista': ['1 vida menos para el oponente que elijas', '1 vida para ti'],   // el contador sale y vuelve
  'archangel-feeder': ['2 vidas para ti', '1 contador +1/+1 en Archangel of Thune'],   // en Spike Feeder: −1 + 1
  'paladin-mentor': ['1 vida para ti'],
  'reservoir-exquisite': ['50 vidas menos para el oponente que elijas'],            // −50 + 50 para ti
  'kiki-conscripts': ['1 ficha de Zealous Conscripts'],
  'kiki-pestermite': ['1 ficha de Pestermite'],
  'twin-exarch': ['1 ficha de Deceiver Exarch'],
  'saheeli-felidar': ['1 ficha de Felidar Guardian'],                               // Saheeli: 3 − 2, y vuelve con 3
  'dualcaster-twinflame': ['1 ficha de Dualcaster Mage'],
  'kiki-angel': ['1 ficha de Restoration Angel'],
  'deadeye-drake': ['3 de maná {U}'],                                               // 5 − 2
  'flicker-mago': ['2 de maná {U}', '1 hechizo lanzado'],                           // 5 − 3
  'displacer-brood': ['cada oponente pierde 4 vidas'],                              // Brood Monitor y tres Scion; los Scion pagan {2}{C}
  'crawler-altar': ['1 vida menos para el oponente que elijas', '1 vida para ti', '1 hechizo lanzado'],   // {B} − {B}
  'crawler-soultrader': ['1 vida menos para el oponente que elijas', '1 hechizo lanzado'],   // tus vidas: −1 + 1; el Treasure paga {B}
  'mikaeus-triskelion': ['2 vidas menos para el oponente que elijas'],              // 4 contadores − 2 para matarse (1/1 + 1/1 de Mikaeus)
  'mikaeus-finks': ['4 de maná {C}', '4 vidas para ti'],                            // dos muertes: 2 × {C}{C} y 2 × 2 vidas
  'finks-vizier': ['2 vidas para ti'],
  'redcap-melira': ['3 vidas menos para el oponente que elijas'],                   // 2 de fuerza + 1
  'skeleton-altar': ['1 de maná {C}'],                                              // 2 + 1 − 2
  'guide-lark': ['2 vidas menos para el oponente que elijas'],                      // dos sacrificios
  'guardia-altar': ['cada oponente muele 1 carta', '1 ficha de Elf Warrior'],
  'monolito-orbe': ['1 carta más en tu cementerio'],                                // {C}{C}{C} − {3}
  'niv-curiosidad': ['1 vida menos para el oponente que elijas', '1 carta más en la mano'],
  'mindcrank-ascension': ['Oponente 1 pierde 2 vidas', 'Oponente 1 muele 2 cartas', '2 vidas para ti'],
  'brecha-congelar': ['1 de maná {U}', '2 hechizos lanzados'],                      // {U}{U}{U} − {1}{U}; la primera vuelta te muele 6 y exilias 6
};
/** Lo que gasta una vuelta y para cuántas más alcanza, con una biblioteca de 90. Los que no están no gastan nada. */
const GASTO_VUELTA = {
  'monolito-orbe': [{ biblioteca: 1 }, 89],      // 90 − 1
  'niv-curiosidad': [{ biblioteca: 1 }, 88],     // 90 − 1 al empezar − 1
  'brecha-congelar': [{ biblioteca: 6 }, 14],    // (90 − 6) / 6
};
/** Los que no dan vueltas: quién gana y cuántas cartas quedan en cada biblioteca, calculado a mano. */
const FINAL_DE_UNA = {
  'oraculo-consulta': ['you', [0, 90, 90, 90]],
  'oraculo-pacto': ['you', [0, 90, 90, 90]],
  'jace-consulta': ['you', [0, 88, 90, 90]],      // el +1 muele dos
  'pintor-piedra': [null, [90, 0, 90, 90]],
  'bruvac-cacofonia': [null, [90, 0, 0, 0]],      // 45 × 2
};
for (const c of COMBOS.filter(x => !x.vuelta)) prueba(`Combo de una: ${c.nombre} termina como debe`, () => {
  igual(faltaDeCombo(c), [], 'Playmat hace todas sus cartas'); montarCombo(c); igual(seatList().map(s => new Set(S.lib[s]).size), [90, 90, 90, 90], 'todas distintas');
  c.inicio.forEach((_, i) => { igual(finDeCombo(), null); cierto(pasoDeCombo().length > 20); igual(mirarCombo(), null, `no es una vuelta (paso ${i + 1})`); });
  const [gana, libs] = FINAL_DE_UNA[c.id];
  igual([S.fin ? S.fin.gana : null, seatList().map(s => S.lib[s].length), finDeCombo().gano, c.final], [gana, libs, c.final !== 'uno', gana ? 'ganas' : c.final]);
  igual([S.log.filter(e => e.lvl === 'err'), COMBO.fotos.flatMap(f => f.dudas)], [[], []]); igual(S.life.you, 40);
  let sigue = true; try { pasoDeCombo(); } catch (e) { sigue = false; } igual(sigue, false, 'no quedan pasos');
});
prueba('Combo de la lista: Underworld Breach vacía las tres bibliotecas en diez vueltas', () => {   // la vuelta k tiene 2k copias con el original: 2 a ti y 2k − 2 a ellos; 3 × (0 + 2 + … + 18) = 270 = 3 × 90
  montarCombo(comboPorId('brecha-congelar')); igual(combustible('you', "Lion's Eye Diamond").at(-1), 'Brain Freeze', 'la otra pieza se ofrece al final');
  for (let v = 1; v <= 10; v++) { igual(finDeCombo(), null, `vuelta ${v}`); for (let i = 0; i < 4; i++) pasoDeCombo(); }
  igual([seatList().map(s => S.lib[s].length), S.gy.you.length, S.ex.you.length, S.pool.you, finDeCombo().gano], [[30, 0, 0, 0], 8, 60, 'U'.repeat(10), true]);
});
/* ---------- los combos y tus mazos (combos-mazo.js) ---------- */
const mazoCon = (nombres, cmd = '') => leerMazo(`${cmd ? `Commander\n1 ${cmd}\n\n` : ''}Deck\n${nombres.map(n => `1 ${n}`).join('\n')}`);
for (const c of COMBOS) prueba(`Combo y mazo: ${c.nombre}`, () => {
  const todas = [...new Set(c.cartas.map(x => x[0]))], piezas = piezasDeCombo(c);
  igual((c.ayuda || []).flatMap(a => a.de).filter(n => !todas.includes(n)), [], 'lo que ayuda está en la mesa del combo'); cierto(piezas.length >= 2, 'quedan al menos dos piezas');
  for (const a of c.ayuda || []) { cierto(a.siempre || a.mana || a.sirve, a.pide); if (a.sirve) igual(a.de.filter(n => !a.sirve(cardByName(n))), [], 'la de la mesa también sirve'); }
  const esta = l => l.some(x => x.c === c);
  cierto(esta(combosDeMazo(mazoCon(todas), 'any').tiene), 'con todas las cartas, lo tiene');
  for (const n of piezas) { const x = combosDeMazo(mazoCon(todas.filter(m => m !== n)), 'any').falta.find(y => y.c === c); igual(x && x.faltan, [n], `sin ${n} le falta justo esa`); }
  cierto(!esta(combosDeMazo(mazoCon(['Sol Ring', 'Island']), 'any').falta) || piezas.includes('Sol Ring'), 'un mazo cualquiera no lo tiene a una carta');
});
prueba('Combo y mazo: otra carta parecida sirve, y si no hay ninguna se dice', () => {
  const de = (nombres, id) => { const r = combosDeMazo(mazoCon(nombres), 'any'); return ['tiene', 'falta'].find(k => r[k].some(x => x.c.id === id)) || null; };
  const altar = ['Gravecrawler', 'Phyrexian Altar', 'Blood Artist'];
  igual([de(altar, 'crawler-altar'), de([...altar, 'Diregraf Ghoul'], 'crawler-altar'), de([...altar, 'Grizzly Bears'], 'crawler-altar')], ['falta', 'tiene', 'falta']);
  igual([de(['Earthcraft', 'Squirrel Nest', 'Island'], 'earthcraft-nest'), de(['Earthcraft', 'Squirrel Nest', 'Command Tower'], 'earthcraft-nest')], ['tiene', 'falta']);
  igual([de(['Isochron Scepter', 'Dramatic Reversal', 'Mana Vault'], 'scepter-reversal'), de(['Isochron Scepter', 'Dramatic Reversal', 'Sol Ring', 'Arcane Signet'], 'scepter-reversal'), de(['Isochron Scepter', 'Dramatic Reversal', 'Sol Ring'], 'scepter-reversal'), de(['Isochron Scepter', 'Dramatic Reversal'], 'scepter-reversal')], [null, 'tiene', 'falta', null], 'Mana Vault no se endereza sola, pero Dramatic Reversal la endereza');
  igual([de(['Exquisite Blood', 'Sanguine Bond'], 'exquisite-sanguine'), de(['Priest of Titania', 'Umbral Mantle', 'Llanowar Elves', 'Elvish Mystic'], 'priest-mantle'), de(['Priest of Titania', 'Umbral Mantle', 'Llanowar Elves'], 'priest-mantle')], ['tiene', 'falta', null]);
});
prueba('Combo y mazo: no propone una carta prohibida ni de otro color (CR 903.4)', () => {
  const r = combosDeMazo(mazoCon(['Basalt Monolith', 'Sol Ring', 'Everflowing Chalice'], 'Kozilek, Butcher of Truth'), 'commander'), id = l => l.map(x => x.c.id).sort();
  igual([id(r.tiene), id(r.falta), id(r.noCaben)], [[], ['basalt-monument', 'basalt-rings', 'monolito-orbe'], ['tidespout-anillo', 'zirda-basalt']]);
  igual(r.noCaben.map(x => x.porque), ['no es de los colores de tu comandante', 'no es de los colores de tu comandante']);
  const niv = combosDeMazo(mazoCon(['Curiosity'], 'Niv-Mizzet, the Firemind'), 'commander'); igual(id(niv.tiene), ['niv-curiosidad'], 'el comandante cuenta');
  const azul = combosDeMazo(mazoCon(["Thassa's Oracle"], 'Thrasios, Triton Hero'), 'commander'); igual([id(azul.falta), id(azul.noCaben)], [[], ['oraculo-consulta', 'oraculo-pacto']]);
});
/** Cada momento, resuelto a mano: [paso, qué lo corta, qué ya da lo mismo perder]. s: sacar · e: exiliar · c: contrarrestar · gy: tu cementerio. */
const CORTES = {
  'basalt-monument': [[1, ['s Basalt Monolith', 's Forsaken Monument'], []]],                         // el maná no usa la pila: solo queda la de enderezar
  'kiki-conscripts': [[0, ['s Kiki-Jiki, Mirror Breaker', 's Zealous Conscripts'], []],                // sin objetivo no hay copia (CR 608.2b)
    [1, ['s Kiki-Jiki, Mirror Breaker'], ['Zealous Conscripts']]],                                     // la copia ya está: Kiki-Jiki puede copiarla a ella
  'twin-exarch': [[0, ['s Deceiver Exarch', 's Splinter Twin'], []], [1, ['s Deceiver Exarch', 's Splinter Twin'], []]],   // la copia no lleva el aura
  'exquisite-sanguine': [0, 1, 2].map(i => [i, ['s Exquisite Blood', 's Sanguine Bond'], []]),
  'heliod-ballista': [0, 2, 3].map(i => [i, ['e Heliod, Sun-Crowned', 's Walking Ballista'], []]),     // indestructible (CR 702.12b)
  'crawler-altar': [[1, ['s Phyrexian Altar', 's Blood Artist', 's Carrion Feeder', 'gy'], []], [2, ['s Phyrexian Altar', 's Blood Artist', 's Carrion Feeder', 'c Gravecrawler'], []]],
  'oraculo-consulta': [[0, ["c Thassa's Oracle"], []], [1, ['c Demonic Consultation'], ["Thassa's Oracle"]], [2, [], ["Thassa's Oracle"], 'pierdes']],   // devoción 0 alcanza a 0 cartas; solo anular el disparo
  'jace-consulta': [[0, ['s Jace, Wielder of Mysteries', 'c Demonic Consultation'], []], [2, ['s Jace, Wielder of Mysteries'], [], 'pierdes']],
  'pintor-piedra': [[0, ["c Painter's Servant", 's Grindstone'], []], [2, ["s Painter's Servant"], ['Grindstone']]],   // la habilidad ya está en la pila (CR 113.7a)
  'bruvac-cacofonia': [[1, ['s Bruvac the Grandiloquent', 'c Maddening Cacophony'], []]],
};
for (const [id, esperado] of Object.entries(CORTES)) prueba(`Dónde se corta: ${comboPorId(id).nombre}`, () => {
  const letra = { sacar: 's ', exiliar: 'e ', contra: 'c ', cementerio: 'gy' }, r = cortesDeCombo(comboPorId(id));
  igual(r.map(m => [m.paso, m.corta.filter(x => x.k !== 'anular').map(x => letra[x.k] + x.n).sort(), m.sigue.map(x => x.n).sort(), ...(m.pierdes ? ['pierdes'] : [])]), esperado.map(([p, c, s, ...x]) => [p, c.slice().sort(), s.slice().sort(), ...x]));
});
prueba('Dónde se corta: sin Glaring Fleshraker, Ulalek sigue pero ya no hace daño', () => {   // los disparos que ya están en la pila se copian aunque su fuente no esté (CR 113.7a)
  const r = cortesDeCombo(comboPorId('ulalek-fleshraker')); cierto(r.length > 0);
  for (const m of r) { const x = n => (m.sigue.find(y => y.n.startsWith(n)) || { sin: null }).sin; cierto(!m.corta.some(y => y.k === 'contra'), 'contrarrestar el original no detiene las copias'); igual([x('Ulalek'), x('Echoes'), x('Glaring')], [[], [], ['les quita vidas a los oponentes']], m.ques.join()); }
});
prueba('Dónde se corta: todos los combos tienen al menos un corte, y calcularlo no toca la mesa', () => {
  mesaNueva(); agregarAlCampo('you', 'Kozilek, Butcher of Truth'); S.life.opp = 17; const antes = JSON.stringify(JSON.parse(serializar()).S), foto = COMBO.fotos;
  for (const c of COMBOS) { const r = cortesDeCombo(c); cierto(r.length > 0 && r.some(m => m.corta.length), c.nombre); for (const m of r) cierto(m.corta.length || m.sigue.length, `${c.nombre}: un momento sin nada que decir`); }
  igual(JSON.stringify(JSON.parse(serializar()).S), antes); cierto(COMBO.fotos === foto && !S.combo);
  igual(cortesDeCombo({ id: 'x', nombre: 'x', cartas: [['Sol Ring', 'bf']] }), [], 'uno propio, sin pasos escritos, no tiene qué probar');
});
prueba('Un combo propio sin guardar lleva sus contadores, sus bibliotecas y sus piezas', () => {
  const de = id => ({ id: 'mio-x', nombre: 'Mío', cartas: comboPorId(id).cartas.map(x => x.slice()), mana: '' });
  montarCombo(de('mindcrank-ascension')); igual([contadoresDe(S.bf.you.find(q => q.name === 'Bloodchief Ascension'))[contadorDe('quest')], S.lib.opp.length], [3, 90]);
  montarCombo(de('brecha-congelar')); moverCarta('you', 'pila', 'Opt', 'gy'); igual(combustible('you', "Lion's Eye Diamond"), ['Opt', 'Brain Freeze']);
  montarCombo({ ...de('mindcrank-ascension'), cartas: [['Basalt Monolith', 'bf'], ['Rings of Brighthearth', 'bf']] }); igual(!!S.combo.biblioteca, false, 'sin cartas de biblioteca no hay bibliotecas');
});
prueba('Combo de la lista: Mindcrank y Bloodchief Ascension eliminan a un oponente de 40 en veinte golpes', () => {   // 1 + 2 × 20 = 41
  const c = comboPorId('mindcrank-ascension'); montarCombo(c); let n = 0;
  while (S.life.opp > 0 && n++ < 60) pasoDeCombo();
  igual([S.life.opp, S.life.you, S.life.opp2, n], [-1, 80, 40, 2 + 2 * 19]);
});
for (const c of COMBOS.filter(x => x.vuelta)) prueba(`Combo de la lista: ${c.nombre} da la vuelta y suma lo que debe`, () => {
  igual(faltaDeCombo(c), [], 'Playmat hace todas sus cartas');
  montarCombo(c); igual(COMBO.vuelta, null, 'al partir no hay nada');
  const paso = () => { cierto(pasoDeCombo().length > 20); return mirarCombo(); };
  for (const _ of c.inicio || []) igual(paso(), null, 'empezar no es una vuelta');
  c.vuelta.forEach((_, i) => { if (i < c.vuelta.length - 1) igual(paso(), null, `a media vuelta (paso ${i + 1})`); });
  const v = paso();
  cierto(v, 'no vio la vuelta'); igual(resumenVuelta(v).map(x => x.texto(x.n)), SUMA_VUELTA[c.id]); const [gasta, tope] = GASTO_VUELTA[c.id] || [{}, Infinity]; igual(v.dudas, []); igual(v.gasta, gasta); cierto(v.tope === tope, `alcanza para ${v.tope}`);
  for (let k = 0; k < 4 * c.vuelta.length && !rivalesFuera(); k++) {   // Reservoir elimina a un oponente por golpe: a media vuelta el objetivo ya es otro
    const v2 = paso(); cierto(v2 || rivalesFuera() || ((c.vida || c.biblioteca) && (k + 1) % c.vuelta.length), 'se puede seguir');
  }
  igual(S.log.filter(e => e.lvl === 'err'), [], 'ninguna jugada ilegal');
});
/** Mesa de combos con esas cartas; juega(fn) hace una jugada y mira. */
function mesaCombo(cartas, mana = '') { montarCombo({ id: 'x', nombre: 'x', cartas, mana }); return fn => { COMBO.lote++; fn(JUGAR); return mirarCombo(); }; }
prueba('Detector: Basalt Monolith solo no es un combo (gasta todo lo que da)', () => {
  const juega = mesaCombo([['Basalt Monolith', 'bf']]);
  for (let i = 0; i < 6; i++) igual(juega(j => { if (i % 2) { j.activa('Basalt Monolith', 'Untap'); j.resuelve(); } else j.activa('Basalt Monolith', 'Add'); }), null);
});
prueba('Detector: sin una pieza no hay vuelta (Midnight Guard sin Presence of Gond, Broodscale sin la Cruzada)', () => {
  let juega = mesaCombo([['Midnight Guard', 'bf']]);
  cierto(/no tiene esa habilidad/.test((() => { try { juega(j => j.activa('Midnight Guard', 'Create')); } catch (e) { return e.message; } })()));
  juega = mesaCombo([['Basking Broodscale', 'bf']], 'GG');
  igual(juega(j => { j.activa('Basking Broodscale', 'Adapt'); j.resuelve(); }), null); igual(juega(j => j.resuelve()), null); igual(S.stack.length, 0);
});
prueba('Detector: con inmortal o persistir, volver con un contador no es una vuelta', () => {
  for (const [n, otra] of [['Young Wolf', null], ['Kitchen Finks', null], ['Kitchen Finks', 'Mikaeus, the Unhallowed']]) {
    const juega = mesaCombo([[n, 'bf', null, 0, true], ["Ashnod's Altar", 'bf'], ...(otra ? [[otra, 'bf']] : [])]);
    igual(juega(j => { j.activa("Ashnod's Altar", 'Sacrifice', null, n); while (S.stack.length) j.resuelve(); }), null, `${n}: la primera vez`);
    if (otra) igual(juega(j => { j.activa("Ashnod's Altar", 'Sacrifice', null, n); while (S.stack.length) j.resuelve(); }), null, 'con las dos, vuelve pero con el otro contador');
  }
});
prueba('Detector: un coste sin pagar deja la vuelta en duda', () => {
  const juega = mesaCombo([['Basalt Monolith', 'bf'], ['Forsaken Monument', 'bf']]);
  juega(j => j.activa('Basalt Monolith', 'Add')); S.pool.you = ''; mirarCombo();   // alguien borró la reserva
  juega(j => { j.activa('Basalt Monolith', 'Untap'); j.resuelve(); });
  const v = juega(j => j.activa('Basalt Monolith', 'Add'));
  cierto(!v || v.dudas.some(d => /No hay maná|a mano/.test(d)), JSON.stringify(v && v.dudas));
  const k = mesaCombo([['Sol Ring', 'bf'], ['Voltaic Key', 'bf']]);   // Key: {1}, sin maná
  k(j => { j.activa('Voltaic Key', 'Untap'); j.apunta('Sol Ring'); });
  cierto(COMBO.fotos.some(f => f.dudas.some(d => /No hay maná en la reserva para pagar \{1\}/.test(d))));
});
prueba('Detector: agregar una carta o cambiar vidas a mano no es una vuelta', () => {
  const juega = mesaCombo([['Sol Ring', 'bf']]);
  igual(juega(() => agregarAlCampo('you', 'Forest')), null); igual(juega(() => agregarAMano('you', 'Forest')), null);
  const v = juega(() => corregirVida('opp', 30)); cierto(!v || v.dudas.length, 'en duda');
});
prueba('Detector: si la vuelta gasta vida, dice para cuántas alcanza', () => {
  const a = { fijo: '', pila: [], hay: new Map([['vida', 40], ['mana|C', 1]]) }, b = { fijo: '', pila: [], hay: new Map([['vida', 38], ['mana|C', 2]]) };
  igual(compararFotos(a, b), { gana: { 'mana|C': 1 }, gasta: { vida: 2 } });
  igual(compararFotos(b, a), null, 'perder maná no se puede repetir');
  igual(compararFotos(a, { ...b, fijo: 'otro turno' }), null);
  igual(compararFotos({ ...a, pila: ['T'] }, { ...b, pila: ['X', 'T'] }) !== null, true, 'lo que queda debajo no estorba');
  igual(compararFotos({ ...a, pila: ['T'] }, { ...b, pila: ['T', 'X'] }), null, 'arriba hay otra cosa');
  montarCombo({ id: 'x', nombre: 'x', cartas: [['Sol Ring', 'bf']] }); S.life.you = 5;
  COMBO.fotos = [{ ...a, dudas: [] }, { ...b, dudas: [] }]; igual(buscarVuelta().tope, 2, 'con 5 vidas y 2 por vuelta: dos más (queda 1)');
});
prueba('Mesa de combos: tu partida vuelve igual, con su deshacer, y mientras tanto no se pisa lo guardado', () => {
  const antes = localStorage.getItem(CLAVE_MESA);
  mesaUlalek(); corregirVida('you', 33); MESA.deshacer = ['x']; guardarMesa();
  const guardado = localStorage.getItem(CLAVE_MESA), foto = JSON.stringify([S.bf.you.map(q => q.name), S.hand.you, S.life]);
  entrarACombo(COMBOS[0]); igual([S.bf.you.map(q => q.name), S.life.you, MESA.deshacer], [['Basalt Monolith', 'Forsaken Monument'], 40, []]);
  guardarMesa(); igual(localStorage.getItem(CLAVE_MESA), guardado, 'no se guarda encima');
  entrarACombo(COMBOS[1]);   // de un combo a otro: la partida guardada sigue siendo la tuya
  salirDeCombo(); igual([JSON.stringify([S.bf.you.map(q => q.name), S.hand.you, S.life]), MESA.deshacer, S.combo], [foto, ['x'], null]);
  entrarACombo(COMBOS[0]); mesaNueva(); cierto(comboTerminado()); igual([MESA.deshacer.length, COMBO.guardada], [2, null], '«Deshacer» recupera la anterior');
  MESA.deshacer = []; if (antes == null) localStorage.removeItem(CLAVE_MESA); else localStorage.setItem(CLAVE_MESA, antes);
});
prueba('Mesa de combos: deshacer un paso quita también lo que vio el detector', () => {
  entrarACombo(COMBOS[0]); MESA.deshacer = [];
  const paso = () => { marcarDeshacer(); COMBO.lote++; pasoDeCombo(); return mirarCombo(); };
  paso(); cierto(paso()); igual(S.combo.paso, 0);
  deshacer(); deshacerEnCombo(); igual([COMBO.vuelta, S.combo.paso, S.pool.you], [null, 1, 'CCCC']);
  cierto(paso(), 'y al repetirlo la vuelve a ver'); salirDeCombo();
});

async function pruebaPagina() {
  const f = document.createElement('iframe');
  document.body.appendChild(f);
  localStorage.removeItem('mdj.mesa.v1');
  f.src = '../web/index.html#mesa';
  await hasta(() => f.contentWindow && f.contentWindow.document.querySelector('#app') && !f.contentWindow.document.querySelector('#app').hidden, 60000, 'la página no terminó de cargar');
  const w = f.contentWindow, d = w.document;
  const W = expr => w.eval(expr);   // const/let de la página no cuelgan de window
  w.cargarEjemplo('ulalek');
  igual(W('S').hand.you, ['Glaring Fleshraker'], 'mano del ejemplo');
  W(`S.bf.you.filter(q => q.name === 'Wastes').forEach(q => activarHabilidad('you', q.id, habilidadesActivadas(q.card)[0]))`);
  igual(W('S').pool.you, 'CCCCC', 'giras las 5 Wastes');
  d.querySelector('[data-mano="you"]').click();
  await hasta(() => !d.querySelector('#hoja').hidden);
  const lanzar = d.querySelector('[data-op="lanzar"]');
  cierto(lanzar && !lanzar.classList.contains('malo'), 'la opción Lanzar debía estar disponible');
  lanzar.click();
  igual(W('S').stack.length, 8, 'pila tras lanzar');
  cierto(d.querySelector('#aAnalizar'), 'falta el botón Analizar el orden');
  d.querySelector('#aAnalizar').click();
  await hasta(() => d.querySelector('#pzImpacto .pzbig'));
  cierto(/\b45\b/.test(d.querySelector('#pzImpacto .pzbig').textContent), 'el análisis debía mostrar 45 (un pago, Ulalek abajo)');
  d.querySelector('[data-pztab="rank"]').click();
  d.querySelector('#pzRankGo').click();
  await hasta(() => d.querySelector('#pzAplicarMejor'));
  cierto(/Mejor posible con 2 de maná: 135/.test(d.querySelector('#pzRankOut').textContent), 'el mejor orden debía dar 135');
  d.querySelector('#pzAplicarMejor').click();
  igual(d.querySelector('#hoja').hidden, true, 'la hoja se cierra al aplicar');
  const tope = W('S').stack[W('S').stack.length - 1];
  igual(tope.card.n, 'Ulalek, Fused Atrocity', 'con el mejor orden, Ulalek queda arriba');
  w.actResolveAll(20000);
  igual(W('S').stack.length, 0, 'la pila se vacía');
  igual(W('S').tally.dmg.opp, 135, 'daño real en la mesa con el mejor orden');
  cierto(w.deshacer(), 'deshacer'); w.renderAll();
  igual(W('S').stack.length, 8, 'deshacer vuelve a antes de vaciar… (la pila ordenada)');
  // bitácora con reglas clicables
  cierto(d.querySelectorAll('#panelBitacora .regla').length > 0, 'la bitácora cita reglas');
  d.querySelector('#panelBitacora .regla').click();
  await hasta(() => !d.querySelector('#hoja').hidden && /Regla/.test(d.querySelector('#hojaTitulo').textContent));
  w.cerrarHoja();
  // importar un mazo de ManaBox y usarlo
  w.mostrarVista('mazos');
  d.querySelector('#mzTexto').value = MANABOX_TXT;
  d.querySelector('#mzGuardar').click();
  cierto(W('MAZOS').lista.some(m => m.nombre === 'Ulalek, Fused Atrocity'), 'el mazo se guardó con el nombre del comandante');
  w.mostrarVista('mesa');
  cierto(d.querySelector('[data-mazo-de="you"]'), 'aparece el botón Mazo en la mesa');
  // jugar una partida con ese mazo: nueva partida → mano inicial → quedarse → biblioteca → robar
  w.mostrarVista('mazos');
  d.querySelector('#listaMazos [data-jugar]').click();
  await hasta(() => d.querySelector('#npEmpezar'));
  d.querySelector('#npEmpezar').click();
  await hasta(() => d.querySelector('#miQuedar'));
  igual(W('S').hand.you.length, 7, 'mano inicial de 7');
  d.querySelector('#miMull').click();
  igual(W('S').partida.mull.you, 1, 'mulligan');
  d.querySelector('#miQuedar').click();
  igual(W('S').partida.fase, 'jugando');
  igual(d.querySelector('#hoja').hidden, true, 'la hoja se cierra al quedarse');
  const bib = d.querySelector('[data-biblio="you"]');
  cierto(bib && /Biblioteca\s*25/.test(bib.textContent), 'la biblioteca muestra 25 cartas');
  bib.click();
  await hasta(() => d.querySelector('[data-op="bRobar"]'));
  d.querySelector('[data-op="bRobar"]').click();
  igual(W('S').hand.you.length, 8, 'robar 1 desde la biblioteca');
  // El campo no se corta (en Mac se cortaba): con 20 permanentes, todas las cartas quedan dentro del campo.
  ['Command Tower', 'Caves of Koilos', 'Shivan Reef', 'Eldrazi Temple', 'Wastes', 'Forest', 'Plains', "Ugin's Labyrinth", 'Exotic Orchard',
    'Sol Ring', 'Arcane Signet', 'Talisman of Dominance', 'Thran Dynamo', "Herald's Horn", 'Lightning Greaves',
    'Matter Reshaper', 'Solemn Simulacrum', 'Glaring Fleshraker', 'Artisan of Kozilek', 'Ulamog, the Defiler'].forEach(n => w.agregarAlCampo('you', n));
  ['Sol Ring', 'Forest', 'Island', 'Llanowar Elves', 'Plains', 'Swamp', 'Grizzly Bears'].forEach(n => w.agregarAlCampo('opp', n));
  w.renderAll();
  for (const lado of ['you', 'opp']) {
    const campo = d.querySelector(`#j-${lado} .campo`);
    igual(campo.classList.contains('desborda'), false, `el campo (${lado}) no necesita barra`);
    const rc = campo.getBoundingClientRect();
    const cartas = [...campo.querySelectorAll('.carta')];
    igual(cartas.length, lado === 'you' ? 21 : 7, `cartas en el campo y la zona de mando (${lado})`);
    const cortadas = cartas.filter(c => { const r = c.getBoundingClientRect(); return r.bottom > rc.bottom + 1 || r.top < rc.top - 1 || r.right > rc.right + 1 || r.left < rc.left - 1; });
    igual(cortadas.map(c => c.getAttribute('aria-label')), [], `ninguna carta cortada (${lado})`);
    cierto(parseFloat(campo.style.getPropertyValue('--cw')) >= 50, `las cartas no quedan diminutas (${lado}): ${campo.style.getPropertyValue('--cw')}`);
  }
  // Estadísticas: lo exacto aparece al tiro; lo simulado, al apretar «Simular»
  w.mostrarVista('estadisticas');
  cierto(/\d+ %/.test(d.querySelector('#estPag .est-hero .v').textContent), 'la mano inicial muestra un porcentaje');
  igual(d.querySelectorAll('#estPag .eb').length, 8, 'barras de 0 a 7 tierras');
  cierto(!d.querySelector('#estPag .est-calor'), 'sin simular no hay tabla de maná');
  d.querySelector('#estSim').click();
  await hasta(() => d.querySelector('#estPag .est-calor'), 30000, 'la simulación no terminó');
  igual(W('EST').r.partidas, 10000, 'se simulan 10.000 partidas');
  cierto(/Ulalek/.test(d.querySelector('#estPag .est-claves').textContent), 'el comandante aparece en cartas clave');
  w.mostrarVista('mesa');
  localStorage.removeItem('mdj.mesa.v1'); localStorage.removeItem('mdj.mazos.v1');
  // Llanowar Wastes: el daño se dice en los dos colores, no solo en el primero
  W(`mesaNueva(); S.step = 3; abrirPermanente([agregarAlCampo('you', 'Llanowar Wastes').id])`);
  await hasta(() => !d.querySelector('#hoja').hidden);
  const mana = [...d.querySelectorAll('#hoja [data-op^="h"]')].filter(b => /Maná/.test(b.textContent));
  igual(mana.map(b => /Recibes 1 de daño: 40 → 39/.test(b.textContent)), [false, true, true], mana.map(b => b.textContent).join(' | '));
  mana[2].click();
  igual([W('S').life.you, W('S').pool.you], [39, 'G'], 'el bosque también cuesta 1');
  // Opal Palace: el {1} en los cinco colores, y la primera opción conserva el resto del texto
  W(`mesaNueva(); S.step = 3; S.commander.you = 'Ulalek, Fused Atrocity'; abrirPermanente([agregarAlCampo('you', 'Opal Palace').id])`);
  const opal = [...d.querySelectorAll('#hoja [data-op^="h"]')].filter(b => /Maná: agregar/.test(b.textContent)).map(b => b.textContent);
  igual(opal.map(t => /Pagas 1/.test(t)), [true, true, true, true, true]);
  igual(opal.map(t => /\+1\/\+1 counters/.test(t)), [true, false, false, false, false], opal[0]);
  W('cerrarHoja()');
  // Combos: abrir uno, dar la vuelta, repetirla, salir; y armar uno propio
  const enMesa = W('JSON.stringify(S.bf.you.map(q => q.name))');
  w.mostrarVista('combos');
  igual(d.querySelectorAll('#cmbPag [data-abrir]').length, W('COMBOS.length'), 'están todos');
  d.querySelector('[data-abrir="gond-guard"]').click();
  cierto(!d.querySelector('#comboBarra').hidden && /Paso 1 de 3/.test(d.querySelector('#comboBarra').textContent), d.querySelector('#comboBarra').textContent);
  d.querySelector('#cbPaso').click(); cierto(/Paso 2 de 3/.test(d.querySelector('#comboBarra').textContent)); w.btnDeshacer(); cierto(/Paso 1 de 3/.test(d.querySelector('#comboBarra').textContent), 'deshacer vuelve al paso');
  d.querySelector('#cbVuelta').click();
  cierto(/Se puede repetir.*cada oponente pierde 1 vida, 1 ficha de Elf Warrior/.test(d.querySelector('#comboBarra').textContent), d.querySelector('#comboBarra').textContent);
  d.querySelector('#cbRep').click(); igual(d.querySelector('#rpN').value, '39', 'vueltas para ganar');
  cierto(/sin vidas/.test(d.querySelector('#rpRes').textContent)); W('cerrarHoja()');
  d.querySelector('#cbSalir').click(); igual([d.querySelector('#comboBarra').hidden, W('JSON.stringify(S.bf.you.map(q => q.name))')], [true, enMesa], 'vuelve a la partida');
  w.mostrarVista('combos'); d.querySelector('#cmbTabs [data-t="mios"]').click();
  const agregar = async n => { const q = d.querySelector('#cmbQ'); q.value = n; q.dispatchEvent(new w.Event('input')); await hasta(() => d.querySelector(`#cmbRes [data-ag="${n}"]`), 5000, 'no aparece ' + n); d.querySelector(`#cmbRes [data-ag="${n}"]`).click(); };
  await agregar('Midnight Guard'); await agregar('Presence of Gond');
  const une = d.querySelector('[data-u="1"]'); une.value = 'Midnight Guard'; une.dispatchEvent(new w.Event('change'));
  d.querySelector('#cmbProbar').click();
  cierto(/Juega tocando las cartas/.test(d.querySelector('#comboBarra').textContent));
  igual(W('habilidadesDePerm(S.bf.you[0]).length'), 1, 'unida desde el principio');
  W(`hacer(() => JUGAR.activa('Midnight Guard', 'Create')); hacer(() => JUGAR.resuelve()); hacer(() => JUGAR.resuelve());`);
  cierto(/Se puede repetir.*1 ficha de Elf Warrior/.test(d.querySelector('#comboBarra').textContent), d.querySelector('#comboBarra').textContent);
  d.querySelector('#cbSalir').click(); w.mostrarVista('mesa');
  // hojas de la auditoría: sacrificar para maná, elegir qué sacrificar y regla de leyendas
  const botones = () => [...d.querySelectorAll('#hoja .op')].map(b => b.textContent);
  W(`cerrarHoja(); S.fmt = 'commander'; mesaNueva(); S.step = 3; S.pool.you = 'C';
     S.stack.push({ id: uid++, kind: 'trigger', name: 't', ctrl: 'you', effect: 'Create three 0/1 colorless Eldrazi Spawn creature tokens.' }); S.passes = passesNeeded(); actResolve(); abrirPermanente(S.bf.you.map(q => q.id));`);
  cierto(botones().some(t => /Sacrificar las 3 para maná/.test(t)), 'opción de sacrificar las 3: ' + botones().join(' / '));
  W(`cerrarHoja(); S.bf.you = []; var _e = agregarAlCampo('you', 'Ingenuity Engine'); agregarAlCampo('you', 'Sol Ring'); abrirElegirCoste('you', _e.id, habilidadesDePerm(_e)[0]);`);
  cierto(botones().some(t => /Sacrificar Sol Ring/.test(t)), 'elegir artefacto: ' + botones().join(' / '));
  W(`cerrarHoja(); S.bf.you = []; agregarAlCampo('you', 'Forsaken Monument'); agregarAlCampo('you', 'Forsaken Monument'); abrirDecision(siguienteDecision());`);
  igual(botones().filter(t => /Conservar Forsaken Monument/.test(t)).length, 2);
  f.remove();
}

/* =========================================================================
   CORRER
   ========================================================================= */
(async function correr() {
  const lista = document.getElementById('lista');
  let fallas = 0;
  const anotar = (nombre, err) => {
    const li = document.createElement('li');
    li.className = err ? 'mal' : 'ok';
    li.textContent = (err ? '✕ ' : '✓ ') + nombre + (err ? ' — ' + err.message : '');
    lista.appendChild(li);
    if (err) { fallas++; console.error(nombre, err); }
  };
  try {
    indexarReglas(await bajarGz(RUTA_DATOS + 'reglas.json.gz'));
    indexarCartas(await bajarGz(RUTA_DATOS + 'cartas.json.gz'));
  } catch (e) { anotar('Cargar los datos', e); }
  RESULTADOS.push(...CARTAS);   // cartas.js
  for (const p of RESULTADOS) { try { await p.fn(); anotar(p.nombre); } catch (e) { anotar(p.nombre, e); } }
  try { await pruebaPagina(); anotar('Página completa: ejemplo → girar tierras → lanzar → analizar → mejor orden (135) → deshacer → importar mazo'); }
  catch (e) { anotar('Página completa', e); }
  const total = RESULTADOS.length + 1;
  document.getElementById('res').textContent = fallas ? `${fallas} de ${total} pruebas fallaron` : `Las ${total} pruebas pasaron`;
  document.getElementById('res').className = fallas ? 'mal' : 'ok';
  // el título tiene un largo máximo: va el resumen y solo las que fallaron (la lista completa queda en la página)
  const malas = [...lista.children].filter(li => li.className === 'mal').map(li => li.textContent);
  document.title = (fallas ? 'CI:FALLA ' : 'CI:OK ') + [document.getElementById('res').textContent, ...malas].join(' · ');
})();
prueba('Detector: Power Artifact con las variantes, y lo que no alcanza no es una vuelta', () => {
  const vuelta = (cartas, pasos, mana) => { const juega = mesaCombo(cartas, mana); let v = null; for (const p of pasos) v = juega(p); return v && resumenVuelta(v).map(x => x.texto(x.n)); };
  const gira = n => j => j.activa(n, 'Add'), suelta = n => j => { j.activa(n, 'Untap'); j.resuelve(); };
  igual(vuelta([['Basalt Monolith', 'bf'], ['Power Artifact', 'bf', 'Basalt Monolith']], [gira('Basalt Monolith'), suelta('Basalt Monolith')]), ['2 de maná {C}'], '3 − 1');
  igual(vuelta([['Zirda, the Dawnwaker', 'bf'], ['Grim Monolith', 'bf']], [gira('Grim Monolith'), suelta('Grim Monolith')]), ['1 de maná {C}'], '3 − 2');
  igual(vuelta([['Grim Monolith', 'bf'], ['Training Grounds', 'bf']], [gira('Grim Monolith'), suelta('Grim Monolith')], 'C'), null, 'Training Grounds es solo para criaturas: 3 − 4');
  const elfos = n => [['Priest of Titania', 'bf'], ['Umbral Mantle', 'bf', 'Priest of Titania'], ...['Llanowar Elves', 'Elvish Mystic', 'Fyndhorn Elves'].slice(0, n - 1).map(x => [x, 'bf'])];
  const priest = [gira('Priest of Titania'), j => { j.activa('Priest of Titania', '{Q}'); j.resuelve(); }];
  igual(vuelta(elfos(3), priest), ['+2 de fuerza para Priest of Titania este turno', '+2 de resistencia para Priest of Titania este turno'], '3 − 3: crece, pero no da maná');
  igual(vuelta(elfos(4), priest)[0], '1 de maná {G}');
  igual(vuelta([['Devoted Druid', 'bf']], [gira('Devoted Druid'), suelta('Devoted Druid')]), null, 'sin Vizier queda con un contador -1/-1: no se puede repetir para siempre');
});
